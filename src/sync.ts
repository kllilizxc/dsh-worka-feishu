import { EventDispatcher, WSClient, LoggerLevel } from '@larksuiteoapi/node-sdk';
import { Api, ApiError, type Group, type Page } from './api';
import { Inbox, ingest } from './inbox';

const quiet = {error(){}, warn(){}, info(){}, debug(){}, trace(){}};
const errorDetails = (error: unknown) => ({
  code: error instanceof ApiError ? error.code : undefined,
  scopes: error instanceof ApiError ? error.scopes : [],
  detail: error instanceof ApiError ? error.message : '连接或读取失败，请检查网络与应用配置。',
});

export class Sync {
  private readonly abort = new AbortController();
  private ws?: WSClient;
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;
  private bot?: string;
  private messageSeen = false;
  private groupSeen = false;
  private historyRead = false;
  private failed?: ReturnType<typeof errorDetails>;
  private authenticated = false;
  private groupRead = false;
  private syncing = false;
  constructor(readonly api: Api, readonly inbox: Inbox, private readonly interval = 30_000, private readonly now = Date.now) {}

  status() {
    const websocket = this.ws?.getConnectionStatus().state ?? 'offline';
    return {running:this.syncing && !this.abort.signal.aborted, websocket, authenticated:this.authenticated,
      groupRead:this.groupRead, messageSeen:this.messageSeen, groupSeen:this.groupSeen, historyRead:this.historyRead, failure:this.failed};
  }

  async groups(more: boolean) {
    const cursor = more ? this.inbox.read().next : undefined;
    if (more && !cursor) return;
    try {
      const page: Page<Group> = await this.api.groups(this.abort.signal, cursor);
      this.abort.signal.throwIfAborted();
      this.inbox.setGroups(page.items,page.next,more);
      this.groupRead = true;
    } catch (error) { this.groupRead = false; this.failed = errorDetails(error); throw error; }
  }

  async start() {
    if (this.syncing) return;
    this.abort.signal.throwIfAborted();
    this.syncing = true;
    const signal = this.abort.signal;
    try { await this.api.authenticate(signal); this.authenticated = true; }
    catch (error) { this.failed = errorDetails(error); this.syncing = false; return; }
    signal.throwIfAborted();
    try { this.bot = await this.api.bot(signal); }
    catch (error) { this.failed = errorDetails(error); }
    signal.throwIfAborted();
    const owner = this.api.credentials.userOpenId;
    const direct = (chat: string, sender?: string, time = this.now()) => {
      if (!signal.aborted && owner && sender === owner && chat) this.inbox.direct(chat,time);
    };
    const entered = (event: {chat_id?:string; user?:{open_id?:string; user_id?:string | {open_id?:string}}}) => {
      const nested = event.user?.user_id;
      if (event.chat_id) direct(event.chat_id,event.user?.open_id ?? (typeof nested === 'object' ? nested.open_id : undefined));
    };
    const dispatcher = new EventDispatcher({logger:quiet}).register({
      'p2p_chat_create': entered,
      'im.chat.access_event.bot_p2p_chat_entered_v1': entered,
      'im.message.receive_v1': event => {
        if (signal.aborted) return;
        const msg = event.message;
        if (!msg.message_id || !msg.chat_id || !msg.create_time || !event.sender.sender_type) return;
        const sender = event.sender.sender_id?.open_id ?? '';
        if (msg.chat_type === 'p2p') {
          if (owner && sender !== owner && !this.inbox.read().direct.includes(msg.chat_id)) return;
          direct(msg.chat_id,sender,Number(msg.create_time));
          // With an unbound identity, a private app can still receive bot DMs.
          if (!owner && event.sender.sender_type === 'user') this.inbox.direct(msg.chat_id,Number(msg.create_time));
          this.messageSeen = true;
        } else this.groupSeen = true;
        this.inbox.edit(state => ingest(state,{...msg,message_id:msg.message_id!,chat_id:msg.chat_id!,create_time:msg.create_time!},
          sender,event.sender.sender_type!,this.bot,owner));
      },
    });
    this.ws = new WSClient({
      appId:this.api.credentials.appId, appSecret:this.api.credentials.appSecret, domain:this.api.origin,
      logger:quiet, loggerLevel:LoggerLevel.error, handshakeTimeoutMs:8_000, wsConfig:{pingTimeout:15},
      onReady: () => { if (!signal.aborted) void this.reconcile(); },
      onReconnected: () => { if (!signal.aborted) void this.reconcile(); },
      onError: () => { this.failed = {code:undefined,scopes:[],detail:'长连接失败。请检查网络和应用的长连接配置。'}; },
    });
    this.timer = setInterval(() => { void this.reconcile(); },this.interval);
    void this.ws.start({eventDispatcher:dispatcher}).catch(() => {
      if (!signal.aborted) this.failed = {code:undefined,scopes:[],detail:'长连接启动失败。'};
    });
  }

  reconcile() {
    if (this.abort.signal.aborted) return Promise.resolve();
    if (this.active) return this.active;
    const flight = this.drain().finally(() => { this.active = undefined; });
    this.active = flight;
    return flight;
  }

  private async drain() {
    const signal = this.abort.signal;
    const keys = Object.keys(this.inbox.read().cursors);
    const seen = new Set(keys);
    for (const key of keys) {
      if (signal.aborted) return;
      const {selected,direct,cursors} = this.inbox.read();
      const source = cursors[key]!;
      if (![...selected,...direct].includes(source.chat)) continue;
      const [type, id] = key.split(':',2) as ['chat'|'thread',string];
      const through = source.through ?? this.now();
      if (through <= source.from) continue;
      if (source.through === undefined) this.inbox.edit(state => { state.cursors[key]!.through = through; });
      try {
        let page = source.page;
        for (let pages = 0; pages < 20; pages++) {
          const result = await this.api.messages(type,id,signal,type === 'chat' ? {from:source.from,through} : undefined,page);
          signal.throwIfAborted();
          this.inbox.edit(state => {
            // A scope change may land while a page is in flight.
            if (!state.direct.includes(source.chat) && !state.selected.includes(source.chat)) return;
            for (const msg of result.items) {
              const time = Number(msg.create_time);
              if (time < source.from || time > through || msg.chat_id !== source.chat) continue;
              const sender = msg.sender;
              ingest(state,msg,sender?.id_type === 'open_id' ? sender.id : '',sender?.sender_type ?? '',this.bot,this.api.credentials.userOpenId);
            }
            const next = state.cursors[key]!;
            next.page = result.next;
            if (!result.next) { next.from = through; next.through = undefined; }
          });
          this.historyRead = true;
          if (!result.next) break;
          page = result.next;
        }
        for (const discovered of Object.keys(this.inbox.read().cursors)) {
          if (!seen.has(discovered)) { seen.add(discovered); keys.push(discovered); }
        }
      } catch (error) {
        if (!signal.aborted) this.failed = errorDetails(error);
      }
    }
  }

  async stop() {
    this.abort.abort();
    this.syncing = false;
    clearInterval(this.timer);
    this.timer = undefined;
    this.ws?.close({force:true});
    this.ws = undefined;
    await this.active;
  }
}
