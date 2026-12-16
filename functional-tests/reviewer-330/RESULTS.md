# Issue #330 GitHub 回测结果

回测基线为 v0.3.0-rc.3，`1abc4304f86d54ff534089500a18720b3d01ab56`。A14 按 issue 的例外使用 #332 合并提交 `f99e8ba7be6b499f5b2edb03e9a9f8aa18a91650`。v0.2.1 仅用于 GitHub 专项的对照。

**结论：暂缓发布。** A/B 共 37 项，35 项通过（含 A14 的独立版本证据），1 项失败，1 项不适用；部分验证、待测和跳过均为 0。B4 实测出现同一 finding ID 的重复行评。#332 合并提交的 dist 新鲜度检查也失败。各项操作见 [回测手册](README.md)。

## 前置检查及 GitHub 专项

- rc.3 的 GitHub、GitLab trigger、lint-report 三个 bundle 均通过 `check-dist-fresh.js`，SOURCE_SHA 为 `4f8fe587`。
- rc.3 干净目录分别执行 `npm ci` 和 `npm test -- --runInBand --silent`，4,080 通过，14 跳过，0 失败。初次运行使用了原工作区已有的 webpack stats，其中 `@ai-sdk/provider-utils` 的许可证覆盖断言失败。干净环境无该 stats 文件，按测试设计跳过该断言。
- 测试库 `main` 的 R9/R10 工作流已固定上面的 rc.3 全量 SHA，GitHub App 带 `owner` 和 `repositories: ai-reviewer-test,ai-reviewer`。测试分支上的 R11 独立运行。 [测试库 main 工作流](https://github.com/CodesSentinels/ai-reviewer-test/blob/9b94e8489fa55b53047093a8835cef2c639728f6/.github/workflows/ai-reviewer.yml)
- 上游 GitHub 仓库及继承到仓库的组织配置没有新增模型、录制或 OSS 项。未定义的 `vars` 和 `secrets` 解析为空串。rc.3 核心探针沿用旧模型，正常发布摘要和行评，零 OSS 写入。v0.2.1 `2505fc127f25dd210b48a975b7b3ff6e8ef57ca0` 独立对照也正常发布摘要和行评，使用相同的两个旧模型。 [rc.3 工作流](https://github.com/CodesSentinels/ai-reviewer/blob/1abc4304f86d54ff534089500a18720b3d01ab56/.github/workflows/openai-review.yml) · [rc.3 执行证据][core-add] · [v0.2.1 对照][legacy] · [GitHub 的变量规则](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#vars-context) · [GitHub 的密钥规则](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#using-secrets-in-a-workflow)
- #332 合并后的三款 bundle 新鲜度检查失败。A14 按 issue 方针使用源代码模拟回归。 [合并后 dist-fresh](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49746777796)

## A. 核心回归

| 用例 | 状态 | 探针和证据 |
|---|---|---|
| A1 | ✅ | 新建 #394，`08f1bed`，rc.3 自动审查发布摘要和固定行评。 [PR #394](https://github.com/CodesSentinels/ai-reviewer-test/pull/394) · [首次运行][core-clean] |
| A2 | ✅ | #369 第一轮和追加提交后使用同一摘要 ID `7763070977`。 [第一轮][core-first] · [增量][core-add] |
| A3 | ✅ | #369 从 `a0dcb873` 增至 `9f385f15`，只深审 `added.js`。 [增量][core-add] |
| A4 | ✅ | `help` 成功，回复 ID `7763015257`。 [命令](https://github.com/CodesSentinels/ai-reviewer-test/pull/369#issuecomment-7763008535) · [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49745730059/attempts/1) |
| A5 | ✅ | 重跑同一事件，日志 `skip duplicate commentId=7763008535 cmd=help`，回复仍为一条。 [重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49745730059/attempts/2) |
| A6 | ✅ | 账号有效权限为 Read，且与 #369 作者不同。命令获 `FORBIDDEN`，未启动审查。 [评论](https://github.com/CodesSentinels/ai-reviewer-test/pull/369#issuecomment-7763035729) · [拒绝回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/369#issuecomment-7763042130) · [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49745925324) |
| A7 | ✅ | 摘要和行评属于 GitHub App，跨运行识别并更新同一摘要，增量起点读取正确。 [增量][core-add] |
| A8 | ✅ | #372 自动审查暂停。授权行级 `review` 读到 PR 独有的 `probe330/review.js`，发布行评并记录 `2ccc1404`。 [自动暂停](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49745530315) · [命令实测][command] · [同一 rc.3 的原始验收](https://github.com/CodesSentinels/ai-reviewer/issues/330#issuecomment-7757276970) |
| A9 | ✅ | 核心新增提交及授权命令的 reviewer 退出码均为 0，符合预期。 [增量][core-add] · [命令实测][command] |
| A10 | ✅ | #375 在 H1 挂起时推送 H2、H3。H1/H2 取消，H3 `4fd51475` 完成，摘要 `7763068372` 一条，H3 独有行评 `4942339410`。 [H1](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746109867) · [H2](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746188605) · [H3](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746213855) |
| A11 | ✅ | 复用 #330 的同一 rc.3 实测。#362 的 H1 在 H2 完成后放行并放弃旧写入，摘要未回退。 [H2](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49712764832) · [H1](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49712606035) · [原始取证][prior-concurrency] |
| A12 | ✅ | 复用 #330 的同一 rc.3 实测。#363 的授权命令在自动审查挂起时获得回复，自动审查只发布一次。新探针 #379 的命令来自 Read 账号，对应 `FORBIDDEN`，这轮权限结果只用作补充证据。 [授权命令](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49713188185) · [自动审查](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49713070457) · [原始取证][prior-concurrency] |
| A13 | ✅ | #382 的 `cb1b9daa` 在模型计算中取消，使用同一任务和 HEAD 重跑成功，摘要清除进行中标记，行评仅 `4942340547`。 [取消](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746117470/attempts/1) · [重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746117470/attempts/2) · [取消后无已审记录的原始取证][prior-concurrency] |
| A14 | ✅ | #332 的 GitHub CI 跑过 `review-partial-failure.test.ts`，合并提交干净安装后独立重跑 5 项全过。按 issue 最新决定，模拟 GitHub 和 GitLab 两套写入语义，确认部分失败时保存待补记录、保留已审 HEAD。此证据独立于 rc.3。 [合并 PR](https://github.com/CodesSentinels/ai-reviewer/pull/332) · [GitHub CI](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49742796163) · [验收决定](https://github.com/CodesSentinels/ai-reviewer/issues/330#issuecomment-7762425410) |

## B. 本轮变更

| 用例 | 状态 | 探针和证据 |
|---|---|---|
| B1 | ✅ | `.md`、`.test.ts` 和 `__tests__/` 均有排除日志。 [核心首次][core-clean] |
| B2 | ✅ | #390，`fb1f1162`，真实执行 list_directory、search_code 和 8 个 read_file，超过原 8 轮。 [只读工具][readonly] |
| B3 | ✅ | #391，`b0a38d34`，第 9 次 shell 请求触发预算，下一轮无工具，记录的结束状态是 `complete`。 [shell][shell] |
| B4 | ❌ | #369，`a0dcb873` → `fa74f1d0`。页面隐藏 finding ID 的检查通过；同一正文、同一路径和同一行的 `f_ffc0b72fe4a86482` 又发布了一次。 [原评论](https://github.com/CodesSentinels/ai-reviewer-test/pull/369#discussion_r4942332466) · [重复评论](https://github.com/CodesSentinels/ai-reviewer-test/pull/369#discussion_r4942389866) · [失败任务][core-repeat] |
| B5 | ✅ | #384，`66003f06`。日志显示增量夹带 1 个目标分支提交并回退全量，目标分支独有文件未送模型。 [合并目标分支](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746686231) |
| B6 | ➖ | 仅验证 GitLab 提交排序，GitHub 无对应项。 |
| B7 | ✅ | 未设置模型变量时，日志与实际请求使用 `gpt-5.4-nano` 和 `gpt-5.4-mini`。 [核心增量][core-add] |
| B8 | ✅ | 两个非空变量切换了日志和实际请求模型。分别给轻量、重量模型非法 JSON，入口 ConfigError 且没有模型调用和审查写入。 [合法切换][shell] · [非法轻量](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746118124) · [非法重量](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746131273) |
| B9 | ✅ | #376，`75829e70`，Mastra Router 使用 Chat Completions 流，摘要、深审和非零用量均通过。 [Router](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746144261/attempts/2) |
| B10 | ✅ | `RUN_RECORD` 未设置，零 OSS 请求和对象，日志无录制错误。 [核心增量][core-add] |
| B11 | ✅ | #374，`51e567ec`，实际 OSS 上传记录和快照，快照 Brotli 分片完成；已确认发送字节可解压。 [真实 OSS](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746180525) |
| B12 | ✅ | #377，`97a53f8c`，托管 Runner 未放行时零 OSS 请求和对象。 [托管门禁](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746193284) |
| B13 | ✅ | `off` 停写；`full` 作为仓库配置被警告并忽略，记录和快照继续上传。 [关闭][optout] · [无效值](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746217635) |
| B14 | ✅ | 无端点零上报；配置端点按响应上报；端点 503 时只告警，行评仍送达。 [无端点][core-add] · [有端点][shell] · [503](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746166447) |
| B15 | ✅ | shell 环境不含端点变量，运行日志不含端点完整地址。 [shell][shell] |
| B16 | ✅ | GitHub Job Summary 显示模型的 token 和金额。 [带显式模型单价][shell] |
| B17 | ✅ | #394 首次和 #369 增量分别发布一个预期发现，然后写最终摘要。跨提交重复问题见 B4。 [首次][core-clean] · [增量][core-add] |
| B18 | ✅ | #388，`aa8cfb15`。只写运行记录，无快照。模型真实回显合成密钥的 429 被触发，解压后无源码、正文、模型原文或密钥。 [metadata](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746120136/attempts/2) |
| B19 | ✅ | #371，`38e36861`。记录和快照可读，源码标记存在，所有对象均无模拟密钥，回显带脱敏标记。 [full](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746104982/attempts/2) |
| B20 | ✅ | #383，`55a6ced3`。确认读取目标 SHA 上的 `run_record: off`；PR 删除配置后仍无 OSS 请求或对象。 [目标分支关闭][optout] |
| B21 | ✅ | #385，`7f69d8b5`。精确拦截目标 SHA 的配置读取并返回 503，审查继续，零 OSS 请求和对象。 [读取故障](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746659957) |
| B22 | ✅ | OSS 403 和请求超时都按预期告警，reviewer 退出码为 0，行评与摘要均发布，OSS 清单无对象。 [拒写](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49745505200) · [超时](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49747090934) |
| B23 | ✅ | #372 在自动审查暂停期间由行级命令完成审查。录制已配置但日志显示命令事件不录制，零 OSS 写请求和零对象。旧探针的一条复合断言因预期 repo tree 日志未出现而失败；实际只读工具回显、HEAD 记录、平台发布和无写入日志均已核对。 [命令实测][command] |

## B4 在 develop 478943c 上复测

2026-12-16，使用 #333 重新打包的 GitHub reviewer `478943c50eef8c1ae7bec3f09318421084bc4944`，bundle 对应源码 `f99e8ba`。这是 develop 产物的独立实测。截至该轮，最新 RC 标签仍为 `v0.3.0-rc.3`。 [#333](https://github.com/CodesSentinels/ai-reviewer/pull/333) · [dist-fresh](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49747107810)

| 阶段 | 探针 HEAD | GitHub Actions | 结果 |
|---|---|---|---|
| 首次审查 | `70d31ba` | [49749281985](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49749281985) | 创建摘要 `7763511312`，发布 `review.js` 第 2 行的发现 |
| 普通增量 | `578c2ed` | [49749382543](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49749382543) | 原地更新同一摘要，只发布 `added.js` 的发现 |
| 改动原发现所在行 | `12cf360` | [49749504807](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49749504807) | GitHub 再次收到 `f_ffc0b72fe4a86482`；B4 的去重断言失败，原始标记存在和页面隐藏标记两项通过 |

两条评论的文件、原始行号、正文和 finding ID 完全一致。第三轮后，GitHub 将旧讨论标记为过期但仍未解决，REST 返回 `line: null` 和 `original_line: 2`。同位置去重依赖当前行号，内容去重则依赖正文中的代码标识符或建议 diff。这个自然语言探针没有这些特征。用相同正文和标记对去重函数做本地检查时，旧评论存在仍会保留新正文；给正文加入同一个行内代码标识符后，内容去重能识别重复。 [原评论](https://github.com/CodesSentinels/ai-reviewer-test/pull/395#discussion_r4942533568) · [重复评论](https://github.com/CodesSentinels/ai-reviewer-test/pull/395#discussion_r4942548170) · [位置去重代码](https://github.com/CodesSentinels/ai-reviewer/blob/478943c50eef8c1ae7bec3f09318421084bc4944/src/commenter.ts) · [内容去重代码](https://github.com/CodesSentinels/ai-reviewer/blob/478943c50eef8c1ae7bec3f09318421084bc4944/src/comment-dedupe.ts)

**结论：B4 在 rc.3 与 develop `478943c` 均失败。**

[core-clean]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49747566029
[core-first]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746110103
[core-add]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746663682
[core-repeat]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49747027334
[command]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746602789
[legacy]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49747299336
[readonly]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49747004494
[shell]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49747066900
[optout]: https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49746673254
[prior-concurrency]: https://github.com/CodesSentinels/ai-reviewer/issues/330#issuecomment-7758821259
