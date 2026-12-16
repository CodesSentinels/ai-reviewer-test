# GitHub 回测证据

基线 v0.3.0-rc.3 / `1abc4304f86d54ff534089500a18720b3d01ab56`。测试仓库 main 的 R9/R10 已固定同一 SHA，GitHub App 的 owner 和 repositories 包含两个目标仓库。

- `node scripts/check-dist-fresh.js` 三个 bundle 均通过，SOURCE_SHA 为 `4f8fe587`。
- 全量单测允许本地回环后，4,080 通过，1 失败，13 跳过。失败为 `bundle-licenses.test.ts` 的 webpack stats 许可证覆盖断言，当前工作区 stats 含 `@ai-sdk/provider-utils`。单测结果独立于平台实测。
- A14 按最新验收和本轮决定等 #332 合入后执行，当前待测。
- B6 为 GitLab 提交排序专项，GitHub 不适用。
