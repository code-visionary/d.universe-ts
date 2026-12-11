import { WebhookVerificationError } from '../errors.js';
import {
  type UniverseWebhookEvent,
  WEBHOOK_DEFAULT_TOLERANCE_SECONDS,
  WEBHOOK_HEADERS,
  WEBHOOK_SECRET_PREFIX,
  WEBHOOK_SIGNATURE_VERSION,
} from './events.gen.js';

export type WebhookHeaders =
  | Headers
  | Readonly<Record<string, string | readonly string[] | undefined>>;

export interface VerifyWebhookOptions {
  /**
   * Maximum allowed absolute clock skew / replay age in seconds (default: `300`, i.e. ±5 minutes).
   */
  readonly toleranceSeconds?: number;
  /**
   * Override current time for deterministic tests.
   * Accepts Unix epoch seconds (`number`), a `Date`, or a zero-arg function returning either.
   */
  readonly now?: number | Date | (() => number | Date);
}

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const INTEGER_TIMESTAMP_PATTERN = /^-?\d+$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function decodeStrictBase64(encoded: string): Uint8Array | undefined {
  if (encoded.length === 0 || encoded.length % 4 !== 0 || !BASE64_PATTERN.test(encoded)) {
    return undefined;
  }

  let binary: string;
  try {
    binary = globalThis.atob(encoded);
  } catch {
    return undefined;
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeWebhookSecret(secret: string): Uint8Array {
  if (typeof secret !== 'string' || !secret.startsWith(WEBHOOK_SECRET_PREFIX)) {
    throw new WebhookVerificationError({
      reason: 'invalid_secret',
      message: `Webhook secret must start with "${WEBHOOK_SECRET_PREFIX}".`,
    });
  }

  const encoded = secret.slice(WEBHOOK_SECRET_PREFIX.length);
  const keyBytes = decodeStrictBase64(encoded);
  if (!keyBytes || keyBytes.length === 0) {
    throw new WebhookVerificationError({
      reason: 'invalid_secret',
      message: 'Webhook secret contains invalid or empty base64 key material.',
    });
  }

  return keyBytes;
}

function getHeaderCaseInsensitive(headers: WebhookHeaders, name: string): string | undefined {
  const target = name.toLowerCase();

  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    const value = headers.get(target);
    return value !== null ? value.trim() : undefined;
  }

  for (const [key, rawValue] of Object.entries(headers)) {
    if (key.toLowerCase() !== target) {
      continue;
    }
    if (typeof rawValue === 'string') {
      return rawValue.trim();
    }
    if (Array.isArray(rawValue)) {
      const nonEmpty = rawValue
        .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
        .map((entry) => entry.trim());
      if (nonEmpty.length === 0) {
        return undefined;
      }
      return target === WEBHOOK_HEADERS.signature ? nonEmpty.join(' ') : nonEmpty[0];
    }
    return undefined;
  }

  return undefined;
}

function resolveNowSeconds(now: VerifyWebhookOptions['now']): number {
  const value = typeof now === 'function' ? now() : now;
  if (value === undefined) {
    return Math.floor(Date.now() / 1000);
  }
  if (value instanceof Date) {
    return Math.floor(value.getTime() / 1000);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  throw new TypeError('options.now must be a finite Unix timestamp in seconds or a Date.');
}

function concatBytes(prefix: Uint8Array, body: Uint8Array): Uint8Array<ArrayBuffer> {
  const combined = new Uint8Array(new ArrayBuffer(prefix.byteLength + body.byteLength));
  combined.set(prefix, 0);
  combined.set(body, prefix.byteLength);
  return combined;
}

/**
 * Constant-time comparison of two byte buffers of equal length.
 */
function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function parseEnvelope(rawBody: string | Uint8Array): UniverseWebhookEvent {
  let bodyText: string;
  if (typeof rawBody === 'string') {
    bodyText = rawBody;
  } else {
    try {
      bodyText = textDecoder.decode(rawBody);
    } catch (error: unknown) {
      throw new WebhookVerificationError({
        reason: 'invalid_payload',
        message: 'Webhook payload is not valid UTF-8.',
        cause: error,
      });
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch (error: unknown) {
    throw new WebhookVerificationError({
      reason: 'invalid_payload',
      message: 'Webhook payload is not valid JSON.',
      cause: error,
    });
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new WebhookVerificationError({
      reason: 'invalid_payload',
      message: 'Webhook payload must be a JSON object.',
    });
  }

  const record = parsed as Record<string, unknown>;
  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.type) ||
    !isNonEmptyString(record.occurred_at) ||
    !isNonEmptyString(record.organization_id) ||
    !isNonEmptyString(record.resource_type) ||
    !isNonEmptyString(record.resource_id) ||
    typeof record.data !== 'object' ||
    record.data === null ||
    Array.isArray(record.data)
  ) {
    throw new WebhookVerificationError({
      reason: 'invalid_payload',
      message: 'Webhook payload is missing required Standard Webhooks envelope fields.',
    });
  }

  return parsed as UniverseWebhookEvent;
}

/**
 * Verify a d. Universe Standard Webhooks request (`webhook-id`, `webhook-timestamp`,
 * `webhook-signature`) using Web Crypto HMAC-SHA256 with constant-time comparison and
 * ±5-minute replay protection, returning the typed discriminated `UniverseWebhookEvent`.
 *
 * Compatible with Node >= 20, Bun, Deno, and Cloudflare Workers.
 */
export async function verifyWebhook(
  rawBody: string | Uint8Array,
  headers: WebhookHeaders,
  secret: string,
  options?: VerifyWebhookOptions,
): Promise<UniverseWebhookEvent> {
  const toleranceSeconds = options?.toleranceSeconds ?? WEBHOOK_DEFAULT_TOLERANCE_SECONDS;
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) {
    throw new RangeError('toleranceSeconds must be a non-negative finite number.');
  }

  const keyBytes = decodeWebhookSecret(secret);

  const webhookId = getHeaderCaseInsensitive(headers, WEBHOOK_HEADERS.id);
  if (!webhookId) {
    throw new WebhookVerificationError({
      reason: 'missing_header',
      message: `Missing required header "${WEBHOOK_HEADERS.id}".`,
    });
  }

  const webhookTimestamp = getHeaderCaseInsensitive(headers, WEBHOOK_HEADERS.timestamp);
  if (!webhookTimestamp) {
    throw new WebhookVerificationError({
      reason: 'missing_header',
      message: `Missing required header "${WEBHOOK_HEADERS.timestamp}".`,
    });
  }

  const webhookSignature = getHeaderCaseInsensitive(headers, WEBHOOK_HEADERS.signature);
  if (!webhookSignature) {
    throw new WebhookVerificationError({
      reason: 'missing_header',
      message: `Missing required header "${WEBHOOK_HEADERS.signature}".`,
    });
  }

  if (!INTEGER_TIMESTAMP_PATTERN.test(webhookTimestamp)) {
    throw new WebhookVerificationError({
      reason: 'invalid_timestamp',
      message: `Invalid "${WEBHOOK_HEADERS.timestamp}" header: expected integer Unix seconds.`,
    });
  }

  const timestampSeconds = Number(webhookTimestamp);
  if (!Number.isSafeInteger(timestampSeconds)) {
    throw new WebhookVerificationError({
      reason: 'invalid_timestamp',
      message: `Invalid "${WEBHOOK_HEADERS.timestamp}" header: timestamp out of safe integer range.`,
    });
  }

  const nowSeconds = resolveNowSeconds(options?.now);
  if (nowSeconds - timestampSeconds > toleranceSeconds) {
    throw new WebhookVerificationError({
      reason: 'timestamp_expired',
      message: `Webhook timestamp ${timestampSeconds} is older than tolerance (${toleranceSeconds}s).`,
    });
  }
  if (timestampSeconds - nowSeconds > toleranceSeconds) {
    throw new WebhookVerificationError({
      reason: 'timestamp_future',
      message: `Webhook timestamp ${timestampSeconds} is further in the future than tolerance (${toleranceSeconds}s).`,
    });
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new WebhookVerificationError({
      reason: 'invalid_signature',
      message: 'Web Crypto API (globalThis.crypto.subtle) is not available in this runtime.',
    });
  }

  const keyBuffer = new Uint8Array(new ArrayBuffer(keyBytes.byteLength));
  keyBuffer.set(keyBytes);

  const cryptoKey = await subtle.importKey(
    'raw',
    keyBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const prefixBytes = textEncoder.encode(`${webhookId}.${webhookTimestamp}.`);
  const bodyBytes = typeof rawBody === 'string' ? textEncoder.encode(rawBody) : rawBody;
  const signedPayload = concatBytes(prefixBytes, bodyBytes);

  const expectedSignature = new Uint8Array(await subtle.sign('HMAC', cryptoKey, signedPayload));

  const tokens = webhookSignature.split(/\s+/).filter((token) => token.length > 0);
  let matched = false;

  for (const token of tokens) {
    const commaIndex = token.indexOf(',');
    if (commaIndex <= 0) {
      continue;
    }
    const version = token.slice(0, commaIndex);
    if (version !== WEBHOOK_SIGNATURE_VERSION) {
      continue;
    }
    const encodedCandidate = token.slice(commaIndex + 1);
    const candidateBytes = decodeStrictBase64(encodedCandidate);
    if (!candidateBytes) {
      continue;
    }
    if (timingSafeEqualBytes(expectedSignature, candidateBytes)) {
      matched = true;
    }
  }

  if (!matched) {
    throw new WebhookVerificationError({
      reason: 'invalid_signature',
      message: 'No valid v1 webhook signature matched the configured secret.',
    });
  }

  return parseEnvelope(rawBody);
}
