import {createHash} from 'node:crypto';
import type {Message} from './inbox';

type Caller = {kind:string; noteId?:string; controlNoteId?:string};
type Connection = {id:string; name:string; archived?:boolean; nodeIds:string[]; nodes:{noteId:string; name:string}[]};
export type RoutingHost = {app:{
  skillConnections:{list(desktopId:string):Promise<Connection[]>};
  dispatch(method:string, input:Record<string,unknown>, caller:Caller):Promise<any>;
}};
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

export function routing(host: RoutingHost) {
  let queue = Promise.resolve();
  return (desktopId:string, noteId:string, row:Message, caller:Caller,
    save:(todo:NonNullable<Message['todo']>)=>void) => {
    const run = queue.then(async () => {
      if (row.route === 'skip') throw Error('请先将消息设为待办或上下文。');
      const matches = (await host.app.skillConnections.list(desktopId)).filter(link =>
        !link.archived && link.name === '飞书 → 待办' && link.nodeIds.includes(noteId));
      const link = matches[0];
      const target = link?.nodes.filter(node => node.noteId !== noteId && node.name === '待办')[0]?.noteId;
      if (matches.length !== 1 || !target || link!.nodeIds.length !== 2) throw Error('请建立唯一的「飞书 → 待办」连线。');
      const request = (method:string, input:Record<string,unknown>) => host.app.dispatch(method,input,caller);
      const key = hash(JSON.stringify([noteId, row.demo === true, row.caseKey]));
      const contract = await request('note.interface',{noteId:target,kind:'action',name:'upsertExternalItem'});
      const capability = (contract?.data ?? contract)?.capability;
      if (capability?.inputSchema?.properties?.messageId?.type !== 'string') {
        throw Error('当前待办版本不支持按消息追加，请先更新待办便笺。');
      }
      const packet = '[飞书 ' + row.id + '] ' + new Date(row.time).toISOString() + '\n' + row.text;
      const requestId = 'feishu-append-message-' + hash(JSON.stringify([noteId,target,row.id]));
      const receipt = await request('action.invoke',{noteId:target,action:'upsertExternalItem',requestId,
        input:{title:(row.demo ? '【演示】' : '') + row.text.slice(0,80),description:packet,messageId:row.id,
          source:{kind:row.demo ? 'feishu-demo' : 'feishu',itemId:key,taskKey:key,label:'飞书'}}});
      const itemId = (receipt?.data ?? receipt)?.itemId;
      if (typeof itemId !== 'string') throw Error('待办未确认目标事项。');
      const requirement = await request('note.query',{noteId:target,name:'requirement',input:{itemId}});
      if (!(requirement?.data ?? requirement)?.item?.description?.includes(packet)) {
        throw Error('待办详情尚未读到这条消息。');
      }
      const todo = {noteId:target,itemId};
      save(todo);
      return todo;
    });
    queue = run.then(() => {}, () => {});
    return run;
  };
}
