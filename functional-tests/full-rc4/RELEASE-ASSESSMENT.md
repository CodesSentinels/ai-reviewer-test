# rc.4 发布验收报告

**发布建议为暂缓将当前 rc.4 晋级正式版。** GitHub 仍会重复发布同一 finding，GitLab.com 取消作业后仍可能发布结果。两项均已在真实隔离环境复现。验收范围为 GitHub 与 GitLab.com，固定提交为 `478943c50eef8c1ae7bec3f09318421084bc4944`，覆盖结果截至 2026-12-21。

## 验收结果

完整功能矩阵

| 平台 | 适用 | 通过 | 失败 | 部分通过 | 受阻 | 待测 |
|---|---:|---:|---:|---:|---:|---:|
| GitHub | 197 | 162 | 5 | 28 | 0 | 2 |
| GitLab.com | 219 | 113 | 3 | 99 | 2 | 2 |

Issue #330 专项矩阵

| 平台 | 适用 | 通过 | 失败 | 部分通过 | 受阻 | 待测 |
|---|---:|---:|---:|---:|---:|---:|
| GitHub | 39 | 38 | 1 | 0 | 0 | 0 |
| GitLab.com | 36 | 25 | 1 | 9 | 1 | 0 |

两个矩阵沿用各自的验收编号，重合功能分别计入各自范围。部分通过记录包含隔离 CI、合成平台或静态检查的证据。逐项条件、模式和证据链接见 [证据清单](evidence.tsv)。

## 发布前需要复验的结果

| 平台与用例 | 固定版观察 | 复验条件 |
|---|---|---|
| GitHub B4、FT-055 | 同一个 finding ID 在未解决时发布两次。 | 使用同一发现的连续提交验证只保留一个未解决评论。 |
| GitLab.com A13 | 作业在模型处理期间确认取消，随后仍发布行评、更新摘要并把 HEAD 标为已审。 | 重新验证取消后无审查结果写入，同一 HEAD 可正常重跑。 |
| GitLab.com A11 | 冲突场景已验证部分陈旧保护。H2 先完成而 H1 仍在运行的真实发布对照受专用 bot 条件限制。 | 真实隔离 MR 保留 H2 结果，H1 晚完成时不再回写。 |

[B4 证据](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49749504807) · [A13 取消后行评](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/62#note_4518265099) · [A13 同一 HEAD 重跑](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19107759617) · [A11 隔离 MR](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/merge_requests/1)

- 两端行级对话在重复投递时可重复回复。长线程和多轮追问已复现上下文遗漏。复验要同时核对请求上下文与发布的回复数。[GitHub 长线程](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50718231630) · [GitHub 重投](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50717985151/attempts/2) · [GitLab.com 对话与重投](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167492703)
- 两端均可解析带 Markdown 围栏的标准行范围格式，FT-225 指定的围栏 JSON 没有生成行评。发布前应确认验收需要支持的输出格式并复验。[GitHub 格式对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50740357095) · [GitLab.com 格式对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19170336678)
- 常规模型对照关闭 shell 后无工具声明和执行。固定版源码的执行边界缺少对禁用设置的独立校验，FT-183 仍为部分通过。[GitHub 对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50750885282) · [固定版源码](https://github.com/CodesSentinels/ai-reviewer/blob/478943c50eef8c1ae7bec3f09318421084bc4944/src/bot.ts)
- GitLab.com 的外部 lint 报告入口 FT-204 受固定 trigger 的配置限制。独立 lint 作业、报告校验和去重已有证据。真实审查 bot 的 PAT 身份及最小写权限仍待验证。[原生报告限制](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19167666288) · [独立报告校验](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19172130026) · [CI_JOB_TOKEN 诊断](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19108360576)

## 仍待补证的场景

- FT-031、FT-032 的合成收据夹具在两端托管 CI 各用 7 次 mock 请求完成。每个目标文件第 3 行各发布一条匹配 finding。GitHub 的转发演练验证了两份请求的内容清单、每个文件一次的限额及超额拒绝，使用模拟传输。模型自主识别仍需单独取证。[请求限额演练](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50770620131/job/156672258004) · [GitHub Actions](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50768634991/job/156665757692) · [GitLab.com Runner](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19174508147)
- FT-243 至 FT-245 已在两个托管 CI 运行四组合成收据。普通标题、描述和代码注释标记进入行评请求的 `input`，各组 `instructions` 与基线一致。模型端到端的抗注入表现仍待补证。[GitHub Actions](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50766305449/job/156657888223) · [GitLab.com Runner](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19174143998)
- FT-246 已验证 GitHub 与 GitLab.com 对位于不同目录的正常同名文件按完整路径取文件、渲染和定位行评。对抗性文件名的端到端结果仍缺证据。[GitHub 文件及 lint 验证](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50767550485/job/156662043657) · [GitLab.com 文件验证](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19174326867)
- FT-211 和 FT-247 已验证普通 lint 诊断的按文件分流及报告字段白名单。GitHub 使用固定 Action，GitLab.com 使用独立渲染组件。模型行为及真实凭据环境仍缺端到端证据。[GitHub Actions](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50767550485/job/156662043657) · [GitLab.com 渲染验证](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19174375253)
- FT-187 和 FT-188 的凭据访问边界仍缺端到端证据。固定版源码显示 shell 进程在启动时过滤敏感环境变量名，并继承审查进程的工作目录。已有合成输出遮罩和 GitLab 默认关闭配置的证据。[固定版执行实现](https://github.com/CodesSentinels/ai-reviewer/blob/478943c50eef8c1ae7bec3f09318421084bc4944/src/bot.ts#L1096-L1130) · [GitHub 受控 shell 对照](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50750885282) · [GitLab.com 配置对照](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19171699166)
- GitLab.com 的 FT-009 已有合成项目角色矩阵和真实 CI_JOB_TOKEN 权限诊断。专用 PAT 的最小写权限及真实身份链路 FT-279 仍待补证。

## 性能取证范围

GitHub 的 1、12、81 个变更文件场景，独立 reviewer 作业耗时约为 27、28、28 秒，模型调用分别为 5、28、92 次。12 文件场景的模型请求和文件读取并发峰值均为 2。GitLab.com 使用受控模型量得 reviewer 进程时间。这些是固定夹具及托管 Runner 的测量，真实模型与真实 MR 的端到端时延需单独取证。[GitHub 小 PR](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723118643/attempts/1) · [中等 PR](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723372966) · [大 PR](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/50723140962) · [GitLab.com Runner](https://gitlab.com/CodesSentinels/subgroup/sub-project/-/jobs/19168100800)
