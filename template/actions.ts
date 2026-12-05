import {z} from '@realiz3r/worka-runtime';
import {diagnostic, empty, mockScenario, note, receipt, route, snapshot} from './model';
export {note} from './model';

export const inbox = note.query({
  description:'查看本机飞书收件、群聊范围与连接状态。', output:snapshot,
}, async ctx => await ctx.db.get('snapshots','inbox') ?? empty);

export const cache = note.mutation({description:'更新本机收件视图。',input:snapshot,visibility:'private'},
  async (ctx,input) => { await ctx.db.put('snapshots','inbox',input); });

const control = z.discriminatedUnion('method',[
  z.object({method:z.enum(['snapshot','seedDemo','exitDemo','pause'])}),
  z.object({method:z.enum(['start','diagnose']),scenario:mockScenario.optional()}),
  z.object({method:z.literal('groups'),more:z.boolean(),scenario:mockScenario.optional()}),
  z.object({method:z.literal('select'),ids:z.array(z.string())}),
  z.object({method:z.literal('route'),id:z.string(),route}),
  z.object({method:z.literal('draft'),id:z.string(),text:z.string().trim().max(4000)}),
  z.object({method:z.literal('append'),id:z.string()}),
]);
export const operate = note.action({
  description:'管理飞书连接、群范围、三类分流和本地待办草稿。', input:control,
  output:z.object({status:diagnostic, todo:receipt.optional()}), idempotent:true,
}, async (ctx, {method,...input}) => {
  const provider = (operation:string, payload:object = {}) => ctx.host.extensions.request('feishu',operation,payload);
  let result;
  if (method !== 'snapshot') {
    try { result = await provider(method,input); }
    catch (error) {
      if (method !== 'start' || 'scenario' in input && input.scenario) throw error;
      result = await provider('diagnose');
    }
  }
  const state = snapshot.parse(await provider('snapshot'));
  if (method === 'diagnose' || (method === 'start' && result)) state.status = diagnostic.parse(result);
  await ctx.runMutation(cache,state);
  return {status:state.status,...(method === 'append' && {todo:receipt.parse(result)})};
});
