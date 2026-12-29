# 9d2470f：GitHub / GitLab 真实审查验收

日期：2026-12-29。被测源码：`9d2470f24b58ad8ae1164adedd97e7c0d7f759e9`。

**结论：两平台真实 PR / MR 的完整审查流程已执行，回归验收未通过。** 已确认一处 GitHub 评论工具接线问题，以及两平台均可复现的增量跨文件重报问题。已提交的 dist 也落后于源码，发布前需要重新打包。

## 测试对象与方法

- GitHub：[PR #477](https://github.com/CodesSentinels/ai-reviewer-test/pull/477)、[PR #478](https://github.com/CodesSentinels/ai-reviewer-test/pull/478)、[PR #479](https://github.com/CodesSentinels/ai-reviewer-test/pull/479)。
- GitLab：[MR !2](https://gitlab.com/CodesSentinels/sub-g6/ai-reviewer-test-sub/-/merge_requests/2)、[MR !3](https://gitlab.com/CodesSentinels/sub-g6/ai-reviewer-test-sub/-/merge_requests/3)。使用已授权 Bot、原先没有 Webhook 的专用测试项目，避免旧版 reviewer 抢占审查状态。
- 全部是实际平台事件、实际模型调用和实际评论发布。GitHub 用原生 PR / synchronize / review-comment 事件；GitLab 用真实 MR / Note Webhook 触发流水线。
- GitHub 固定 checkout 上述源码 SHA，在 CI 内构建 Action；GitLab 从相同源码构建产物，独立测试分支保留 VERSION.json、SOURCE_SHA 与 SHA256SUMS 校验。没有把旧 dist 的结果当作新代码结果。
- 模型覆盖：OpenAI gpt-5.4-nano / gpt-5.4-mini，mini 分别测试显式 `reasoningEffort=none` 和不传该参数的默认配置；GitHub 另测 DeepSeek deepseek-chat。
- 初始夹具有库存边界和收据漏算两个问题；增量只新增取消订单的重复恢复库存问题；随后修复三个问题。另有仅重命名局部变量的干净改动。

## 真实流程结果

| 场景 | 结果 | 证据 |
|---|---|---|
| GitHub OpenAI 组合工具初审 | 通过：摘要、发布说明、两条准确行级意见；实际执行 shell 和只读工具 | [run 52480354017](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52480354017) |
| GitHub DeepSeek 无 shell、干净改动 | 通过：三个只读工具实际调用，摘要完成，0 条行级误报 | [PR #478](https://github.com/CodesSentinels/ai-reviewer-test/pull/478)、[run 52480361567](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52480361567) |
| GitHub none 配置增量审查 | 未通过：发现新增问题，但同时把旧库存问题重发到新文件 | [run 52481025276](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52481025276) |
| GitHub 默认推理配置初审 | 通过：两个预置问题均准确识别 | [run 52482922478](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52482922478) |
| GitHub 默认推理配置增量审查 | 未通过：只把旧库存问题发到新文件，未指出本轮预置的取消订单问题 | [run 52483409267](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52483409267) |
| GitHub 修复后复审 | 三个旧业务问题停止新增；同轮新增一条工作流误报，见后文 | [run 52481674736](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52481674736) |
| GitHub 原生行级 help 命令 | 通过：权限检查、ACK、命令执行与线程回复完成 | [回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/477#discussion_r5083609595)、[run 52482073324](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52482073324) |
| GitHub 原生行级追问 | 未通过：只读工具没有当前 HEAD，读取失败后回答旧实现 | [回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/477#discussion_r5083628203)、[run 52482429632](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/52482429632) |
| GitLab 初审 | 通过：摘要、描述更新、两条准确行级 discussion；full 记录两个文件均 complete | [pipeline 3259058324](https://gitlab.com/CodesSentinels/ai-reviewer/-/pipelines/3259058324) |
| GitLab 干净改动 | 通过：完整审查与摘要完成，0 条行级意见 | [MR !3](https://gitlab.com/CodesSentinels/sub-g6/ai-reviewer-test-sub/-/merge_requests/3)、[pipeline 3259058724](https://gitlab.com/CodesSentinels/ai-reviewer/-/pipelines/3259058724) |
| GitLab 增量审查 | 未通过：发现新增问题，同时把旧库存问题重发到 cancellation.ts:4 | [pipeline 3259067344](https://gitlab.com/CodesSentinels/ai-reviewer/-/pipelines/3259067344) |
| GitLab help 命令 | 通过：真实 Note Hook 分发并回复一次 | [回复](https://gitlab.com/CodesSentinels/sub-g6/ai-reviewer-test-sub/-/merge_requests/3#note_4594364434)、[pipeline 3259067481](https://gitlab.com/CodesSentinels/ai-reviewer/-/pipelines/3259067481) |
| GitLab 修复后复审 | 通过：新运行记录 findings=0，审查文件 complete；恢复为 base 内容的两个文件不再作为净变更候选 | [pipeline 3259076609](https://gitlab.com/CodesSentinels/ai-reviewer/-/pipelines/3259076609) |
| GitLab shell / lint 强制关闭 | 通过：CI 显式传 true，生效配置仍为 false；审查工具只有三个只读工具 | [初审日志](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19379940081) |
| GitLab 真实 full 记录严格回放 | 通过：status=pass，模型与平台 mismatch 均为 0，writes / findings 比较一致 | results.json 中 strict_replay |

## 确认的问题

### F1 / P2：GitHub 评论上下文没有回填 HEAD，新增只读工具失效

在 #477 修复库存代码后，真实行级追问要求判断当前 HEAD 是否允许买完库存。实际代码为 `requested > available`，相等时应返回 0；Bot 却回复当前实现仍是 `requested >= available`，会抛错。

[错误回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/477#discussion_r5083628203)；[对应 HEAD 代码](https://github.com/CodesSentinels/ai-reviewer-test/blob/9ef5787/functional-tests/live-9d2470f/inventory.ts#L4)。日志记录：

```text
[local_shell] checkout=unknown, tracked files clean
[code_tools] read_file ... → error: file not found at head commit
[code_tools] list_directory {"path":""} → error: HttpError: Not Found
```

接线原因已经核对：GitHub 评论事件在 `src/platform/github-execution-context.ts:136-137` 留空 base/head；conversation 虽然查询了当前 PR，却没有更新工具读取的全局执行上下文；`src/review-tools.ts:141`、`:184` 仍直接使用空的 `ctx.headSha`。本次 `src/model-config.ts:673` 在 shell 打开时也提供只读工具，使缺口进入默认组合路径；上一个提交在 shell 打开时不提供这些 API 工具。

应在评论工具执行前绑定当前 PR 的真实 HEAD，并补充评论事件读取 PR 新文件、读取修复后文件的集成回归。不能只依赖模型自行改用 shell。

### F2 / P2：增量审查把已审查的问题挂到无关新文件

初审已经在 inventory.ts:4 发出库存边界意见。第二次提交只新增 cancellation.ts；该函数没有调用 reserveInventory。

随后出现：

- GitHub none：[旧库存问题被挂到 cancellation.ts:4](https://github.com/CodesSentinels/ai-reviewer-test/pull/477#discussion_r5083560599)。
- GitHub 默认推理：[同样重报并挂错文件](https://github.com/CodesSentinels/ai-reviewer-test/pull/479#discussion_r5083679802)；本轮未指出新函数重复加 reserved 的问题。
- GitLab API-only：[同样的旧问题被挂到 cancellation.ts:4](https://gitlab.com/CodesSentinels/sub-g6/ai-reviewer-test-sub/-/merge_requests/2#note_4594362443)。

这在两个平台、两档推理配置和不同工具组合下均复现。当前其他文件变更上下文、逐文件定位及去重没有挡住这类结果。关联新增接线在 `src/review.ts:790`、`:1560`；尚未用旧源码做同条件模型 A/B，因此不将全部质量差异断言为本次改动独有，但当前分支的增量验收明确失败。

应区分本轮增量与已审查上下文，发布前校验意见所属文件并做跨文件去重，再补录制回归用例。

### F3 / 发布阻塞：已提交的 dist 不是本次源码产物

`node scripts/check-dist-fresh.js` 退出码为 1。三个 bundle 均记录 `72cd65617f169564b08e845f9640472add176eb2`，之后已有 6 个提交、28 个打包输入文件变化。直接引用当前分支的已提交 dist，不等于运行本次修改。

本次真实测试都先从固定的 9d2470f 源码构建，再执行；没有修改源仓库里已提交的 dist。合并或发布前应重新打包并通过 dist 新鲜度检查。

## 另一个质量观察

none 配置的修复后审查声称 `pull_request_review_comment` 缺少 PR 上下文，会导致工作流表达式失败：[意见](https://github.com/CodesSentinels/ai-reviewer-test/pull/477#discussion_r5083592451)。随后相同工作流通过真实行级事件成功执行 help 并回复，直接反证了这条意见。将其记录为单条模型误报，不单凭这一条认定为源码回归。

## 自动化回归及边界

- 根目录：183 个测试套件通过，4,335 项测试通过；4 个套件 / 13 项既有跳过，0 失败。
- evals check：310 项通过、0 失败；harness 类型检查通过。覆盖工具组合、预算、进程清理、快照与严格回放、评测报告分组等。
- 真实 GitLab 记录严格回放 status=pass，模型与平台 mismatch 均为 0。报告仍有一条生效配置 hash 不同的提示，已原样保存在 results.json，不隐藏此限制。
- Google 没有做真实密钥调用；联网搜索在本次在线审查中关闭。没有把自动化替身测试算成这些能力的真实平台验收。
- 未逐个在线重跑全部既有命令、权限组合和外部 lint 工具；这些主要由现有自动化回归覆盖。因此不能声称所有旧逻辑绝对不受影响。

## 环境与收尾

旧 GitLab Runner 没有领取任务，初期流水线排队；临时容器曾遇到 Docker Hub 镜像检查 EOF 和模型 TLS 出网失败。随后使用缓存镜像并沿用本机已有代理，真实审查才完成。这些属于测试环境失败，没有计为产品审查成功。

临时 Webhook、Trigger、Runner 和新增测试分支保护已删除，临时令牌文件已清除。保留 PR / MR、测试分支、流水线日志和 artifacts 供复核；没有合并测试 PR / MR，没有更改 GitHub / GitLab 默认分支，也没有覆盖原测试目录里的未提交文件。

**验收建议：先修复 F1、F2，更新 dist，再按这组真实场景复测。**
