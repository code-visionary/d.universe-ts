import { resolveBaseUrl } from './config.js';
import { DUniverseError, createErrorFromResponse, parseRetryAfterMs } from './errors.js';
import type { TokenProvider } from './oauth.js';
import { DEFAULT_USER_AGENT } from './version.js';

export type HttpMethod = 'GET' | 'HEAD' | 'OPTIONS' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type QueryParamPrimitive = string | number | boolean;
export type QueryParamValue =
  | QueryParamPrimitive
  | readonly (QueryParamPrimitive | null | undefined)[]
  | null
  | undefined;
export type QueryParams = Readonly<Record<string, QueryParamValue>>;

export interface RequestOptions {
  /** Caller-controlled cancellation signal. */
  readonly signal?: AbortSignal;
  /** Per-request timeout override in milliseconds. */
  readonly timeoutMs?: number;
  /** Additional HTTP headers for this request. */
  readonly headers?: Readonly<Record<string, string>>;
  /**
   * Optional idempotency key. When provided on a mutating request, marks the request retry-safe
   * and sets the `Idempotency-Key` header if not already present.
   */
  readonly idempotencyKey?: string;
  /**
   * Explicitly mark a mutating request as idempotent and therefore safe to retry on transient
   * `429`/`5xx`/network failures (e.g. when the idempotency key is passed inside the request body).
   */
  readonly idempotent?: boolean;
  /** Per-request retry budget override. */
  readonly maxRetries?: number;
}

export interface TransportRequest extends RequestOptions {
  readonly method: HttpMethod;
  /** Request path relative to the base URL (e.g. `/api/v1/orders`). */
  readonly path: string;
  readonly query?: QueryParams;
  readonly body?: unknown;
  readonly contentType?: 'json' | 'form' | 'multipart' | 'raw';
  readonly responseType?: 'json' | 'text' | 'void' | 'bytes';
  /** Attach OAuth Bearer authorization when a `tokenProvider` is configured (default: `true`). */
  readonly auth?: boolean;
}

export interface TransportOptions {
  readonly baseUrl: string;
  readonly tokenProvider?: TokenProvider;
  /** Maximum retries on transient failures for retry-safe requests (default: `2`). */
  readonly maxRetries?: number;
  /** Base backoff delay in milliseconds for full-jitter exponential backoff (default: `250`). */
  readonly initialRetryDelayMs?: number;
  /** Upper bound backoff delay in milliseconds (default: `10_000`). */
  readonly maxRetryDelayMs?: number;
  /** Default per-attempt timeout in milliseconds (default: `30_000`). */
  readonly timeoutMs?: number;
  /** User-Agent header value (default: `code-visionary-d-universe-ts/<version>`). */
  readonly userAgent?: string;
  /** Default headers merged into every request. */
  readonly defaultHeaders?: Readonly<Record<string, string>>;
  /** Custom `fetch` implementation (defaults to `globalThis.fetch`). */
  readonly fetch?: typeof globalThis.fetch;
  /** Deterministic epoch-millisecond clock for testing. */
  readonly clock?: () => number;
  /** Injectable sleep function for deterministic retry tests. */
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Injectable random source `[0, 1)` for deterministic jitter tests. */
  readonly random?: () => number;
}

const SAFE_RETRY_METHODS: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD', 'OPTIONS']);

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error) {
    return reason;
  }
  const err = new Error(typeof reason === 'string' ? reason : 'The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError(signal.reason));
  }
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError(signal?.reason));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Serialize Huma-compatible query parameters.
 * Skips `undefined`/`null` values and repeats array entries (`key=a&key=b`).
 */
export function serializeQueryParams(params?: QueryParams): string {
  if (!params) {
    return '';
  }

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) {
          search.append(key, String(item));
        }
      }
    } else {
      search.append(key, String(value));
    }
  }

  return search.toString();
}

function isRetrySafe(request: TransportRequest): boolean {
  if (SAFE_RETRY_METHODS.has(request.method)) {
    return true;
  }
  if (request.idempotent === true) {
    return true;
  }
  return typeof request.idempotencyKey === 'string' && request.idempotencyKey.trim().length > 0;
}

function computeFullJitterBackoffMs(
  retryAttempt: number,
  initialDelayMs: number,
  maxDelayMs: number,
  random: () => number,
): number {
  const cap = Math.min(maxDelayMs, initialDelayMs * 2 ** retryAttempt);
  const sample = Math.max(0, Math.min(1, random()));
  return Math.floor(sample * cap);
}

function buildRequestBody(request: TransportRequest, headers: Headers): BodyInit | undefined {
  const { body, contentType } = request;
  if (body === undefined) {
    return undefined;
  }

  if (body instanceof FormData) {
    headers.delete('content-type');
    return body;
  }

  if (body instanceof URLSearchParams) {
    if (!headers.has('content-type')) {
      headers.set('content-type', 'application/x-www-form-urlencoded');
    }
    return body;
  }

  if (contentType === 'form' && typeof body === 'object' && body !== null) {
    const form = new URLSearchParams();
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
      if (value !== undefined && value !== null) {
        form.append(key, String(value));
      }
    }
    if (!headers.has('content-type')) {
      headers.set('content-type', 'application/x-www-form-urlencoded');
    }
    return form;
  }

  if (
    contentType === 'raw' ||
    body instanceof Uint8Array ||
    body instanceof ArrayBuffer ||
    body instanceof Blob
  ) {
    return body as BodyInit;
  }

  if (!headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return JSON.stringify(body);
}

/**
 * Resilient Web-Standards HTTP transport for d. Universe APIs.
 *
 * Guarantees:
 * - Exponential backoff with full jitter on `429`, `5xx`, and transient network errors.
 * - Honors `Retry-After` (delay-seconds and HTTP-date).
 * - Never auto-retries mutating methods unless explicitly marked idempotent (`idempotent: true`
 *   or `idempotencyKey` supplied).
 * - Performs a single transparent OAuth token invalidation + retry on `401 Unauthorized`.
 */
export class Transport {
  readonly #baseUrl: string;
  readonly #tokenProvider: TokenProvider | undefined;
  readonly #maxRetries: number;
  readonly #initialRetryDelayMs: number;
  readonly #maxRetryDelayMs: number;
  readonly #timeoutMs: number;
  readonly #userAgent: string;
  readonly #defaultHeaders: Readonly<Record<string, string>>;
  readonly #fetch: typeof globalThis.fetch;
  readonly #clock: () => number;
  readonly #sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly #random: () => number;

  constructor(options: TransportOptions) {
    const maxRetries = options.maxRetries ?? 2;
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw new RangeError('maxRetries must be a non-negative integer.');
    }

    const initialRetryDelayMs = options.initialRetryDelayMs ?? 250;
    if (!Number.isFinite(initialRetryDelayMs) || initialRetryDelayMs < 0) {
      throw new RangeError('initialRetryDelayMs must be a non-negative finite number.');
    }

    const maxRetryDelayMs = options.maxRetryDelayMs ?? 10_000;
    if (!Number.isFinite(maxRetryDelayMs) || maxRetryDelayMs < 0) {
      throw new RangeError('maxRetryDelayMs must be a non-negative finite number.');
    }

    const timeoutMs = options.timeoutMs ?? 30_000;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new RangeError('timeoutMs must be a positive finite number.');
    }

    const fetchImpl = options.fetch ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      throw new TypeError('No fetch implementation available. Pass `fetch` in options.');
    }

    this.#baseUrl = resolveBaseUrl({ baseUrl: options.baseUrl });
    this.#tokenProvider = options.tokenProvider;
    this.#maxRetries = maxRetries;
    this.#initialRetryDelayMs = initialRetryDelayMs;
    this.#maxRetryDelayMs = maxRetryDelayMs;
    this.#timeoutMs = timeoutMs;
    this.#userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.#defaultHeaders = options.defaultHeaders ? { ...options.defaultHeaders } : {};
    this.#fetch = fetchImpl;
    this.#clock = options.clock ?? (() => Date.now());
    this.#sleep = options.sleep ?? defaultSleep;
    this.#random = options.random ?? Math.random;
  }

  get baseUrl(): string {
    return this.#baseUrl;
  }

  async request<T = unknown>(req: TransportRequest): Promise<T> {
    const url = this.#buildUrl(req.path, req.query);
    const maxRetries = req.maxRetries ?? this.#maxRetries;
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw new RangeError('maxRetries must be a non-negative integer.');
    }

    const timeoutMs = req.timeoutMs ?? this.#timeoutMs;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new RangeError('timeoutMs must be a positive finite number.');
    }

    const retrySafe = isRetrySafe(req);
    const useAuth = req.auth !== false && this.#tokenProvider !== undefined;
    const responseType = req.responseType ?? 'json';

    let retryAttempt = 0;
    let didRefreshAuth = false;

    while (true) {
      if (req.signal?.aborted) {
        throw createAbortError(req.signal.reason);
      }

      const headers = new Headers();
      headers.set('user-agent', this.#userAgent);
      if (responseType === 'json') {
        headers.set('accept', 'application/json');
      }

      for (const [k, v] of Object.entries(this.#defaultHeaders)) {
        headers.set(k, v);
      }
      if (req.headers) {
        for (const [k, v] of Object.entries(req.headers)) {
          headers.set(k, v);
        }
      }

      if (
        typeof req.idempotencyKey === 'string' &&
        req.idempotencyKey.trim().length > 0 &&
        !headers.has('idempotency-key')
      ) {
        headers.set('idempotency-key', req.idempotencyKey.trim());
      }

      let usedToken: string | undefined;
      if (useAuth && this.#tokenProvider) {
        usedToken = await this.#tokenProvider.getAccessToken({
          forceRefresh: didRefreshAuth,
          signal: req.signal,
        });
        headers.set('authorization', `Bearer ${usedToken}`);
      }

      const body = buildRequestBody(req, headers);

      const attemptController = new AbortController();
      let timedOut = false;
      let callerAborted = false;

      const onCallerAbort = () => {
        callerAborted = true;
        attemptController.abort(req.signal?.reason);
      };
      if (req.signal) {
        if (req.signal.aborted) {
          throw createAbortError(req.signal.reason);
        }
        req.signal.addEventListener('abort', onCallerAbort, { once: true });
      }

      const timer = setTimeout(() => {
        timedOut = true;
        attemptController.abort();
      }, timeoutMs);

      let response: Response;
      try {
        response = await this.#fetch(url, {
          method: req.method,
          headers,
          body,
          signal: attemptController.signal,
        });
      } catch (error: unknown) {
        clearTimeout(timer);
        req.signal?.removeEventListener('abort', onCallerAbort);

        if (callerAborted || req.signal?.aborted) {
          throw createAbortError(req.signal?.reason ?? error);
        }

        const transportError = new DUniverseError({
          message: timedOut
            ? `Request ${req.method} ${req.path} timed out after ${timeoutMs}ms.`
            : `Network error during ${req.method} ${req.path}.`,
          key: timedOut ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
          cause: error,
        });

        if (retrySafe && retryAttempt < maxRetries) {
          const delayMs = computeFullJitterBackoffMs(
            retryAttempt,
            this.#initialRetryDelayMs,
            this.#maxRetryDelayMs,
            this.#random,
          );
          retryAttempt += 1;
          await this.#sleep(delayMs, req.signal);
          continue;
        }

        throw transportError;
      }

      try {
        // Single transparent 401 token invalidation + retry when using OAuth credentials.
        if (response.status === 401 && useAuth && this.#tokenProvider && !didRefreshAuth) {
          didRefreshAuth = true;
          this.#tokenProvider.invalidate(usedToken);
          await response.body?.cancel().catch(() => undefined);
          continue;
        }

        if (!response.ok) {
          const rawBody = await response.text();
          const nowMs = this.#clock();
          const retryableStatus =
            response.status === 429 || (response.status >= 500 && response.status <= 599);

          if (retryableStatus && retrySafe && retryAttempt < maxRetries) {
            const retryAfterMs =
              response.status === 429
                ? parseRetryAfterMs(response.headers.get('retry-after'), nowMs)
                : undefined;
            const delayMs =
              retryAfterMs !== undefined
                ? retryAfterMs
                : computeFullJitterBackoffMs(
                    retryAttempt,
                    this.#initialRetryDelayMs,
                    this.#maxRetryDelayMs,
                    this.#random,
                  );
            retryAttempt += 1;
            await this.#sleep(delayMs, req.signal);
            continue;
          }

          throw createErrorFromResponse(response, rawBody, nowMs);
        }

        if (response.status === 204 || responseType === 'void') {
          await response.body?.cancel().catch(() => undefined);
          return undefined as T;
        }

        if (responseType === 'text') {
          return (await response.text()) as T;
        }

        if (responseType === 'bytes') {
          return new Uint8Array(await response.arrayBuffer()) as T;
        }

        const rawText = await response.text();
        if (rawText.trim().length === 0) {
          return undefined as T;
        }
        return JSON.parse(rawText) as T;
      } finally {
        clearTimeout(timer);
        req.signal?.removeEventListener('abort', onCallerAbort);
      }
    }
  }

  #buildUrl(requestPath: string, query?: QueryParams): string {
    const normalizedPath = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const queryString = serializeQueryParams(query);
    return queryString.length > 0
      ? `${this.#baseUrl}${normalizedPath}?${queryString}`
      : `${this.#baseUrl}${normalizedPath}`;
  }
}
