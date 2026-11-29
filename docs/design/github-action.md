# MeowPush GitHub Action design

## Runtime and distribution

The Action runs on Node.js 24 using the runner's bundled runtime. `action.yml` points to `dist/index.cjs`, built with esbuild from plain JavaScript and `@actions/core`. The distribution includes dependency license notices and is checked against a fresh build in CI.

The runtime has four modules:

- `src/index.js` connects the GitHub toolkit to the Action.
- `src/action.js` coordinates inputs, requests and outputs.
- `src/inputs.js` validates input structure and constructs the JSON body.
- `src/send.js` handles HTTP, response validation and result sanitization.

Pure JavaScript keeps the same bundle usable on supported Linux, Windows and macOS x64/arm64 runners. See [GitHub's JavaScript Action guide](https://docs.github.com/en/actions/tutorials/create-actions/create-a-javascript-action).

## Credentials and inputs

`mode` is required in metadata and at runtime, with values `push` and `channel`. Both modes use the `key` input and accept `body`, `title`, `image`, `url`, `ttl`, `endpoint` and `timeout`. A supplied mode-specific input is rejected when used in the other mode.

### Push

Use an Application Push Key stored in GitHub Secrets, with receiving devices and groups managed in MeowPush. Existing integrations may use Device and Group keys. An Application key must be the only key in a request.

The request is constructed from the declared inputs. `collapse-id` maps to `collapse_id`; other message field names match the [public API](https://docs.meowpush.com/en/api/#send-notifications).

Validation stays at the input boundary: required values, mutually exclusive key inputs, JSON types, duplicate keys, integer representation and incompatible key combinations. Message limits and credential validity belong to the server.

- Text inputs preserve whitespace. Empty optional fields are omitted; numeric zero is retained.
- `data` must be a JSON object without reserved top-level `aps` or `mp` properties.
- After structural validation, `data` is inserted as its original JSON text. Parsing and serializing its numbers would round large integers and decimals. The surrounding request fields are JSON-encoded separately.

### Channel

`key` must be a channel publishing key of the form `mpch` followed by 26 lowercase Crockford base32 characters. It is sent as a Bearer credential. The only JSON fields are `topic_id` (a non-nil UUID from `topic-id`), `content` (body and any title, image and URL), and optional `ttl_seconds` from `ttl`. The Action checks that the body is nonblank while preserving the supplied text. The server validates image and destination URLs, the content byte budget, topic access and publishing quotas. [Channel publication API](https://docs.meowpush.com/en/api/#channel-publications)

Omitting `ttl` uses the server's 3600-second default. Explicit values must be integers from 60 through 86400. When supplied, `idempotency-key` becomes the `Idempotency-Key` header. It accepts 1–128 visible non-whitespace ASCII characters and is sent verbatim.

## HTTP behavior

The runtime chooses the endpoint from the selected mode. Push defaults to `https://send.meowpush.com/` and channel defaults to `https://send.meowpush.com/v1/channel-publications`. A complete HTTP or HTTPS `endpoint` without embedded credentials can override either default. The `timeout` input covers sending and reading the response. It defaults to 30000 milliseconds and accepts positive integers up to 2147483647, within Node's timer range.

The UTF-8 payload is sent as a one-shot `ReadableStream` with an explicit byte `Content-Length` and `duplex: 'half'`. This prevents native fetch from replaying the POST after HTTP 421, which it can do with a string or Buffer body. A regression test checks the server receives exactly one request and the original 421 is reported.

Redirects are returned as failures. A timeout can occur after the server accepts the single request. For a manual channel retry, callers can reuse their initial idempotency key with the same request content while the key is valid and within the server's 90-day deduplication window.

Responses are limited to 128 KiB after transport decompression. Sanitized output values are limited to 256 KiB measured as UTF-16. Exceeding either limit yields `action_response_too_large` and clears aggregate outputs.

Proxies and custom CAs use Node environment settings such as `NODE_USE_ENV_PROXY` and `NODE_EXTRA_CA_CERTS`; see [Node network configuration](https://nodejs.org/learn/http/enterprise-network-configuration).

## Responses and outputs

Push success requires HTTP 2xx, a valid aggregate response, `accepted > 0` and `failed === 0`. The response validator checks required field types and verifies the counters match the individual result statuses. A non-2xx response can contain an API error envelope or an aggregate push result. Valid push aggregate data is retained on failure.

Channel success requires HTTP 202, a non-nil notification UUID, a documented publication status (`queued`, `processing`, `completed`, `partial_failure`, `expired` or `hidden`) and nonnegative integer `accepted` and `failed` counts. This reports admission or idempotent replay. The Action returns the received `publication-status` and device count snapshot. Delivery can continue after the step exits. `results` is always `[]` in channel mode and `publication-status` is empty in push mode.

Both modes report API error codes through the same outputs and use fixed diagnostics for unrecognized bodies. All declared outputs are written before `setFailed`. Unknown counts are empty strings, distinct from zero, and unavailable results are `[]`. The caller controls failure tolerance with step-level `continue-on-error`. Cross-job consumers use job outputs. [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepscontinue-on-error)

## Sanitization

Keys are registered for GitHub masking as soon as they are read. Input errors and network diagnostics avoid request data and arbitrary exception text.

Response strings are redacted against submitted keys and recognizable push and channel publishing key patterns. Push result objects export only `status`, `transport`, `message_id`, `reason`, `detail`, `retry_at`, `delivery_adapter` and `delivery_policy`, plus source indexes.

- `key_index` replaces the primary source key.
- `source_key_indexes` replaces the source-key array.
- Indexes start at zero in input order; unmatched sources become `null`.

This preserves target correlation without returning credentials. GitHub's own secret heuristics may still suppress an output. The toolkit writes outputs and escapes annotations; response text cannot define new workflow commands. The runtime does not execute shell commands.

## Verification

Tests cover input conversion and mode conflicts, lossless push data, UTF-8 content length, both response schemas, partial and empty push results, channel admission and idempotent response snapshots, redaction, deadlines, response bounds, redirects and HTTP 421 replay prevention. Timeout tests advance a simulated clock after the request or headers arrive, avoiding assumptions about runner speed. Standalone bundle tests run outside the repository to check that runtime dependencies are included.

CI runs actual `uses: ./` calls on `ubuntu-24.04`, `ubuntu-24.04-arm`, `windows-2025`, `windows-11-arm`, `macos-15-intel` and `macos-15`, checking push outputs, push failure handling and channel admission against local mocks. Formatting, metadata, workflow syntax and distribution consistency are checked separately.
