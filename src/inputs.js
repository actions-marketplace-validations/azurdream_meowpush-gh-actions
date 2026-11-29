export const DEFAULT_ENDPOINT = 'https://send.meowpush.com/';
export const DEFAULT_CHANNEL_ENDPOINT =
  'https://send.meowpush.com/v1/channel-publications';
export const DEFAULT_TIMEOUT_MS = 30_000;
// Node's timer uses a signed 32-bit millisecond delay.
export const MAX_TIMEOUT_MS = 2 ** 31 - 1;
export const CHANNEL_KEY_PATTERN = /mpch[0-9a-hjkmnp-tv-z]{26}/;
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const CHANNEL_FIELDS = ['topic-id', 'idempotency-key'];
const PUSH_FIELDS = [
  'keys',
  'subtitle',
  'level',
  'badge',
  'icon',
  'group',
  'collapse-id',
  'data',
];

export class InputError extends Error {}

export function isNonNilUuid(value) {
  return (
    typeof value === 'string' &&
    value.length === 36 &&
    UUID_PATTERN.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000'
  );
}

function isChannelKey(value) {
  return value.length === 30 && CHANNEL_KEY_PATTERN.test(value);
}

function integer(text, name, minimum = 0, maximum = Number.MAX_SAFE_INTEGER) {
  if (!/^\d+$/.test(text)) {
    throw new InputError(`${name} must be an integer of at least ${minimum}.`);
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new InputError(
      `${name} must be an integer between ${minimum} and ${maximum}.`,
    );
  }
  return value;
}

/** Read secrets first, before validating anything that could fail. */
function readCredentials(core) {
  const key = core.getInput('key');
  if (key) core.setSecret(key);
  const keys = core.getInput('keys');
  if (keys) core.setSecret(keys);
  let parsedKeys;
  if (keys) {
    try {
      parsedKeys = JSON.parse(keys);
    } catch {
      // Push mode reports malformed JSON without exposing the parser error.
    }
    if (Array.isArray(parsedKeys)) {
      for (const item of parsedKeys) {
        if (typeof item === 'string' && item.trim())
          core.setSecret(item.trim());
      }
    }
  }
  return { key, keys, parsedKeys };
}

function pushCredentials({ key, keys, parsedKeys }) {
  if (keys && parsedKeys === undefined) {
    throw new InputError('keys must contain valid JSON.');
  }
  if (Boolean(key) === Boolean(keys)) {
    throw new InputError('Provide exactly one of key or keys.');
  }
  const targets = key ? [key] : parsedKeys;
  if (
    !Array.isArray(targets) ||
    targets.length === 0 ||
    targets.some((item) => typeof item !== 'string' || !item.trim())
  ) {
    throw new InputError(
      'keys must be a nonempty JSON array of nonempty strings.',
    );
  }
  const normalized = targets.map((item) => item.trim());
  if (normalized.some(isChannelKey)) {
    throw new InputError('Channel publishing keys require mode: channel.');
  }
  if (new Set(normalized).size !== normalized.length) {
    throw new InputError('keys must not contain duplicates.');
  }
  if (
    normalized.length > 1 &&
    normalized.some((item) => item.startsWith('mpap'))
  ) {
    throw new InputError(
      'An Application Push Key must be the only key in the request.',
    );
  }
  return {
    keys: normalized,
    field: key ? { key: normalized[0] } : { keys: normalized },
  };
}

function copyStrings(core, payload, names) {
  for (const name of names) {
    const value = core.getInput(name, { trimWhitespace: false });
    if (value !== '') {
      payload[name === 'collapse-id' ? 'collapse_id' : name] = value;
    }
  }
}

function readPushRequest(core, credentials) {
  const { keys, field } = pushCredentials(credentials);
  const body = core.getInput('body', { trimWhitespace: false });
  if (!body.length) throw new InputError('body is required.');
  const payload = { ...field, body };
  copyStrings(core, payload, [
    'title',
    'subtitle',
    'level',
    'icon',
    'image',
    'url',
    'group',
    'collapse-id',
  ]);
  for (const name of ['badge', 'ttl']) {
    const value = core.getInput(name);
    if (value !== '') payload[name] = integer(value, name);
  }

  const data = core.getInput('data');
  if (data) {
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch {
      // JSON parser errors can include snippets of notification data.
      throw new InputError('data must contain valid JSON.');
    }
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      throw new InputError('data must be a JSON object.');
    }
    if (Object.hasOwn(parsed, 'aps') || Object.hasOwn(parsed, 'mp')) {
      throw new InputError(
        'data must not contain the reserved top-level fields aps or mp.',
      );
    }
  }

  // Keep valid data JSON verbatim: parsing then serializing would round large
  // integers and decimals. All other fields are serialized normally, so data
  // cannot escape its object or override a top-level request field.
  const serialized = JSON.stringify(payload);
  return {
    payload: data ? `${serialized.slice(0, -1)},"data":${data}}` : serialized,
    keys,
  };
}

function readChannelRequest(core, { key }) {
  if (!isChannelKey(key)) {
    throw new InputError('key must be a valid channel publishing key (mpch).');
  }
  const topicId = core.getInput('topic-id');
  if (!isNonNilUuid(topicId)) {
    throw new InputError('topic-id must be a non-nil UUID.');
  }
  const body = core.getInput('body', { trimWhitespace: false });
  if (!/\P{White_Space}/u.test(body)) {
    throw new InputError('body is required and cannot be blank.');
  }
  const content = { body };
  copyStrings(core, content, ['title', 'image', 'url']);
  const payload = { topic_id: topicId, content };
  const ttl = core.getInput('ttl');
  if (ttl) payload.ttl_seconds = integer(ttl, 'ttl', 60, 86_400);

  const headers = { authorization: `Bearer ${key}` };
  const idempotencyKey = core.getInput('idempotency-key', {
    trimWhitespace: false,
  });
  if (idempotencyKey) {
    if (idempotencyKey.length > 128 || /[^!-~]/.test(idempotencyKey)) {
      throw new InputError(
        'idempotency-key must contain 1 to 128 visible non-whitespace ASCII characters.',
      );
    }
    headers['idempotency-key'] = idempotencyKey;
  }
  return { payload: JSON.stringify(payload), headers, keys: [key] };
}

function readEndpoint(core, defaultEndpoint) {
  let endpoint;
  try {
    endpoint = new URL(core.getInput('endpoint') || defaultEndpoint);
  } catch {
    throw new InputError('endpoint must be an absolute HTTP or HTTPS URL.');
  }
  if (
    !['http:', 'https:'].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password
  ) {
    throw new InputError(
      'endpoint must be an HTTP or HTTPS URL without embedded credentials.',
    );
  }
  return endpoint.href;
}

export function readRequest(core) {
  const credentials = readCredentials(core);
  const mode = core.getInput('mode');
  if (mode !== 'push' && mode !== 'channel') {
    throw new InputError('mode is required and must be push or channel.');
  }
  const channel = mode === 'channel';
  for (const name of channel ? PUSH_FIELDS : CHANNEL_FIELDS) {
    if (core.getInput(name, { trimWhitespace: false }) !== '') {
      throw new InputError(`${name} is not supported in ${mode} mode.`);
    }
  }
  const request = channel
    ? readChannelRequest(core, credentials)
    : readPushRequest(core, credentials);
  const endpoint = readEndpoint(
    core,
    channel ? DEFAULT_CHANNEL_ENDPOINT : DEFAULT_ENDPOINT,
  );
  const timeoutMs = integer(
    core.getInput('timeout') || String(DEFAULT_TIMEOUT_MS),
    'timeout',
    1,
    MAX_TIMEOUT_MS,
  );

  return {
    ...request,
    mode,
    endpoint,
    timeoutMs,
  };
}
