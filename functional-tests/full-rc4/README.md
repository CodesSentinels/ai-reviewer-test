# ai-reviewer v0.3.0-rc.4 完整功能回归

版本固定为 `478943c50eef8c1ae7bec3f09318421084bc4944`。真实平台范围为 GitHub 和公网 GitLab。evals、录制回放和打包独立验收。自建 GitLab 实例不在本分支的用例清单中。公网 GitLab 的现有探针项目托管在 gitlab.com，可见性为 Private。

## 查进度

```bash
node functional-tests/full-rc4/coverage.mjs
node functional-tests/full-rc4/coverage.mjs FT-055
node functional-tests/full-rc4/coverage.mjs B4
node functional-tests/full-rc4/coverage.mjs --json
```

`legacy-catalog.tsv` 继承测试库 `191d00342441dc5f2f745dde7fa7d06d87744419` 上的 226 条 FT 用例定义，历史结论不带入。各 FT 的前置条件和夹具见[固定版本的用例目录](https://github.com/CodesSentinels/ai-reviewer-test/tree/c58424f424405ef83d478b92d103a6e8df1bda8f/functional-tests/ai-reviewer-fixtures)。适用范围为 GitHub 197 格、公网 GitLab 219 格。GitLab 的替代场景以既有 GitLab 清单和实际能力为准。 `supplemental.tsv` 补上 #330 现有 A1–A14、B1–B26、工程门禁和 evals 入口。FT 与发布矩阵有重合，分别统计。

`evidence.tsv` 按用例、平台保存本轮的状态、验证方式、完整 SHA、证据链接和可解释判定。CLI 拒绝重复、未知用例和跨版本证据。端到端、指定模拟验收、局部验证分开记账。完整矩阵的通过数以实际逐格证据为准。

## 执行入口

| 模块 | 入口 |
|---|---|
| 根包 | [GitHub 全量测试](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49756145216) |
| evals | [GitHub 类型检查、单测与 fixtures/mock 回放](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49756154608) |
| GitHub 原生模型与工作流 | [PR #412](https://github.com/CodesSentinels/ai-reviewer-test/pull/412) |
| GitHub 受控模型、权限与录制 | [原探针脚本](../reviewer-330/README.md)，固定目标分支 `test/ai-reviewer-330-github-dist333` |
| 公网 GitLab 原生 MR | [MR !49](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/49) |
| lint-only 与实际 lint 工具 | [CI 执行真实工具和外部报告 schema 检查](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49766019398) |

GitHub 评论类用例需要作者、Write、Triage、Read 或外部账号。GitLab 需要对应的平台角色。参与者只在独立探针 PR/MR 中操作。外部模型/录制环境的结果用脱敏的数据和链接取证。

命令解析探针使用专用 PR/MR。脚本发出真实评论并打印用例 ID 与评论 ID，可将某一用例作为第四个参数单独重试。

```bash
bash functional-tests/full-rc4/command-probe.sh github CodesSentinels/ai-reviewer-test 400
bash functional-tests/full-rc4/command-probe.sh gitlab 84620932 49
```

Nuxt 测试项目在 Node 24 下用以下入口构建和启动。已在临时检出中验证首页返回 HTTP 200。

```bash
npm install --legacy-peer-deps --no-package-lock
npm run build
node .output/server/index.mjs
```

GitLab 事件解析可以用固定版 bundle 和合成载荷本地复现。该入口断言真实进程的退出码和诊断。

```bash
node functional-tests/full-rc4/gitlab-payload-probe.mjs /path/to/ai-reviewer/dist/gitlab-trigger/index.js
```

路径过滤夹具可写入本地测试分支，或生成 GitLab Commit API 请求。两种入口使用相同的 `dist`、`generated`、PNG 和普通源码样本。

```bash
node functional-tests/full-rc4/path-filter-fixture.mjs directory /path/to/test-checkout
node functional-tests/full-rc4/path-filter-fixture.mjs gitlab test/rc4/path-filter
```

Studio 回归使用合成快照和两组本机实验。准备依赖后，可用固定版 `ai-reviewer/evals` 检出复跑。生成器用不同的临时数据库保存回放和配对实验。配对报告文件用于验证报告库的预览和下载。

```bash
fixture=$(mktemp -d)
evals_checkout=/path/to/ai-reviewer/evals
node functional-tests/full-rc4/studio-fixtures.mjs "$evals_checkout" "$fixture"
env -i PATH="$PATH" PORT=4217 EVALS_ROOT="$fixture" \
  EVALS_DATASET_DIR="$evals_checkout/fixtures/mock" EVALS_HOST=127.0.0.1 \
  npm --prefix "$evals_checkout" run studio
```

```bash
node functional-tests/full-rc4/studio-probe.mjs http://127.0.0.1:4217
```

GitLab B4 和 B5 可使用本机模型夹具。启动命令、隧道及 CI 变量见[本地 mock 模型](LOCAL-MOCK.md)。

## 已复现的发布阻塞

GitHub 的 B4 / FT-055 在 rc.4 仍然重复发布相同 finding ID。首次、普通增量和重复发现使用同一固定 SHA。 [B4 复测证据](../reviewer-330/RESULTS.md#b4-在-develop-478943c-上复测)


## 当前验收状态

- GitHub 的 #330 矩阵为 38 项通过、1 项失败。失败项为 B4。A14 和其他指定模拟用例按 Issue 的验收方式记录。B25 在原生 PR 上验证了成功审查会删除旧作废提示。先前对 #419 的重跑已完成实际删除，旧验收器从初次事件读取过期的暂停状态而误报。[原生 B25 证据](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49759979879) · [验收器修正](https://github.com/CodesSentinels/ai-reviewer-test/commit/329fcb7f4e95a6d3c92be0ccd10fffb1ad4648f4)
- 公网 GitLab 已在 !49 验证自动和增量审查、同一摘要原地更新、顶层和行级命令、重投去重和恢复后自动审查。同时验证了连续增量从最近已审 SHA 开始，默认过滤 Markdown 和测试文件，close 和隔离分支的 merge 都跳过模型。仍待需要独立配置的模型、录制及故障场景。[真实 MR](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/49) · [重复事件 job](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19028497589)
- 本地干净检出中，根包 4,120 通过、14 跳过，evals 264 通过。evals 的 Studio HTTP、fixtures/mock 回放与人工标注已取证，真实外部模型、OSS 和部分交互保留为局部验证。详见 `evidence.tsv` 的 mode 和 details。
- A6 在两个平台通过。GitHub Read 账号和 GitLab Reporter 账号均收到 `FORBIDDEN`，作业均未进入审查阶段。GitLab 当前部署标为 `514579e`，与 rc.4 同平台产物的 `SHA256SUMS` 有 8 项完全一致，差异仅在 `VERSION.json` 和 `dist/gitlab-trigger/SOURCE_SHA`。可执行文件、资源和 CI 配置的哈希一致。[GitHub 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49999927407) · [GitLab 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19068456911) · [GitLab rc.4 产物校验](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19027760260)

2026-12-18 的 GitHub 路径和文件变更回归使用 Runner 内的合成模型，正常完成摘要及行评发布。公网 GitLab 通过 ignore 和旧 HEAD Webhook 跳过。两端早期原生作业出现测试模型连接错误。恢复 GitLab mock 后，!55 的审查恢复、默认过滤和摘要发布均通过。[GitHub 路径](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50209255862) · [GitHub 文件变更](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50209890423) · [GitLab 旧事件](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19103211179) · [GitLab 过滤补测](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19106859115)

公网 GitLab 的 B4 和 B5 均通过。!54 在追加提交后保留唯一行评，GitLab 渲染的可见文本隐藏了原始 finding ID。!56 检测到增量中的一个目标分支提交，退回全量审查，排除了目标分支独有的文件，并在摘要记下最新 HEAD。两条作业使用先前核对过可执行文件和 CI 配置哈希一致的 `514579e` 部署。[GitLab B4 首条行评](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/54#note_4518021601) · [GitLab B4 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19106837541) · [GitLab B5 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19106830001)

公网 GitLab 的 !57 按原始提交顺序逐次触发审查。FT-080 通过，删除文件进入摘要阶段并跳过行级审查。FT-081 部分通过，内容完全一致的重命名作业成功且没有新增行评，纯重命名时无文件可审查的跳过诊断标为 `ERROR`，摘要保留上一已审提交。随后带有源码修改的作业照常更新摘要。FT-058 通过，规则值从 `100` 改为 `150` 后恢复为 `100`，修改和回退均在同一摘要中记录已审提交。[GitLab MR !57](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/57) · [删除作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107161727) · [重命名作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107181539) · [修改作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107202118) · [回退作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107222160) · [最终摘要](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/57#note_4518109525)

公网 GitLab 的 A10 在 !60 通过。机器人发布「审查进行中」后连续推送 H2 和 H3，两个 Webhook 均在 H1 作业结束前送达。H1 在发布前发现 HEAD 已变为 H3 并丢弃结果，H2 以 `EVENT-012` 跳过过期事件。H3 审查独有文件 `rc4-a10/h3.mjs`，原摘要去掉进行中提示，已审状态只记录 `84015cd`。[GitLab MR !60](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/60) · [H1 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107410544) · [H2 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107417092) · [H3 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107418777) · [唯一摘要](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/60#note_4518191253)

公网 GitLab 的 A12 在 !64 通过。作者在自动审查进行中对同一 HEAD 发出一次 `@ai-reviewer review`。命令作业在 GitLab 等待同一资源，自动作业结束后执行并回复，全程无额外模型调用。命令前后的唯一摘要、已审 HEAD 和唯一行评均一致。[GitLab MR !64](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/64) · [自动作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107789079) · [命令评论](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/64#note_4518286293) · [命令作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107811927) · [机器人回复](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/64#note_4518293808) · [摘要](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/64#note_4518285566) · [唯一行评](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/64#note_4518288522)

公网 GitLab 的 A13 在 !61、!62 复现失败。!61 的普通取消期间仍发布了行评和摘要。!62 的目标分支把 mock 并发设为 1。该次模型计算已发起并收到响应，GitLab 在 **07:11:02.505 UTC** 确认为已取消。机器人在 **07:11:17.289 UTC** 发布行评，并在 **07:11:19.378 UTC** 把 `dd27667` 标为已审。同一 pipeline 中重跑原提交时，`EVENT-013` 跳过已审 HEAD。[普通取消 !61](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107655290) · [取消作业 !62](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107717726) · [取消后行评](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/62#note_4518265099) · [取消后摘要](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/62#note_4518262201) · [同一 HEAD 的重跑](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107759617)

公网 GitLab 的 B7 通过。固定 rc.4 的作业 19028510951 从旧 `openai_*` 配置解析出轻量 `gpt-5.4-nano` 和重量 `gpt-5.4-mini`，实际调用统计与配置一致并完成审查。B8 通过。配置新模型变量后的真实作业切换到 `mock-light` 和 `mock-heavy` 并发布结果。用隔离项目的真实 MR 和 GitLab CI 作业令牌补跑非法轻量与重量模型配置，均返回 `ConfigError`，模型调用和 MR 写入均为零。[非法轻量模型](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19108342672) · [非法重量模型](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19108360576) · [旧配置作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19028510951) · [新变量作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107789079)

公网 GitLab 的 B17 在 !65 通过。首次和增量作业分别在第 3 行和第 38 行发布一条新行评，随后更新同一条摘要。第三次提交再次触发第 38 行的发现，作业记录 `submit-dedup`，两条原行评 ID 保持一致，摘要记录最终 HEAD。[首次作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107947553) · [增量作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107968212) · [重复发现作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107996831) · [最终摘要](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/65#note_4518324280)

复核 Issue #330 引用的公网 GitLab 原始作业后，B2 和 B14 通过。B2 覆盖三种只读工具，受控模型连续发出 11 次 `read_file`，之后仍发布了行评。B14 的成功对照上报 17 条，故障对照收到 HTTP 500 后告警，审查仍完成。默认配置作业无用量上报。B10 通过。!51 提供真实 MR 的默认关闭对照，隔离 GitLab CI 在配置 HTTPS OSS 计数端点且 `RUN_RECORD` 未设置时，观察到零请求和零对象。[三种工具及默认配置](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19067276953) · [11 次工具调用和上报成功](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19069071681) · [HTTP 500 对照](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19069202010) · [Issue 回测记录](https://github.com/CodesSentinels/ai-reviewer/issues/330#issuecomment-7799930469)

A11 的 GitLab.com 取证受原 reviewer 的 `resource_group: ai-reviewer-mvp` 限制。!60 验证旧结果被丢弃，!64 验证后发作业等待同一资源。新的隔离项目已有受保护的流水线和探针 MR。GitLab 拒绝创建项目访问令牌，真实并发发布仍缺专用 bot。[旧结果作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107410544) · [后发作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107811927) · [GitLab 资源组说明](https://docs.gitlab.com/ci/resource_groups/) · [隔离流水线分支](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/isolation-harness) · [隔离 MR !1](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/merge_requests/1)

B15 按 Issue #330 对 GitLab.com 标为不适用，实际作业日志也确认触发器的模型 shell 被强制关闭。[Issue #330](https://github.com/CodesSentinels/ai-reviewer/issues/330) · [GitLab shell 日志](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107789079)

隔离项目 `CodesSentinels/subgroup/sub-project` 在 GitLab 托管 Runner 上通过十一组 Router 与录制对照。CI 对 rc.4 的 GitLab adapter 使用合成 MR 数据，在本机 HTTPS OSS 服务上验证压缩、分片、对象内容、脱敏、零写入和失败降级。B9、B11、B13 和 B18–B23 记录为部分通过，仍需补齐各项对应的真实 MR 发布或实际 OSS 验证。[隔离测试入口](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/isolation-harness/regression) · [GitLab 流水线](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/pipelines/3216943917) · [Router 与录制作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19108559156) · [OSS 超时作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19108559157)

配置回归在 GitHub #428 和 #429 验证了 `disable_release_notes`、`disable_review`、机器人图标和名称、仓库排除规则及 `max_files`。#428 从 4 个符合过滤规则的文件中审查 2 个，原始 PR 描述保持一致。#429 对同一个确定会产生行评的改动发布摘要，行评数为零。[GitHub 配置作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50259332739) · [GitHub 摘要模式作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50259346383)

GitLab !69 的真实作业从目标分支加载 `exclude`，跳过指定文件，其他源码继续审查，行评落在真实新增的第 3 行。!68 的真实空 diff 直接跳过，模型调用、摘要及行评均为零。GitLab 运维变量在隔离 Runner 上通过合成发布对照，五项保留为部分通过。[GitLab 排除作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19109830973) · [GitLab 空 diff 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19109784240) · [GitLab 运维变量对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19109874220)

旧用例 FT-072 的包含规则在 rc.4 的 GitHub Action 和 GitLab CI 配置中均无外部入口，仓库配置仅支持用 `exclude` 收窄审查范围。`catalog-platform-overrides.tsv` 的 `-` 将该格标为当前版本两平台均不适用，保留历史用例定义。[GitHub 旧字段对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50258893248) · [GitLab 旧字段对照](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19109754015)

GitHub FT-058 在 #430 通过。金额规则 `100 → 150 → 100`，两次增量均审查规则文件。最后的文件与基线一致，四次作业均保留原摘要 7836075670 和原行评 4975396506。最后一次是同一回退 HEAD 的重跑，作业识别该提交已审并跳过。[首次审查](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50264948161) · [修改](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50265074380) · [回退](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50265226127/attempts/1) · [回退重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50265226127/attempts/2)

GitLab !70 的重复暂停与两种误提及通过。两条独立 `pause` 分别返回已暂停和已处于暂停，MR 描述只保留一块相同的暂停状态。邮箱和相似用户名各自触发真实评论事件，两次均以 `no bot mention` 结束，未调用模型、回复或添加 reaction。[首次暂停](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/70#note_4519083743) · [重复暂停](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/70#note_4519091554) · [邮箱提及](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19110951227) · [相似用户名](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19110976356)

GitHub 的空 diff 在 #431 通过。源分支只有一个空提交，GitHub Files API 返回零个文件。固定 rc.4 作业以 `files is null` 跳过，模型调用、顶层评论和行评均为零。[空 diff PR](https://github.com/CodesSentinels/ai-reviewer-test/pull/431) · [审查作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50266252929)

GitLab !70 的暂停期间增量、应答反应、摘要命令和重复恢复均通过。暂停时推送 H2，自动作业跳过。由 MR 作者给出 `review` 后才开始增量审查，保留原行评并发布新行评，命令收到 🚀 确认。`summary` 更新原摘要，并保留已有行评与已审提交列表。两次 `resume` 只生成一次启用状态变更。[暂停期间推送作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19111003143) · [手动增量审查](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19111025381) · [摘要作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19111065844) · [首次恢复](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/70#note_4519142559) · [重复恢复](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/70#note_4519149882)

GitLab !70 恢复自动审查后，用真实 bot 登录名 `@Codesentinel-Review-Bot help` 触发命令，作业执行 `help` 并回复命令列表。[命令作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19111173680) · [机器人回复](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/70#note_4519156838)

GitHub #432 在真实审查中丢弃越界行、合并相似发现，并将带行号的建议差异转换为 GitHub 可展开的代码块。增量审查保留原有未解决行评。#433 将 30 条候选限制为 5 条，发布的都是严重或重要问题，审查正文记录省略的 25 条。重跑同一提交后，5 条行评、摘要和审查记录的 ID 均保持一致。[建议修复](https://github.com/CodesSentinels/ai-reviewer-test/pull/432#discussion_r4975560763) · [增量对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50267878967) · [上限作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50268473873/attempts/1) · [同提交重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50268473873/attempts/2)

GitLab !71 解析了相对路径、Nuxt 别名及目录 `index.ts` 的转发导出。!72 找到 `src/tariff/index.ts` 的 Vue 调用方，并在可选导入无法解析时完成审查。两次作业均把确实有调用方的非 `src` 目录 `index.ts` 误判为入口文件，FT-174 和 FT-179 记录为部分通过。合成模型用来验证分析流程和发布行为，模型能否解释签名及返回语义变更仍待测试。[GitLab !71 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19111320756) · [GitLab !72 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19111441795)

GitHub #434、#435 和 #436 使用同一处算费改动验证依赖分析。基线找到相对导入、Nuxt 别名和目录转发的三处引用，实际只对改动的第 3 行发布行评。关闭依赖分析后，仍发布摘要和第 3 行行评。将扫描上限设为 1 后，作业从 57 个候选中只读取一个外部文件并找到引用。配置通过各探针的独立目标分支生效。[基线作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50268905240) · [关闭依赖分析](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50269074003) · [扫描上限](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50269091617)

2026-12-21 在 GitHub #442–#444 用相同变更验证简单改动和 LGTM 开关。默认分类跳过局部变量重命名，启用简单改动审查后会把它发给模型。关闭 LGTM 时两处均无行评，开启后发布两条。#446 验证缺模型密钥、未捕获异常和未处理 Promise 拒绝均退出 1，未知事件退出 0，修改真实 PR 标题未启动新审查。[默认作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50712877260) · [启用简单改动作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50712884586) · [启用 LGTM 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50712892441) · [运行时作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50713948520)

GitHub #445 和 GitLab.com 隔离流水线均验证模型在 429、503 或超时时重试，恢复后正常发布行评。两端均复现部分成功时的重试遗漏。模型空响应或返回非法 JSON 会留下未完成文件；同一轮里其他文件成功后，再投递同一 HEAD 会按已审跳过，失败文件没有重试。GitLab 另验证了只有一个失败文件时，重跑会再次调用模型。[GitHub 初次审查](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50712900688/attempts/1) · [GitHub 同提交重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50712900688/attempts/2) · [GitLab Runner 对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167092341)

GitLab.com 的 !76 和 !77 使用公共 reviewer 的 `develop.eae5309`。!76 的五次模型调用均遇到连接错误，!77 后续取消。这两条真实 MR 没有记入固定 rc.4 的通过数。旧 HEAD 的隔离 CI 验证通过，FT-056 和 FT-274 仍标为部分通过，待固定版本的真实 MR 作业取证。[!76 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19166990956) · [!77 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19166991942) · [固定版隔离分支](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/fault-regression-1221)

GitHub #449 和 GitLab.com 隔离流水线验证了平台 compare API 第一次返回 503 后会重试。同批审查中一条行评被拒时，另一条行评及摘要均保留，失败发现各自降级为带原文件和行号的顶层评论。GitHub 先经历批量拒绝，再逐条发布。GitLab 逐条发布，只有拒绝的行评转成顶层 note。[GitHub 比较与发布作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50716481754) · [GitHub 顶层评论](https://github.com/CodesSentinels/ai-reviewer-test/pull/449#issuecomment-7899912940) · [GitLab 比较与发布作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167331773)

GitHub #448 的真实作者评论触发 `resolve`，正常线程使用真实 GraphQL 写入，只对另一条线程注入权限拒绝。真实回复显示 1 条成功和 1 条权限失败，GraphQL 查询确认最终状态。#450 的受控命令回放再次得到同一结果。GitLab 在合成 MR 中也验证 1 条成功和 1 条失败，并确认真人线程未更新。GitLab 回复的内层信息准确显示 403 权限失败，外层却标为「其他错误」。GitLab 的 FT-061、FT-114 和 FT-115 记录为部分通过。[GitHub 原生作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50716368595) · [GitHub 真实回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/448#discussion_r4996469995) · [GitHub 命令回放](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50717069897) · [GitLab 命令对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167331773)

GitHub #451 与 GitLab.com 隔离流水线覆盖了行评追问、真人线程提及、普通评论、自评论、多轮对话和长上下文。显式提及会触发真实 GitHub 回复，普通留言和自评论均跳过。两平台的普通行级追问携带代码 diff，起始评论和前序回复没有进入模型请求，长线程中的最近补充也未保留。GitLab 的根评论对照能实际截断历史并保留最近内容。[GitHub 首轮](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50717985151) · [GitHub 多轮](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50718105626) · [GitHub 长线程](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50718231630) · [GitLab 对话作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167492703)

同一条行级追问的重复投递会再次调用模型并重复回帖。GitHub #451 的首次和重跑保留两条真实评论。GitLab 固定版也在合成行评事件中复现，顶层事件重投没有重复发布。[GitHub 首次回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/451#discussion_r4996540409) · [GitHub 重跑回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/451#discussion_r4996552197) · [GitLab 重投对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167492703)

由真实评论触发的缺失 diff 探针移除该事件的 hunk，同时返回空文件 diff。固定 Action 直接告知无法定位关联代码，零模型调用。GitLab 隔离作业验证了相同的保护行为。[GitHub 缺失 diff 回复](https://github.com/CodesSentinels/ai-reviewer-test/pull/452#discussion_r4996560774) · [GitLab 对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167492703)

GitHub #455–#457 将无业务密钥的 ESLint 作业与审查作业分开。lint job 读取 PR HEAD，持凭据的审查 job 运行经过核对的目标分支和固定 reviewer，仅下载 JSON 工件。无报告对照发布两条行评。提供真实 ESLint 报告后，两条意见在第 3 行合并成一条，保留两段原意见和规则归因。完整工件含文件数、变更行计数与耗时，PR 摘要却将这些字段渲染为 undefined，已复现统计缺陷。[无报告对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50719389483) · [合并行评](https://github.com/CodesSentinels/ai-reviewer-test/pull/455#discussion_r4996596796) · [完整工件作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50719494708) · [摘要统计](https://github.com/CodesSentinels/ai-reviewer-test/pull/457#issuecomment-7900339453)

GitHub 与 GitLab.com 的独立 lint CLI 均运行真实工具，无 ESLint 或 TypeScript 配置时仍保留 Biome 发现。注入安装退出 23 或 ESLint 版本探测超时后，CLI 仍生成合法报告。GitHub 另验证了显式 `eslint_version: 9.39.1` 的实际安装与结果版本。GitLab 固定 trigger 强制关闭内置 lint，实际不加载通过环境变量提供的外部报告，FT-204 暂时受阻。GitLab 独立 CLI 的结果记录为部分通过。[GitHub 工具作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50719682628) · [GitLab 独立工具作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167666289) · [GitLab trigger 限制](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167666288)

GitHub 实测了 1、12、81 文件的 PR。独立 reviewer 作业耗时分别为 27、28、28 秒，模型调用分别为 5、28、92 次，记录经代理的 GitHub API 请求 21、29、14 次。模型使用受控端点，耗时包含 Runner 步骤。12 文件对照的模型请求与文件读取实际并发峰值均为 2。将 max_files 设为 4 后优先审查四个源码文件，摘要列出 8 个未处理文件。小 PR 重跑同一 HEAD 没有模型请求或评论写入。[小 PR](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723118643/attempts/1) · [中等 PR](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723372966) · [文件上限](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723134110) · [大 PR](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723140962) · [同提交重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723118643/attempts/2)

包含 80 个新增文件和 1 个修改文件的大 PR 只发布摘要，并记录已审 HEAD。下一次普通推送只审一个新增 diff，恢复行评，原摘要 ID 保持一致。GitLab.com 固定 Runner 的合成 MR 得到对应结果。GitLab 小、中、大三档的时间为 reviewer 进程时间，真实 MR 环境的端到端耗时待补。[GitHub 后续增量](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723375330) · [GitLab Runner](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19168100800)

GitHub #463 的 Files API 返回 305 个实际变更文件，Compare API 返回 300 个。首次摘要展示 300 个文件，并单独报告 296 个被 max_files 排除，另外 5 个 Compare 未返回的文件没有在摘要中注明。作业日志记录截断。后续专门修改其中一个遗漏文件时，增量审查正确发布该文件的行评，继续使用首次摘要。[首次截断对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723614720) · [遗漏文件的后续增量](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723749654)

GitHub 两种 debug 配置均在 reviewer 原始日志上验证模型和平台报错的脱敏，认证值、令牌、模型密钥及敏感 URL 参数值均未出现，普通请求编号仍保留。工作流的 `GITHUB_TOKEN` 仅有三项必要权限，实际发布了摘要和行评。中文探针也验证了 PR 正文内的发布说明和原正文保留。[debug=true](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50724629764) · [debug=false](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50724635080) · [中文摘要、行评和发布说明](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50724762598)

GitLab.com 托管 Runner 使用 Node 24 运行固定 trigger 的六组合成事件。缺少模型配置、未捕获异常及未处理 Promise 拒绝返回 1，无关事件返回 0，均无模型调用或 MR 写入。两种 debug 配置通过凭据值脱敏检查。GitHub 和 GitLab 的日志仍保留带遮罩的 `Authorization` 字段，因此 FT-231 记为部分通过。GitLab 的语言路由及合成发布已验证，真实 MR 发布待补。[GitLab 作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19168215080)

GitHub #412 重复暂停和恢复分别只变更一次状态。邮箱和相似用户名在 dispatcher 均返回 no bot mention，未回复也未添加 reaction。真实 help 提及得到回复，含机器人提及的实际 Bot 回复触发一次跳过的作业。GitHub 陈旧任务已验证在写入前被拦截，直接重投陈旧自动事件待补。[暂停回执](https://github.com/CodesSentinels/ai-reviewer-test/pull/412#issuecomment-7901164943) · [恢复回执](https://github.com/CodesSentinels/ai-reviewer-test/pull/412#issuecomment-7901219554) · [邮箱对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50725723747) · [相似用户名对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50725736152) · [Bot 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50725790483)

GitHub #469 的真实 reopened 事件启动固定 reviewer，已审 HEAD 被去重，模型、摘要和行评均无重复写入。GitLab.com 托管 Runner 验证固定 trigger 对陈旧 update 零写入，对携带旧 HEAD 的 reopen 使用最新 HEAD 执行增量并原地更新摘要。[GitHub 重开](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50725999679) · [GitLab 对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19168318274)

GitHub #470 与 GitLab.com 隔离作业对照了四种模型输出。标准行范围格式无论是否放入 Markdown 代码围栏，都能在第 2 行发布；裸 JSON 和带围栏的 JSON 都未生成行评，已有行评和摘要仍发布。FT-225 明确指定带围栏的 JSON，因此两端记为失败。两个平台也在 Runner 内检查原始审查日志的已配置虚构模型凭据，GitHub 额外检查审查实际使用的安装令牌，结果均未出现其原值。[GitHub 格式与日志作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50740357095) · [GitLab 格式与日志作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19170336678)

GitHub 行级 help 禁用确认表情时正常回复，Reactions API 返回空，日志仍显示发送了早期确认。默认配置的对照有 rocket。GitLab.com 合成 MR 在禁用确认后仍设置独立的 thumbsup 完成标记。相同顶层 help 事件重投后两端均保留单一回复，行级自由问答重复投递仍会重复回复。GitLab 合成 bot 自评论被忽略，真实固定版事件待补。[GitHub 禁用作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50740450366) · [GitHub 默认对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50725749100) · [GitHub 重投](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50725749100/attempts/2) · [GitLab 对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19170336678) · [GitHub 行级重投](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50717985151/attempts/2) · [GitLab 行级重投](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167492703)

GitHub #471 和 #472 分别以各自 HEAD 获取仓库树，模型请求中只含各自独有的调用方。#471 验证了 Vue 单文件组件调用、新增参数、数值改为对象的返回值。受控模型收到源代码差异与正确的调用方，并实际发布对应行评。#472 的可选动态导入无法解析，固定 reviewer 仍找到有效的调用方并发布摘要和行评。签名和返回语义用例的真实模型独立识别仍待补。[签名、返回值与 Vue](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50741047143) · [不可解析的动态导入](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50741057488)

GitLab.com 托管 Runner 上，固定 trigger 默认读取两个调用方，禁用依赖分析时零仓库树读取和零调用方读取，上限设为 1 时仅有一个调用方进入模型提示。三组均成功写入合成摘要和行评。[GitLab 依赖设置对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19170456516)

本轮可运行的测试代码位于探针目标分支，受控模型服务、审查工作流与断言都在分支中。[GitHub 格式和确认表情探针](https://github.com/CodesSentinels/ai-reviewer-test/tree/test/ai-reviewer-330-github-dist333-formats-1221/functional-tests/reviewer-330) · [GitHub 跨文件探针](https://github.com/CodesSentinels/ai-reviewer-test/tree/test/ai-reviewer-330-github-dist333-dep-contracts-1221/functional-tests/reviewer-330) · [GitLab 格式和确认表情探针](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/formats-ack-1221/regression) · [GitLab 依赖设置探针](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/dependency-settings-1221/regression)

GitHub 与 GitLab.com 的托管作业运行同一份十三项权限对照。子进程使用虚构凭据和回环 API。低权限作者可触发增量、全量和摘要。暂停、恢复及解决讨论均要求写权限。权限接口返回 403 或 404 时，作者的摘要和全量请求均被拒绝，模型与审查结果写入为零。明确无权限的非作者也被拒绝。[GitHub 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50747268716) · [GitLab 作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171149935) · [GitHub 探针代码](https://github.com/CodesSentinels/ai-reviewer-test/tree/test/rc4/permission-matrix-1221/functional-tests/permission-matrix) · [GitLab 探针代码](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/permission-matrix-1221/regression)

GitHub #412 与 GitLab.com !49 的真实历史回执验证了作者命令。GitHub 的真实权限拒绝提示使用 write 和 read。合成角色验证覆盖了 GitHub Triage 与 GitLab Reporter 的 configuration，以及 GitHub Read 与 GitLab Guest 的 help。缺少相同真实账号条件的条目保留部分通过。[GitHub 摘要回执](https://github.com/CodesSentinels/ai-reviewer-test/pull/412#issuecomment-7765291968) · [GitLab 全量回执](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/49#note_4497605487) · [GitHub 权限术语](https://github.com/CodesSentinels/ai-reviewer-test/pull/412#issuecomment-7798446510)

GitHub #412 已完成真实 Triage 和 Read 正向对照。masonwood-bytes 的 REST 角色为 Triage，在旧 permission 字段显示 read 的情况下仍获得配置。syzhangzhinan 的角色为 Read，收到帮助和权限说明。两位均为非 PR 作者，固定 rc.4 原生作业均成功。[Triage 配置回执](https://github.com/CodesSentinels/ai-reviewer-test/pull/412#issuecomment-7904486764) · [Triage 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50748269857) · [Read 帮助回执](https://github.com/CodesSentinels/ai-reviewer-test/pull/412#issuecomment-7904371992) · [Read 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50747481602)

固定版在 GitHub 与 GitLab.com 托管作业上验证了搜索工具和来源参数随开关生效。受控搜索响应只把来源域名写入行评。提供者返回搜索失败及降级文本时，摘要和该文件的行评保留。提供者以 HTTP 400 拒绝搜索请求时，摘要和其他文件的行评保留，受影响文件没有自动切换到无搜索模式重审。FT-182 因此记录为部分通过。搜索返回和写入均使用隔离平台与受控模型。[GitHub 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50750885282) · [GitLab.com 作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171699166)

GitHub 的固定 Action 打包和无真实凭据运行分属两个作业。隔离 shell 对照验证了普通输出、超时、输出预算及虚构值脱敏。GitLab trigger 强制不提供 shell 工具，因此启用后才有意义的 FT-184 至 FT-186 仅适用 GitHub。FT-183 常规对照在两平台均无声明和执行记录。固定版源代码的执行边界缺少对禁用设置的独立校验，FT-183 保留部分通过。[固定版源码](https://github.com/CodesSentinels/ai-reviewer/blob/478943c50eef8c1ae7bec3f09318421084bc4944/src/bot.ts) · [GitHub 工具探针代码](https://github.com/CodesSentinels/ai-reviewer-test/tree/test/rc4/tool-options-1221/functional-tests/tool-options) · [GitLab.com 工具探针代码](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/tool-options-1221/regression)

状态隔离对照在合成 PR 和 MR 中预置了另一平台的暂停状态和摘要。固定版两端的 pause 只更新本平台的正文区块，summary 只创建本平台的摘要。另一平台状态及摘要逐字保留，真实双标记 PR/MR 待补。此前 GitLab.com 的固定版 Runner 也已逐次比对子进程原始日志与实际配置的虚构 GITLAB_PAT，两者没有匹配。[GitHub 状态作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50751574709) · [GitLab.com 状态作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171780201) · [GitLab 凭据日志作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19170336678)

GitLab.com 托管 Runner 的固定版输出探针使用受控模型和合成 MR。默认跳过被分类为简单改动的局部变量重命名。启用简单改动审查后两文件均进入逐行阶段。仅打开 LGTM 发布时各文件第 2 行各出现一条评论。行号对照只保留第 8 行，建议 diff 的加减行格式保留，模型行号前缀被移除。[GitLab 输出作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171876373) · [探针代码](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/review-output-1221/regression)

评论上限为 5 时，30 条候选按严重级别保留 3 条 critical 和 2 条 major。同一 HEAD 重投无模型调用和重复写入。相似发现合并后仍引用另一处位置。日志记录生成、发布、截断数量，合成 MR 摘要只展示常规摘要。真实固定版 MR 上的相同评论上限与去重对照待补。既有真实 !45 的 6 个部署运行工件与固定 rc.4 哈希一致。真实模型识别了第 16 行的循环边界错误，平台 Markdown 渲染确认修复建议保留增删行。[GitLab 输出作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171876373) · [真实循环边界行评](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/45#note_4497077907)

GitLab 身份作业核对了用户指定的 GitLab.com subgroup 项目、完整 rc.4 提交校验和及多级项目路径。合成 bot 名不一致时告警，三种无效 host 设置均在发出请求前结束。真实历史作业的 CI_JOB_TOKEN 明确报告角色和写入限制，身份查询收到 401。上游 develop 解析为 `eae5309c22ad780ab174af16f796aebb57bf391a`，本轮 reviewer 固定于 rc.4 `478943c50eef8c1ae7bec3f09318421084bc4944`。[项目与 host 校验](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171942463) · [真实 CI_JOB_TOKEN 作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19108360576) · [上游 develop 提交](https://github.com/CodesSentinels/ai-reviewer/commit/eae5309c22ad780ab174af16f796aebb57bf391a)

GitLab.com 的独立 lint 作业使用固定 rc.4 构建的共享组件。Semgrep 1.95.0 在启用后命中本地规则，更换规则后找不到匹配。显式版本覆盖使真实 ESLint 9.39.1 和 Semgrep 1.95.0 与报告版本一致。报告解析器拒绝无效顶层结构，过滤非法路径、严重级别和行列号，将 501 条记录截为 500 条。两条关联同一 lint finding 的模型意见合并，保留两段原文和独立意见。固定 GitLab trigger 仍禁止内置 lint、未读取外部报告，相关 MR 端到端用例保留部分通过或受阻。[Semgrep 作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172130028) · [ESLint 作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172130027) · [报告和合并作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172130026) · [可运行探针](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/tree/test/rc4/gitlab-lint-components-1221/regression/lint-components)

GitLab.com 的固定 trigger 使用合成评论历史验证了速率限制。第 10 条 help 获准，第 11 条产生 RATE_LIMITED 回执和重试时间，两个独立范围对照仍正常回复。真实 MR 对照待补。[速率限制作业](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172154045)

固定 rc.4 的 GitHub workflow 安全套件 52 项断言通过，覆盖只读扫描作业、审查作业检出可信默认分支和 JSON 工件隔离。GitLab.com 固定 trigger 收到合成 fork MR Open Hook 后前置拒绝，零平台请求；同仓库对照照常完成身份和项目预检后由受控的无效模型配置结束。真实 fork PR/MR 和工件的端到端证据仍待补。[GitHub 工作流检查](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50755041309) · [GitLab fork 对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172232723) · [GitLab 独立报告校验](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172130026)

[独立 PR #473](https://github.com/CodesSentinels/ai-reviewer-test/pull/473) 只测试 Issue #330 B1。四个测试文件、逐文件判定和实际 GitHub 行评位于同一 PR 或其关联作业。[通过作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/51025210883/job/157535287728) · [行评](https://github.com/CodesSentinels/ai-reviewer-test/pull/473#discussion_r5014920908)

固定 rc.4 的发布判断、版本阻塞项和性能取证范围已汇总到[发布验收报告](RELEASE-ASSESSMENT.md)。

完整项目验收仍在进行。`coverage.mjs` 默认打印分组数量，`--json` 可查尚无证据的适用用例。
