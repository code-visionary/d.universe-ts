export type WebhookVerificationFailureReason =
  | 'missing_header'
  | 'invalid_secret'
  | 'invalid_timestamp'
  | 'timestamp_expired'
  | 'timestamp_future'
  | 'invalid_signature'
  | 'invalid_payload';

export interface DUniverseErrorOptions {
  readonly message: string;
  readonly status?: number;
  readonly key?: string;
  readonly details?: unknown;
  readonly requestId?: string;
  readonly cause?: unknown;
}

export class DUniverseError extends Error {
  readonly status: number | undefined;
  readonly key: string | undefined;
  readonly details: unknown;
  readonly requestId: string | undefined;
  override readonly cause: unknown;

  constructor(options: DUniverseErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.status = options.status;
    this.key = options.key;
    this.details = options.details;
    this.requestId = options.requestId;
    this.cause = options.cause;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** HTTP 401 Unauthorized (invalid/expired token or OAuth client credentials). */
export class AuthenticationError extends DUniverseError {}

/** HTTP 403 Forbidden (missing integration permission or hub scope). */
export class PermissionError extends DUniverseError {}

/** HTTP 404 Not Found. */
export class NotFoundError extends DUniverseError {}

/** HTTP 400 Bad Request or 422 Unprocessable Entity. */
export class ValidationError extends DUniverseError {}

/** HTTP 409 Conflict (e.g. STOCK_MOVEMENT_KEY_CONFLICT). */
export class ConflictError extends DUniverseError {}

export interface RateLimitErrorOptions extends DUniverseErrorOptions {
  readonly retryAfterMs?: number;
}

/** HTTP 429 Too Many Requests. */
export class RateLimitError extends DUniverseError {
  readonly retryAfterMs: number | undefined;

  constructor(options: RateLimitErrorOptions) {
    super(options);
    this.retryAfterMs = options.retryAfterMs;
  }
}

/** HTTP 5xx server error. */
export class ServerError extends DUniverseError {}

export interface WebhookVerificationErrorOptions {
  readonly reason: WebhookVerificationFailureReason;
  readonly message: string;
  readonly cause?: unknown;
}

/** Raised when Standard Webhooks verification or payload parsing fails. */
export class WebhookVerificationError extends DUniverseError {
  readonly reason: WebhookVerificationFailureReason;

  constructor(options: WebhookVerificationErrorOptions) {
    super({
      message: options.message,
      key: options.reason,
      cause: options.cause,
    });
    this.reason = options.reason;
  }
}

/**
 * Parse an HTTP `Retry-After` header value (delay-seconds or HTTP-date) into milliseconds.
 */
export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number | undefined {
  if (!headerValue) {
    return undefined;
  }

  const trimmed = headerValue.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.ceil(seconds * 1000);
    }
    return undefined;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedDateMs)) {
    return Math.max(0, parsedDateMs - nowMs);
  }

  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

interface ParsedErrorEnvelope {
  readonly message: string;
  readonly key: string | undefined;
  readonly details: unknown;
}

function parseErrorBody(rawBody: string, status: number, statusText: string): ParsedErrorEnvelope {
  const fallbackMessage = statusText ? `HTTP ${status} ${statusText}` : `HTTP ${status}`;

  if (rawBody.trim().length === 0) {
    return { message: fallbackMessage, key: undefined, details: undefined };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return {
      message: rawBody.trim().slice(0, 500) || fallbackMessage,
      key: undefined,
      details: undefined,
    };
  }

  if (!isRecord(parsed)) {
    return { message: fallbackMessage, key: undefined, details: parsed };
  }

  // 1. dapp-api envelope: { code, message, data: { error, code, key, details } }
  if (isRecord(parsed.data)) {
    const data = parsed.data;
    const key = nonEmptyString(data.key);
    const dataError = nonEmptyString(data.error);
    const outerMessage = nonEmptyString(parsed.message);
    if (key !== undefined || dataError !== undefined) {
      return {
        message: dataError ?? outerMessage ?? fallbackMessage,
        key,
        details: data.details,
      };
    }
  }

  // 2. OAuth 2.0 RFC 6749 error: { error, error_description }
  const oauthError = nonEmptyString(parsed.error);
  if (oauthError !== undefined) {
    const description = nonEmptyString(parsed.error_description);
    return {
      message: description ?? oauthError,
      key: oauthError,
      details: parsed,
    };
  }

  // 3. Generic / RFC 9457 Problem Details fallback
  const message =
    nonEmptyString(parsed.detail) ??
    nonEmptyString(parsed.message) ??
    nonEmptyString(parsed.title) ??
    fallbackMessage;

  return {
    message,
    key: nonEmptyString(parsed.key),
    details: parsed.details ?? parsed.errors,
  };
}

/**
 * Convert a non-2xx HTTP Response and its raw body text into a typed `DUniverseError` subclass.
 */
export function createErrorFromResponse(
  response: Response,
  rawBody: string,
  nowMs: number = Date.now(),
): DUniverseError {
  const status = response.status;
  const requestId =
    nonEmptyString(response.headers.get('x-request-id')) ??
    nonEmptyString(response.headers.get('x-correlation-id')) ??
    nonEmptyString(response.headers.get('cf-ray'));

  const { message, key, details } = parseErrorBody(rawBody, status, response.statusText);
  const baseOptions: DUniverseErrorOptions = {
    message,
    status,
    key,
    details,
    requestId,
  };

  if (status === 401) {
    return new AuthenticationError(baseOptions);
  }
  if (status === 403) {
    return new PermissionError(baseOptions);
  }
  if (status === 404) {
    return new NotFoundError(baseOptions);
  }
  if (status === 400 || status === 422) {
    return new ValidationError(baseOptions);
  }
  if (status === 409) {
    return new ConflictError(baseOptions);
  }
  if (status === 429) {
    const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'), nowMs);
    return new RateLimitError({ ...baseOptions, retryAfterMs });
  }
  if (status >= 500 && status <= 599) {
    return new ServerError(baseOptions);
  }
  return new DUniverseError(baseOptions);
}
