# ai-reviewer v0.3.0-rc.4 完整功能回归

版本固定为 `478943c50eef8c1ae7bec3f09318421084bc4944`。真实平台范围为 GitHub 和公网 GitLab。evals、录制回放和打包独立验收。自建 GitLab 实例不在本分支的用例清单中。公网 GitLab 的现有探针项目托管在 gitlab.com，可见性为 Private。

## 查进度

```bash
node functional-tests/full-rc4/coverage.mjs
node functional-tests/full-rc4/coverage.mjs FT-055
node functional-tests/full-rc4/coverage.mjs B4
node functional-tests/full-rc4/coverage.mjs --json
```

`legacy-catalog.tsv` 继承测试库 `191d00342441dc5f2f745dde7fa7d06d87744419` 上的 226 条 FT 用例定义，历史结论不带入。各 FT 的前置条件和夹具见[固定版本的用例目录](https://github.com/CodesSentinels/ai-reviewer-test/tree/c58424f424405ef83d478b92d103a6e8df1bda8f/functional-tests/ai-reviewer-fixtures)。适用范围为 GitHub 198 格、公网 GitLab 223 格。GitLab 的替代场景以既有 GitLab 清单和实际能力为准。 `supplemental.tsv` 补上 #330 现有 A1–A14、B1–B26、工程门禁和 evals 入口。FT 与发布矩阵有重合，分别统计。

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

## 已复现的发布阻塞

B4 / FT-055 在 rc.4 仍然重复发布相同 finding ID。首次、普通增量和重复发现使用同一固定 SHA。 [B4 复测证据](../reviewer-330/RESULTS.md#b4-在-develop-478943c-上复测)


## 当前验收状态

- GitHub 的 #330 矩阵为 38 项通过、1 项失败。失败项为 B4。A14 和其他指定模拟用例按 Issue 的验收方式记录。B25 在原生 PR 上验证了成功审查会删除旧作废提示。先前对 #419 的重跑已完成实际删除，旧验收器从初次事件读取过期的暂停状态而误报。[原生 B25 证据](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49759979879) · [验收器修正](https://github.com/CodesSentinels/ai-reviewer-test/commit/329fcb7f4e95a6d3c92be0ccd10fffb1ad4648f4)
- 公网 GitLab 已在 !49 验证自动和增量审查、同一摘要原地更新、顶层和行级命令、重投去重和恢复后自动审查。同时验证了连续增量从最近已审 SHA 开始，默认过滤 Markdown 和测试文件，close 和隔离分支的 merge 都跳过模型。仍待需要独立配置的模型、录制及故障场景。[真实 MR](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/49) · [重复事件 job](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19028497589)
- 本地干净检出中，根包 4,120 通过、14 跳过，evals 264 通过。evals 的 Studio HTTP、fixtures/mock 回放与人工标注已取证，真实外部模型、OSS 和部分交互保留为局部验证。详见 `evidence.tsv` 的 mode 和 details。
- A6 在两个平台通过。GitHub Read 账号和 GitLab Reporter 账号均收到 `FORBIDDEN`，作业均未进入审查阶段。GitLab 当前部署标为 `514579e`，与 rc.4 同平台产物的 `SHA256SUMS` 有 8 项完全一致，差异仅在 `VERSION.json` 和 `dist/gitlab-trigger/SOURCE_SHA`。可执行文件、资源和 CI 配置的哈希一致。[GitHub 作业](https://github.com/CodesSentinels/ai-reviewer-test/actions/runs/49999927407) · [GitLab 作业](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19068456911) · [GitLab rc.4 产物校验](https://gitlab.com/CodesSentinels/ai-reviewer/-/jobs/19027760260)

完整项目验收仍在进行。`coverage.mjs` 默认打印分组数量，`--json` 可查尚无证据的适用用例。
