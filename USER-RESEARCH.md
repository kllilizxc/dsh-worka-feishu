# 飞书与 Lark 连接器用户调研

调研日期为 2026-11-29。依据为已打开并读取正文的公开资料，社区报告用于理解使用场景和失败表现。未登录目标租户，也未使用应用凭据调用 API。文中“可接入”表示有公开接口和明确配置路径，实际交付仍需在获准的测试租户验收。

## 用户在何处丢失上下文

- **普通项目群。** 决策和待办被后续聊天冲走；用户可能记得谁被 @，却得回群搜索原话。开发者曾报告同一应用私聊和进群事件可达，群内 @ 仍未到达，说明仅验证私聊无法确认群场景。对个人收件箱而言，应明确只收 @ 机器人，还是获准读取指定群后再筛选 @ 本人，两种设置的可见范围和审批成本不同。[开发者的群消息投递报告](https://github.com/NousResearch/hermes-agent/issues/50656)
- **话题群与普通群的子话题。** 群面只显示根消息时，关键结论可能存在于话题回复中。恢复上下文要定位到话题 ID 并另行翻页。平台也区分原生话题群和启用了话题消息形式的普通群。[飞书话题概述](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/thread-introduction.md)
- **私聊与 ID 查找。** 用户用自己的聊天入口记备忘，或者在和同事单聊时收到任务。机器人首次设置时，手抄 chat_id 和 open_id 又多出客户端群设置、API 调试台或通讯录查找步骤。可以把“发一条消息给机器人”作为显式绑定入口，从收到的事件取得同一应用内的发送者 open_id 和会话 chat_id；群从已入群列表选择。open_id 按应用隔离，测试应用和正式应用要分别绑定。通讯录批查才需要额外的 contact:user.id:readonly。[聊天 ID 来源](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/chat-id-description.md)、[Open ID 的查找和作用域](https://open.feishu.cn/document/faq/trouble-shooting/how-to-obtain-openid.md)
- **云文档、多维表格。** 一件事可能在群里分派、在文档评论里确认、在多维表格记录的评论里补充。官方 CLI 的实际需求报告描述了此前 CLI 无法消费文档评论通知而需轮询的情形。飞书的多维表格智能体也把评论列为产品内触发入口，外部应用的接入能力需要独立核实。[开发者评论事件需求](https://github.com/larksuite/cli/issues/1857)、[飞书多维表格评论场景](https://www.feishu.cn/content/article/7657782356450741223)
- **个人电脑。** 本地进程通常没有开放平台可访问的 IPv4 回调地址，Webhook 还需要完成验证请求。WSClient 由本地向外建立双向连接，飞书沿已建立连接回推事件，省去公网入站地址。设备睡眠、离线和进程退出仍会中断现场接收，因此要定义恢复后哪些数据可补读。[飞书长连接配置](https://open.feishu.cn/document/ukTMukTMukTM/uYDNxYjL2QTM24iN0EjN/event-subscription-configure-/request-url-configuration-case.md)、[Lark 订阅 FAQ](https://open.larksuite.com/document/uAjLw4CM/ukTMukTMukTM/event-subscription-guide/event-subscriptions/faq.md)

## 鉴权、长连接与事件

- **飞书新鉴权。** 企业自建应用用 App ID / Secret 调 POST https://accounts.feishu.cn/oauth/v3/token，grant_type 固定为 client_credentials。选 HTTP Basic 或请求体 client_id/client_secret 其一。返回 access_token（JWT，即 tenant_access_token）和 expires_in（秒），实际期限以响应为准，最长两小时。文档建议至少预留 4 KB。自行发 REST 请求时用 Authorization: Bearer；优先复用有效凭证并在到期前刷新。[飞书新版自建应用取 token](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/tenant_access_token.md)
- **旧版鉴权与 Lark。** 旧接口为 POST /open-apis/auth/v3/tenant_access_token/internal，JSON 传 app_id、app_secret，成功响应返回 tenant_access_token、expire（秒），同时检查业务 code。飞书已把此接口标为历史版本。Lark 官方也提供同路径，域名是 open.larksuite.com，请求和响应字段相同。Lark 的凭证指南区分应用身份和用户授权。飞书的新 OAuth 端点已核实，Lark 的新版 JWT 端点与目标租户支持情况仍待核实。选定 SDK 后，应验明它实际调用的 token 版本，REST 与 WS 的连接状态分别验证。[飞书旧版自建应用取 token](https://open.feishu.cn/document/server-docs/authentication-management/access-token/tenant_access_token_internal.md)、[Lark 自建应用取 token](https://open.larksuite.com/document/ukTMukTMukTM/ukDNz4SO0MjL5QzM/auth-v3/auth/tenant_access_token_internal.md)、[Lark 获取访问凭证](https://open.larksuite.com/document/ukTMukTMukTM/uMTNz4yM1MjLzUzM.md)
- **后台配置。** 创建企业自建应用并启用机器人，官方 Node 指南要求 @larksuiteoapi/node-sdk 至少 1.24.0，使用 App ID / Secret 构建 WSClient，再以 EventDispatcher 注册事件。先保持成功连接，再在开发者后台「事件与回调 → 事件配置」保存「使用长连接接收事件」，以应用身份添加事件并开通对应权限，发布使配置生效。SDK 默认 Feishu，Lark 应明确选择对应 domain。事件约 3 秒内处理完毕，超时可能重投。同一应用最多 50 条连接，每个事件随机投递给一个连接，双机同时运行时各自可能只看到一部分。Lark 官方 FAQ 已列出长连接，2026 年 3 月的社区报告则曾遇到后台没有此选项。选型以当前官方文档为基线，验收检查目标应用后台开关、握手和实际推送三项。[飞书 Node 事件指南](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/server-side-sdk/nodejs-sdk/handling-events.md)、[官方 Node SDK 仓库](https://github.com/larksuite/node-sdk)、[Lark 订阅 FAQ](https://open.larksuite.com/document/uAjLw4CM/ukTMukTMukTM/event-subscription-guide/event-subscriptions/faq.md)、[Lark 社区报告](https://github.com/op7418/CodePilot/issues/239)
- **接收消息。** 事件名 im.message.receive_v1，V2 信封用 header.event_type。用户发给机器人的单聊用 im:message.p2p_msg:readonly，用户在机器人所在群 @ 机器人用 im:message.group_at_msg:readonly。读取所在群所有用户发言需敏感权限 im:message.group_msg。需要其他机器人发言时，文档另列 im:message.group_at_msg.include_bot:readonly 或 im:message.group_msg.include_bot:read，后者明确排除当前机器人自己发的消息。群聊和私聊分别开通；首次验收分别发真实测试消息。按 message_id 去重，保留 chat_id、thread_id 和结构化 mentions。[飞书接收消息事件与权限](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/events/receive.md)、[社区报告的私聊可达而群消息缺失](https://github.com/NousResearch/hermes-agent/issues/50656)
- **首次建会话与进入会话。** 首次建立用户与机器人的会话应订阅 p2p_chat_create，公开官方文档没有 p2p_chat_create_v1 这个事件键。旧 V1 信封的键在 event.type，官方 Node 长连接示例也用 p2p_chat_create 注册。须预先配置订阅，没有专属 scope；含 event.chat_id 与 event.user.open_id，适合首次引导。进入会话另有 im.chat.access_event.bot_p2p_chat_entered_v1，需配置对应事件和 im:chat.access_event.bot_p2p_chat:read。进入信号只适合定位会话和引导，备忘内容由接收消息事件提供。已经建过会话的用户可发一条消息完成绑定。[飞书首次建会话事件与 Node 示例](https://open.feishu.cn/document/server-docs/group/chat-member/event/bot-events.md)、[飞书机器人单聊指南与权限表](https://open.feishu.cn/document/develop-robots/add-bot-to-external-group.md)、[官方 CLI 开发者对进入事件的用例与反馈](https://github.com/larksuite/cli/issues/2254)

## 群列表、历史和话题补读

| 用途 | 路径、权限和范围 | 分页与补读 |
| --- | --- | --- |
| 找到可选项目群 | GET /open-apis/im/v1/chats。自建应用开启机器人，以 tenant_access_token 获取机器人已加入的群；以 user_access_token 获取该用户所在群。普通权限任选 im:chat:read、im:chat:readonly、im:chat 或旧版 im:chat.group_info:readonly。返回 chat_id 和群名，p2p 不在列表内。 | page_size 默认 20，最大 100。请求从无 page_token 开始，按 data.has_more 和 data.page_token 续页，实际条数可以低于 page_size。全量枚举用默认创建时间升序，活跃度排序可能漏群。[飞书群列表 API](https://open.feishu.cn/document/server-docs/group/chat/list.md) |
| 补读群或机器人单聊 | GET /open-apis/im/v1/messages，container_id_type=chat，container_id=chat_id。应用身份读单聊需要 im:message:readonly、im:message 或旧版 im:message.history:readonly 任一；读群另需 im:message.group_msg，且机器人在群内。用户身份用 im:message 或 im:message:readonly，再按单聊或群聊加 im:message.p2p_msg:get_as_user 或 im:message.group_msg:get_as_user。 | page_size 默认 20、范围 1–50。续页保持相同排序，用 data.has_more 和 data.page_token 决定终止。chat 的 start_time/end_time 用秒级 Unix 时间戳，消息创建时间为毫秒，保存检查点时要明确转换。[飞书历史消息 API](https://open.feishu.cn/document/server-docs/im-v1/message/list.md) |
| 补读话题 | 同一个 GET /open-apis/im/v1/messages，container_id_type=thread，container_id=thread_id。普通对话群的 chat 查询仅返回话题根消息。话题形式群先分页读根消息，再对有 thread_id 的条目补读；也可从收消息事件取 thread_id。沿用历史消息权限和可见性规则。 | thread 同样按游标分页，不支持 start_time/end_time。群关闭新成员查看历史时，进群前的话题可能要通过话题内 @ 等方式触发被动订阅才可见。目标租户的原生话题群（chat_mode=topic）和话题形式群（chat_mode=group、group_message_type=thread）分别验收。[飞书历史消息 API](https://open.feishu.cn/document/server-docs/im-v1/message/list.md)、[飞书话题概述](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/thread-introduction.md) |

## 个人视角的覆盖边界

| 场景 | 能力与前提 |
| --- | --- |
| 项目群明确 @ 机器人、用户给机器人发备忘 | **可直接接入。** 启用相应消息订阅和 scope。个人备忘可由用户在机器人单聊主动发送，并以发送者在本应用的 open_id 归属。[接收消息事件](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/events/receive.md) |
| 项目群或话题中 @ 本人 | **需额外权限。** 只有机器人可见且实际送达的消息能读取 mentions[].id.open_id。只开 @ 机器人权限时，仅能识别已投递消息里同时出现的个人提及；要覆盖指定群里一般的 @ 本人，需在同一应用绑定用户身份，获准读取该机器人所在群的用户消息，再按结构化 ID 匹配。要纳入其他机器人发言还须选对应权限。话题离线补读同样受历史权限和可见性限制。[接收消息字段](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/events/receive.md)、[话题可见性](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/thread-introduction.md) |
| 人与人私聊、发给自己的消息、收藏或个人便签 | **机器人身份无直接入口。** 已核实的单聊事件针对用户发送给机器人的消息；应用可用范围也不会把用户的个人对话转为机器人会话。授权用户身份的历史 API 是另一条接入路径，但公开证据尚不能确认自聊、收藏或个人便签映射成可查询会话或实时事件。可用的替代场景是用户主动发给机器人。[接收消息权限](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/events/receive.md)、[历史消息的用户身份权限](https://open.feishu.cn/document/server-docs/im-v1/message/list.md) |
| 云文档评论、回复与评论中的 @ | **需独立 Drive 事件及权限。** drive.notice.comment_add_v1 和 docs:document.comment:read 提供接收者视角的通知。应用身份可接收发给机器人的通知，例如 @ 机器人或其参与的评论线程收到回复；用户身份可接收已授权用户本人的此类通知，用 docs:event:subscribe 权限调用 POST /open-apis/drive/v1/user/subscription。用户在飞书客户端实际收到此通知时，才有对应用户事件。官方事件和 API 文档明确应用身份无需该调用，官方 CLI 实现指南描述两种身份都调用，验收时应以平台行为验证应用身份的投递。载荷有接收者、is_mentioned、file_token、comment_id 与 reply_id。需要正文时用相应身份另行读取评论或回复，并验证目标文件访问权限。文档正文里的 @、通知中心全量和所有文件上的所有评论都超出已核实的事件语义。[官方 CLI 评论事件指南](https://github.com/larksuite/cli/blob/main/skills/lark-event/references/lark-event-drive.md)、[飞书评论与回复通知](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/drive-v1/notice/events/comment_add.md)、[飞书用户云文档订阅 API](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/drive-v1/user/subscription.md)、[飞书云文档访问边界](https://open.feishu.cn/document/server-docs/docs/docs-overview.md) |
| 多维表格记录评论与 @ | **通知有接入依据，逐记录覆盖仍待验证。** 官方事件列出 file_type=bitable，社区有记录评论 @ 机器人收到事件的报告，但桥接层和上层 SDK 的类型白名单丢弃了它。官方载荷未列 table_id 或 record_id，Drive 评论列表支持类型也未列 bitable。当前证据不足以确认能定位原记录、补读正文或覆盖授权用户的所有记录评论通知。后续在同一张表分别验证文件级和记录级评论、@ 机器人和 @ 本人、原记录定位和正文回读。产品内智能体的评论触发能力属于平台自身能力。[飞书评论事件字段](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/drive-v1/notice/events/comment_add.md)、[飞书评论列表支持类型](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/drive-v1/file-comment/list.md)、[开发者的多维表格记录评论实测](https://github.com/zarazhangrui/lark-coding-agent-bridge/issues/226)、[飞书多维表格原生评论场景](https://www.feishu.cn/content/article/7657782356450741223) |

## 错误识别与恢复

| 信号 | 含义与处理 |
| --- | --- |
| HTTP 429、99991400 | 429 是 HTTP 请求频率过高的信号，99991400 是飞书触发短时频控的业务码，旧接口还可能用 HTTP 400 携带该码。两层都要读。按接口和应用/租户控制并发，分页读取按重试提示恢复。若业务码为 99991403，则是月度额度耗尽，应提示管理员处理额度。[飞书频控响应与通用错误码](https://open.feishu.cn/document/ukTMukTMukTM/uUzN04SN3QjL1cDN.md)、[飞书通用错误码](https://open.feishu.cn/document/server-docs/api-call-guide/generic-error-code.md) |
| x-ogw-ratelimit-reset | 是从当前响应起建议等待的**相对秒数**。值 52 就等 52 秒。缺失时可使用有上限的指数退避，保留游标并限制自动重试次数。[飞书频控响应与单位](https://open.feishu.cn/document/ukTMukTMukTM/uUzN04SN3QjL1cDN.md) |
| 99991672 | 当前应用的请求缺少接口要求的 scope。读取 error.permission_violations[].subject，核对应用身份或用户身份的权限，确认发版及授权生效。用同一配置重试或刷新 token 无法补齐缺失的授权。[飞书缺 scope 排查](https://open.feishu.cn/document/faq/trouble-shooting/how-to-fix-the-99991672-error.md) |
| App Secret 错误 | 通用码 10015 表示 App Secret 错误；飞书新版取 token 的 HTTP 400 / 20002 也是 Secret 无效，20130 是更宽泛的客户端鉴权失败。检查当前平台、App ID 与最新 Secret 配对、应用启用的鉴权方式。保留错误码和阶段用于排障，凭据只交给服务端。[飞书通用错误码](https://open.feishu.cn/document/server-docs/api-call-guide/generic-error-code.md)、[飞书新版取 token 错误表](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/tenant_access_token.md) |

## 实施顺序建议

第一阶段用机器人单聊绑定身份并主动收录备忘，普通项目群以明确 @ 机器人作为最小权限入口。连接状态以成功接收一条单聊和一条群事件分别验收。只有用户需要“@本人”或离线群上下文时，才为选定群申请相应读取权限，并用消息 ID 合并实时与历史记录。话题游标单独跟踪，根消息与话题查询的覆盖分别报告。

把面向人的云文档评论作为独立授权能力。先验证应用身份下 @ 机器人与已参与评论的回复，再验证用户授权下实际收到的评论通知。逐记录评论和自聊同步在测试租户取得可定位的样本后再纳入覆盖说明。公开资料无法判断目标租户具备哪些后台开关、权限是否可获批以及是否接受云文档评论的应用身份订阅。


## 本轮复核与实现范围

- 飞书官方低代码连接器同时提供填写 Chat ID 和按群名选择两条路径，前者要求知道群设置或 API 调试台的入口。开发者教程作者也把找不到群 ID 列为反复收到的问题。这里使用机器人已入群列表，同一人员的 Open ID 也不能跨应用复用。[飞书官方群选择示例](https://www.feishu.cn/content/389799179937) · [开发者的群 ID 答疑](https://www.youtube.com/watch?v=4_W0dhkcr5k)
- 本包实时订阅 IM 的三种信号：`im.message.receive_v1`、旧信封 `p2p_chat_create`、`im.chat.access_event.bot_p2p_chat_entered_v1`。首次建聊要提前订阅，进入事件可以发生在已有会话。没有 `p2p_chat_create_v1` 注册项。[飞书首次建聊事件](https://open.feishu.cn/document/server-docs/group/chat-member/event/bot-events.md) · [飞书入聊订阅示例](https://open.feishu.cn/document/uAjLw4CM/ukzMukzMukzM/feishu-cards/quick-start)
- 云文档和多维表格各有一条合成通知用于验收；真实 Drive 通知及正文读取未启用。事件参考页的推送方式栏列 Webhook，不能仅凭 IM 的长连接验证推断 Drive 在当前租户可用。公开开发者报告只证明在其环境收到过多维表格记录评论 @ 机器人，尚不足以证明逐记录定位和用户身份全覆盖。[官方评论通知](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/drive-v1/notice/events/comment_add.md) · [开发者实测](https://github.com/zarazhangrui/lark-coding-agent-bridge/issues/226)
