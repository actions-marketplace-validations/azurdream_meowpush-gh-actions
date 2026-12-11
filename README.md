# MeowPush GitHub Action

[简体中文](README.zh-CN.md)

Send [MeowPush](https://docs.meowpush.com/en/) push notifications or publish channel messages from GitHub Actions. Runs on Linux, Windows, and macOS (`x64`/`arm64`) with no extra setup.

## Quick start

### Send a push notification

1. Create an application in [MeowPush Account Management](https://accounts.meowpush.com/applications/) (or the MeowPush app) and select its target devices or groups.
2. Copy its **Application Push Key** (`mpap...`).
3. In your GitHub repository, open **Settings → Secrets and variables → Actions** and add a repository secret named `MEOWPUSH_KEY`.

An Application Push Key is recommended for CI because you can change receiving targets in MeowPush without editing workflows (see the [application guide](https://docs.meowpush.com/en/applications/)). Device and Group Push Keys remain supported for compatibility.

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
          title: CI notification
          body: Hello from GitHub Actions
```

To add notifications to an existing job, copy only the `Send notification` step. Add `continue-on-error: true` (at the same level as `uses`) to the step if notification failures should not fail the workflow.

### Publish a channel message

1. In [MeowPush Channel Hub](https://channels.meowpush.com), copy the channel's publishing key (`mpch...`) from **Publishing key** and save it as a repository secret named `MEOWPUSH_CHANNEL_KEY`.
2. Save the UUID of an active topic in that channel as a repository variable named `MEOWPUSH_CHANNEL_TOPIC_ID`.

Add this step to a workflow triggered on `release`:

```yaml
      - name: Publish release to channel
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: channel
          key: ${{ secrets.MEOWPUSH_CHANNEL_KEY }}
          topic-id: ${{ vars.MEOWPUSH_CHANNEL_TOPIC_ID }}
          title: Release published
          body: |
            **${{ github.ref_name }}** is available.
            [View release](${{ github.event.release.html_url }})
          url: ${{ github.event.release.html_url }}
```

### Versioning and v1 migration

`@v2` tracks compatible v2 releases. For stricter pinning, reference an exact version tag (such as `@v2.0.0`) or a full commit SHA.

To migrate an existing push workflow from `@v1`, update the tag to `@v2` and add `mode: push` under `with`.

## Inputs

`mode` is required and accepts `push` or `channel`. Passing an input exclusive to the other mode fails validation.

### Push mode

Requires `body` and either `key` or `keys`. See the [MeowPush Push API](https://docs.meowpush.com/en/api/#send-notifications) for field details.

| Input         | Description                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| `key`         | Push key (Application Push Key recommended). Mutually exclusive with `keys`.                                    |
| `keys`        | JSON array of up to 50 unique keys (for Device/Group key compatibility). An Application Push Key must be alone. |
| `body`        | Message text, 1–4000 characters. Preserves whitespace and line breaks.                                          |
| `title`       | Notification title, 1–256 characters.                                                                           |
| `subtitle`    | Subtitle, 1–256 characters. Display varies by platform.                                                         |
| `level`       | Interruption level: `passive`, `active`, or `time-sensitive`. Default: `active`.                                |
| `badge`       | Badge count, `0–99`. `0` clears the badge.                                                                      |
| `icon`        | HTTPS icon URL, 1–2048 characters.                                                                              |
| `image`       | HTTPS image URL, 1–2048 characters.                                                                             |
| `url`         | URI opened when tapping the notification, 1–2048 characters.                                                    |
| `group`       | Notification group identifier, 1–64 characters.                                                                 |
| `collapse-id` | Replaces an earlier notification with the same ID (`[A-Za-z0-9_-]{1,32}`).                                      |
| `ttl`         | Time-to-live in seconds, `0–2419200`. Default: `86400`.                                                         |
| `data`        | Custom JSON object (top-level keys `aps` and `mp` are reserved).                                                |
| `endpoint`    | HTTP/HTTPS URL without embedded credentials. Default: `https://send.meowpush.com/`.                             |
| `timeout`     | Request and response timeout in milliseconds (positive integer). Default: `30000`.                              |

Empty optional inputs are omitted; zero values such as `badge: '0'` and `ttl: '0'` are sent as `0`. For dynamic `data`, serialize the object to JSON instead of interpolating raw text into a JSON string.

### Channel mode

Requires `key`, `topic-id`, and `body`. Lengths are measured in JSON-escaped UTF-8 bytes, with a 3072-byte server limit for the encoded content object. See the [Channel Publication API](https://docs.meowpush.com/en/api/#channel-publications) for details.

| Input             | Description                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `key`             | Channel publishing key (`mpch...`).                                                                        |
| `topic-id`        | UUID of an active topic in that channel.                                                                   |
| `body`            | Message text, up to 2048 bytes. Preserves whitespace and line breaks.                                      |
| `title`           | Notification title, up to 128 bytes.                                                                       |
| `image`           | HTTPS image URL, up to 256 bytes.                                                                          |
| `url`             | HTTPS URL opened when tapping the notification, up to 256 bytes.                                           |
| `ttl`             | Delivery window in seconds, `60–86400`. Default: `3600`.                                                   |
| `idempotency-key` | Optional key for manual retries, 1–128 visible non-whitespace ASCII characters.                            |
| `endpoint`        | HTTP/HTTPS URL without embedded credentials. Default: `https://send.meowpush.com/v1/channel-publications`. |
| `timeout`         | Request and response timeout in milliseconds (positive integer). Default: `30000`.                         |

## Examples

### Rich-text message body

Pass Markdown, HTML, or JSON directly in `body` (multiline whitespace and line breaks are preserved):

```yaml
      - name: Send build report
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          title: Build completed
          body: |
            ## Build report
            - Repository: `${{ github.repository }}`
            - Commit: `${{ github.sha }}`

            [View run](${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }})
          url: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
          group: github-actions
          data: '{"source":"github-actions"}'
```

### Notify on build failure

Append this step to a job to send an alert when a preceding step fails (use `if: ${{ always() }}` to notify regardless of status):

```yaml
      - name: Notify build failure
        if: ${{ failure() }}
        continue-on-error: true
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          title: Build failed
          body: '${{ github.workflow }} failed on ${{ github.ref_name }}'
          url: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
```

### Summarize multiple jobs

Add this job alongside `build` and `test` to send a summary even if either dependency fails or is skipped:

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
          title: CI results
          body: |
            ${{ github.repository }} / ${{ github.ref_name }}
            Build: ${{ needs.build.result }}
            Tests: ${{ needs.test.result }}
          url: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
```

## Outputs and error handling

- **`push` mode** succeeds on HTTP 2xx when `accepted > 0` and `failed == 0`, where `accepted` reflects upstream push provider acceptance. Partial failures, zero resolved targets, or request errors fail the step.
- **`channel` mode** succeeds on HTTP 202. Delivery is asynchronous, so returned counts may be `0`; use `notification-id` to check status via the [Channel Publication API](https://docs.meowpush.com/en/api/#channel-publications).

| Output                | Description                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `success`             | `true` or `false` (string).                                                                          |
| `notification-id`     | Server notification ID, or empty if unavailable.                                                     |
| `publication-status`  | Channel publication status; empty in push mode or when unavailable.                                  |
| `accepted` / `failed` | Acceptance and failure counts as strings, or empty if unavailable (snapshot counts in channel mode). |
| `results`             | Sanitized per-target push results as a JSON array (`[]` in channel mode).                            |
| `http-status`         | HTTP status code, or empty if no response was received.                                              |
| `error-code`          | API or Action error code; empty on success.                                                          |
| `error-message`       | Sanitized error message; empty on success.                                                           |

Outputs are populated even when the step fails. Use `continue-on-error: true` to inspect results without failing the job, and map them to job `outputs` if downstream jobs need them:

```yaml
      - name: Notify
        id: notify
        continue-on-error: true
        uses: azurdream/meowpush-gh-actions@v2
        with:
          mode: push
          key: ${{ secrets.MEOWPUSH_KEY }}
          body: CI task completed

      - name: Check notification result
        env:
          NOTIFY_SUCCESS: ${{ steps.notify.outputs.success }}
          NOTIFY_ERROR: ${{ steps.notify.outputs.error-code }}
        shell: bash
        run: printf 'Notification success=%s error=%s\n' "$NOTIFY_SUCCESS" "$NOTIFY_ERROR"
```

### Per-target results

In `push` mode, `results` contains each target's status, transport, message ID, and any error details. Source keys are replaced with zero-based input indexes (`0` for a single `key`, array positions for `keys`, or `null` if unmatched):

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

### Error codes

`error-code` returns the API's `error.code` when present, or one of the Action error codes below:

| Code                        | Meaning                                                    |
| --------------------------- | ---------------------------------------------------------- |
| `action_invalid_input`      | Missing, conflicting, or invalid inputs.                   |
| `action_timeout`            | Request or response timed out.                             |
| `action_network_error`      | Connection, TLS, or response-stream error.                 |
| `action_http_error`         | HTTP error without an API error code, including redirects. |
| `action_invalid_response`   | Response did not match the expected schema.                |
| `action_delivery_failed`    | At least one target failed (`push` mode).                  |
| `action_no_targets`         | No receiving targets were resolved (`push` mode).          |
| `action_response_too_large` | Response or sanitized output exceeded the size limit.      |
| `action_internal_error`     | Internal error while preparing the request.                |

### Retries and idempotency

Each step sends a single request and does not retry automatically or follow redirects. Rerunning after a timeout may send a duplicate notification.

In `channel` mode, you can retry safely within 90 days by reusing the original `idempotency-key`, `topic-id`, content, and `ttl` while the publishing key remains valid (see the [Channel Publication API](https://docs.meowpush.com/en/api/#channel-publications)).

## Self-hosted runners

Requires GitHub Actions runner **2.327.1 or newer** on an OS supported by Node.js 24.

To use a proxy or custom CA certificate, configure the standard Node.js environment variables:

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
          body: Build completed
```

The CA file must already exist on the runner. Use `HTTP_PROXY` for HTTP endpoints. See the [Node.js enterprise network configuration guide](https://nodejs.org/learn/http/enterprise-network-configuration).

## Security

- Store Application Push Keys and channel publishing keys in GitHub Secrets, and use a trusted HTTPS `endpoint` (plain HTTP does not encrypt keys or message content).
- Repository secrets are unavailable to fork PRs and Dependabot workflows by default. Skip notification steps in those runs, as an empty `key` fails input validation (see [GitHub's secrets documentation](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), the [release guide](docs/releasing.md), and the [security policy](SECURITY.md).

Licensed under [MIT](LICENSE).
