import { describe, expect, it, vi } from 'vitest';
import {
  AuthenticationError,
  ConflictError,
  type DUniverseError,
  RateLimitError,
  ServerError,
} from '../src/errors.js';
import { OAuthTokenManager } from '../src/oauth.js';
import { Transport, serializeQueryParams } from '../src/transport.js';
import { DEFAULT_USER_AGENT } from '../src/version.js';

describe('Transport', () => {
  it('serializes Huma query params with repeated arrays and skips undefined/null', () => {
    const query = serializeQueryParams({
      limit: 50,
      offset: 0,
      active: true,
      hub_id: ['hub-1', 'hub-2', undefined, null],
      query: undefined,
      empty: null,
    });
    expect(query).toBe('limit=50&offset=0&active=true&hub_id=hub-1&hub_id=hub-2');
  });

  it('sends honest User-Agent and Bearer token on authenticated requests', async () => {
    const capturedRequests: Array<{ url: string; headers: Headers }> = [];
    const mockFetch: typeof globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      capturedRequests.push({ url, headers });
      if (url.endsWith('/oauth/token')) {
        return new Response(
          JSON.stringify({ access_token: 'tok_live', token_type: 'Bearer', expires_in: 900 }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const tokenProvider = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'cid',
      clientSecret: 'csec',
      fetch: mockFetch,
    });
    const transport = new Transport({
      baseUrl: 'https://management.dgas.app',
      tokenProvider,
      fetch: mockFetch,
    });

    const result = await transport.request<{ ok: boolean }>({
      method: 'GET',
      path: '/api/v1/orders',
      query: { limit: 10, status: ['processing', 'completed'] },
    });

    expect(result).toEqual({ ok: true });
    expect(capturedRequests).toHaveLength(2);
    expect(capturedRequests[1]?.url).toBe(
      'https://management.dgas.app/api/v1/orders?limit=10&status=processing&status=completed',
    );
    expect(capturedRequests[1]?.headers.get('user-agent')).toBe(DEFAULT_USER_AGENT);
    expect(capturedRequests[1]?.headers.get('authorization')).toBe('Bearer tok_live');
  });

  it('performs exactly one 401 token invalidation + retry and stops on repeated 401', async () => {
    let tokenMintCount = 0;
    let apiCallCount = 0;

    const mockFetch: typeof globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/oauth/token')) {
        tokenMintCount += 1;
        return new Response(
          JSON.stringify({
            access_token: `tok_${tokenMintCount}`,
            token_type: 'Bearer',
            expires_in: 900,
          }),
          { status: 200 },
        );
      }
      apiCallCount += 1;
      const auth = new Headers(init?.headers).get('authorization');
      if (auth === 'Bearer tok_1') {
        return new Response(
          JSON.stringify({
            code: 401,
            message: 'Unauthorized',
            data: { code: 401, error: 'key rotated', key: 'TOKEN_INVALID' },
          }),
          { status: 401 },
        );
      }
      return new Response(JSON.stringify({ recovered: true }), { status: 200 });
    });

    const tokenProvider = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'cid',
      clientSecret: 'csec',
      fetch: mockFetch,
    });
    const transport = new Transport({
      baseUrl: 'https://management.dgas.app',
      tokenProvider,
      fetch: mockFetch,
    });

    const recovered = await transport.request<{ recovered: boolean }>({
      method: 'POST',
      path: '/api/v1/orders/ord_1/acknowledgement',
    });
    expect(recovered).toEqual({ recovered: true });
    expect(tokenMintCount).toBe(2);
    expect(apiCallCount).toBe(2);

    // When 401 persists after refresh, throw AuthenticationError without looping.
    let persistentApiCalls = 0;
    const always401Fetch: typeof globalThis.fetch = vi.fn(async (input) => {
      if (String(input).endsWith('/oauth/token')) {
        return new Response(
          JSON.stringify({ access_token: 'tok_bad', token_type: 'Bearer', expires_in: 900 }),
          { status: 200 },
        );
      }
      persistentApiCalls += 1;
      return new Response(
        JSON.stringify({
          code: 401,
          message: 'Unauthorized',
          data: { code: 401, error: 'revoked', key: 'UNAUTHORIZED' },
        }),
        { status: 401 },
      );
    });

    const failingTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      tokenProvider: new OAuthTokenManager({
        baseUrl: 'https://management.dgas.app',
        clientId: 'cid',
        clientSecret: 'csec',
        fetch: always401Fetch,
      }),
      fetch: always401Fetch,
    });

    await expect(failingTransport.request({ method: 'GET', path: '/api/v1/hubs' })).rejects.toThrow(
      AuthenticationError,
    );
    expect(persistentApiCalls).toBe(2);
  });

  it('reuses refreshed token across concurrent 401 recoveries and subsequent 5xx retries', async () => {
    // Scenario (a): two concurrent callers both get 401 on tok_1 -> only ONE refresh (tok_2) occurs.
    let concurrentMints = 0;
    const concurrentFetch: typeof globalThis.fetch = vi.fn(async (input, init) => {
      if (String(input).endsWith('/oauth/token')) {
        concurrentMints += 1;
        return new Response(
          JSON.stringify({
            access_token: `tok_${concurrentMints}`,
            token_type: 'Bearer',
            expires_in: 900,
          }),
          { status: 200 },
        );
      }
      const auth = new Headers(init?.headers).get('authorization');
      if (auth === 'Bearer tok_1') {
        return new Response(JSON.stringify({ error: 'expired' }), { status: 401 });
      }
      return new Response(JSON.stringify({ auth }), { status: 200 });
    });

    const sharedTokens = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'cid',
      clientSecret: 'csec',
      fetch: concurrentFetch,
    });
    const concurrentTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      tokenProvider: sharedTokens,
      fetch: concurrentFetch,
    });

    // Prime cache with tok_1 so both concurrent requests start with tok_1.
    expect(await sharedTokens.getAccessToken()).toBe('tok_1');
    expect(concurrentMints).toBe(1);

    const [resA, resB] = await Promise.all([
      concurrentTransport.request<{ auth: string }>({ method: 'GET', path: '/api/v1/orders' }),
      concurrentTransport.request<{ auth: string }>({ method: 'GET', path: '/api/v1/hubs' }),
    ]);

    expect(resA).toEqual({ auth: 'Bearer tok_2' });
    expect(resB).toEqual({ auth: 'Bearer tok_2' });
    expect(concurrentMints).toBe(2);

    // Scenario (b): 401 refreshes to tok_2, then a 503 retry reuses tok_2 without minting tok_3.
    let retryMints = 0;
    let apiAttempt = 0;
    const retryAuthHeaders: Array<string | null> = [];
    const retryFetch: typeof globalThis.fetch = vi.fn(async (input, init) => {
      if (String(input).endsWith('/oauth/token')) {
        retryMints += 1;
        return new Response(
          JSON.stringify({
            access_token: `tok_${retryMints}`,
            token_type: 'Bearer',
            expires_in: 900,
          }),
          { status: 200 },
        );
      }
      apiAttempt += 1;
      retryAuthHeaders.push(new Headers(init?.headers).get('authorization'));
      if (apiAttempt === 1) {
        return new Response(JSON.stringify({ error: 'rotated' }), { status: 401 });
      }
      if (apiAttempt === 2) {
        return new Response(JSON.stringify({ error: 'transient' }), { status: 503 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const retryTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      tokenProvider: new OAuthTokenManager({
        baseUrl: 'https://management.dgas.app',
        clientId: 'cid',
        clientSecret: 'csec',
        fetch: retryFetch,
      }),
      maxRetries: 2,
      sleep: async () => undefined,
      fetch: retryFetch,
    });

    expect(await retryTransport.request({ method: 'GET', path: '/api/v1/orders' })).toEqual({
      ok: true,
    });
    expect(retryMints).toBe(2);
    expect(retryAuthHeaders).toEqual(['Bearer tok_1', 'Bearer tok_2', 'Bearer tok_2']);
  });

  it('retries 429 honoring Retry-After (seconds and HTTP-date) on safe methods', async () => {
    const nowMs = Date.UTC(2026, 11, 11, 12, 0, 0);
    const sleeps: number[] = [];
    let attempts = 0;

    const mockFetch: typeof globalThis.fetch = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response('{"error":"too_many"}', {
          status: 429,
          headers: { 'retry-after': '3' },
        });
      }
      if (attempts === 2) {
        return new Response('{"error":"too_many"}', {
          status: 429,
          headers: { 'retry-after': new Date(nowMs + 7_000).toUTCString() },
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const transport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 2,
      clock: () => nowMs,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetch: mockFetch,
    });

    const res = await transport.request<{ ok: boolean }>({ method: 'GET', path: '/api/v1/orders' });
    expect(res).toEqual({ ok: true });
    expect(attempts).toBe(3);
    expect(sleeps).toEqual([3_000, 7_000]);
  });

  it('never retries non-idempotent POST but retries idempotent POST (e.g. stock.reconcile)', async () => {
    const sleeps: number[] = [];

    // 1. Non-idempotent POST -> MUST NOT retry on 503 or 429
    let unsafeAttempts = 0;
    const unsafeFetch: typeof globalThis.fetch = vi.fn(async () => {
      unsafeAttempts += 1;
      return new Response(
        JSON.stringify({
          code: 503,
          message: 'Unavailable',
          data: { code: 503, error: 'temporary outage', key: 'SERVICE_UNAVAILABLE' },
        }),
        { status: 503 },
      );
    });

    const unsafeTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 3,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetch: unsafeFetch,
    });

    await expect(
      unsafeTransport.request({
        method: 'POST',
        path: '/api/v1/variants/var_1/stock/adjust',
        body: { delta: -2 },
      }),
    ).rejects.toThrow(ServerError);
    expect(unsafeAttempts).toBe(1);
    expect(sleeps).toEqual([]);

    // 2. Idempotent POST with idempotencyKey -> retries on 503 and succeeds
    let safeAttempts = 0;
    let capturedIdempotencyHeader: string | null = null;
    const safeFetch: typeof globalThis.fetch = vi.fn(async (_input, init) => {
      safeAttempts += 1;
      capturedIdempotencyHeader = new Headers(init?.headers).get('idempotency-key');
      if (safeAttempts < 3) {
        return new Response('unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ on_hand: 42 }), { status: 200 });
    });

    const safeTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 2,
      initialRetryDelayMs: 100,
      random: () => 0.5,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetch: safeFetch,
    });

    const res = await safeTransport.request<{ on_hand: number }>({
      method: 'POST',
      path: '/api/v1/variants/var_1/stock/reconcile',
      body: { on_hand: 42, idempotency_key: 'erp-sync-2026-12-11-001' },
      idempotencyKey: 'erp-sync-2026-12-11-001',
    });

    expect(res).toEqual({ on_hand: 42 });
    expect(safeAttempts).toBe(3);
    expect(capturedIdempotencyHeader).toBe('erp-sync-2026-12-11-001');
    // Attempt 0 cap=100 * 0.5 = 50, attempt 1 cap=200 * 0.5 = 100
    expect(sleeps).toEqual([50, 100]);
  });

  it('never retries non-retryable 4xx errors and exhausts retry budget cleanly on 429', async () => {
    let conflictCalls = 0;
    const conflictTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 3,
      sleep: async () => undefined,
      fetch: vi.fn(async () => {
        conflictCalls += 1;
        return new Response(
          JSON.stringify({
            code: 409,
            message: 'Conflict',
            data: { code: 409, error: 'key conflict', key: 'STOCK_MOVEMENT_KEY_CONFLICT' },
          }),
          { status: 409 },
        );
      }),
    });

    await expect(
      conflictTransport.request({
        method: 'POST',
        path: '/api/v1/variants/v1/stock/reconcile',
        idempotent: true,
        body: { on_hand: 10, idempotency_key: 'dup' },
      }),
    ).rejects.toThrow(ConflictError);
    expect(conflictCalls).toBe(1);

    let rateLimitCalls = 0;
    const rateLimitTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 1,
      sleep: async () => undefined,
      fetch: vi.fn(async () => {
        rateLimitCalls += 1;
        return new Response('rate limited', { status: 429, headers: { 'retry-after': '5' } });
      }),
    });

    await expect(
      rateLimitTransport.request({ method: 'GET', path: '/api/v1/orders' }),
    ).rejects.toThrow(RateLimitError);
    expect(rateLimitCalls).toBe(2);
  });

  it('retries transient network errors for safe requests and never retries caller aborts', async () => {
    let networkAttempts = 0;
    const networkTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 2,
      sleep: async () => undefined,
      fetch: vi.fn(async () => {
        networkAttempts += 1;
        if (networkAttempts === 1) {
          throw new TypeError('fetch failed');
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    });

    expect(await networkTransport.request({ method: 'GET', path: '/api/v1/hubs' })).toEqual({
      ok: true,
    });
    expect(networkAttempts).toBe(2);

    const abortController = new AbortController();
    abortController.abort(new Error('user aborted'));
    let abortFetchCalls = 0;
    const abortTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 3,
      fetch: vi.fn(async () => {
        abortFetchCalls += 1;
        return new Response('{}', { status: 200 });
      }),
    });

    await expect(
      abortTransport.request({
        method: 'GET',
        path: '/api/v1/hubs',
        signal: abortController.signal,
      }),
    ).rejects.toThrow('user aborted');
    expect(abortFetchCalls).toBe(0);
  });

  it('supports timeoutMs, FormData bodies, text/CSV responses, and 204 void responses', async () => {
    // 1. Timeout
    const slowTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      maxRetries: 0,
      timeoutMs: 25,
      fetch: vi.fn(
        (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      ),
    });
    await expect(
      slowTransport.request({ method: 'GET', path: '/api/v1/hubs' }),
    ).rejects.toMatchObject({ key: 'REQUEST_TIMEOUT' } satisfies Partial<DUniverseError>);

    // 2. FormData does not force application/json content-type
    let formContentType: string | null = 'unset';
    const formTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      fetch: vi.fn(async (_input, init) => {
        formContentType = new Headers(init?.headers).get('content-type');
        return new Response(JSON.stringify({ uploaded: true }), { status: 201 });
      }),
    });
    const form = new FormData();
    form.append('filename', 'photo.jpg');
    expect(
      await formTransport.request({
        method: 'POST',
        path: '/upload',
        body: form,
      }),
    ).toEqual({ uploaded: true });
    expect(formContentType).toBeNull();

    // 3. Text/CSV and 204 Void
    const miscTransport = new Transport({
      baseUrl: 'https://management.dgas.app',
      fetch: vi.fn(async (input) => {
        if (String(input).endsWith('.csv')) {
          return new Response('id,amount\n1,1500\n', {
            status: 200,
            headers: { 'content-type': 'text/csv' },
          });
        }
        return new Response(null, { status: 204 });
      }),
    });
    expect(
      await miscTransport.request<string>({
        method: 'GET',
        path: '/api/v1/hubs/h1/finance/statement.csv',
        responseType: 'text',
      }),
    ).toBe('id,amount\n1,1500\n');
    expect(
      await miscTransport.request<void>({
        method: 'DELETE',
        path: '/api/v1/units/u1',
        responseType: 'void',
      }),
    ).toBeUndefined();
  });
});
