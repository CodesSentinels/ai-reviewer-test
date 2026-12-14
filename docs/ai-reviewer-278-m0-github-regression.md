# ai-reviewer #278 M0 GitHub 回归

2026-12-14。测试分支 `test/ai-reviewer-278-m0-regression`。上游固定 `develop` 提交 `fcd8975f1bf97d4f319f18f957dec1f5a3d65247`。GitHub CI 从该提交重新打包并检查 `dist/SOURCE_SHA`，覆盖 M0 原始改动及后续的 OSS Brotli、分片上传改动。 [上游任务 #278](https://github.com/CodesSentinels/ai-reviewer/issues/278) · [压缩和分片改动 #294](https://github.com/CodesSentinels/ai-reviewer/pull/294)

本轮修改点、PR 与运行证据也已记录到 [测试仓库 issue #357](https://github.com/CodesSentinels/ai-reviewer-test/issues/357)。

## 真实 PR

| PR | 业务改动 | 在线断言 |
| --- | --- | --- |
| [#354](https://github.com/CodesSentinels/ai-reviewer-test/pull/354) | 库存预留，SKU 合并、库存不足的原子性、捕获与过期归还 | OpenAI 初次审查 5 条 finding，增量审查 0 条。两条 `full` 记录均通过 schema 校验和逐字回放。相同 HEAD 重开时去重。与首次审查同一 job 的传输探针实测了 Brotli 单次 PUT 和 5 片上传。 [首次](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49233806828) · [增量](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49234294989) · [重开](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49235025813) |
| [#351](https://github.com/CodesSentinels/ai-reviewer-test/pull/351) | 冷链调度，承运商切换、重试、幂等 | DeepSeek 实审 9 条 finding，`web_search` 降级为只读代码工具，测试价格与 cached tokens 有记录。`metadata` schema 和源码、模型输出、平台写参数边界通过。 [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49233795205) |
| [#352](https://github.com/CodesSentinels/ai-reviewer-test/pull/352) | 发票清算，整数分、部分付款、退款、事件去重 | 目标分支 `run_record: off` 生效，审查正常完成且无成功上传。 [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49233806819) |
| [#355](https://github.com/CodesSentinels/ai-reviewer-test/pull/355) | 复用同一可运行清算用例 | 指向本机测试端口，成功触发录制失败路径。PR 审查仍成功，无成功上传。 [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49233810427) |
| [#353](https://github.com/CodesSentinels/ai-reviewer-test/pull/353) | 复用同一可运行清算用例 | 采样率 0，审查正常完成且无成功上传。 [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49233807965) |
| [#356](https://github.com/CodesSentinels/ai-reviewer-test/pull/356) | 复用同一可运行清算用例 | GitHub 托管录制开关关闭，审查正常完成且无成功上传。 [运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49233877760) |

三个业务用例分别用 Node 内置测试器验证。GitHub 的业务 job 执行 PR 代码，审查 job 从目标分支加载验收脚本。审查 job 把成功上传到 OSS 的字节临时保存在 runner 内，验证完 JSON 与回放后由 runner 清理。试验使用显式测试单价。原始快照和报告保留在本地或 runner 临时目录。

## 修改点与验证证据

| 修改点 | 真实 PR | 确定性补充证据 |
| --- | --- | --- |
| M0-0、M0-4 契约与版本，平台读写参数及返回值，记录/快照落盘、提示词哈希、环境白名单 | #354、#351 | `review-run-contract`、`run-record`、`run-record-writes`、`run-record-check` |
| M0-1、M0-10 独立子进程、并发、超时、逐字比对、错误退出码、无平台转发 | #354 | `replay-cli`、`replay-sample`、`replay-platform`。另用新版本并发重放旧 PR [#346](https://github.com/CodesSentinels/ai-reviewer-test/pull/346) 的 3 条真实记录。 |
| M0-1b 全部调用改为显式上下文 | 上游计划允许延后 | 当前实现通过子进程隔离。 |
| M0-2、M0-2a 计算与发布拆分，状态 sink，固定排序与截断，HEAD 检查，行为黄金基线 | #354、#352 | `review-golden`、`review-compute-publish`、`review-deterministic-order`、`review-head-freshness`、`review-plan-types`、`run-review`、`snapshot-review`。覆盖全量、增量、命令、HEAD 过期、模型失败、最小写入与外部 lint。 |
| M0-3 平台录制/回放、调用缺失、写入结果复用 | #354 | `recording-platform`、`replay-platform`、`run-record-writes`。 |
| M0-5 默认关闭、档位、概率、托管开关、录制失败、事件过滤与重开去重 | #354、#351、#353、#355、#356 | `run-recording`、`run-record-oss`、`main.characterization`。 |
| M0-5b 目标分支 opt-out、配置读取失败保护 | #352、#354 | `repo-config`、`run-recording`。 |
| M0-6 ChatResult、运行级和逐文件调用、工具轮次、五种 endState、截断不解析 | #354、#351 | `bot-chat-result`、`model-call-recording`、`router-model-client`、`run-recording`。 |
| M0-7、M0-7b 模型 JSON、默认、错误配置、apiKeyRef、OpenAI / Responses 兼容网关 / DeepSeek、历史重发与工具降级 | #354、#351 | `model-config`、`router-model-client`、`bot-chat-result`。兼容网关和失败响应由本机模拟 HTTP 测试复现。 |
| M0-7a GitHub 工具链与 ncc 打包 | 所有用例 | `npm run lint`、`npm run build`、`npm run package:github`。 |
| M0-8 tokens、cached tokens、价格、无价格、Job Summary、上报失败降级及环境隔离 | #354、#351 | `cost`、`usage-report`。 |
| M0-9 finding 路径、提交 SHA、起止行、排序、可选证据 | #354、#351 | `run-record-findings`、`review-deterministic-order`。 |
| M0-11 本地与 OSS 切换、目录布局、保留期、清理作用域和下载筛选 | #354、#351、#355 | `run-record-store`、`run-record-oss`。本地和过期清理用临时目录及模拟 OSS 断言。 |
| M0-11b、#294 V4、Brotli、压缩阈值、超时、分片重试/合并/取消、禁止覆盖、下载解压和重复下载跳过 | #354、#355 | `run-record-oss`。真实 PUT 按实际请求阶段断言；读权限、模拟失败、取消和覆盖保护分别记录。 |
| M0-12 真实两档数据边界、源码探针、假密钥、敏感环境及错误脱敏 | #354、#351、#355 | `run-record-data-boundary`、`run-recording`、`run-record-check`、`run-record-oss`。 |

## 执行结果

- 本地和 GitHub 各通过上游测试 29 套、865 项。GitHub bundle 从指定源码构建成功。`src/replay` 行覆盖率 93.79%，分支覆盖率 85.61%。GitHub 上的 ESLint 测试显式使用上游配置，避免读取外层测试仓库配置。 [GitHub 回归运行](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49234851363)
- 三套业务用例 9 个测试通过，其中库存 PR 的增量提交新增 1 项测试。
- 六条真实 PR 均有机器人审查。首次审查、库存增量和同一 HEAD 重开的 GitHub 工作流均通过。
- 旧版 OSS 录制的 3 条 `full` 样本用当前提交并发回放全部通过。修改 finding 哈希会判定差异，删除配对快照会判定输入错误，两条负例均返回退出码 1。
- OSS 线上下载和生命周期依照已有验收。本轮继续以 M0 代码逻辑为主，读写协议异常、解压、清理保护由确定性测试覆盖。

复现时，从本仓库执行 `bash functional-tests/reviewer-278-m0/run.sh upstream <独立上游 checkout>`。下载本轮 OSS 记录后，也可以执行 `bash functional-tests/reviewer-278-m0/run.sh records <独立上游 checkout> <记录根目录>`。
