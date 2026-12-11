# MeowPush GitHub Action

[English](README.md)

在 GitHub Actions 中发送 [MeowPush](https://docs.meowpush.com/zh/) 推送通知或发布频道消息。支持 Linux、Windows、macOS 的 `x64`/`arm64` runner，无需额外配置运行环境。

## 快速开始

### 发送推送通知

1. 在 [MeowPush 账户管理](https://accounts.meowpush.com/applications/) 或 MeowPush App 中创建应用，并选择接收通知的设备或设备组。
2. 复制以 `mpap` 开头的**应用推送密钥**。
3. 打开 GitHub 仓库的 **Settings → Secrets and variables → Actions**，将密钥保存为仓库 Secret `MEOWPUSH_KEY`。

CI 场景推荐使用应用推送密钥：后续可在 MeowPush 中随时调整接收目标，无需改动 workflow（详见 [应用指南](https://docs.meowpush.com/zh/applications/)）。旧版设备密钥和设备组密钥仍保持兼容，但不建议使用。

```yaml
name: ci

on:
  push:

jobs:
  notify:
    runs-on: ubuntu-latest
    permissions: {}
    steps:
      - name: Send notification
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          title: CI 通知
          body: 来自 GitHub Actions 的通知
```

接入已有 job 时，只需复制上面的 `Send notification` 步骤即可。如果不希望通知失败导致整个 workflow 失败，可在该步骤上添加 `continue-on-error: true`，与 `uses` 同级。

### 发布频道消息

1. 在 [MeowPush 频道中心](https://channels.meowpush.com) 进入频道的「发布密钥」页面，复制以 `mpch` 开头的密钥，保存为仓库 Secret `MEOWPUSH_CHANNEL_KEY`。
2. 将该频道下有效主题的 UUID 保存为仓库变量 `MEOWPUSH_CHANNEL_TOPIC_ID`。

将以下步骤加入由 `release` 事件触发的 workflow：

```yaml
      - name: Publish release to channel
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: channel
          key: ${{ secrets.MEOWPUSH_CHANNEL_KEY }}
          topic-id: ${{ vars.MEOWPUSH_CHANNEL_TOPIC_ID }}
          title: 新版本已发布
          body: |
            **${{ github.ref_name }}** 已发布。
            [查看版本详情](${{ github.event.release.html_url }})
          url: ${{ github.event.release.html_url }}
```

### 版本与 v1 迁移

`@v2` 会自动跟随 v2 系列的兼容更新。如需固定版本，可使用具体版本标签（如 `@v2.0.0`）或完整的 commit SHA。

从 `@v1` 升级现有推送 workflow 时，将版本改为 `@v2`，并在 `with` 下补充 `mode: push` 即可。

## 输入参数

`mode` 为必填参数，可选 `push` 或 `channel`。传入另一模式的专用参数会导致校验失败。

### 推送模式（`push`）

需提供 `body`，并在 `key` 与 `keys` 中二选一。各字段规则以 [MeowPush 推送 API](https://docs.meowpush.com/zh/api/#send-notifications) 为准。

| 参数          | 说明                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------- |
| `key`         | 推送密钥，推荐使用应用推送密钥。不能与 `keys` 同时使用。                                    |
| `keys`        | 兼容旧版设备/设备组密钥的 JSON 数组，最多 50 个不重复密钥。应用推送密钥不能与其他密钥混用。 |
| `body`        | 通知正文，1–4000 字符，保留空白和换行。                                                     |
| `title`       | 通知标题，1–256 字符。                                                                      |
| `subtitle`    | 副标题，1–256 字符，展示效果因平台而异。                                                    |
| `level`       | 提醒级别：`passive`、`active` 或 `time-sensitive`，默认 `active`。                          |
| `badge`       | 角标数字，`0–99`，`0` 表示清除角标。                                                        |
| `icon`        | HTTPS 图标地址，1–2048 字符。                                                               |
| `image`       | HTTPS 图片地址，1–2048 字符。                                                               |
| `url`         | 点击通知后打开的 URI，1–2048 字符。                                                         |
| `group`       | 通知分组标识，1–64 字符。                                                                   |
| `collapse-id` | 覆盖同标识的旧通知，格式为 `[A-Za-z0-9_-]{1,32}`。                                          |
| `ttl`         | 有效期（秒），`0–2419200`，默认 `86400`。                                                   |
| `data`        | 自定义 JSON 对象（不能包含保留顶层字段 `aps` 或 `mp`）。                                    |
| `endpoint`    | HTTP/HTTPS 发送地址，URL 中不能包含凭据。默认 `https://send.meowpush.com/`。                |
| `timeout`     | 请求与响应总超时（毫秒），正整数，默认 `30000`。                                            |

留空的可选参数不会发送；零值（如 `badge: '0'`、`ttl: '0'`）会保留并按 `0` 发送。传入动态 `data` 时，请先将对象序列化为 JSON，避免把未转义的文本直接拼进 JSON 字符串。

### 频道模式（`channel`）

需提供 `key`、`topic-id` 和 `body`。各字段长度按 JSON 转义后的 UTF-8 字节计算，整条消息内容编码后不超过 3072 字节。详见 [频道发布 API](https://docs.meowpush.com/zh/api/#channel-publications)。

| 参数              | 说明                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `key`             | 以 `mpch` 开头的频道发布密钥。                                                                      |
| `topic-id`        | 该频道下有效主题的 UUID。                                                                           |
| `body`            | 消息正文，最多 2048 字节，保留空白和换行。                                                          |
| `title`           | 消息标题，最多 128 字节。                                                                           |
| `image`           | HTTPS 图片地址，最多 256 字节。                                                                     |
| `url`             | 点击通知后打开的 HTTPS 地址，最多 256 字节。                                                        |
| `ttl`             | 投递有效期（秒），`60–86400`，默认 `3600`。                                                         |
| `idempotency-key` | 手动重试使用的幂等键，1–128 个非空白可见 ASCII 字符。                                               |
| `endpoint`        | HTTP/HTTPS 发送地址，URL 中不能包含凭据。默认 `https://send.meowpush.com/v1/channel-publications`。 |
| `timeout`         | 请求与响应总超时（毫秒），正整数，默认 `30000`。                                                    |

## 常见用法

### 富文本消息体

可将 Markdown、HTML 或 JSON 作为文本直接写入 `body`（保留空白与换行）：

```yaml
      - name: Send build report
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          title: 构建完成
          body: |
            ## 构建报告
            - 仓库：`${{ github.repository }}`
            - 提交：`${{ github.sha }}`

            [查看运行记录](${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }})
          url: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
          group: github-actions
          data: '{"source":"github-actions"}'
```

### 构建失败时通知

将以下步骤追加到构建 job 的 `steps` 末尾（若希望无论成败都发送，可将条件改为 `if: ${{ always() }}`）：

```yaml
      - name: Notify build failure
        if: ${{ failure() }}
        continue-on-error: true
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          title: 构建失败
          body: '${{ github.workflow }} 在 ${{ github.ref_name }} 上执行失败'
          url: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
```

### 汇总多个 job 的执行结果

在 `jobs` 下与 `build`、`test` 并列添加通知 job，即使前置 job 失败或跳过也会执行汇总推送：

```yaml
  notify:
    needs: [build, test]
    if: ${{ always() }}
    runs-on: ubuntu-latest
    permissions: {}
    steps:
      - name: Send CI summary
        continue-on-error: true
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          title: CI 结果
          body: |
            ${{ github.repository }} / ${{ github.ref_name }}
            构建：${{ needs.build.result }}
            测试：${{ needs.test.result }}
          url: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
```

## 输出与错误处理

- **`push` 模式**：收到有效 HTTP 2xx 响应，且 `accepted > 0`、`failed == 0` 时判定成功（`accepted` 表示上游推送通道的受理数）。部分失败、无有效接收目标或请求出错均会使步骤失败。
- **`channel` 模式**：收到有效 HTTP 202 即判定发布请求已受理。由于设备投递异步执行，响应中的计数可能为 `0`，可通过 `notification-id` 调用 [频道发布 API](https://docs.meowpush.com/zh/api/#channel-publications) 查询最新状态。

| 输出                  | 说明                                                                    |
| --------------------- | ----------------------------------------------------------------------- |
| `success`             | 字符串 `true` 或 `false`。                                              |
| `notification-id`     | 服务端通知 ID；无法获取时为空。                                         |
| `publication-status`  | 频道发布状态；推送模式或无法获取时为空。                                |
| `accepted` / `failed` | 受理/失败计数字符串；无法获取时为空，频道模式下为响应时的设备快照计数。 |
| `results`             | 脱敏后的逐目标发送结果 JSON 数组（频道模式固定为 `[]`）。               |
| `http-status`         | HTTP 状态码；未收到响应时为空。                                         |
| `error-code`          | API 或 Action 错误码；成功时为空。                                      |
| `error-message`       | 脱敏后的错误信息；成功时为空。                                          |

即使步骤失败，上述输出仍会正常写入。添加 `continue-on-error: true` 可在不中断 job 的前提下读取结果；若需跨 job 使用，将其映射到 job 的 `outputs` 即可：

```yaml
      - name: Notify
        id: notify
        continue-on-error: true
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          body: CI 任务完成

      - name: Check notification result
        env:
          NOTIFY_SUCCESS: ${{ steps.notify.outputs.success }}
          NOTIFY_ERROR: ${{ steps.notify.outputs.error-code }}
        shell: bash
        run: printf 'Notification success=%s error=%s\n' "$NOTIFY_SUCCESS" "$NOTIFY_ERROR"
```

### 逐目标结果（`results`）

`push` 模式下，`results` 包含每个目标的状态、推送通道、消息 ID 及错误详情。来源密钥会被替换为从 `0` 开始的输入索引（单个 `key` 为 `0`，`keys` 对应数组下标，无法匹配时为 `null`）：

```json
[
  {
    "status": "accepted",
    "transport": "apns",
    "message_id": "provider-message-id",
    "key_index": 0,
    "source_key_indexes": [0]
  }
]
```

### 错误码

服务端返回错误时，`error-code` 取响应中的 `error.code`；Action 本身检测到的错误使用以下错误码：

| 错误码                      | 含义                                        |
| --------------------------- | ------------------------------------------- |
| `action_invalid_input`      | 参数缺失、冲突或格式错误。                  |
| `action_timeout`            | 请求发送或响应读取超时。                    |
| `action_network_error`      | 网络连接、TLS 或响应流错误。                |
| `action_http_error`         | 未附带 API 错误码的 HTTP 错误（含重定向）。 |
| `action_invalid_response`   | 响应内容不符合预期格式。                    |
| `action_delivery_failed`    | 推送模式下至少有一个目标发送失败。          |
| `action_no_targets`         | 推送模式下未解析到接收目标。                |
| `action_response_too_large` | 响应体或脱敏后的输出超过大小限制。          |
| `action_internal_error`     | Action 内部错误，无法构建请求。             |

### 重试与幂等

每次执行仅发送一次请求，不会自动重试，也不会跟随重定向。超时后重新运行可能产生重复推送或重复频道消息。

在 `channel` 模式下，如需在发布后 90 天内安全重试，只要发布密钥仍有效，可复用首次请求的 `idempotency-key`、`topic-id`、消息内容和 `ttl`（详见 [频道发布 API](https://docs.meowpush.com/zh/api/#channel-publications)）。

## 自托管 runner

需要 **2.327.1 及以上版本**的 GitHub Actions runner，且操作系统支持 Node.js 24。

如需配置代理或自定义 CA 证书，可使用 Node.js 原生环境变量：

```yaml
      - uses: azurdream/meowpush-gh-actions@v2
        env:
          NODE_USE_ENV_PROXY: '1'
          HTTPS_PROXY: ${{ secrets.CI_HTTPS_PROXY }}
          NO_PROXY: localhost,127.0.0.1
          NODE_EXTRA_CA_CERTS: /etc/company/ca.pem
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          body: 构建完成
```

CA 证书文件需提前放置在 runner 本地；HTTP 地址可使用 `HTTP_PROXY`。详见 [Node.js 企业网络配置文档](https://nodejs.org/learn/http/enterprise-network-configuration)。

## 安全说明

- 请将应用推送密钥和频道发布密钥存放在 GitHub Secrets 中，并仅将 `endpoint` 指向可信的 HTTPS 地址（明文 HTTP 不会加密密钥和消息内容）。
- fork PR 和 Dependabot 触发的 workflow 默认无法读取仓库 Secrets。由于空 `key` 会导致参数校验失败，请在这类场景中跳过通知步骤（参见 [GitHub Secrets 文档](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)）。

## 参与贡献

开发与发布规范请见 [CONTRIBUTING.md](CONTRIBUTING.md)、[发布流程](docs/releasing.md) 与 [安全政策](SECURITY.md)。

使用 [MIT 许可证](LICENSE)。
