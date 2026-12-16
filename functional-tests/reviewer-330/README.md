# Issue #330 的 GitHub 发布回测

Reviewer 固定在 v0.3.0-rc.3（`1abc4304f86d54ff534089500a18720b3d01ab56`）。执行记录在 [RESULTS.md](RESULTS.md)。问题、验收条件和 A14 的补充决定见 [ai-reviewer issue #330](https://github.com/CodesSentinels/ai-reviewer/issues/330)。

## 运行

1. 在 `CodesSentinels/ai-reviewer-test` 检出 `test/ai-reviewer-330-github`。本机需要 Git、已登录的 GitHub CLI 和 Node.js 24。
2. 在分支根目录运行 `GH330_INSTANCE=r12 bash functional-tests/reviewer-330/probes.sh open core`。把 `core` 换成下表的探针名称，每轮使用新的实例名。使用同一实例名运行后续的 `advance`、`merge-base`、`resume`、`release` 和 `inspect`。
3. 打开 PR 的 Actions。每次运行的 `reviewer330-evidence-*` 工件包含 reviewer revision、探针 head/base、任务地址、摘要/评论 ID、已审 SHA、OSS 对象和请求数量、断言结果。取消的运行以 GitHub 的任务结论、时间和取消后 PR 的 API 状态取证。
4. A4、A5、A6 使用 PR 顶层评论，走测试仓库 `main` 的 R10。需要测试分支模型或录制配置的命令使用 PR **Files changed** 里的行级评论，走 R11。命令回复也在对应的行级讨论中。

测试工作流仅接收本测试仓库内的 `test/330/` 探针。工作区只检出测试分支和固定 reviewer，探针文件通过 GitHub API 读取。模型和用量目标在 Runner 回环接口上运行。OSS 模拟服务使用独立对象前缀，保存并重新读取实际发送的对象字节。B11 连接真实 OSS，用现有写入凭据。运行结束发布脱敏断言和计数。测试项目内的 B3/B15 仅执行写死的 `printf` 和环境变量存在性判断，使用合成模型密钥。

## 用 #333 的 develop 产物复测 B4

`test/ai-reviewer-330-github-dist333` 仅用于固定 reviewer `478943c50eef8c1ae7bec3f09318421084bc4944` 的复测。使用独立的实例名和探针目录，等待每个 GitHub 任务完成后执行下一行。

```bash
export GH330_SUITE=test/ai-reviewer-330-github-dist333
export GH330_REVIEWER_LABEL='develop 478943c'
export GH330_INSTANCE=dist333-repeat
bash functional-tests/reviewer-330/probes.sh open core
bash functional-tests/reviewer-330/probes.sh advance core added
bash functional-tests/reviewer-330/probes.sh advance core repeat
```

## A 组

| ID | 探针及操作 | 验收证据 |
|---|---|---|
| A1 | `core` 新建 PR | 自动运行，恰好一条摘要，至少一条固定行评，已审 HEAD 正确 |
| A2 | `core` 首次审完后运行 `advance core added` | 对比两次工件中的摘要 ID 和更新时间 |
| A3 | 同 A2 | 起点为上次 HEAD，模型只收到 `added.js` 的深度审查 |
| A4 | 在 `core` 顶层评论发 `@ai-reviewer help` | 命令返回成功，留存评论和回复 ID |
| A5 | 用 `gh run rerun RUN_ID -R CodesSentinels/ai-reviewer-test` 重跑同一个 help 任务 | 两次 attempt 使用同一评论 ID，后一次日志显示重复，回复仍一条 |
| A6 | 请对测试仓库只有 Read 权限、且非 PR 作者的账号在 `core` 顶层评论发 `@ai-reviewer review` | 核对账号有效权限、拒绝回复、`FORBIDDEN`，无新增审查 |
| A7 | `core` 多次运行 | 摘要和行评作者为 GitHub App，摘要原地更新，能识别已有行评 |
| A8 | `command` 初始处于暂停。对 `probe330/review.js` 第 2 行发 `@ai-reviewer review` | 自动运行跳过。命令触发实际审查，repo tree 为 PR head，只读工具读到探针源码 |
| A9 | `core` 和成功的命令运行 | 退出码为 0，日志无运行时错误 |
| A10 | 打开 `burst` 后，等 H1 的 commit status `reviewer-330/burst` 显示 pending。立即执行 `advance burst h2`、`advance burst h3` | 用真实 Actions 时间核对连续推送、取消及最后的 H3 工件。最终只有一条摘要，含 H3 的已审 SHA 和独有行评 |
| A11 | 打开 `stale`，在暂停的 H1 PR 第 2 行发 `@ai-reviewer review`。等 H1 状态显示 pending，运行 `resume stale` 和 `advance stale h2`，等 H2 审完，执行 `release stale` | 比较 H2 完成和 H1 放行时间，确认摘要 ID、更新时间、已审 SHA 和行评 ID 无回退 |
| A12 | 打开 `overlap`，等模型显示 pending，对第 2 行发 `@ai-reviewer review`，命令结束后执行 `release overlap` | 核对授权命令有应答，自动运行只发布一次，最终摘要只有一条 |
| A13 | 打开 `cancel`，等模型显示 pending，用 `gh run cancel` 取消。先留存当前摘要，再用 `gh run rerun` 重跑同一个任务 | 原任务取消，取消时无已审 HEAD；同一 HEAD 重跑完成，清除进行中横幅，行评只发一次 |
| A14 | 等 #332 合入后，在其合入 SHA 上运行 `npm ci && npm test -- --runInBand __tests__/review-partial-failure.test.ts` | 按 issue 的明示例外，核对 GitHub/GitLab 两种写入语义。首条只发布一次，第二条无法送达时视为成功，已审 HEAD 保留，摘要可见提示及隐藏待补记录正确。单独记录 SHA |

## B 组

| ID | 探针及操作 | 验收证据 |
|---|---|---|
| B1 | `core` | 三类文件路径跳过并记录原因 |
| B2 | `readonly` | `readonly.js` 连续超过 8 轮，日志涵盖 read_file、list_directory、search_code |
| B3 | `tools` | 9 次 shell 工具请求后，模型收到不带工具的结论请求，记录中的文件结束状态为 complete |
| B4 | `core`，完成 A3 后执行 `advance core repeat` | 原始评论的稳定 finding ID 隐藏于 HTML 注释。模型重新评估同一行，已有评论 ID 保持且只出现一次 |
| B5 | `merge`，首次审查后运行 `merge-base merge` | 先更新目标分支并合入 PR 头，再追加 PR 提交。日志显示因增量夹带目标分支提交改走全量，模型仍未审目标分支独有文件 |
| B6 | GitLab 专项 | GitHub 不适用 |
| B7 | `core` | 两个覆盖变量为空，日志和模型实际请求吻合旧模型名 |
| B8 | `tools`、`bad-light`、`bad-heavy` | 两个变量替换后台模型；分别给两个变量非法 JSON，入口 ConfigError，模型和写操作皆为 0 |
| B9 | `router` | 真实 Mastra Model Router 链路发 Chat Completions，摘要及深度审查发布，用量大于 0 |
| B10 | `core` | `RUN_RECORD` 未设置，零 OSS 请求和对象 |
| B11 | `large` | 400 KB 合成源码文件 × 4，记录和快照实际写入 OSS；快照使用 Brotli、多片成功并完成上传 |
| B12 | `hosted-off` | 托管 Runner，full 及采样 1，只撤掉托管许可；零请求、零对象 |
| B13 | `optout`、`invalid-config` | 目标分支分别配置 `off` 和 `full`；前者停止写入，后者告警并上传 |
| B14 | `core`、`tools`、`usage-failure` | 无端点不上报，有端点按响应计数。端点返回 503 只告警，审查正常 |
| B15 | `tools` | shell 输出证明用量地址变量不存在，日志不含端点全地址 |
| B16 | `tools` | GitHub Job Summary 使用模型变量中的显式单价，显示非零用量和金额 |
| B17 | `core` 首次和增量 | 真实写调用中固定行评每次仅送达所需的数量，最终摘要在行评之后更新 |
| B18 | `metadata` | 只有运行记录。全部解压检查对照源码、PR 正文、模型原文和模拟密钥，错误回显也不可泄漏 |
| B19 | `full` | 同样的回显设置，运行记录与快照均可读，源码存在，模拟密钥不出现，错误中出现脱敏标记 |
| B20 | `optout` | 目标分支为 `run_record: off`，PR 删除配置，审查成功且没有请求和对象 |
| B21 | `config-error` | 真实 GitHub job 的目标分支 .ai-reviewer.yml 读取被注入 503。日志验证该分支，零 OSS 写入 |
| B22 | `oss-denied`、`oss-timeout`，和 `core` 关闭录制对照 | 分别以 403、请求 deadline 模拟 OSS 故障；审查成功、发布正常且存储无悬空记录 |
| B23 | `command`，同 A8 | 采样率 1、托管许可开启及 full 录制配置均有效。命令触发实际审查，该次命令无 OSS 请求和对象 |

基线前置检查包括三个 bundle 新鲜度、upstream 全量测试、测试库 main 固定 SHA 和 App scope。上游新增环境变量按配置名称及空值行为核对。GitHub 专项的 `legacy` 探针独立运行 v0.2.1，和 rc.3 的 `core` 空变量结果对照并分别记录 revision。GitLab 的产物、MR、Runner 与私有云发布状态引用 issue 的独立平台证据。
