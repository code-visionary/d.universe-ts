import { readFileSync } from 'node:fs';
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConflictError,
  DEFAULT_USER_AGENT,
  DUniverse,
  NotFoundError,
  ServerError,
  ValidationError,
  WebhookVerificationError,
} from '../src/index.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const WEBHOOKS_CONTRACT_PATH = path.join(ROOT_DIR, 'spec/dapp-api-universe-webhooks.json');

interface RecordedRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: IncomingMessage['headers'];
  readonly rawBody: string;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
  headers?: Record<string, string>,
): void {
  res.writeHead(status, {
    'content-type': 'application/json',
    'x-request-id': 'req_contract_01',
    ...headers,
  });
  res.end(JSON.stringify(payload));
}

describe('DUniverse HTTP contract tests', () => {
  let server: Server;
  let baseUrl: string;
  const recorded: RecordedRequest[] = [];
  let tokenIssuances = 0;
  let reconcileAttempts = 0;
  let createPriceAttempts = 0;
  let setEtaOutageAttempts = 0;
  let rotateAuthOnce = false;

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const rawBody = await readBody(req);
      const method = req.method ?? 'GET';
      const url = req.url ?? '/';
      recorded.push({ method, url, headers: req.headers, rawBody });

      const parsedUrl = new URL(url, 'http://127.0.0.1');

      if (method === 'POST' && parsedUrl.pathname === '/oauth/token') {
        tokenIssuances += 1;
        const form = new URLSearchParams(rawBody);
        if (form.get('client_id') !== 'erp_client' || form.get('client_secret') !== 'erp_secret') {
          sendJson(res, 401, {
            error: 'invalid_client',
            error_description: 'Invalid integration credentials.',
          });
          return;
        }
        sendJson(res, 200, {
          access_token: `tok_${tokenIssuances}`,
          token_type: 'Bearer',
          expires_in: 900,
          scope: form.get('scope') ?? 'read:orders update:stock',
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/.well-known/jwks.json') {
        sendJson(res, 200, {
          keys: [
            {
              kty: 'OKP',
              crv: 'Ed25519',
              use: 'sig',
              alg: 'EdDSA',
              kid: 'kid_1',
              x: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
            },
          ],
        });
        return;
      }

      if (rotateAuthOnce && req.headers.authorization === 'Bearer tok_1') {
        rotateAuthOnce = false;
        sendJson(res, 401, {
          code: 401,
          message: 'Unauthorized',
          data: { code: 401, error: 'signing key rotated', key: 'TOKEN_EXPIRED' },
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/orders') {
        const limit = Number(parsedUrl.searchParams.get('limit') ?? '2');
        const offset = Number(parsedUrl.searchParams.get('offset') ?? '0');
        const allOrders = [
          { id: 'ord_1', status: 'completed', total_cent_amount: 15000 },
          { id: 'ord_2', status: 'processing', total_cent_amount: 25000 },
          { id: 'ord_3', status: 'completed', total_cent_amount: 9900 },
        ];
        const slice = allOrders.slice(offset, offset + limit);
        sendJson(res, 200, {
          code: 200,
          message: 'OK',
          data: slice,
          metadata: {
            total: allOrders.length,
            limit,
            offset,
            has_more: offset + slice.length < allOrders.length,
          },
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/orders/ord_1') {
        sendJson(res, 200, {
          code: 200,
          message: 'OK',
          data: { id: 'ord_1', status: 'completed' },
          metadata: {},
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/prices') {
        sendJson(res, 200, {
          code: 200,
          message: 'OK',
          data: [],
          metadata: { total: 0, limit: 20, offset: 0, has_more: false },
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/orders/missing') {
        sendJson(res, 404, {
          code: 404,
          message: 'Not Found',
          data: { code: 404, error: 'Order not found', key: 'ORDER_NOT_FOUND' },
        });
        return;
      }

      if (method === 'POST' && parsedUrl.pathname === '/api/v1/variants/var_1/stock/reconcile') {
        reconcileAttempts += 1;
        const parsed = JSON.parse(rawBody) as { on_hand: number; idempotency_key: string };
        if (parsed.idempotency_key === 'conflict-key') {
          sendJson(res, 409, {
            code: 409,
            message: 'Conflict',
            data: {
              code: 409,
              error: 'Idempotency key already used with different on_hand',
              key: 'STOCK_MOVEMENT_KEY_CONFLICT',
              details: { idempotency_key: 'conflict-key' },
            },
          });
          return;
        }
        if (reconcileAttempts === 1) {
          sendJson(res, 503, {
            code: 503,
            message: 'Service Unavailable',
            data: { code: 503, error: 'Transient DB failover', key: 'SERVICE_UNAVAILABLE' },
          });
          return;
        }
        sendJson(res, 200, {
          code: 200,
          message: 'OK',
          data: {
            variant_id: 'var_1',
            on_hand: parsed.on_hand,
            held: 1,
            available: parsed.on_hand - 1,
          },
          metadata: {},
        });
        return;
      }

      if (method === 'POST' && parsedUrl.pathname === '/api/v1/prices') {
        createPriceAttempts += 1;
        sendJson(res, 503, {
          code: 503,
          message: 'Service Unavailable',
          data: { code: 503, error: 'Outage', key: 'SERVICE_UNAVAILABLE' },
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/units/unit_empty/stock') {
        // Go nil slice serialized as JSON null
        sendJson(res, 200, { code: 200, message: 'OK', data: null, metadata: {} });
        return;
      }

      if (
        method === 'DELETE' &&
        parsedUrl.pathname === '/api/v1/integrations/current/external-refs/variant/SKU%2F2026-A'
      ) {
        res.writeHead(204);
        res.end();
        return;
      }

      if (method === 'POST' && parsedUrl.pathname === '/api/v1/media/entity/unit/unit_1/uploads') {
        const parsed = JSON.parse(rawBody) as { filename: string; file_size: number };
        if (parsed.filename === 'bad-url.jpg') {
          sendJson(res, 201, {
            code: 201,
            message: 'Created',
            data: {
              upload_key: 'uploads/bad',
              upload_url: '/relative-not-allowed',
              method: 'PUT',
              headers: {},
              expires_at: '2026-12-11T13:00:00Z',
            },
            metadata: {},
          });
          return;
        }
        sendJson(res, 201, {
          code: 201,
          message: 'Created',
          data: {
            upload_key: 'uploads/signed-key-1',
            upload_url: `${baseUrl}/storage/uploads/signed-key-1`,
            method: 'PUT',
            headers: {
              'content-type': 'image/jpeg',
              'x-goog-meta-source': 'd-universe-test',
            },
            expires_at: '2026-12-11T13:00:00Z',
          },
          metadata: {},
        });
        return;
      }

      if (method === 'PUT' && parsedUrl.pathname === '/storage/uploads/signed-key-1') {
        res.writeHead(200);
        res.end();
        return;
      }

      if (method === 'POST' && parsedUrl.pathname === '/api/v1/media/entity/unit/unit_1') {
        const contentType = req.headers['content-type'] ?? '';
        if (!contentType.includes('application/json')) {
          sendJson(res, 415, {
            code: 415,
            message: 'Unsupported Media Type',
            data: { code: 415, error: 'expected application/json', key: 'UNSUPPORTED_MEDIA_TYPE' },
          });
          return;
        }
        const parsed = JSON.parse(rawBody) as { upload_key: string; filename: string };
        sendJson(res, 201, {
          code: 201,
          message: 'Created',
          data: {
            id: 'med_1',
            filename: parsed.filename,
            upload_key: parsed.upload_key,
          },
          metadata: {},
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/hubs/hub_1') {
        sendJson(res, 200, {
          code: 200,
          message: 'OK',
          data: {
            id: 'hub_1',
            status: 'active',
            name: 'Central Hub',
            phone: '+5511999999999',
            email: 'hub@example.com',
            address: {},
            city_id: 'city_1',
            manager_id: 'mgr_1',
            organization_id: '11111111-1111-4111-8111-111111111111',
            content_category_ids: [],
            metadata: {},
          },
          metadata: {},
        });
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/hubs/hub_1/finance/statement.csv') {
        res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8' });
        res.end('posting_at,amount_cents\n2026-12-11T12:00:00Z,15000\n');
        return;
      }

      if (method === 'GET' && parsedUrl.pathname === '/api/v1/future-endpoint') {
        sendJson(res, 200, { experimental: true });
        return;
      }

      if (
        method === 'PUT' &&
        parsedUrl.pathname === '/api/v1/fulfillments/ful_1/estimated-delivery'
      ) {
        const parsed = JSON.parse(rawBody) as { estimated_delivery: string };
        sendJson(res, 200, {
          code: 200,
          message: 'OK',
          data: {
            id: 'ful_1',
            kind: 'delivery',
            method: 'express',
            status: 'confirmed',
            estimated_delivery: parsed.estimated_delivery,
            max_unit_lead_time_minutes: 30,
          },
          metadata: {},
        });
        return;
      }

      if (
        method === 'PUT' &&
        parsedUrl.pathname === '/api/v1/fulfillments/ful_booking/estimated-delivery'
      ) {
        sendJson(res, 422, {
          code: 422,
          message: 'Unprocessable Entity',
          data: {
            code: 422,
            error: 'estimated_delivery applies only to express deliveries',
            key: 'DELIVERY_ESTIMATED_DELIVERY_NOT_SUPPORTED',
          },
        });
        return;
      }

      if (
        method === 'PUT' &&
        parsedUrl.pathname === '/api/v1/fulfillments/ful_outage/estimated-delivery'
      ) {
        setEtaOutageAttempts += 1;
        sendJson(res, 503, {
          code: 503,
          message: 'Service Unavailable',
          data: { code: 503, error: 'Outage', key: 'SERVICE_UNAVAILABLE' },
        });
        return;
      }

      sendJson(res, 404, {
        code: 404,
        message: 'Route not matched in test server',
        data: { code: 404, error: `Unhandled ${method} ${parsedUrl.pathname}`, key: 'NOT_FOUND' },
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('auto-paginates orders over real HTTP with Huma repeated query arrays and honest User-Agent', async () => {
    const client = new DUniverse({
      clientId: 'erp_client',
      clientSecret: 'erp_secret',
      baseUrl,
      scopes: ['read:orders', 'update:stock'],
      sleep: async () => undefined,
    });

    const orders = await client.orders
      .list({
        limit: 2,
        hub_id: ['hub_1', 'hub_2'],
        status: ['processing', 'completed'],
      })
      .toArray();

    expect(orders.map((o) => o.id)).toEqual(['ord_1', 'ord_2', 'ord_3']);

    const orderRequests = recorded.filter((r) => r.url.startsWith('/api/v1/orders?'));
    expect(orderRequests.length).toBeGreaterThanOrEqual(2);
    expect(orderRequests[0]?.url).toContain('hub_id=hub_1&hub_id=hub_2');
    expect(orderRequests[0]?.headers['user-agent']).toBe(DEFAULT_USER_AGENT);
    expect(orderRequests[0]?.headers.authorization).toBe('Bearer tok_1');
  });

  it('recovers from 401 rotation transparently, retries idempotent stock.reconcile, and never retries non-idempotent POSTs', async () => {
    rotateAuthOnce = true;
    reconcileAttempts = 0;
    createPriceAttempts = 0;

    const client = new DUniverse({
      clientId: 'erp_client',
      clientSecret: 'erp_secret',
      baseUrl,
      maxRetries: 2,
      sleep: async () => undefined,
    });

    // Reconcile hits 401 once (rotates token) + 503 once (auto-marked idempotent -> retries) -> succeeds!
    const balance = await client.stock.reconcile('var_1', {
      on_hand: 25,
      idempotency_key: 'erp-sync-2026-12-11',
      note: 'Nightly count',
    });
    expect(balance).toMatchObject({ variant_id: 'var_1', on_hand: 25, available: 24 });
    expect(reconcileAttempts).toBe(2);

    // Non-idempotent POST (catalog.prices.create) MUST NOT be retried on 503.
    await expect(
      client.catalog.prices.create({
        active: true,
        base_amount: { cent_amount: 15000, currency: 'BRL' },
        is_discounted: false,
      }),
    ).rejects.toThrow(ServerError);
    expect(createPriceAttempts).toBe(1);

    // 409 Conflict parses dapp-api error key & details.
    await expect(
      client.stock.reconcile('var_1', { on_hand: 99, idempotency_key: 'conflict-key' }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ConflictError &&
        err.key === 'STOCK_MOVEMENT_KEY_CONFLICT' &&
        err.requestId === 'req_contract_01',
    );
  });

  it('handles null list normalization, URL-encoded path params, 3-step presigned media upload, CSV export, JWKS, errors, and raw escape hatch', async () => {
    const client = new DUniverse({
      clientId: 'erp_client',
      clientSecret: 'erp_secret',
      baseUrl,
      sleep: async () => undefined,
    });

    // Go null slice normalized to []
    expect(await client.stock.listUnitStock('unit_empty')).toEqual([]);

    // URL-encoded externalId with slash -> 204 void
    await expect(client.externalRefs.delete('variant', 'SKU/2026-A')).resolves.toBeUndefined();

    // Spec-backed 3-step presigned media upload flow (createUpload -> PUT signed URL -> JSON register)
    const fakeJpeg = new TextEncoder().encode('fake-jpeg-payload-bytes');
    const uploaded = await client.catalog.media.uploadBytes('unit', 'unit_1', {
      filename: 'product.jpg',
      bytes: fakeJpeg,
      contentType: 'image/jpeg',
      category: 'primary',
    });
    expect(uploaded).toMatchObject({ id: 'med_1', filename: 'product.jpg' });

    const storagePut = recorded.filter((r) => r.url === '/storage/uploads/signed-key-1').at(-1);
    expect(storagePut).toBeDefined();
    expect(storagePut?.method).toBe('PUT');
    expect(storagePut?.headers['content-type']).toBe('image/jpeg');
    expect(storagePut?.headers['x-goog-meta-source']).toBe('d-universe-test');
    expect(storagePut?.headers.authorization).toBeUndefined();
    expect(storagePut?.rawBody).toBe('fake-jpeg-payload-bytes');

    // Rejects invalid / relative presigned upload_url
    await expect(
      client.catalog.media.uploadBytes('unit', 'unit_1', {
        filename: 'bad-url.jpg',
        bytes: fakeJpeg,
      }),
    ).rejects.toThrow(TypeError);

    // Direct JSON registration also works cleanly
    const jsonUploaded = await client.catalog.media.upload('unit', 'unit_1', {
      upload_key: 'uploads/abc',
      filename: 'signed.jpg',
    });
    expect(jsonUploaded).toMatchObject({ id: 'med_1', filename: 'signed.jpg' });

    // Finance CSV export
    const csv = await client.finance.exportStatementCsv('hub_1', {
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-12T00:00:00Z',
    });
    expect(csv).toBe('posting_at,amount_cents\n2026-12-11T12:00:00Z,15000\n');

    // Public unauthenticated OAuth JWKS
    const publicClient = new DUniverse({ auth: 'none', baseUrl });
    const jwks = await publicClient.oauth.getJwks();
    expect(jwks.keys).toHaveLength(1);
    expect(jwks.keys?.[0]?.alg).toBe('EdDSA');

    // 404 NotFoundError
    await expect(client.orders.get('missing')).rejects.toSatisfy(
      (err: unknown) => err instanceof NotFoundError && err.key === 'ORDER_NOT_FOUND',
    );

    // Raw escape hatch (typed OpenAPI + CSV auto-detection + arbitrary future endpoint)
    const rawOrderPage = await client.raw.request('get', '/api/v1/orders', {
      query: { limit: 1, offset: 0 },
    });
    expect(rawOrderPage.data).toHaveLength(1);

    const rawCsv = await client.raw.request('get', '/api/v1/hubs/{id}/finance/statement.csv', {
      pathParams: { id: 'hub_1' },
    });
    expect(rawCsv).toBe('posting_at,amount_cents\n2026-12-11T12:00:00Z,15000\n');

    const future = await client.raw.fetch<{ experimental: boolean }>({
      method: 'GET',
      path: '/api/v1/future-endpoint',
    });
    expect(future).toEqual({ experimental: true });
  });

  it('serializes explode:false array params as comma-separated values, rejects dot-segment paths & non-integer limits, and enforces excess-property checks', async () => {
    const client = new DUniverse({
      clientId: 'erp_client',
      clientSecret: 'erp_secret',
      baseUrl,
      sleep: async () => undefined,
    });

    // explode: false -> single comma-separated query param (`include=hub,status_history`)
    await client.orders.get('ord_1', { include: ['hub', 'status_history'] });
    const orderGetReq = recorded.filter((r) => r.url.startsWith('/api/v1/orders/ord_1?')).at(-1);
    expect(orderGetReq).toBeDefined();
    const orderGetParams = new URL(orderGetReq!.url, baseUrl).searchParams;
    expect(orderGetParams.getAll('include')).toEqual(['hub,status_history']);

    // explode: false on paginated list (`hub_ids=h1,h2`)
    await client.catalog.prices.list({ hub_ids: ['h1', 'h2'], city_ids: ['c1', 'c2'] }).page();
    const pricesReq = recorded.filter((r) => r.url.startsWith('/api/v1/prices?')).at(-1);
    expect(pricesReq).toBeDefined();
    const pricesParams = new URL(pricesReq!.url, baseUrl).searchParams;
    expect(pricesParams.getAll('hub_ids')).toEqual(['h1,h2']);
    expect(pricesParams.getAll('city_ids')).toEqual(['c1,c2']);

    // Path traversal / empty segment rejection
    expect(() => client.orders.get('')).toThrow(TypeError);
    expect(() => client.orders.get('.')).toThrow(TypeError);
    expect(() => client.orders.get('..')).toThrow(TypeError);
    expect(() => client.externalRefs.delete('variant', '..')).toThrow(TypeError);

    // Non-integer pagination limit / offset throws RangeError instead of silently falling back
    expect(() => client.orders.list({ limit: 1.5 })).toThrow(RangeError);
    expect(() => client.orders.list({ offset: Number.NaN })).toThrow(RangeError);

    // Typed interface query filter works without index signature, while bogus keys fail typecheck
    interface OrderFilter {
      limit?: number;
    }
    const filter: OrderFilter = { limit: 1 };
    expect(await client.orders.list(filter).page()).toBeDefined();

    // @ts-expect-error excess query property must be rejected by OpQuery
    client.orders.list({ bogus_unknown_param: true });
  });

  it('re-exports DUniverse.webhooks.verify matching all 8 contract vectors', async () => {
    const contract = JSON.parse(readFileSync(WEBHOOKS_CONTRACT_PATH, 'utf8')) as {
      signing_test_vectors: Array<{
        name: string;
        secret: string;
        now: number;
        tolerance_seconds: number;
        headers: Record<string, string>;
        payload: string;
        expected_valid: boolean;
      }>;
    };

    for (const vector of contract.signing_test_vectors) {
      if (vector.expected_valid) {
        const event = await DUniverse.webhooks.verify(
          vector.payload,
          vector.headers,
          vector.secret,
          { now: vector.now, toleranceSeconds: vector.tolerance_seconds },
        );
        expect(event.type).toBe('order.paid');
      } else {
        await expect(
          DUniverse.webhooks.verify(vector.payload, vector.headers, vector.secret, {
            now: vector.now,
            toleranceSeconds: vector.tolerance_seconds,
          }),
        ).rejects.toThrow(WebhookVerificationError);
      }
    }
  });

  it('sets express delivery ETA via PUT without blind retries, maps 422 errors, and validates path IDs', async () => {
    setEtaOutageAttempts = 0;

    const client = new DUniverse({
      clientId: 'erp_client',
      clientSecret: 'erp_secret',
      baseUrl,
      maxRetries: 2,
      sleep: async () => undefined,
    });

    const eta = '2026-12-16T22:30:00Z';
    const updated = await client.fulfillments.setEstimatedDelivery('ful_1', {
      estimated_delivery: eta,
    });
    expect(updated).toMatchObject({
      id: 'ful_1',
      kind: 'delivery',
      method: 'express',
      status: 'confirmed',
      estimated_delivery: eta,
      max_unit_lead_time_minutes: 30,
    });

    const etaReq = recorded
      .filter((r) => r.url === '/api/v1/fulfillments/ful_1/estimated-delivery')
      .at(-1);
    expect(etaReq?.method).toBe('PUT');
    expect(JSON.parse(etaReq?.rawBody ?? '{}')).toEqual({ estimated_delivery: eta });

    await expect(
      client.fulfillments.setEstimatedDelivery('ful_booking', { estimated_delivery: eta }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ValidationError &&
        err.key === 'DELIVERY_ESTIMATED_DELIVERY_NOT_SUPPORTED' &&
        err.status === 422,
    );

    // Non-idempotent PUT MUST NOT retry automatically on 503.
    await expect(
      client.fulfillments.setEstimatedDelivery('ful_outage', { estimated_delivery: eta }),
    ).rejects.toThrow(ServerError);
    expect(setEtaOutageAttempts).toBe(1);

    for (const badId of ['', '   ', '.', '..']) {
      expect(() =>
        client.fulfillments.setEstimatedDelivery(badId, { estimated_delivery: eta }),
      ).toThrow(TypeError);
    }
  });

  it('decodes AdminHub with required string organization_id', async () => {
    const client = new DUniverse({
      clientId: 'erp_client',
      clientSecret: 'erp_secret',
      baseUrl,
      sleep: async () => undefined,
    });

    const hub = await client.hubs.get('hub_1');
    const organizationId: string = hub.organization_id;
    expect(hub.id).toBe('hub_1');
    expect(organizationId).toBe('11111111-1111-4111-8111-111111111111');
  });
});
