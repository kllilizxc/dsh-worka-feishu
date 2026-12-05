import {ingest, type Inbox, type Message} from './inbox';

export const groups = [
  {id:'demo-project',name:'设计协作群'},
  {id:'demo-ops',name:'发布值班群'},
  {id:'demo-mobile',name:'移动端项目群'},
];
export const defaultGroups = groups.slice(0, 2).map(group => group.id);
export const demoStart = Date.parse('2026-11-29T03:30:00Z');
const time = demoStart;
export const messages: Message[] = [
  {id:'demo-direct',chat:'demo-dm',kind:'direct',route:'dispatch',caseKey:'demo-direct',sender:'林禾',time,
    text:'请整理周五评审用的上线清单，标明负责人和验证步骤。',demo:true},
  {id:'demo-mention',chat:'demo-project',kind:'mention',route:'dispatch',caseKey:'demo-review',sender:'周舟',time:time + 60_000,
    text:'@我 请准备搜索体验评审材料，补上移动端截图。',demo:true},
  {id:'demo-followup',chat:'demo-project',kind:'group',route:'context',caseKey:'demo-review',sender:'周舟',time:time + 120_000,
    text:'同话题补充：截图请加上无搜索结果和加载中的状态。',demo:true},
  {id:'demo-direct-recheck',chat:'demo-dm',kind:'direct',route:'dispatch',caseKey:'demo-direct',sender:'林禾',time:time - 30_000,
    text:'补充：上线清单请加上发布后监控的负责人和检查时间。',demo:true},
  {id:'demo-direct-followup',chat:'demo-dm',kind:'direct',route:'dispatch',caseKey:'demo-direct',sender:'林禾',time:time - 60_000,
    text:'补充：请把回滚负责人和回滚触发条件也列进上线清单。',demo:true},
  {id:'demo-doc-comment',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-doc-comment',sender:'林禾',time:time + 90_000,
    text:'《上线检查清单》评论 @我：请补充移动端回滚步骤。',demo:true},
  {id:'demo-doc-comment-checkpoint',chat:'demo-drive',kind:'comment',route:'context',caseKey:'demo-doc-comment',sender:'周舟',time:time + 105_000,
    text:'《上线检查清单》评论补充一：回滚后用旧版验证首页和搜索页是否恢复。',demo:true},
  {id:'demo-doc-comment-owner',chat:'demo-drive',kind:'comment',route:'context',caseKey:'demo-doc-comment',sender:'林禾',time:time + 135_000,
    text:'《上线检查清单》评论补充二：由发布值班同事记录回滚时间，并复核告警。',demo:true},
  {id:'demo-bitable-comment',chat:'demo-drive',kind:'comment',route:'context',caseKey:'demo-bitable-comment',sender:'周舟',time:time + 150_000,
    text:'「发布跟踪表」记录评论：移动端验证已补齐，可以复核。',demo:true},
  {id:'demo-bitable-release-review',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'周舟',time:time + 210_000,
    text:'「发布跟踪表」复验：请确认移动端发布前的验证清单。',demo:true},
  {id:'demo-bitable-release-review-checks',chat:'demo-drive',kind:'comment',route:'context',caseKey:'demo-bitable-release-review',sender:'林禾',time:time + 225_000,
    text:'补充一：请跑一遍旧版升级到新版的流程，并记录首页与搜索页的结果。',demo:true},
  {id:'demo-bitable-release-review-owner',chat:'demo-drive',kind:'comment',route:'context',caseKey:'demo-bitable-release-review',sender:'周舟',time:time + 240_000,
    text:'补充二：发布值班同事负责复核结果，发现阻断项就在跟踪表标记并暂停发布。',demo:true},
  {id:'demo-bitable-release-review-manual',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'林禾',time:time + 300_000,
    text:'【待追加验收】「发布跟踪表」补充三：请在发布前补记弱网下的登录重试结果，并由值班同事签收。',demo:true},
  {id:'demo-bitable-release-review-manual-four',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'周舟',time:time + 330_000,
    text:'【待追加复验】「发布跟踪表」补充四：请在发布前验证从后台返回应用后能否继续提交，并在跟踪表记录结果。',demo:true},
  {id:'demo-bitable-release-review-manual-five',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'林禾',time:time + 360_000,
    text:'【待追加验收】「发布跟踪表」补充五：请在发布跟踪表记录回滚演练结果，并请值班同事签收。',demo:true},
  {id:'demo-bitable-release-review-manual-six',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'周舟',time:time + 390_000,
    text:'【待追加复验】「发布跟踪表」补充六：请补记发布后首轮告警复核结果，并注明复核人和时间。',demo:true},
  {id:'demo-bitable-release-review-manual-seven',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'林禾',time:time + 420_000,
    text:'【待追加复验】『发布跟踪表』补充七：请回填回滚验证时间及复核人',demo:true},
  {id:'demo-bitable-release-review-manual-eight',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'周舟',time:time + 450_000,
    text:'【待追加复验】『发布跟踪表』补充八：请记录发布后关键页面抽检结果，并标注异常项的跟进人。',demo:true},
  {id:'demo-bitable-release-review-manual-nine',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'林禾',time:time + 480_000,
    text:'【待追加复验】『发布跟踪表』补充九：请记录上线后首轮登录抽检结果及异常项负责人。',demo:true},
  {id:'demo-bitable-release-review-manual-ten',chat:'demo-drive',kind:'comment',route:'dispatch',caseKey:'demo-bitable-release-review',sender:'周舟',time:time + 510_000,
    text:'【待追加复验】『发布跟踪表』补充十：请记录发布后首轮巡检的完成时间和交接人。',demo:true},
  {id:'demo-ordinary',chat:'demo-ops',kind:'group',route:'context',caseKey:'demo-ordinary',sender:'我',time:time + 180_000,
    text:'值班交接已更新，供群里同事查看。',demo:true},
];


const ownPost = {
  message_id:'demo-own-project-post', chat_id:'demo-project', chat_type:'group',
  create_time:String(demoStart + 270_000),
  content:JSON.stringify({text:'我已把设计评审材料更新到项目群，供大家查阅。'}),
};

export function syncDemo(inbox: Inbox) {
  const state = inbox.read();
  if (!groups.every(group => state.groups.some(current => current.id === group.id))) {
    inbox.setGroups(groups, undefined, true);
  }
  const current = inbox.read();
  const needsOwnPost = current.selected.includes(ownPost.chat_id) && !current.messages[ownPost.message_id];
  if (!needsOwnPost && messages.every(row => current.messages[row.id])) return;
  inbox.edit(draft => {
    for (const row of messages) draft.messages[row.id] ??= structuredClone(row);
    const baseline = draft.cursors['chat:' + ownPost.chat_id]?.floor ?? demoStart;
    const incoming = {...ownPost,create_time:String(Math.max(Number(ownPost.create_time),baseline))};
    ingest(draft,incoming,'我','user',undefined,'我');
    const row = draft.messages[ownPost.message_id];
    if (row) row.demo = true;
  });
}
