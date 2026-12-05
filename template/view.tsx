import {useEffect, useRef, useState} from 'react';
import {defineNoteView, NoteSurface, NoteHeader, QueryState, useNote} from '@realiz3r/worka-react';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';
import {noteHref, type z} from '@realiz3r/worka-runtime';
import type {message,mockScenario} from './model';

const title = '飞书 (Feishu / Lark)';
const statuses = {dispatch:'待跟进',context:'上下文',skip:'已跳过',saved:'已保存到待办'};
const routeActions = {dispatch:'标为待跟进',context:'标为上下文',skip:'设为忽略'};
const messageStatus = (row: Message) => row.todo ? 'saved' : row.route;
const alwaysVisible = (kind: Message['kind']) => kind === 'direct' || kind === 'comment';
const priority = (row: Message) => messageStatus(row) === 'dispatch' ? 0 : messageStatus(row) === 'skip' ? 2 : 1;
const kinds = {direct:'机器人私聊',mention:'群聊 @提及',group:'普通群消息',comment:'评论通知'};
type Message = z.infer<typeof message>;
type Operation = Parameters<ReturnType<typeof useNote<typeof import('./actions')>>['actions']['operate']>[0];

function Compact() {
  const query = useNote<typeof import('./actions')>().useQuery('inbox',{});
  return <NoteSurface header={<NoteHeader name={title}/>}>
    <QueryState query={query}>{data => <div className="space-y-2 px-1">
      <p className="text-3xl font-semibold tracking-tight">{data.items.filter(row => messageStatus(row) === 'dispatch' && (alwaysVisible(row.kind) || data.selected.includes(row.chat))).length} 条待跟进</p>
      <p className="text-sm text-muted-foreground">{data.status.running ? '同步已开启' : '离线'}{data.items.some(row => row.demo) ? ' · 含演示收件' : ''}</p>
    </div>}</QueryState>
  </NoteSurface>;
}

function Draft({row, save}:{row:Message; save:(text:string)=>void}) {
  const [text,setText] = useState(row.draft ?? '');
  return <details className="text-sm">
    <summary className="min-h-10 cursor-pointer py-2 text-muted-foreground">回复草稿</summary>
    <Textarea aria-label="回复草稿" value={text} maxLength={4000} onChange={event => setText(event.target.value)}/>
    <Button variant="outline" className="mt-2 min-h-10" onClick={() => save(text)}>保存到本机</Button>
  </details>;
}

function Expanded() {
  const note = useNote<typeof import('./actions')>();
  const query = note.useQuery('inbox',{});
  const [filter,setFilter] = useState('*');
  const [room,setRoom] = useState('*');
  const [settingsOpen,setSettingsOpen] = useState(false);
  const settingsPanel = useRef<HTMLElement>(null);
  const groupPanel = useRef<HTMLDetailsElement>(null);
  const [mockChoice,setMockChoice] = useState<z.infer<typeof mockScenario>>();
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const running = query.data?.status.running;
  const scenario = mockChoice ?? query.data?.status.mockScenario ?? 'healthy';
  useEffect(() => {
    if (settingsOpen) settingsPanel.current?.scrollIntoView({block:'start'});
  },[settingsOpen]);
  const openGroupSelection = () => {
    setSettingsOpen(false);
    if (groupPanel.current) groupPanel.current.open = true;
    requestAnimationFrame(() => {
      groupPanel.current?.scrollIntoView({block:'start'});
      groupPanel.current?.querySelector('summary')?.focus({preventScroll:true});
    });
  };
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      void note.actions.operate({method:'snapshot'}).then(() => query.refresh()).catch(() => {});
    },5000);
    return () => clearInterval(timer);
  },[running]);
  const run = async (operation:Operation) => {
    setBusy(true);
    setFeedback('');
    try {
      const result = await note.actions.operate(operation);
      await query.refresh();
      setFeedback(operation.method === 'append'
        ? result.todo ? '已保存到待办。' : '尚未确认待办写入，请刷新收件后查看。'
        : operation.method === 'draft' ? '草稿已保存。'
        : operation.method === 'seedDemo' ? '离线演示已加载。'
        : operation.method === 'select' ? '群聊范围已保存。'
        : operation.method === 'groups' && query.data?.demoMode ? result.status.checks?.groups ? '已从本机 Mock 加载群列表。' : '本机群列表检查未通过，已保留上次群聊范围。'
        : operation.method === 'start' && query.data?.demoMode ? '本机连接演示已结束，请查看逐项结果。' : '已更新。');
    } catch { setFeedback('操作未完成。请检查连接状态或待办连线。'); }
    finally { setBusy(false); }
  };
  const openTodo = async ({noteId,itemId}:NonNullable<Message['todo']>) => {
    try { await note.navigation.open({href:noteHref(noteId,`/tasks/${encodeURIComponent(itemId)}`)}); }
    catch { setFeedback('未能打开关联待办，请重试。'); }
  };
  const select = (label:string,value:string, change:(value:string)=>void, options:[string,string][]) =>
    <Select value={value} onValueChange={change}>
      <SelectTrigger aria-label={label} className="min-h-10 w-full"><SelectValue/></SelectTrigger>
      <SelectContent>{options.map(([id,label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent>
    </Select>;
  return <NoteSurface header={<div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
    <NoteHeader name={title}/>
    <Button variant="outline" className="min-h-11 shrink-0" aria-expanded={settingsOpen} aria-controls="feishu-connection-settings" onClick={() => setSettingsOpen(open => !open)}>
      {settingsOpen ? '收起连接设置' : '连接设置'}
    </Button>
  </div>}>
    <QueryState query={query}>{data => {
      const status = data.demoMode && data.status.mockScenario !== scenario ? {running:false,websocket:'offline'} : data.status;
      const checkLabel = (result?:boolean) => result === undefined ? '待检查' : result ? '通过' : '缺少权限';
      const names = new Map(data.groups.map(group => [group.id,group.name]));
      const items = data.items.filter(row => (alwaysVisible(row.kind) || data.selected.includes(row.chat)) &&
        (filter === '*' || messageStatus(row) === filter) && (room === '*' || row.chat === room))
        .sort((a,b) => priority(a) - priority(b) || b.time - a.time);
      return <main className="mx-auto w-full max-w-3xl min-w-0 space-y-4 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">飞书收件</h1>
          <p className="mt-1 text-sm text-muted-foreground">{data.demoMode ? '离线演示' : status.running ? '同步已开启' : '离线'}</p>
        </div>
        <section id="feishu-connection-settings" ref={settingsPanel} hidden={!settingsOpen} aria-labelledby="feishu-settings-heading" className="border-y border-border py-3">
          <h2 id="feishu-settings-heading" className="mb-3 font-medium">连接诊断</h2>
          {data.demoMode && <div className="space-y-2 pb-3">
            <p className="text-sm text-muted-foreground">本机 HTTP + WebSocket Mock · 使用合成 App ID 和 App Secret</p>
            {select('本机演示场景',scenario,value => setMockChoice(value as typeof scenario),[['healthy','权限齐全'],['permission','缺少群聊与消息权限'],['invalid-secret','App Secret 错误'],['no-long-connection','未配置长连接']])}
          </div>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 pb-3">
            <Button className="h-auto min-h-11 whitespace-normal px-3 py-2" variant="outline" disabled={busy} onClick={() => void run({method:'diagnose',...(data.demoMode && {scenario})})}>检查应用凭据</Button>
            <Button className="h-auto min-h-11 whitespace-normal px-3 py-2" disabled={busy} onClick={() => void run(status.running ? {method:'pause'} : {method:'start',...(data.demoMode && {scenario})})}>{status.running ? '暂停同步' : data.demoMode ? '首次连接（本机演示）' : '首次连接'}</Button>
            {data.demoMode && <Button className="h-auto min-h-11 whitespace-normal px-3 py-2" variant="outline" disabled={busy} onClick={() => void run({method:'exitDemo'})}>退出离线演示</Button>}
            <Button className="h-auto min-h-11 whitespace-normal px-3 py-2" variant="outline" onClick={openGroupSelection}>返回群聊选择</Button>
            <Button className="h-auto min-h-11 whitespace-normal px-3 py-2" variant="ghost" disabled={busy} onClick={() => void run({method:'snapshot'})}>刷新收件</Button>
            {!status.running && !data.demoMode && <Button className="h-auto min-h-11 whitespace-normal px-3 py-2" variant="ghost" disabled={busy} onClick={() => void run({method:'seedDemo'})}>加载离线演示</Button>}
          </div>
          <div className="space-y-2 text-sm" role="status">
            {status.detail && <p>{status.detail}</p>}
            {status.failure && <p>{status.failure.detail}</p>}
          </div>
          <dl className="my-3 grid gap-3 text-sm">
            <div><dt className="font-medium">App ID 与 App Secret · {status.authenticated === false ? '鉴权失败' : status.authenticated ? '鉴权通过' : '待检查'}</dt><dd className="text-muted-foreground">{data.demoMode ? '点击「检查应用凭据」，本机服务会校验这一对合成凭据。' : '在本机配置企业自建应用凭据，确认平台和机器人能力，再检查和连接。'}</dd></div>
            <div><dt className="font-medium">长连接 · {status.websocket === 'unconfigured' ? '未配置' : status.websocket === 'connected' ? data.demoMode ? '握手通过，演示连接已结束' : '已连接' : status.running ? '连接中或重试' : '待连接'}</dt><dd className="text-muted-foreground">开发者后台 → 事件与回调 → 事件配置，选择使用长连接。启动连接后保存设置并发布版本。</dd></div>
            <div><dt className="font-medium">群列表权限 · {data.demoMode ? checkLabel(status.checks?.groups) : status.groupRead ? '通过' : '待拉取群列表'}</dt><dd className="text-muted-foreground">把机器人加入目标群，在开发者后台开通「获取群组信息」。</dd></div>
            <div><dt className="font-medium">群历史权限 · {data.demoMode ? checkLabel(status.checks?.history) : status.historyRead ? '通过' : '待检查'}</dt><dd className="text-muted-foreground">开通「获取单聊、群组消息」及「获取群组中所有消息」，重新发布后检查补读。</dd></div>
            <div><dt className="font-medium">消息推送权限 · {data.demoMode ? checkLabel(status.checks?.messages) : status.groupSeen ? '已收到群推送' : '待检查'}{status.messageSeen ? ' · 私聊推送已收到' : ''}</dt><dd className="text-muted-foreground">订阅「接收消息」，开通机器人私聊和群内 @ 机器人权限。发布后分别测试私聊和群内 @。</dd></div>
          </dl>
          <details className="mb-2 text-sm text-muted-foreground">
            <summary className="min-h-10 cursor-pointer py-2">技术详情</summary>
            <ul className="space-y-1 break-words pb-2">
              {status.failure?.code !== undefined && <li>错误码 <code>{status.failure.code}</code></li>}
              <li>接收消息事件 <code>im.message.receive_v1</code></li>
              <li>群组信息 <code>im:chat:readonly</code>，群消息 <code>im:message.group_msg</code>，历史消息 <code>im:message:readonly</code></li>
              {Boolean(status.failure?.scopes.length) && <li>缺少权限 <code>{status.failure?.scopes.join('、')}</code></li>}
            </ul>
          </details>
          <details className="mb-2 text-sm text-muted-foreground">
            <summary className="min-h-10 cursor-pointer py-2">可见范围</summary>
            <p>应用只能看到机器人会话及授权群内容。自聊或收藏可改用给机器人发备忘。人与人互聊不可见；原生话题受成员历史权限限制。云文档和多维表格评论需独立 Drive 通知权限，本连接器未接入。</p>
          </details>
        </section>
        <details ref={groupPanel} className="border-b border-border pb-1">
          <summary className="min-h-10 cursor-pointer py-2 font-medium">群聊范围 · {data.selected.length} 已选</summary>
          <div className="mb-2 flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy || (!data.demoMode && !status.running)} onClick={() => void run({method:'groups',more:false,...(data.demoMode && {scenario})})}>{data.demoMode ? '加载本机演示群列表' : '拉取已入群'}</Button>
            {data.more && <Button variant="outline" disabled={busy} onClick={() => void run({method:'groups',more:true})}>加载下一页</Button>}
          </div>
          {data.groups.map(group => <label key={group.id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
            <Checkbox aria-label={group.name} className="size-10 shrink-0" disabled={busy} checked={data.selected.includes(group.id)} onCheckedChange={checked => void run({method:'select',
              ids:checked === true ? [...data.selected,group.id] : data.selected.filter(id => id !== group.id)})}/>
            {group.name}
          </label>)}
        </details>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2">
          {select('分流筛选',filter,setFilter,[['*','全部分流'],...Object.entries(statuses)])}
          {select('会话筛选',room,setRoom,[['*','全部会话'],...(data.demoMode ? [['demo-drive','评论通知'] as [string,string]] : []),...data.groups.map(g => [g.id,g.name] as [string,string])])}
        </div>
        {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
        {items.length === 0 && <p className="py-4 text-sm text-muted-foreground">当前范围没有消息。</p>}
        <ul className="divide-y divide-border">
          {items.map(row => <li key={row.id} className="min-w-0 space-y-2 py-3">
            <p className="break-words text-sm text-muted-foreground">{row.demo && '演示 · '}{names.get(row.chat) ?? kinds[row.kind]} · {row.demo ? row.sender : kinds[row.kind]} · {statuses[messageStatus(row)]}</p>
            <p className="whitespace-pre-wrap break-words">{row.text}</p>
            <div className="flex flex-wrap items-center gap-2">
              {row.todo
                ? <Button variant="outline" className="min-h-10" onClick={() => void openTodo(row.todo!)}>打开待办详情</Button>
                :
                row.route === 'skip' ? <span className="text-sm text-muted-foreground">未创建待办</span> :
                  <Button variant="outline" disabled={busy} onClick={() => void run({method:'append',id:row.id})}>追加到待办</Button>}
              {!row.todo && (['dispatch','context','skip'] as const).filter(value => value !== row.route).map(value =>
                <Button key={value} variant="ghost" disabled={busy} onClick={() => void run({method:'route',id:row.id,route:value})}>{routeActions[value]}</Button>)}
            </div>
            <Draft row={row} save={text => void run({method:'draft',id:row.id,text})}/>
          </li>)}
        </ul>
      </main>;
    }}</QueryState>
  </NoteSurface>;
}
export default defineNoteView({compact:async () => ({default:Compact}),expanded:async () => ({default:Expanded})});
