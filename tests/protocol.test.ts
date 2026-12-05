import {createHash} from 'node:crypto';
import {afterEach, beforeEach, expect, spyOn, test} from 'bun:test';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Api,type RawMessage} from '../src/api';
import {Inbox} from '../src/inbox';
import {Sync} from '../src/sync';
import {frame} from '../src/mock-frame';
import {install} from '../src/index';
import {routing} from '../src/routing';
import {messages as demo} from '../src/demo';

const credentials = {platform:'feishu' as const,appId:'cli_0123456789abcdef',appSecret:'synthetic',userOpenId:'ou_owner'};
const ok = (data:unknown) => Response.json({code:0,data});
const raw = (message_id:string,chat_id:string,time:number,patch:Partial<RawMessage> = {}):RawMessage => ({
  message_id,chat_id,chat_type:'group',create_time:String(time),msg_type:'text',body:{content:JSON.stringify({text:message_id})},
  sender:{id:'ou_peer',id_type:'open_id',sender_type:'user'},...patch,
});
type Socket = Bun.ServerWebSocket<undefined>;
class Mock {
  sockets = new Set<Socket>();
  acknowledgments = 0;
  handshakes = 0;
  requests: URL[] = [];
  history: RawMessage[] = [];
  thread: RawMessage[] = [];
  mode: 'normal'|'permission'|'throttle' = 'normal';
  rejectUpgrade = false;
  groupCalls = 0;
  server = Bun.serve<undefined>({
    hostname:'127.0.0.1',port:0,
    fetch:async (req,server) => {
      const url = new URL(req.url);
      this.requests.push(url);
      if (url.pathname === '/ws') {
        if (this.rejectUpgrade) return new Response(null,{status:503});
        if (server.upgrade(req)) return;
      }
      if (url.pathname === '/callback/ws/endpoint') {
        this.handshakes++;
        if ((await req.json()).AppSecret !== credentials.appSecret) return Response.json({code:10015,data:{}});
        return ok({URL:'ws://' + url.host + '/ws?device_id=synthetic&service_id=1',
          ClientConfig:{PingInterval:60,ReconnectCount:3,ReconnectInterval:1,ReconnectNonce:0}});
      }
      if (url.pathname === '/open-apis/auth/v3/tenant_access_token/internal') {
        const {app_id,app_secret} = await req.json();
        return app_secret === credentials.appSecret && app_id === credentials.appId ?
          Response.json({code:0,tenant_access_token:'mock-token',expire:7200}) : Response.json({code:10015},{status:400});
      }
      if (req.headers.get('authorization') !== 'Bearer mock-token') return Response.json({code:401},{status:401});
      if (url.pathname === '/open-apis/bot/v3/info') return Response.json({code:0,bot:{open_id:'ou_bot'}});
      if (url.pathname === '/open-apis/im/v1/chats') {
        this.groupCalls++;
        if (this.mode === 'permission') return Response.json({code:99991672,error:{
          permission_violations:[{subject:'im:chat:readonly'}],
        }},{status:400});
        if (this.mode === 'throttle' && this.groupCalls <= 2) return Response.json({code:this.groupCalls === 1 ? 429 : 99991400},{
          status:this.groupCalls === 1 ? 429 : 400,headers:{'x-ogw-ratelimit-reset':'1'},
        });
        return url.searchParams.has('page_token') ? ok({items:[{chat_id:'oc_b',name:'B'}]}) :
          ok({items:[{chat_id:'oc_a',name:'A'}],has_more:true,page_token:'next'});
      }
      if (url.pathname === '/open-apis/im/v1/messages') {
        const id = url.searchParams.get('container_id');
        const items = url.searchParams.get('container_id_type') === 'thread' ?
          this.thread.filter(row => row.thread_id === id) : this.history.filter(row => row.chat_id === id);
        const offset = Number(url.searchParams.get('page_token') ?? 0);
        return ok({items:items.slice(offset,offset+1),has_more:offset+1 < items.length,page_token:String(offset+1)});
      }
      return new Response(null,{status:404});
    },
    websocket:{
      open:socket => { this.sockets.add(socket); },
      close:socket => { this.sockets.delete(socket); },
      message:(_socket,data) => { if (Buffer.from(data).includes(Buffer.from('biz_rt'))) this.acknowledgments++; },
    },
  });
  send(event:object) { for (const ws of this.sockets) ws.send(frame(event)); }
  message(message:RawMessage, sender = message.sender?.id ?? 'ou_peer') {
    this.send({schema:'2.0',header:{event_type:'im.message.receive_v1'},event:{
      message,sender:{sender_id:{open_id:sender},sender_type:'user'},
    }});
  }
  disconnect() { for (const ws of this.sockets) ws.terminate(); }
}
let mock:Mock, dir:string, inbox:Inbox, sync:Sync | undefined;
const waitFor = async (read:()=>unknown) => {
  for (let i=0;i<200;i++) { if (read()) return; await delay(10); }
  throw Error('Timed out waiting for mock protocol activity');
};
const api = () => new Api(credentials,mock.server.url.origin);
beforeEach(() => {
  mock = new Mock();
  dir = mkdtempSync(join(tmpdir(),'lark-e2e-'));
  inbox = new Inbox(join(dir,'inbox.json'));
  sync = undefined;
});
afterEach(async () => {
  await sync?.stop();
  await mock.server.stop(true);
  rmSync(dir,{recursive:true,force:true});
});
const prepare = (time:number) => {
  inbox.setGroups([{id:'oc_a',name:'A'},{id:'oc_b',name:'B'}],undefined,false);
  inbox.select(['oc_a'],time);
};
const start = async (clock=Date.now) => {
  sync = new Sync(api(),inbox,60_000,clock);
  await sync.start();
  await waitFor(() => sync!.status().websocket === 'connected');
  return sync;
};
test('99991672 preserves missing application scopes',async () => {
  mock.mode = 'permission';
  await expect(api().groups(new AbortController().signal)).rejects.toMatchObject({code:99991672,scopes:['im:chat:readonly']});
  expect(mock.groupCalls).toBe(1);
});
test('invalid App Secret stops before WebSocket discovery',async () => {
  sync = new Sync(new Api({...credentials,appSecret:'wrong'},mock.server.url.origin),inbox);
  await sync.start();
  expect(sync.status()).toMatchObject({running:false,authenticated:false,failure:{code:10015}});
  expect(mock.handshakes).toBe(0);
});
test('official SDK acknowledges V1 chat creation and V2 push and classifies own group posts',async () => {
  const at = Date.now();
  prepare(at-1000);
  await start();
  mock.send({type:'event_callback',event:{type:'p2p_chat_create',chat_id:'oc_dm',user:{open_id:'ou_owner'}}});
  await waitFor(() => inbox.read().direct.includes('oc_dm'));
  mock.message(raw('om_dm','oc_dm',Date.now(),{chat_type:'p2p'}),'ou_owner');
  mock.message(raw('om_at','oc_a',Date.now(),{mentions:[{id:{open_id:'ou_owner'}}]}));
  mock.message(raw('om_self','oc_a',Date.now(),{mentions:[{id:{open_id:'ou_bot'}}]}),'ou_owner');
  mock.message(raw('om_self_plain','oc_a',Date.now()),'ou_owner');
  await waitFor(() => mock.acknowledgments >= 5);
  expect(Object.values(inbox.read().messages).map(row => row.route)).toEqual(['dispatch','dispatch','context','skip']);
  expect(inbox.read().messages.om_self_plain?.todo).toBeUndefined();
});
test('reconnection pages REST history and thread replies, dedupes pushed IDs and persists cursor',async () => {
  let now = Date.now();
  prepare(now-1000);
  await start(() => now);
  const pushed = raw('om_repeated','oc_a',now-200,{thread_id:'omt_topic'});
  mock.message(pushed);
  await waitFor(() => Boolean(inbox.read().messages.om_repeated));
  await sync!.reconcile();
  mock.history = [pushed,raw('om_missed','oc_a',now+100,{thread_id:'omt_topic'})];
  mock.thread = [raw('om_reply','oc_a',now+200,{thread_id:'omt_topic'})];
  now += 1000;
  mock.disconnect();
  await waitFor(() => Boolean(inbox.read().messages.om_reply));
  expect(mock.handshakes).toBe(2);
  const persisted = new Inbox(join(dir,'inbox.json')).read();
  expect(Object.keys(persisted.messages).sort()).toEqual(['om_missed','om_repeated','om_reply']);
  expect(persisted.cursors['chat:oc_a']?.from).toBe(now);
  expect(mock.requests.some(url => url.searchParams.get('page_token') === '1')).toBe(true);
});
test('list pagination and group scope changes preserve old cursor, establish fresh floor',async () => {
  let now = Date.now();
  await start(() => now);
  await sync!.groups(false);
  await sync!.groups(true);
  expect(inbox.read().groups.map(g=>g.id)).toEqual(['oc_a','oc_b']);
  inbox.select(['oc_a'],now-1000);
  await sync!.reconcile();
  const baseline = inbox.read().cursors['chat:oc_a']?.from;
  inbox.select(['oc_b'],now);
  mock.history = [raw('om_old','oc_b',now-1),raw('om_new','oc_b',now+1)];
  now += 200;
  await sync!.reconcile();
  expect(Object.keys(inbox.read().messages)).toEqual(['om_new']);
  inbox.select(['oc_a'],now);
  expect(inbox.read().cursors['chat:oc_a']?.from).toBe(baseline);
});
test('HTTP 429 and HTTP 400 / 99991400 back off by relative seconds',async () => {
  mock.mode = 'throttle';
  const started = performance.now();
  const result = await api().groups(new AbortController().signal);
  expect(result.items).toHaveLength(1);
  expect(mock.groupCalls).toBe(3);
  expect(performance.now()-started).toBeGreaterThanOrEqual(1950);
});
const appendContract = {capability:{inputSchema:{properties:{messageId:{type:'string'}}}}};
const todoLink = {id:'link',name:'飞书 → 待办',nodeIds:['src','todo'],nodes:[{noteId:'src',name:'飞书'},{noteId:'todo',name:'待办'}]};
const todoConnections = {list:async () => [todoLink]};

test('two comment replies append to one legacy Todo without local receipts or duplicate text',async () => {
  const [original,first,second] = demo.filter(row => row.caseKey === 'demo-doc-comment');
  const sourceKey = createHash('sha256').update(JSON.stringify(['src',true,'demo-doc-comment'])).digest('hex');
  const originalPacket = '[飞书 ' + original!.id + '] ' + new Date(original!.time).toISOString() + '\n' + original!.text;
  const item = {itemId:'todo-original',title:'Original requirement',description:originalPacket};
  const bySource = new Map([[sourceKey,item]]);
  const seen = new Set<string>();
  const requests = new Map<string,unknown>();
  const route = routing({app:{
    skillConnections:todoConnections,
    dispatch:async (method,input) => {
      expect(input.noteId).toBe('todo');
      if (method === 'note.interface') return appendContract;
      if (method === 'note.query') {
        expect(input.input).toEqual({itemId:'todo-original'});
        return {data:{item}};
      }
      expect(input.action).toBe('upsertExternalItem');
      expect(input.requestId).toMatch(/^feishu-append-message-/);
      const payload = input.input as {description:string;messageId:string;source:{itemId:string;taskKey:string;kind:string}};
      expect(payload.source).toMatchObject({kind:'feishu-demo',itemId:sourceKey,taskKey:sourceKey});
      expect(bySource.get(payload.source.itemId)).toBe(item);
      const prior = requests.get(payload.messageId);
      if (prior) expect(input.requestId).toBe(prior);
      requests.set(payload.messageId,input.requestId);
      const legacyMarker = '[飞书 ' + payload.messageId + '] ';
      if (!seen.has(payload.messageId) && !item.description.includes(legacyMarker)) item.description += '\n\n' + payload.description;
      seen.add(payload.messageId);
      return {data:{itemId:item.itemId}};
    },
  }});
  const append = (row: (typeof demo)[number]) => route('desk','src',row,{kind:'user'},() => {});
  const expected = {itemId:item.itemId,noteId:'todo'};
  expect(await append(first!)).toEqual(expected);
  expect(await append(second!)).toEqual(expected);
  expect(await append(first!)).toEqual(expected);
  expect(await append(original!)).toEqual(expected);
  expect(bySource.size).toBe(1);
  expect(item.title).toBe('Original requirement');
  const paragraphs = item.description.split('\n\n');
  expect(paragraphs[0]).toBe(originalPacket);
  expect(paragraphs).toHaveLength(3);
  expect(paragraphs[1]).toContain(first!.text);
  expect(paragraphs[2]).toContain(second!.text);
});

test('a Todo receipt cannot mark the message saved without matching detail readback',async () => {
  let saved = false;
  const route = routing({app:{
    skillConnections:todoConnections,
    dispatch:async (method) => {
      if (method === 'note.interface') return appendContract;
      if (method === 'action.invoke') return {itemId:'todo-1'};
      return {data:{item:{description:'Original requirement'}}};
    },
  }});
  await expect(route('desk','src',demo[0]!,{kind:'user'},() => { saved = true; }))
    .rejects.toThrow('待办详情尚未读到这条消息');
  expect(saved).toBe(false);
});

test('a legacy Todo interface without message IDs receives no destructive upsert',async () => {
  const dispatch = spyOn({call:async (_method:string) => ({capability:{inputSchema:{properties:{}}}})},'call');
  const route = routing({app:{skillConnections:todoConnections,dispatch}});
  await expect(route('desk','src',demo[0]!,{kind:'user'},() => {}))
    .rejects.toThrow('当前待办版本不支持按消息追加');
  expect(dispatch.mock.calls.map(call => call[0])).toEqual(['note.interface']);
});
for (const stop of ['pause','note pause','archive','uninstall'] as const) {
  for (const phase of ['connected','pending reconnect'] as const) {
    test(stop + ' stops polling and releases transport in phase: ' + phase,async () => {
      const note = {value:{name:'飞书 (Feishu / Lark)',desktopId:'desk',archived:false,followingPaused:false}};
      const core = {getNote:async () => note,desktopRunnable:async () => true};
      const monitor = spyOn(core,'getNote');
      let provider: Parameters<Parameters<typeof install>[0]['worka']['register']>[1] | undefined;
      await install({worka:{
        dataRoot:dir,app:{core,skillConnections:{list:async () => []},dispatch:async () => null},
        register:async (_name,value) => { provider = value; return () => {}; },
      },effect:() => {}},(_api,inbox) => {
        sync = new Sync(api(),inbox,35);
        return sync;
      });
      const driver = provider!;
      const path = join(dir,'providers','feishu','test');
      mkdirSync(path,{recursive:true});
      writeFileSync(join(path,'credentials.json'),JSON.stringify(credentials),{mode:0o600});
      const caller = {kind:'user',noteId:'test'};
      try {
        await driver.invoke('start',{},caller);
        const live = sync!;
        const poll = spyOn(live,'reconcile');
        await waitFor(() => live.status().websocket === 'connected');
        expect(mock.sockets.size).toBe(1);
        await driver.invoke('groups',{},caller);
        await driver.invoke('select',{ids:['oc_a']},caller);
        await waitFor(() => mock.requests.some(url => url.pathname.endsWith('/messages')));

        let retryAt = 0;
        if (phase === 'pending reconnect') {
          mock.rejectUpgrade = true;
          mock.disconnect();
          // The first reconnect fails its real WebSocket upgrade. Wait for the
          // SDK to schedule a subsequent attempt before exercising the stop.
          const client = live['ws']!;
          await waitFor(() => {
            retryAt = client.getReconnectInfo().nextConnectTime ?? 0;
            return mock.handshakes === 2 && retryAt > Date.now();
          });
          expect(live.status().websocket).toBe('reconnecting');
        }

        if (stop === 'archive') note.value.archived = true;
        else if (stop === 'note pause') note.value.followingPaused = true;
        else if (stop === 'pause') await driver.invoke('pause',{},caller);
        else await driver.beginClose();
        await waitFor(() => !live.status().running && mock.sockets.size === 0);
        const pollCalls = poll.mock.calls.length;
        const monitorCalls = monitor.mock.calls.length;
        const requests = mock.requests.length;
        // Exceed both the scheduled SDK attempt and a full lifecycle monitor tick.
        await delay(Math.max(550,retryAt - Date.now() + 100));
        expect(poll.mock.calls.length).toBe(pollCalls);
        expect(monitor.mock.calls.length).toBe(monitorCalls);
        expect(mock.requests.length).toBe(requests);
        expect(mock.handshakes).toBe(phase === 'connected' ? 1 : 2);
        expect(mock.sockets.size).toBe(0);
      } finally { await driver.close(); }
    });
  }
}

test('offline demo diagnoses missing scopes and refuses real connections even with a credentials file', async () => {
  const note = {value:{name:'飞书 (Feishu / Lark)',desktopId:'desk'}};
  let provider: Parameters<Parameters<typeof install>[0]['worka']['register']>[1] | undefined;
  const dispatch = spyOn({call:async () => null},'call');
  await install({worka:{
    dataRoot:dir,app:{core:{getNote:async () => note,desktopRunnable:async () => true},
      skillConnections:{list:async () => []},dispatch},
    register:async (_name,value) => { provider = value; return () => {}; },
  },effect:() => {}},() => { throw Error('Offline demo must not create a real connection'); });
  const driver = provider!;
  const caller = {kind:'user',noteId:'test'};
  try {
    const providerDir = join(dir,'providers','feishu','test');
    mkdirSync(providerDir,{recursive:true});
    const persisted = new Inbox(join(providerDir,'demo.json'));
    persisted.setGroups([{id:'demo-project',name:'设计协作群'},{id:'demo-ops',name:'发布值班群'}],undefined,false);
    persisted.select(['demo-project','demo-ops'],Date.now());
    const baseline = persisted.read().cursors['chat:demo-project']!.floor;
    await driver.invoke('seedDemo',{},caller);
    expect(new Inbox(join(providerDir,'demo.json')).read().cursors['chat:demo-project']!.floor).toBe(baseline);
    const path = join(providerDir,'credentials.json');
    writeFileSync(path,JSON.stringify(credentials),{mode:0o600});
    expect(await driver.invoke('diagnose',{scenario:'healthy'},caller)).toMatchObject({
      running:false, websocket:'offline', authenticated:true, mockScenario:'healthy',
    });
    await expect(driver.invoke('start',{},caller)).rejects.toThrow('请先退出离线演示。');
    const demoFile = join(providerDir,'demo.json');
    const beforeMock = structuredClone(new Inbox(demoFile).read());
    expect(await driver.invoke('start',{scenario:'healthy'},caller)).toMatchObject({
      running:false, websocket:'connected', authenticated:true, messageSeen:true,
      checks:{groups:true,history:true,messages:true},
    });
    expect(await driver.invoke('start',{scenario:'permission'},caller)).toMatchObject({
      running:false, websocket:'connected', authenticated:true, messageSeen:true,
      checks:{groups:false,history:false,messages:false},
      failure:{code:99991672,scopes:['im:chat:readonly','im:message:readonly','im:message.group_at_msg:readonly']},
    });
    expect(await driver.invoke('diagnose',{scenario:'invalid-secret'},caller)).toMatchObject({
      authenticated:false, websocket:'offline', failure:{code:10015},
    });
    expect(await driver.invoke('start',{scenario:'no-long-connection'},caller)).toMatchObject({
      authenticated:true, websocket:'unconfigured', failure:{detail:expect.stringContaining('长连接未配置')},
    });
    expect(await driver.invoke('groups',{scenario:'healthy',more:false},caller)).toMatchObject({
      checks:{groups:true,history:true,messages:true},
    });
    expect(new Inbox(demoFile).read()).toEqual(beforeMock);
    await driver.invoke('groups',{more:false},caller);
    const snapshot = await driver.invoke('snapshot',{},caller);
    expect(snapshot).toMatchObject({demoMode:true,selected:['demo-project','demo-ops'],
      groups:expect.arrayContaining([expect.objectContaining({id:'demo-mobile',name:'移动端项目群'})]),
      items:expect.arrayContaining([expect.objectContaining({id:'demo-doc-comment'}),
        expect.objectContaining({id:'demo-bitable-comment'}),
        expect.objectContaining({id:'demo-bitable-release-review-manual',caseKey:'demo-bitable-release-review',route:'dispatch'}),
        expect.objectContaining({id:'demo-bitable-release-review-manual-four',caseKey:'demo-bitable-release-review',route:'dispatch'}),
        expect.objectContaining({id:'demo-bitable-release-review-manual-five',caseKey:'demo-bitable-release-review',route:'dispatch'}),
        expect.objectContaining({id:'demo-bitable-release-review-manual-six',caseKey:'demo-bitable-release-review',route:'dispatch'}),
        expect.objectContaining({id:'demo-own-project-post',kind:'group',sender:'我',route:'skip'})])});
    const demoMessages = new Inbox(join(providerDir,'demo.json')).read().messages;
    expect(demoMessages['demo-bitable-release-review-manual']?.todo).toBeUndefined();
    expect(demoMessages['demo-bitable-release-review-manual-four']?.todo).toBeUndefined();
    expect(demoMessages['demo-bitable-release-review-manual-five']?.todo).toBeUndefined();
    expect(demoMessages['demo-bitable-release-review-manual-six']?.todo).toBeUndefined();
    await expect(driver.invoke('append',{id:'demo-own-project-post'},caller)).rejects.toThrow('请先将消息设为待办或上下文');
    expect(dispatch).not.toHaveBeenCalled();
    await driver.invoke('select',{ids:['demo-project','demo-mobile']},caller);
    await driver.invoke('groups',{more:false},caller);
    expect(await driver.invoke('snapshot',{},caller)).toMatchObject({selected:['demo-project','demo-mobile']});
    expect(new Inbox(join(dir,'providers','feishu','test','demo.json')).read().selected).toEqual(['demo-project','demo-mobile']);
    await driver.invoke('exitDemo',{},caller);
    expect(await driver.invoke('snapshot',{},caller)).toMatchObject({demoMode:false,selected:[],items:[]});
    expect(mock.requests).toHaveLength(0);
    expect(mock.handshakes).toBe(0);
  } finally { await driver.close(); }
});
