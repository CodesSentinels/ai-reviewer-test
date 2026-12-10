# ai-reviewer #278 GitHub 验收

本轮以 `CodesSentinels/ai-reviewer-test` 的 GitHub PR 为真实审查入口，覆盖 #278 的 M0、M1。M0 固定上游 `develop` `27880220a9390f94132819751c454cdf64ea9ec4`，M1 固定 PR #285 `ca9c0e7c24bae699da5dc7fe57d251890e433d53`。M1-11 的实现保留在 `feat/m1-11-compare`，固定 `dc4252fdbbd2f79074b391068a78afe5ed4b1652` 补测。 [任务清单 #278](https://github.com/CodesSentinels/ai-reviewer/issues/278) · [M1 跟进 #284](https://github.com/CodesSentinels/ai-reviewer/issues/284) · [M1 PR #285](https://github.com/CodesSentinels/ai-reviewer/pull/285)

## GitHub Runner 用例

测试 PR 使用本仓库的 `test/ai-reviewer-278-probe-*` 源分支。审查工作流固定检出上游 Action 与 PR 目标版本，用现有 Actions 变量和 `OSS_ACCESS_KEY_ID`、`OSS_WRITE_ACCESS_KEY_SECRET` 写入已有 OSS 前缀。专用目标分支分别测试档位和开关。

| 目标分支 | 预期 |
| --- | --- |
| `test/ai-reviewer-278-m0-m1` | 已配置的 `metadata` 档写入 OSS。打开 PR 后全量审查，推送后增量审查。 |
| `test/ai-reviewer-278-m0-m1-full` | 仅把本仓库的公开测试夹具用于 `full` 档。上传 RunRecord 和快照。 |
| `test/ai-reviewer-278-m0-m1-rate-zero` | 正常审查，日志显示 `not sampled this run`。 |
| `test/ai-reviewer-278-m0-m1-hosted-off` | 正常审查，托管 Runner 无录制。 |
| `test/ai-reviewer-278-m0-m1-optout` | 在目标分支配置 `run_record: off`。正常审查，日志显示仓库退出录制，按 PR 的提交 SHA 核对无 OSS 对象。 |

真实记录按打开、增量推送、重开逐次取证。同时准备有问题的跨文件变更、无 finding 的改动、跳过文件和可识别的源码探针。检查 job 日志的 `run-record: wrote`、档位、实际评论和对应 SHA。

| GitHub 证据 | 观测结果 |
| --- | --- |
| [PR #347 初次 metadata](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48500278186) | 写入 `metadata` 记录，2 条 finding，5 次平台写入。 |
| [PR #347 重开](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48506650601) | 相同 head SHA 被识别为已审，未重复录制。 |
| [PR #346 初次 full](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48500261285) | 写入 `full` 记录及快照，3 条 finding，5 次平台写入。 |
| [PR #346 增量 full](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48500592582) | 写入增量 `full` 记录及快照，1 条 finding，5 次平台写入。 |
| [PR #346 零 finding 增量](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48506818817) | 纯注释改动写入两份 `full` 对象，0 条 finding，3 次平台写入。 |
| [PR #348 抽样率为零](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48500528817) | 审查成功，日志显示 `not sampled this run (rate 0)`。 |
| [PR #349 托管开关关闭](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48500539460) | 审查成功，日志显示 GitHub 托管录制关闭。 |
| [PR #350 仓库 opt-out](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48500541386) | 审查成功，日志显示目标分支的 `.ai-reviewer.yml` 停止录制。 |

从 OSS 控制台下载时，登录有对象读取权限的账号，搜索上述 Actions 日志中的 `run-record: wrote` 获得对象键。下载 `*.full.run-record.json` 和同一运行的 `*.snapshot.json`，文件名保持原样，放入 `functional-tests/reviewer-278/.private/oss-records/full/github/codessentinels/ai-reviewer-test/2026-12-10/`。`metadata/` 下只需要运行记录。命令行方式使用已有 OSS 只读凭证和原 Bucket／前缀，按 GitHub 仓库及日期筛选并保留布局。通过 `HTTPS_PROXY` 访问 OSS 时，在命令前加 `NODE_USE_ENV_PROXY=1`。下例把文件放到 M1 checkout 可直接导入的 Git 忽略目录。

```bash
cd /path/to/m0-checkout
npm run records:fetch -- --repo github/CodesSentinels/ai-reviewer-test \
  --from YYYY-MM-DD --to YYYY-MM-DD --out /path/to/m1-checkout/evals/.mastra-data/private/oss-records
bash /path/to/ai-reviewer-test/functional-tests/reviewer-278/run.sh records "$PWD" \
  /path/to/m1-checkout/evals/.mastra-data/private/oss-records
```

下载结果包含不同录制版本时，先按 `versions.reviewer` 归组，用相同版本回放。记录校验必须验证 schema、两档数据边界和必测场景；复核疑似令牌提示，以及假密钥在两档均未泄露。断言每个 `full` 样本的 findings 与平台写入序列逐字一致。若使用外部 lint 报告，给 `records` 追加 `--require-lint`。最少 10 条样本和 2 个录制日期为原验收手册的建议。

PR #346 的 3 条 `full` RunRecord 和 3 份快照已从 OSS 下载。在录制提交 `ec065caf6d313b8c798780c73976e32f648dff27` 上并行逐字回放，3 条通过，0 条失败，0 条出错。初次审查和两次增量的 4 条 finding、13 次平台写入与录制一致。存储检查无 schema 或布局问题，覆盖全量、增量、仓库配置、工具调用、跳过文件、被丢弃的 finding 和零 finding。扫描提示的两处 PEM 标记来自同一份仓库测试夹具，一处在上下文中，一处在平台读取结果中。原始记录和回放报告保存在 Git 忽略目录。

## 功能与证据

| 编号 | 验收项 | 本轮验证 |
| --- | --- | --- |
| M0-0、M0-4 | 契约、schema、快照与两档记录，序列、hash、版本和输出布局 | 上游回归通过。真实 OSS 的 3 条 `full` 记录与 3 份快照校验通过，`metadata` 记录待下载校验。 |
| M0-1、M0-2a、M0-2、M0-3、M0-10 | 独立进程、七种黄金行为、计算／发布顺序、平台录制／离线回放、逐字比较 | 回归覆盖全量、增量、命令、HEAD 过期、模型失败、最小写入和 lint。打包 CLI 逐字回放 1 个本地合成记录及 3 条 GitHub OSS `full` 记录通过。 |
| M0-1b | 运行上下文显式注入、移除全局 setter | 上游仍采用样本子进程隔离，#278 允许延后。 |
| M0-5、M0-5b | 默认关闭、抽样边界、两档、托管开关、目标分支 opt-out、录制失败仅告警 | 上游回归通过；真实 GitHub 各开关见目标分支表。 |
| M0-6、M0-9 | 五种 `endState`、`chatResult` 及用量、finding 的路径／SHA／行号 | 上游回归与契约测试通过。 |
| M0-7、M0-7b、M0-8 | 模型变量、错误配置、OpenAI／DeepSeek 路由与兼容网关、原生工具降级、cached tokens 与价格 | 模拟路由及费用回归通过。M1 GitHub Runner 已用 OpenAI、DeepSeek 分别完成真实审查。生产配置单价后的用量仍待验收。 [GitHub Actions](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48507591309) |
| M0-7a | TypeScript、lint、三个入口的打包与启动 | 上游 3,949 项回归、lint、build、package、smoke 通过，有 12 项按上游门控跳过。 |
| M0-11、M0-11b、M0-12 | 本地存储、过期清理、OSS 切换与读写边界、假密钥和源码探针 | 上游本地、模拟 OSS、探针测试通过。真实 Bucket 的 `full` 记录下载通过。真实 `metadata` 数据边界、禁止覆盖、删除和生命周期规则待验收。 |
| M1-1、M1-2a | 独立依赖、类型检查、工作流、实验模型与隔离、Mastra 实验 API 对比 | 178 项评测测试通过，8 个样本分别以两组模型运行。 [GitHub Actions](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48504088779) |
| M1-2b、M1-5 | 真实编排的子进程、模型覆盖、并发、单样本超时、tokens／成本上限 | 适配层、子进程及预算回归通过。CLI 模拟回放 8/8，tokens 上限用例退出 2。GitHub CI 上 OpenAI 与 DeepSeek 的真实单样本回放均通过，记录包含真实模型用量。 [GitHub Actions](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48507591309) |
| M1-3 | 历史导入、筛选、幂等、至少 30 个独立 PR | 真实 OSS 样本导入 3 条，契约校验无错误或告警。重复导入新增 0 条。按仓库和 PR 编号去重后覆盖 1 个独立 PR。 |
| M1-4 | 至少 20 个固定 SHA 的植入样本及可定位 ground truth | Schema 验证通过，22 个样本、25 处问题、3 处诱饵，标注待人工复核。 |
| M1-6、M1-7、M1-8 | 分数、异厂商 judge、标注队列和一致率 | 确定性 scorer、judge 模拟响应和一致率回归通过。PR #346 原始记录的 4 条 finding 行号命中率和证据完整度均通过。GitHub 用 OpenAI 审查、DeepSeek 裁判，公开植入单样本精度 0.5、语义召回 1。真实数据集的人工一致率待验收。 [GitHub Actions 重跑](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/48504088779/attempts/2) |
| M1-9 | `json_schema` 审查输出、severity／category 及解析回退 | 上游当前版本缺待验收的结构化审查输出。 |
| M1-10、M1-12 | 按模型与 `endState` 分层的精度、召回、每 PR 成本、P95，以及阈值与最小样本量 | 模拟基线已生成。正式基线及据此制定的阈值待验收。 |
| M1-11、M1-13 | 配对差值、bootstrap 置信区间、样本量提示、配置 hash 与替换 | 在独立上游分支实跑生成模拟配对报告。真实有／无仓库配置配对待验收。 |

## 评测执行

Node 24。各上游版本需用独立 checkout，根目录和 `evals/` 分别按其锁文件安装依赖。模拟验收可运行 `bash functional-tests/reviewer-278/run.sh m0|m1|compare <对应 checkout>`。

正式基线使用 GitHub 上传的 `full` 档快照及 seeded-v1。用 OpenAI 作审查模型、DeepSeek 作固定 judge。同一模型配置中记录单价以产生每 PR 成本。比较有／无仓库配置时，两次均用同一数据集、同一审查模型、同一 judge，仅给第二次加 `--repo-config none`。运行前将输出目录置于 `.mastra-data/private/`；报告可只分享脱敏后的汇总。

```bash
cd /path/to/m1-checkout/evals
npm run dataset:import -- .mastra-data/private/oss-records --name github-278
npm run replay -- --dataset .mastra-data/private/github-278 --impl real \
  --models /path/to/openai-models.json --judge deepseek/deepseek-chat \
  --max-cost "$REVIEWER_COST_LIMIT" --out .mastra-data/private/github-278-runs
```

用同样的参数跑 `datasets/seeded-v1`，合并历史集与植入集的回放生成报告。抽样进入 Review Queue 后记录人工与 judge 一致率。配对分支的 `npm run compare -- --a <实验A> --b <实验B>` 输出差值、95% 置信区间与配对样本数量。
