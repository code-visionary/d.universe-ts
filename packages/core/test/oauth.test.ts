import { inspect } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { AuthenticationError, ValidationError } from '../src/errors.js';
import { OAuthTokenManager } from '../src/oauth.js';
import { DEFAULT_USER_AGENT } from '../src/version.js';

describe('OAuthTokenManager', () => {
  it('mints token with form-encoded client_credentials, optional scope, and honest User-Agent', async () => {
    let capturedUrl = '';
    let capturedBody = '';
    let capturedHeaders: Headers | undefined;

    const mockFetch: typeof globalThis.fetch = vi.fn(async (input, init) => {
      capturedUrl = String(input);
      capturedHeaders = new Headers(init?.headers);
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          access_token: 'tok_initial_secret_value',
          token_type: 'Bearer',
          expires_in: 900,
          scope: 'read:orders write:stock',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    const manager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app/',
      clientId: 'client_123',
      clientSecret: 'super_secret_xyz',
      scopes: ['read:orders', 'write:stock'],
      fetch: mockFetch,
    });

    const token = await manager.getAccessToken();
    expect(token).toBe('tok_initial_secret_value');
    expect(capturedUrl).toBe('https://management.dgas.app/oauth/token');
    expect(capturedHeaders?.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(capturedHeaders?.get('user-agent')).toBe(DEFAULT_USER_AGENT);

    const parsedForm = new URLSearchParams(capturedBody);
    expect(parsedForm.get('grant_type')).toBe('client_credentials');
    expect(parsedForm.get('client_id')).toBe('client_123');
    expect(parsedForm.get('client_secret')).toBe('super_secret_xyz');
    expect(parsedForm.get('scope')).toBe('read:orders write:stock');
  });

  it('deduplicates concurrent token requests (single-flight)', async () => {
    let fetchCalls = 0;
    let resolveFetch!: (res: Response) => void;

    const mockFetch: typeof globalThis.fetch = vi.fn(async () => {
      fetchCalls += 1;
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
    });

    const manager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: 'secret_abc',
      fetch: mockFetch,
    });

    const pending = Array.from({ length: 20 }, () => manager.getAccessToken());
    expect(fetchCalls).toBe(1);

    resolveFetch(
      new Response(
        JSON.stringify({
          access_token: 'tok_single_flight',
          token_type: 'Bearer',
          expires_in: 900,
        }),
        { status: 200 },
      ),
    );

    const results = await Promise.all(pending);
    expect(fetchCalls).toBe(1);
    expect(results).toEqual(Array(20).fill('tok_single_flight'));
  });

  it('proactively refreshes 60 seconds before expiry using deterministic clock', async () => {
    let nowMs = 1_700_000_000_000;
    let mintCount = 0;

    const mockFetch: typeof globalThis.fetch = vi.fn(async () => {
      mintCount += 1;
      return new Response(
        JSON.stringify({
          access_token: `tok_${mintCount}`,
          token_type: 'Bearer',
          expires_in: 300,
        }),
        { status: 200 },
      );
    });

    const manager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: 'secret_abc',
      clock: () => nowMs,
      fetch: mockFetch,
    });

    expect(await manager.getAccessToken()).toBe('tok_1');
    expect(mintCount).toBe(1);

    // 239 seconds elapsed (61s remaining > 60s buffer): still cached.
    nowMs += 239_000;
    expect(await manager.getAccessToken()).toBe('tok_1');
    expect(mintCount).toBe(1);

    // 240 seconds elapsed (60s remaining == 60s buffer): triggers proactive refresh.
    nowMs += 1_000;
    expect(await manager.getAccessToken()).toBe('tok_2');
    expect(mintCount).toBe(2);
  });

  it('supports conditional and unconditional invalidation without evicting newer tokens', async () => {
    let mintCount = 0;
    const mockFetch: typeof globalThis.fetch = vi.fn(async () => {
      mintCount += 1;
      return new Response(
        JSON.stringify({
          access_token: `tok_${mintCount}`,
          token_type: 'Bearer',
          expires_in: 900,
        }),
        { status: 200 },
      );
    });

    const manager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: 'secret_abc',
      fetch: mockFetch,
    });

    expect(await manager.getAccessToken()).toBe('tok_1');

    // Invalidating an unrelated token does not clear cache.
    manager.invalidate('tok_other');
    expect(await manager.getAccessToken()).toBe('tok_1');
    expect(mintCount).toBe(1);

    // Invalidating the matching stale token triggers a refresh.
    manager.invalidate('tok_1');
    expect(await manager.getAccessToken()).toBe('tok_2');
    expect(mintCount).toBe(2);

    // Unconditional invalidation clears cache.
    manager.invalidate();
    expect(await manager.getAccessToken()).toBe('tok_3');
    expect(mintCount).toBe(3);
  });

  it('isolates caller AbortSignal from shared single-flight token fetch', async () => {
    let resolveFetch!: (res: Response) => void;
    const mockFetch: typeof globalThis.fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const manager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: 'secret_abc',
      fetch: mockFetch,
    });

    const abortController = new AbortController();
    const callerA = manager.getAccessToken({ signal: abortController.signal });
    const callerB = manager.getAccessToken();

    abortController.abort(new Error('caller A cancelled'));
    await expect(callerA).rejects.toThrow('caller A cancelled');

    resolveFetch(
      new Response(
        JSON.stringify({ access_token: 'tok_shared', token_type: 'Bearer', expires_in: 900 }),
        { status: 200 },
      ),
    );
    expect(await callerB).toBe('tok_shared');
  });

  it('never leaks clientSecret or raw access tokens in JSON, keys, or inspect output', async () => {
    const secret = 'wh_very_sensitive_client_secret_999';
    const token = 'eyJhbGciOiJFZERTQSJ9.sensitive.token';

    const mockFetch: typeof globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ access_token: token, token_type: 'Bearer', expires_in: 900 }),
        { status: 200 },
      );
    });

    const manager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: secret,
      fetch: mockFetch,
    });

    await manager.getAccessToken();

    const serialized = JSON.stringify(manager);
    const inspected = inspect(manager);
    const enumerableValues = JSON.stringify(Object.values(manager));

    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain(token);
    expect(inspected).not.toContain(secret);
    expect(inspected).not.toContain(token);
    expect(enumerableValues).not.toContain(secret);
    expect(enumerableValues).not.toContain(token);
  });

  it('maps RFC 6749 OAuth error responses to AuthenticationError and ValidationError', async () => {
    const authFailFetch: typeof globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: 'invalid_client', error_description: 'Bad secret' }),
        { status: 401 },
      );
    });

    const authManager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: 'bad_secret',
      fetch: authFailFetch,
    });
    await expect(authManager.getAccessToken()).rejects.toThrow(AuthenticationError);

    const scopeFailFetch: typeof globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: 'invalid_scope', error_description: 'Unknown scope' }),
        { status: 400 },
      );
    });

    const scopeManager = new OAuthTokenManager({
      baseUrl: 'https://management.dgas.app',
      clientId: 'client_123',
      clientSecret: 'secret_abc',
      scopes: 'invalid:scope',
      fetch: scopeFailFetch,
    });
    await expect(scopeManager.getAccessToken()).rejects.toThrow(ValidationError);
  });
});
