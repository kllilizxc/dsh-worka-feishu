import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { Api, readCredentials } from './api';
import { Inbox, type Route } from './inbox';
import { Sync } from './sync';
import { defaultGroups, demoStart, groups, syncDemo } from './demo';
import { mockScenarios, probeConnection, type MockDiagnostic, type MockScenario } from './connection-demo';
import { routing, type RoutingHost } from './routing';

export const name = 'dsh-worka-feishu';
export const inject = ['worka'];
type Caller = {kind:string; noteId?:string; controlNoteId?:string};
type Note = {value:{name:string; desktopId:string; archived?:boolean; followingPaused?:boolean}};
type Host = RoutingHost & {dataRoot:string; app:RoutingHost['app'] & {core:{
  getNote(id:string):Promise<Note | undefined>; desktopRunnable(id:string):Promise<boolean>;
}}; register(name:string, provider:{
  invoke(method:string,input:Input,caller:Caller):Promise<unknown>; beginClose():Promise<void>; close():Promise<void>;
}):Promise<() => void>};
type Input = {id?:string; ids?:string[]; route?:Route; text?:string; more?:boolean; scenario?:MockScenario};

type Context = {worka:Host; effect(fn:()=>()=>void,label:string):void};
export const apply = (ctx:Context) => install(ctx);

export async function install(ctx:Context, createSync = (api:Api,inbox:Inbox) => new Sync(api,inbox)) {
  const host = ctx.worka;
  const append = routing(host);
  const root = join(host.dataRoot,'providers','feishu');
  mkdirSync(root,{recursive:true,mode:0o700});
  const entries = new Map<string,{inbox:Inbox; demo:Inbox; running?:Sync; result?:ReturnType<Sync['status']>;
    mockStatus?:MockDiagnostic; mockAbort?:AbortController; mockPending?:Promise<unknown>;
    monitor?:ReturnType<typeof setInterval>; starting?: AbortController; pending?:Promise<unknown>}>();
  let closed = false;
  const allowed = async (id:string) => {
    const note = await host.app.core.getNote(id);
    return !closed && note?.value.name === '飞书 (Feishu / Lark)' && !note.value.archived &&
      !note.value.followingPaused && await host.app.core.desktopRunnable(note.value.desktopId);
  };
  const stop = async (entry:NonNullable<ReturnType<typeof entries.get>>) => {
    clearInterval(entry.monitor);
    entry.monitor = undefined;
    entry.starting?.abort();
    entry.mockAbort?.abort();
    await entry.mockPending?.catch(() => {});
    const current = entry.running;
    entry.running = undefined;
    await current?.stop();
    await entry.pending?.catch(() => {});
    if (current) entry.result = current.status();
  };
  const close = async () => { closed = true; await Promise.all([...entries.values()].map(stop)); };
  const dispose = await host.register('feishu',{
    async invoke(method,input,caller) {
      const id = caller.noteId;
      if (!id || !/^[\w-]+$/.test(id) || !await allowed(id)) throw Error('飞书便笺未启用。');
      const note = (await host.app.core.getNote(id))!;
      let entry = entries.get(id);
      const directory = join(root,id);
      if (!entry) {
        mkdirSync(directory,{recursive:true,mode:0o700});
        entry = {inbox:new Inbox(join(directory,'inbox.json')),demo:new Inbox(join(directory,'demo.json'))};
        if (entry.demo.read().groups.length) syncDemo(entry.demo);
        entries.set(id,entry);
      }
      const current = entry;
      const local = entry.demo.read();
      const demoMode = local.demoActive ?? Boolean(local.groups.length);
      const runMock = async (credentialsOnly:boolean, loadGroups = false) => {
        if (!input.scenario || !mockScenarios.includes(input.scenario)) throw Error('请先选择本机演示场景。');
        if (current.mockPending) return current.mockPending;
        const abort = new AbortController();
        current.mockAbort = abort;
        const flight = probeConnection(input.scenario,credentialsOnly,abort.signal).then(async report => {
          if (!await allowed(id) || abort.signal.aborted) return;
          current.mockStatus = report.status;
          if (loadGroups && report.groups) current.demo.setGroups(report.groups,undefined,true);
          return report.status;
        }).finally(() => {
          current.mockAbort = undefined;
          current.mockPending = undefined;
        });
        current.mockPending = flight;
        return flight;
      };
      switch (method) {
        case 'snapshot': {
          const source = demoMode ? local : entry.inbox.read();
          return {groups:source.groups, selected:source.selected, more:Boolean(source.next), demoMode,
            items:Object.values(source.messages).sort((a,b) => b.time-a.time).slice(0,100),
            status:demoMode ? entry.mockStatus ?? {running:false,websocket:'offline'} :
              entry.running?.status() ?? entry.result ?? {running:false,websocket:'offline'}};
        }
        case 'seedDemo':
          if (entry.running || entry.starting) throw Error('请先暂停飞书同步。');
          if (!entry.demo.read().groups.length) {
            entry.demo.setGroups(groups,undefined,false);
            entry.demo.select(defaultGroups,demoStart);
          }
          syncDemo(entry.demo);
          entry.demo.edit(state => { state.demoActive = true; });
          return;
        case 'exitDemo':
          if (caller.kind !== 'user') throw Error('请在飞书便笺内退出演示。');
          entry.mockAbort?.abort();
          await entry.mockPending?.catch(() => {});
          entry.mockStatus = undefined;
          entry.demo.edit(state => { state.demoActive = false; });
          return;
        case 'diagnose': {
          if (demoMode) return input.scenario ? runMock(true) : {running:false,websocket:'offline'};
          if (entry.running) return entry.running.status();
          try {
            await readCredentials(join(directory,'credentials.json'));
            return {running:false,websocket:'offline',detail:'本机凭据文件格式与权限有效。点击「连接」核对应用鉴权和长连接。'};
          } catch { return {running:false,websocket:'offline',detail:'请在本便笺的本机配置目录准备权限为 0600 的 credentials.json。'}; }
        }
        case 'start': {
          if (caller.kind !== 'user') throw Error('请在飞书便笺内明确点击连接。');
          if (demoMode) {
            if (!input.scenario) throw Error('请先退出离线演示。');
            return runMock(false);
          }
          if (input.scenario) throw Error('请先加载离线演示。');
          if (entry.running || entry.starting) return;
          const starting = new AbortController();
          entry.starting = starting;
          try {
            const credentials = await readCredentials(join(directory,'credentials.json'));
            if (starting.signal.aborted || !await allowed(id)) return;
            starting.signal.throwIfAborted();
            const sync = createSync(new Api(credentials),entry.inbox);
            entry.running = sync;
            entry.monitor = setInterval(() => { void allowed(id).then(yes => { if (!yes) return stop(current); }).catch(() => stop(current)); },500);
            await sync.start();
            if (!sync.status().running && entry.running === sync) await stop(entry);
          } finally { entry.starting = undefined; }
          return;
        }
        case 'pause': return stop(entry);
        case 'groups': {
          if (demoMode) return input.scenario ? runMock(false,true) : syncDemo(entry.demo);
          if (input.scenario) throw Error('请先加载离线演示。');
          if (!entry.running) return;
          if (entry.pending) return entry.pending;
          entry.pending = entry.running.groups(Boolean(input.more)).catch(() => {}).finally(() => { current.pending = undefined; });
          return entry.pending;
        }
        case 'select': {
          const ids = input.ids ?? [];
          if (demoMode) {
            entry.demo.select(ids,demoStart);
            syncDemo(entry.demo);
          } else entry.inbox.select(ids);
          return;
        }
        case 'route':
        case 'draft':
        case 'append': {
          const key = input.id;
          const inbox = key?.startsWith('demo-') ? entry.demo : entry.inbox;
          const row = key && inbox.read().messages[key];
          if (!row) throw Error('消息不存在。');
          if (caller.kind !== 'user' && !(row.demo && caller.controlNoteId === id)) throw Error('请在飞书便笺内确认。');
          if (method === 'append') {
            return append(note.value.desktopId,id,row,caller,
              todo => { inbox.edit(state => { state.messages[row.id]!.todo = todo; }); });
          }
          inbox.edit(state => {
            if (method === 'route' && input.route) state.messages[row.id]!.route = input.route;
            if (method === 'draft') state.messages[row.id]!.draft = input.text;
          });
          return;
        }
        default: throw Error('飞书操作不存在。');
      }
    },
    beginClose:close,
    close,
  });
  ctx.effect(() => dispose,'Feishu read-only provider');
}
