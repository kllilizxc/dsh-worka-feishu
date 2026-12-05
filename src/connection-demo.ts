import {createServer, type IncomingMessage} from 'node:http';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {WebSocketServer} from 'ws';
import {Api, ApiError, type Credentials, type Group} from './api';
import {Inbox} from './inbox';
import {Sync} from './sync';
import {frame} from './mock-frame';
import {groups} from './demo';

export const mockScenarios = ['healthy','permission','invalid-secret','no-long-connection'] as const;
export type MockScenario = typeof mockScenarios[number];
const credential: Credentials = {platform:'feishu',appId:'cli_0123456789abcdef',appSecret:'local-demo-secret',userOpenId:'ou_demo_owner'};
const scopes = ['im:chat:readonly','im:message:readonly','im:message.group_at_msg:readonly'];
type Diagnostic = ReturnType<Sync['status']>;
export type MockDiagnostic = Partial<Diagnostic> & Pick<Diagnostic,'running'|'websocket'> & {
  mockScenario:MockScenario; checks?: {groups:boolean; history:boolean; messages:boolean}; detail:string;
};

async function jsonBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

export async function probeConnection(scenario:MockScenario, credentialsOnly:boolean, cancellation:AbortSignal) {
  const signal = AbortSignal.any([cancellation,AbortSignal.timeout(5000)]);
  const denied = scenario === 'permission';
  const sockets = new WebSocketServer({noServer:true});
  let origin = '';
  let discoveryRejected = false;
  const server = createServer(async (request,response) => {
    const send = (body:object,status=200) => response.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(body));
    const success = (data:object) => send({code:0,data});
    try {
      const path = new URL(request.url ?? '/',origin).pathname;
      if (path === '/callback/ws/endpoint' || path === '/open-apis/auth/v3/tenant_access_token/internal') {
        const body = await jsonBody(request);
        if ((body.AppID ?? body.app_id) !== credential.appId || (body.AppSecret ?? body.app_secret) !== credential.appSecret) {
          return send({code:10015},400);
        }
        if (path === '/callback/ws/endpoint' && scenario === 'no-long-connection') {
          discoveryRejected = true;
          return send({code:503},503);
        }
        if (path === '/callback/ws/endpoint') return success({URL:origin.replace('http:','ws:') + '/ws?device_id=demo&service_id=1',
          ClientConfig:{PingInterval:60,ReconnectCount:1,ReconnectInterval:1,ReconnectNonce:0}});
        return send({code:0,tenant_access_token:'loopback-token',expire:7200});
      }
      if (request.headers.authorization !== 'Bearer loopback-token') return send({code:401},401);
      if (path === '/open-apis/bot/v3/info') return send({code:0,bot:{open_id:'ou_demo_bot'}});
      if (path === '/open-apis/im/v1/chats' || path === '/open-apis/im/v1/messages') {
        const groupList = path.endsWith('/chats');
        if (denied) return send({code:99991672,error:{permission_violations:[{subject:scopes[groupList ? 0 : 1]}]}},400);
        return success({items:groupList ? groups.map(({id,name})=>({chat_id:id,name})) : [],has_more:false});
      }
      send({code:404},404);
    } catch { send({code:400},400); }
  });
  server.on('upgrade',(request,socket,head) => {
    if (new URL(request.url ?? '/',origin).pathname !== '/ws') { socket.destroy(); return; }
    sockets.handleUpgrade(request,socket,head,() => {});
  });
  const status:MockDiagnostic = {running:false,websocket:'offline',mockScenario:scenario,detail:'本机 Mock · 使用合成凭据。'};
  let sync:Sync|undefined;
  let loadedGroups:Group[]|undefined;
  const protect = (error:unknown) => ({code:error instanceof ApiError ? error.code : undefined,
    scopes:error instanceof ApiError ? error.scopes : [],detail:error instanceof ApiError ? error.message : '本机演示检查未完成，请重试。'});
  const wait = async (read:() => boolean) => { while (!read()) await delay(15,undefined,{signal}); };
  const abort = () => { void sync?.stop(); };
  try {
    signal.throwIfAborted();
    const listening = once(server,'listening');
    server.listen(0,'127.0.0.1');
    await listening;
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('无法启动本机演示端口');
    origin = 'http://127.0.0.1:' + address.port;
    const app = scenario === 'invalid-secret' ? {...credential,appSecret:'invalid-local-secret'} : credential;
    const api = new Api(app,origin);
    await api.authenticate(signal);
    status.authenticated = true;
    if (credentialsOnly) return {status};

    const inbox = new Inbox();
    inbox.setGroups(groups,undefined,false);
    const at = Date.now();
    inbox.select([groups[0]!.id],at - 1000);
    sync = new Sync(api,inbox);
    signal.addEventListener('abort',abort,{once:true});
    signal.throwIfAborted();
    await sync.start();
    await wait(()=>discoveryRejected || sync!.status().websocket === 'connected' && sockets.clients.size > 0);
    if (discoveryRejected) return {status:{...status,websocket:'unconfigured',
      failure:{scopes:[],detail:'长连接未配置。请在开发者后台打开「事件与回调 → 事件配置」，选择「使用长连接接收事件」，保存并发布版本。'}}};

    const emit = (kind:'p2p'|'group', chat_id:string) => {
      const event = {schema:'2.0',header:{event_type:'im.message.receive_v1'},event:{
        sender:{sender_id:{open_id:'ou_demo_owner'},sender_type:'user'},
        message:{message_id:'diagnostic-' + kind,chat_id,chat_type:kind,create_time:String(at),content:'{"text":"本机演示消息"}'},
      }};
      for (const peer of sockets.clients) peer.send(frame(event));
    };
    emit('p2p','mock-diagnostic-private');
    if (!denied) emit('group',groups[0]!.id);
    await wait(()=>sync!.status().messageSeen && (denied || sync!.status().groupSeen));
    try {
      await sync.groups(false);
      loadedGroups = inbox.read().groups;
    } catch (error) { if (!(error instanceof ApiError && error.code === 99991672)) throw error; }
    await sync.reconcile();
    const result = sync.status();
    Object.assign(status,result,{running:false,checks:{groups:result.groupRead,history:result.historyRead,messages:result.groupSeen}});
    if (denied) status.failure = {code:99991672,scopes,detail:'群列表、群历史与群消息权限未开通。请在开发者后台开通对应权限并发布新版本。'};
    return {status,groups:loadedGroups};
  } catch (error) {
    cancellation.throwIfAborted();
    return {status:{...status,authenticated:status.authenticated ?? false,failure:protect(error)}};
  } finally {
    signal.removeEventListener('abort',abort);
    await sync?.stop();
    for (const peer of sockets.clients) peer.terminate();
    sockets.close();
    if (server.listening) await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
}
