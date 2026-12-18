# 在 Mac 上启动 GitLab B4 / B5 的 mock 模型

脚本使用 Node.js 内置模块，在本机端口 `8731` 提供 `mock-light`、`mock-heavy` 和非流式的 `/v1/responses`。模型接口使用专用的 `MOCK_MODEL_KEY`。B4 对收据夹具返回固定行评，B5 使用普通合成响应。

## 终端一启动模型

在 `ai-reviewer` 目录运行。以下命令从测试分支读取单个脚本，可保留 `../ai-reviewer-test` 当前检出。

```bash
git -C ../ai-reviewer-test fetch origin test/ai-reviewer-full-rc4
mock_dir=$(mktemp -d)
git -C ../ai-reviewer-test show FETCH_HEAD:functional-tests/full-rc4/mock-model-server.mjs > "$mock_dir/mock-model-server.mjs"
export MOCK_MODEL_KEY="$(openssl rand -hex 24)"
printf '%s' "$MOCK_MODEL_KEY" | pbcopy
node "$mock_dir/mock-model-server.mjs"
```

看到 `Mock model service ready` 后，把剪贴板中的密钥存入 GitLab `CodesSentinels/ai-reviewer` 的 **Settings → CI/CD → Variables**，变量名为 `MOCK_MODEL_KEY`，可见性设为 Masked 或 Masked and hidden。随后可以复制隧道地址。 [GitLab CI/CD 变量](https://docs.gitlab.com/ci/variables/#for-a-project)

## 终端二启动隧道

```bash
brew install cloudflared
cloudflared tunnel --url http://127.0.0.1:8731
```

如果已安装 `cloudflared`，直接运行第二条。保持两个终端运行。终端会显示本次分配的 `https://…trycloudflare.com` 地址。可访问新地址的 `/health` 查看是否返回 `{"ok":true}`。 [Homebrew 安装](https://formulae.brew.sh/formula/cloudflared) · [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

## 设置 GitLab 测试变量

在同一个 reviewer 项目设置以下两个变量。把 `REPLACE` 换成终端二打印的新域名，保留 `/v1`。本服务用于隔离回测。

| 变量 | 值 |
|---|---|
| `AI_REVIEWER_LIGHT_MODEL` | `{"provider":"openai-compatible","name":"mock-light","baseUrl":"https://REPLACE.trycloudflare.com/v1","apiKeyRef":"MOCK_MODEL_KEY"}` |
| `AI_REVIEWER_HEAVY_MODEL` | `{"provider":"openai-compatible","name":"mock-heavy","baseUrl":"https://REPLACE.trycloudflare.com/v1","apiKeyRef":"MOCK_MODEL_KEY"}` |

保存后可以重试 !54 和 !56 的基线作业。成功连接时，终端一会打印 `model=mock-light` 或 `model=mock-heavy` 的调用记录。Quick Tunnel 重开后请同步两项 `baseUrl`。 [GitLab B4 探针](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/54) · [GitLab B5 探针](https://gitlab.com/CodesSentinels/ai-reviewer-test/-/merge_requests/56)

用固定 rc.4 的 Bot 客户端验证了轻模型的摘要分类、重模型的相同 B4 行评、正常对照和 Bearer 鉴权。公网用例以各自基线和后续作业为准。
