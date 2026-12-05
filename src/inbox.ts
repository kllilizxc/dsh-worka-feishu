import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { Group, RawMessage } from './api';

export type Route = 'dispatch' | 'context' | 'skip';
export type Message = {
  id: string; chat: string; sender: string; time: number; text: string; route: Route;
  kind: 'direct' | 'mention' | 'group' | 'comment'; caseKey: string; demo?: true;
  todo?: {noteId: string; itemId: string}; draft?: string;
};
type Cursor = {floor: number; from: number; through?: number; page?: string; chat: string};
type State = {
  demoActive?: boolean; groups: Group[]; next?: string; selected: string[]; direct: string[];
  cursors: Record<string, Cursor>; messages: Record<string, Message>;
};

export class Inbox {
  private state: State;
  constructor(private readonly path?: string) {
    this.state = {groups:[], selected:[], direct:[], cursors:{}, messages:{}};
    if (!path) return;
    try { this.state = JSON.parse(readFileSync(path, 'utf8')); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  edit<T>(change: (draft: State) => T) {
    const draft = structuredClone(this.state);
    const result = change(draft);
    if (this.path) {
      writeFileSync(this.path + '.tmp', JSON.stringify(draft), {mode:0o600});
      renameSync(this.path + '.tmp', this.path);
    }
    this.state = draft;
    return result;
  }
  read() { return this.state; }
  select(ids: string[], now = Date.now()) {
    this.edit(s => {
      if (ids.some(id => !s.groups.some(group => group.id === id) && !s.selected.includes(id))) throw Error('请从已加载群聊中选择。');
      for (const id of ids) s.cursors['chat:' + id] ??= {floor:now, from:now, chat:id};
      s.selected = [...new Set(ids)];
    });
  }
  setGroups(groups: Group[], next: string | undefined, more: boolean) {
    this.edit(s => {
      s.groups = [...new Map([...(more ? s.groups : []), ...groups].map(group => [group.id, group])).values()];
      s.next = next;
    });
  }
  direct(id: string, now: number) {
    this.edit(s => {
      if (!s.direct.includes(id)) s.direct.push(id);
      s.cursors['chat:' + id] ??= {floor:now, from:now, chat:id};
    });
  }
}

export function ingest(state: State, raw: RawMessage, senderId: string, senderType: string, bot?: string, owner?: string) {
  const {message_id: id, chat_id: chat} = raw;
  const time = Number(raw.create_time);
  if (!id || !chat || !Number.isFinite(time) || Object.hasOwn(state.messages,id)) return;
  const direct = state.direct.includes(chat);
  if (!direct && !state.selected.includes(chat)) return;
  const cursor = state.cursors['chat:' + chat];
  if (!cursor || time < cursor.floor || senderType !== 'user') return;
  const mention = raw.mentions?.some(m => {
    const id = typeof m.id === 'string' ? (m.id_type === 'open_id' ? m.id : undefined) : m.id?.open_id;
    return Boolean(id && (id === bot || id === owner));
  }) ?? false;
  let text: string;
  try {
    const content = JSON.parse(raw.content ?? raw.body?.content ?? '{}');
    text = typeof content.text === 'string' ? content.text.trim() : '';
  } catch { text = ''; }
  const kind = direct ? 'direct' : mention ? 'mention' : 'group';
  const ownGroupPost = !direct && !mention && Boolean(owner) && senderId === owner;
  const route = !text || ownGroupPost ? 'skip' : direct || (mention && senderId !== owner) ? 'dispatch' : 'context';
  const caseKey = JSON.stringify([chat, raw.thread_id || raw.root_id || id]);
  state.messages[id] = {id,chat,sender:senderId,time,text:text || '此消息没有可分流的纯文字正文。',kind,route,caseKey};
  if (raw.thread_id) state.cursors['thread:' + raw.thread_id] ??= {floor:cursor.floor, from:cursor.floor, chat};
}
