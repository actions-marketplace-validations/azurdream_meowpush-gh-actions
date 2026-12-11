# Channel API findings

- The channel API uses `POST https://send.meowpush.com/v1/channel-publications`, a channel publishing key in the Bearer header, and JSON with `topic_id`, `content` and optional `ttl_seconds`.
- HTTP 202 returns a publication snapshot. A first submission with an audience can be queued with zero accepted devices. An empty audience can be completed with zero accepted devices. An idempotent replay can return a later status and nonzero failure counts with the same notification ID.
- The server applies message size limits and publishing quotas. The Action can validate the mode-specific input shape and header values without duplicating the server's content budget.
- GitHub Action metadata marks inputs as required for documentation. The runtime must also enforce the requirement. [GitHub metadata reference](https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax#inputs)

The public API page could not be fetched during planning. Its checked-out source in `meowpush-docs/docs/en/api/index.md` was checked against the request handler and wire types in the sibling Biz server checkout. [Channel publication API](https://docs.meowpush.com/en/api/#channel-publications)
