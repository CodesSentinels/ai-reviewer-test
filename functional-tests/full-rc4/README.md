# ai-reviewer v0.3.0-rc.4 完整功能回归

版本固定为 `478943c50eef8c1ae7bec3f09318421084bc4944`。真实平台范围为 GitHub 和公网 GitLab。evals、录制回放和打包独立验收。私有 GitLab 不在范围。

## 查进度

```bash
node functional-tests/full-rc4/coverage.mjs
node functional-tests/full-rc4/coverage.mjs FT-055
node functional-tests/full-rc4/coverage.mjs B4
node functional-tests/full-rc4/coverage.mjs --json
```

`legacy-catalog.tsv` 继承测试库 `191d00342441dc5f2f745dde7fa7d06d87744419` 上的 226 条 FT 用例定义，历史结论不带入。适用范围为 GitHub 198 格、公网 GitLab 223 格。GitLab 的替代场景以既有 GitLab 清单和实际能力为准。 `supplemental.tsv` 补上 #330 现有 A1–A14、B1–B26、工程门禁和 evals 入口。FT 与发布矩阵有重合，分别统计。

`evidence.tsv` 按用例、平台保存本轮的状态、验证方式、完整 SHA、证据链接和可解释判定。CLI 拒绝重复、未知用例和跨版本证据。端到端、指定模拟验收、局部验证分开记账。完整矩阵的通过数以实际逐格证据为准。

## 执行入口

| 模块 | 入口 |
|---|---|
| 根包 | [GitHub 全量测试](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49756145216) |
| evals | [GitHub 类型检查、单测与 fixtures/mock 回放](https://github.com/CodesSentinels/ai-reviewer/actions/runs/49756154608) |
| GitHub 原生模型与工作流 | [PR #412](https://github.com/CodesSentinels/ai-reviewer-test/pull/412) |
| GitHub 受控模型、权限与录制 | [原探针脚本](../reviewer-330/README.md)，固定目标分支 `test/ai-reviewer-330-github-dist333` |
| 公网 GitLab 原生 MR | [MR !49](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/49) |
| lint-only 与实际 lint 工具 | 当前测试分支的 Reviewer full rc.4 platform checks 工作流 |

GitHub 评论类用例需要作者、Write、Triage、Read 或外部账号。GitLab 需要对应的平台角色。参与者只在独立探针 PR/MR 中操作。外部模型/录制环境的结果用脱敏的数据和链接取证。

## 已复现的发布阻塞

B4 / FT-055 在 rc.4 仍然重复发布相同 finding ID。首次、普通增量和重复发现使用同一固定 SHA。 [B4 复测证据](../reviewer-330/RESULTS.md#b4-在-develop-478943c-上复测)
