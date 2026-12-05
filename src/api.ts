import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

export type Credentials = { platform: 'feishu' | 'lark'; appId: string; appSecret: string; userOpenId?: string };
export type Group = {id: string; name: string};
export type Page<T> = {items: T[]; next?: string};
export type RawMessage = {
  message_id: string; chat_id: string; chat_type?: string; message_type?: string; msg_type?: string;
  create_time: string; thread_id?: string; root_id?: string; parent_id?: string;
  content?: string; body?: {content: string};
  sender?: {id: string; id_type: string; sender_type: string};
  mentions?: {id?: string | {open_id?: string}; id_type?: string; key?: string; name?: string}[];
};
type Envelope = {
  code?: number; error?: {permission_violations?: {subject: string}[]}; data?: any;
  tenant_access_token?: string; expire?: number; bot?: {open_id?: string};
};

export async function readCredentials(file: string): Promise<Credentials> {
  try {
    const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await fd.stat();
      if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.uid !== process.getuid?.() || stat.size > 8192) throw Error();
      const {platform, appId, appSecret, userOpenId} = JSON.parse(await fd.readFile('utf8'));
      if (!['feishu', 'lark'].includes(platform) || typeof appId !== 'string' || !/^cli_[0-9a-fA-F]{16}$/.test(appId) ||
        typeof appSecret !== 'string' || !appSecret.trim() ||
        (userOpenId !== undefined && (typeof userOpenId !== 'string' || !userOpenId.startsWith('ou_')))) throw Error();
      return {platform, appId, appSecret, userOpenId};
    } finally { await fd.close(); }
  } catch { throw new Error('请在本机准备权限为 0600 的有效飞书凭据文件。'); }
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: number, readonly scopes: string[] = []) {
    super(code === 99991672 ? '缺少应用权限。请授权并发布应用版本。' :
      [10015, 20002, 20130].includes(code) ? '应用鉴权失败。请核对平台、App ID 和最新 App Secret。' :
      code === 99991403 ? '接口月度额度已用尽。' :
      status === 429 || code === 99991400 ? '接口频控，请稍后重试。' : '飞书接口调用失败。');
  }
}

export function domain(platform: Credentials['platform']) {
  return platform === 'lark' ? 'https://open.larksuite.com' : 'https://open.feishu.cn';
}

export class Api {
  private token?: {value: string; until: number};
  private tokenFlight?: Promise<string>;
  private readonly cooling = new Map<string, number>();
  constructor(readonly credentials: Credentials, readonly origin = domain(credentials.platform),
    private readonly wait: (ms: number, signal: AbortSignal) => Promise<unknown> = (ms, signal) => delay(ms, undefined, {signal})) {}

  private async request(path: string, params: Record<string, string>, signal: AbortSignal, init: RequestInit = {}) {
    const url = new URL('/open-apis' + path, this.origin);
    url.search = new URLSearchParams(params).toString();
    for (let attempt = 0; ; attempt++) {
      const until = this.cooling.get(path) ?? 0;
      if (until > Date.now()) await this.wait(until - Date.now(), signal);
      const response = await fetch(url, {...init, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)])});
      const body: Envelope = await response.json().catch(() => ({}));
      const limited = response.status === 429 || body.code === 99991400;
      if (limited) {
        const hint = response.headers.get('x-ogw-ratelimit-reset') ?? response.headers.get('retry-after');
        const seconds = hint === null ? NaN : Number(hint);
        this.cooling.set(path, Date.now() + (Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 1000 * 2 ** attempt));
        if (attempt < 2) continue;
      }
      if (!response.ok || body.code !== 0) {
        const scopes = (body.error?.permission_violations ?? []).map(v => v.subject)
          .filter(v => typeof v === 'string' && /^[\w.:]{1,120}$/.test(v)).slice(0, 20);
        throw new ApiError(response.status, body.code ?? response.status, scopes);
      }
      return body;
    }
  }

  async authenticate(signal: AbortSignal) {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    if (this.tokenFlight) return this.tokenFlight;
    const {appId, appSecret} = this.credentials;
    const flight = this.request('/auth/v3/tenant_access_token/internal', {}, signal, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({app_id: appId, app_secret: appSecret}),
    }).then(body => {
      if (!body.tenant_access_token || !body.expire) throw new ApiError(502, 502);
      this.token = {value: body.tenant_access_token, until: Date.now() + Math.max(0, body.expire - 60) * 1000};
      return this.token.value;
    });
    this.tokenFlight = flight;
    try { return await flight; } finally { this.tokenFlight = undefined; }
  }

  private async get(path: string, params: Record<string, string>, signal: AbortSignal) {
    const read = async () => this.request(path, params, signal, {
      headers: {Authorization: 'Bearer ' + await this.authenticate(signal)},
    });
    try { return await read(); }
    catch (error) {
      if (!(error instanceof ApiError) || (error.status !== 401 && error.code !== 99991663 && error.code !== 99991664)) throw error;
      this.token = undefined;
      return read();
    }
  }

  async bot(signal: AbortSignal) {
    const data = await this.get('/bot/v3/info', {}, signal);
    return data.bot?.open_id ?? data.data?.bot?.open_id;
  }

  async groups(signal: AbortSignal, cursor?: string): Promise<Page<Group>> {
    const {data} = await this.get('/im/v1/chats', {page_size:'100', ...(cursor && {page_token: cursor})}, signal);
    return {items: data.items.map((x: {chat_id:string; name:string}) => ({id:x.chat_id, name:x.name || x.chat_id})), next: nextPage(data, cursor)};
  }

  async messages(type: 'chat' | 'thread', id: string, signal: AbortSignal, window?: {from: number; through: number}, cursor?: string): Promise<Page<RawMessage>> {
    const {data} = await this.get('/im/v1/messages', {
      container_id_type: type, container_id: id, page_size:'50', sort_type:'ByCreateTimeAsc',
      ...(window && {start_time:String(Math.floor(window.from / 1000)), end_time:String(Math.ceil(window.through / 1000))}),
      ...(cursor && {page_token:cursor}),
    }, signal);
    return {items: data.items ?? [], next: nextPage(data, cursor)};
  }
}

function nextPage(data: {has_more?: boolean; page_token?: string}, cursor?: string) {
  if (!data.has_more) return undefined;
  if (!data.page_token || data.page_token === cursor) throw new ApiError(502, 502);
  return data.page_token;
}
