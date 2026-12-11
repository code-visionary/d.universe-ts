import { describe, expect, it } from 'vitest';
import {
  AuthenticationError,
  ConflictError,
  DUniverseError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ServerError,
  ValidationError,
  WebhookVerificationError,
  createErrorFromResponse,
  parseRetryAfterMs,
} from '../src/errors.js';

describe('errors / createErrorFromResponse', () => {
  it('parses dapp-api envelope into typed error subclasses', () => {
    const cases: Array<{
      status: number;
      key: string;
      expectedClass: new (...args: never[]) => DUniverseError;
    }> = [
      { status: 400, key: 'VALIDATION_ERROR', expectedClass: ValidationError },
      { status: 401, key: 'UNAUTHORIZED', expectedClass: AuthenticationError },
      { status: 403, key: 'FORBIDDEN', expectedClass: PermissionError },
      { status: 404, key: 'ORDER_NOT_FOUND', expectedClass: NotFoundError },
      { status: 409, key: 'STOCK_MOVEMENT_KEY_CONFLICT', expectedClass: ConflictError },
      { status: 422, key: 'UNPROCESSABLE_ENTITY', expectedClass: ValidationError },
      { status: 429, key: 'RATE_LIMITED', expectedClass: RateLimitError },
      { status: 500, key: 'INTERNAL_ERROR', expectedClass: ServerError },
      { status: 503, key: 'SERVICE_UNAVAILABLE', expectedClass: ServerError },
      { status: 418, key: 'TEAPOT', expectedClass: DUniverseError },
    ];

    for (const tc of cases) {
      const body = JSON.stringify({
        code: tc.status,
        message: 'Outer error message',
        data: {
          error: `Detailed ${tc.key}`,
          code: tc.status,
          key: tc.key,
          details: { field: 'on_hand' },
        },
      });
      const response = new Response(body, {
        status: tc.status,
        headers: {
          'content-type': 'application/json',
          'x-request-id': 'req_12345',
        },
      });

      const err = createErrorFromResponse(response, body);
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(DUniverseError);
      expect(err).toBeInstanceOf(tc.expectedClass);
      expect(err.status).toBe(tc.status);
      expect(err.key).toBe(tc.key);
      expect(err.message).toBe(`Detailed ${tc.key}`);
      expect(err.details).toEqual({ field: 'on_hand' });
      expect(err.requestId).toBe('req_12345');
    }
  });

  it('parses RFC 6749 OAuth error responses', () => {
    const body = JSON.stringify({
      error: 'invalid_client',
      error_description: 'Client credentials are invalid or revoked.',
    });
    const response = new Response(body, {
      status: 401,
      headers: { 'cf-ray': 'ray_abc' },
    });

    const err = createErrorFromResponse(response, body);
    expect(err).toBeInstanceOf(AuthenticationError);
    expect(err.status).toBe(401);
    expect(err.key).toBe('invalid_client');
    expect(err.message).toBe('Client credentials are invalid or revoked.');
    expect(err.requestId).toBe('ray_abc');
  });

  it('parses Retry-After seconds and HTTP-date into RateLimitError.retryAfterMs', () => {
    const nowMs = Date.UTC(2026, 11, 11, 12, 0, 0);

    const secondsRes = new Response('{"error":"rate_limited"}', {
      status: 429,
      headers: { 'retry-after': '12' },
    });
    const secondsErr = createErrorFromResponse(secondsRes, '{"error":"rate_limited"}', nowMs);
    expect(secondsErr).toBeInstanceOf(RateLimitError);
    expect((secondsErr as RateLimitError).retryAfterMs).toBe(12_000);

    const futureDate = new Date(nowMs + 45_000).toUTCString();
    const dateRes = new Response('', {
      status: 429,
      headers: { 'retry-after': futureDate },
    });
    const dateErr = createErrorFromResponse(dateRes, '', nowMs);
    expect(dateErr).toBeInstanceOf(RateLimitError);
    expect((dateErr as RateLimitError).retryAfterMs).toBe(45_000);
  });

  it('handles non-JSON error bodies gracefully', () => {
    const response = new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' });
    const err = createErrorFromResponse(response, '<html>502 Bad Gateway</html>');
    expect(err).toBeInstanceOf(ServerError);
    expect(err.status).toBe(502);
    expect(err.message).toContain('502 Bad Gateway');
  });

  it('constructs WebhookVerificationError with typed reason', () => {
    const err = new WebhookVerificationError({
      reason: 'timestamp_expired',
      message: 'Timestamp expired',
    });
    expect(err).toBeInstanceOf(DUniverseError);
    expect(err).toBeInstanceOf(WebhookVerificationError);
    expect(err.reason).toBe('timestamp_expired');
    expect(err.key).toBe('timestamp_expired');
  });

  it('parses edge cases in parseRetryAfterMs', () => {
    const nowMs = Date.UTC(2026, 11, 11, 12, 0, 0);
    expect(parseRetryAfterMs(null, nowMs)).toBeUndefined();
    expect(parseRetryAfterMs('', nowMs)).toBeUndefined();
    expect(parseRetryAfterMs('0', nowMs)).toBe(0);
    expect(parseRetryAfterMs('1.5', nowMs)).toBe(1500);
    expect(parseRetryAfterMs(new Date(nowMs - 5000).toUTCString(), nowMs)).toBe(0);
    expect(parseRetryAfterMs('not-a-retry-after', nowMs)).toBeUndefined();
  });
});
