import { resolveBaseUrl } from './config.js';
import { AuthenticationError, DUniverseError, createErrorFromResponse } from './errors.js';
import { DEFAULT_USER_AGENT } from './version.js';

export interface GetAccessTokenOptions {
  /** Bypass the cached token and mint a fresh one. */
  readonly forceRefresh?: boolean;
  /** Optional abort signal for this caller (does not cancel shared in-flight requests for other callers). */
  readonly signal?: AbortSignal;
}

export interface TokenProvider {
  getAccessToken(options?: GetAccessTokenOptions): Promise<string>;
  invalidate(failedToken?: string): void;
}

export interface OAuthTokenManagerOptions {
  readonly baseUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  /** Optional RFC 6749 scope downscoping (space-delimited string or list of permission strings). */
  readonly scopes?: string | readonly string[];
  /** Seconds before token expiry at which a proactive refresh occurs (default: `60`). */
  readonly refreshBufferSeconds?: number;
  /** Token request timeout in milliseconds (default: `30_000`). */
  readonly timeoutMs?: number;
  /** User-Agent header value (defaults to `code-visionary-d-universe-ts/<version>`). */
  readonly userAgent?: string;
  /** Custom `fetch` implementation (defaults to `globalThis.fetch`). */
  readonly fetch?: typeof globalThis.fetch;
  /** Deterministic epoch-millisecond clock for testing (defaults to `() => Date.now()`). */
  readonly clock?: () => number;
}

interface CachedToken {
  readonly accessToken: string;
  readonly expiresAtMs: number;
  readonly refreshAtMs: number;
  readonly scope: string | undefined;
}

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error) {
    return reason;
  }
  const err = new Error(typeof reason === 'string' ? reason : 'The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(createAbortError(signal.reason));
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError(signal.reason));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

function normalizeScope(scopes: string | readonly string[] | undefined): string | undefined {
  if (scopes === undefined) {
    return undefined;
  }
  const raw = typeof scopes === 'string' ? scopes : scopes.join(' ');
  const normalized = raw
    .trim()
    .split(/\s+/)
    .filter((item) => item.length > 0)
    .join(' ');
  return normalized.length > 0 ? normalized : undefined;
}

/**
 * OAuth 2.0 `client_credentials` token manager with in-memory caching, single-flight
 * deduplication, proactive pre-expiry refresh, and credential/token redaction.
 */
export class OAuthTokenManager implements TokenProvider {
  readonly #baseUrl: string;
  readonly #clientId: string;
  readonly #clientSecret: string;
  readonly #scope: string | undefined;
  readonly #refreshBufferMs: number;
  readonly #timeoutMs: number;
  readonly #userAgent: string;
  readonly #fetch: typeof globalThis.fetch;
  readonly #clock: () => number;

  #cachedToken: CachedToken | undefined;
  #inFlight: Promise<string> | undefined;

  constructor(options: OAuthTokenManagerOptions) {
    if (!options.clientId || options.clientId.trim().length === 0) {
      throw new TypeError('OAuth clientId must be a non-empty string.');
    }
    if (!options.clientSecret || options.clientSecret.trim().length === 0) {
      throw new TypeError('OAuth clientSecret must be a non-empty string.');
    }

    const refreshBufferSeconds = options.refreshBufferSeconds ?? 60;
    if (!Number.isFinite(refreshBufferSeconds) || refreshBufferSeconds < 0) {
      throw new RangeError('refreshBufferSeconds must be a non-negative finite number.');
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
    this.#clientId = options.clientId.trim();
    this.#clientSecret = options.clientSecret;
    this.#scope = normalizeScope(options.scopes);
    this.#refreshBufferMs = refreshBufferSeconds * 1000;
    this.#timeoutMs = timeoutMs;
    this.#userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.#fetch = fetchImpl;
    this.#clock = options.clock ?? (() => Date.now());
  }

  /**
   * Returns a valid access token, using the cached token if not within the proactive refresh
   * window, or sharing a single in-flight token mint request across concurrent callers.
   */
  async getAccessToken(options?: GetAccessTokenOptions): Promise<string> {
    const signal = options?.signal;
    if (signal?.aborted) {
      throw createAbortError(signal.reason);
    }

    if (!options?.forceRefresh && this.#cachedToken !== undefined) {
      if (this.#clock() < this.#cachedToken.refreshAtMs) {
        return this.#cachedToken.accessToken;
      }
    }

    if (this.#inFlight === undefined) {
      this.#inFlight = this.#mintToken().finally(() => {
        this.#inFlight = undefined;
      });
    }

    return raceWithSignal(this.#inFlight, signal);
  }

  /**
   * Evict the cached access token (e.g. before a 1x `401` retry after credential or key rotation).
   * When `failedToken` is provided, only evicts if the cache still holds that exact token.
   */
  invalidate(failedToken?: string): void {
    if (failedToken === undefined || this.#cachedToken?.accessToken === failedToken) {
      this.#cachedToken = undefined;
    }
  }

  /** Safe JSON representation that never leaks `clientSecret` or access tokens. */
  toJSON(): Readonly<{ baseUrl: string; clientId: string; scope: string | undefined }> {
    return {
      baseUrl: this.#baseUrl,
      clientId: this.#clientId,
      scope: this.#scope,
    };
  }

  /** Safe Node inspect representation that never leaks `clientSecret` or access tokens. */
  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `OAuthTokenManager { baseUrl: '${this.#baseUrl}', clientId: '${this.#clientId}', clientSecret: '[REDACTED]' }`;
  }

  async #mintToken(): Promise<string> {
    const startedAtMs = this.#clock();
    const form = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.#clientId,
      client_secret: this.#clientSecret,
    });
    if (this.#scope !== undefined) {
      form.set('scope', this.#scope);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.#timeoutMs);

    let response: Response;
    try {
      response = await this.#fetch(`${this.#baseUrl}/oauth/token`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': this.#userAgent,
        },
        body: form,
        signal: controller.signal,
      });
    } catch (error: unknown) {
      if (timedOut) {
        throw new DUniverseError({
          message: `OAuth token request timed out after ${this.#timeoutMs}ms.`,
          key: 'REQUEST_TIMEOUT',
          cause: error,
        });
      }
      throw new DUniverseError({
        message: 'Network error while requesting OAuth access token.',
        key: 'NETWORK_ERROR',
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }

    const rawBody = await response.text();
    if (!response.ok) {
      throw createErrorFromResponse(response, rawBody, this.#clock());
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch (error: unknown) {
      throw new AuthenticationError({
        message: 'OAuth token endpoint returned non-JSON response.',
        status: response.status,
        key: 'invalid_token_response',
        cause: error,
      });
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as Record<string, unknown>).access_token !== 'string' ||
      ((parsed as Record<string, unknown>).access_token as string).length === 0 ||
      typeof (parsed as Record<string, unknown>).expires_in !== 'number' ||
      !Number.isFinite((parsed as Record<string, unknown>).expires_in as number) ||
      ((parsed as Record<string, unknown>).expires_in as number) <= 0
    ) {
      throw new AuthenticationError({
        message: 'OAuth token endpoint returned an invalid token payload.',
        status: response.status,
        key: 'invalid_token_response',
      });
    }

    const payload = parsed as {
      access_token: string;
      expires_in: number;
      scope?: unknown;
    };

    const expiresAtMs = startedAtMs + payload.expires_in * 1000;
    const refreshAtMs = expiresAtMs - this.#refreshBufferMs;

    this.#cachedToken = {
      accessToken: payload.access_token,
      expiresAtMs,
      refreshAtMs,
      scope: typeof payload.scope === 'string' ? payload.scope : undefined,
    };

    return payload.access_token;
  }
}
