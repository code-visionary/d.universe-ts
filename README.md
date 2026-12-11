# d.universe-ts

Official open-source TypeScript SDK monorepo for **d. Universe** — the machine-to-machine integration platform for d.App.

- **Zero third-party runtime dependencies** (`@code-visionary/d-universe-core` has `dependencies: {}`; `@code-visionary/d-universe-api` depends solely on `@code-visionary/d-universe-core`).
- **100% OpenAPI coverage** across all **122 Integration-callable operations** and **20 curated Standard Webhooks events**, continuously verified in CI.
- **Universal Web Standards runtime** — runs identically on **Node.js >= 20**, **Bun**, **Deno**, and **Cloudflare Workers**.
- **Handwritten core ergonomics** — single-flight OAuth 2.0 `client_credentials` token manager with 60s proactive refresh and 1x `401` key-rotation recovery, strict idempotency retry safety, lazy `AsyncIterable` auto-pagination, typed error hierarchy, and constant-time `whsec_` Standard Webhooks verification.

## Packages

| Package | Purpose | Runtime Dependencies |
| --- | --- | --- |
| [`@code-visionary/d-universe-api`](./packages/api) | Full 122-operation typed API client, OpenAPI schemas, and re-exported core + webhooks | `@code-visionary/d-universe-core` only |
| [`@code-visionary/d-universe-core`](./packages/core) | Standalone zero-dependency runtime (OAuth 2.0, retry transport, errors, pagination) and Standard Webhooks verifier | `0` |

> Looking for the `duniverse` CLI? Per ADR 0065, the official native CLI binary lives exclusively in Rust at [`code-visionary/d.universe-rs`](https://github.com/code-visionary/d.universe-rs).

## 5-Minute Quickstart

### 1. Install

```bash
pnpm add @code-visionary/d-universe-api
# or npm install @code-visionary/d-universe-api
```

Webhook-only receivers (e.g. Cloudflare Workers) can install just the core runtime:

```bash
pnpm add @code-visionary/d-universe-core
```

### 2. Initialize the Client

```ts
import { DUniverse } from '@code-visionary/d-universe-api';

const universe = new DUniverse({
  clientId: process.env.D_UNIVERSE_CLIENT_ID!,
  clientSecret: process.env.D_UNIVERSE_CLIENT_SECRET!,
  environment: 'production', // or 'staging', or custom `baseUrl`
  scopes: ['read:orders', 'acknowledge:orders', 'update:stock'], // optional downscoping
});
```

Environment presets:

| Preset | Base URL |
| --- | --- |
| `'production'` *(default)* | `https://management.vaidapp.com.br` |
| `'staging'` | `https://management.dgas.app` |
| Custom `baseUrl` | Any `http(s)://` URL (local dev, proxy, mock server) |

### 3. Auto-Paginate Orders

Every paginated endpoint returns a lazy `PageIterable<T>` supporting `for await`, `.page()`, `.pages()`, and `.toArray()`:

```ts
for await (const order of universe.orders.list({
  status: ['completed'],
  sort_by: 'created_at',
  sort_direction: 'asc',
  limit: 50,
})) {
  if (!order.acknowledgement) {
    await universe.orders.acknowledge(order.id);
  }
}
```

### 4. Reconcile Stock Idempotently

```ts
import { ConflictError } from '@code-visionary/d-universe-api';

try {
  const balance = await universe.stock.reconcile(variantId, {
    on_hand: 42,
    idempotency_key: 'erp-sync:2026-12-11:SKU-13KG',
    note: 'Nightly warehouse count',
  });
  console.log('Available:', balance.available);
} catch (err) {
  if (err instanceof ConflictError && err.key === 'STOCK_MOVEMENT_KEY_CONFLICT') {
    console.error('Key reused with a different on_hand count:', err.details);
  } else {
    throw err;
  }
}
```

`universe.stock.reconcile`, `stock.adjust`, and `stock.receive` automatically mark requests retry-safe when `idempotency_key` is present. Non-idempotent mutations (such as `catalog.units.create` or `catalog.prices.create`) are **never** retried automatically on `429`/`5xx`/network errors.

### 5. Verify Standard Webhooks

```ts
import { DUniverse, WebhookVerificationError } from '@code-visionary/d-universe-api';

try {
  // Always pass the exact raw request body (string or Uint8Array) before JSON parsing.
  const event = await DUniverse.webhooks.verify(
    rawBody,
    request.headers,
    process.env.D_UNIVERSE_WEBHOOK_SECRET!, // starts with "whsec_"
  );

  switch (event.type) {
    case 'order.paid':
      console.log('Paid order:', event.data.order_id, event.data.total_cent_amount);
      break;
    case 'stock.low':
      console.log('Low stock:', event.data.variant_id, event.data.available);
      break;
    case 'fulfillment.delivered':
      console.log('Delivered:', event.data.fulfillment_id);
      break;
  }
} catch (err) {
  if (err instanceof WebhookVerificationError) {
    console.warn('Webhook rejected:', err.reason);
  }
  throw err;
}
```

### 6. Typed Raw Escape Hatch

Adopt newly released endpoints immediately or invoke any OpenAPI path directly:

```ts
const jwks = await universe.raw.request('get', '/.well-known/jwks.json', { auth: false });
const custom = await universe.raw.fetch<{ ok: boolean }>({
  method: 'GET',
  path: '/api/v1/new-endpoint',
});
```

## Error Handling

All API and webhook failures extend `DUniverseError` (`.status`, `.key`, `.details`, `.requestId`, `.cause`):

- `AuthenticationError` (`401`)
- `PermissionError` (`403`)
- `NotFoundError` (`404`)
- `ValidationError` (`400`, `422`)
- `ConflictError` (`409`)
- `RateLimitError` (`429`, includes `.retryAfterMs`)
- `ServerError` (`5xx`)
- `WebhookVerificationError` (includes `.reason`)

## Examples

Runnable TypeScript examples (typechecked in CI) live in [`examples/`](./examples):

- [`examples/erp-stock-sync.ts`](./examples/erp-stock-sync.ts) — ERP SKU lookup + idempotent stock reconciliation
- [`examples/orders-pagination.ts`](./examples/orders-pagination.ts) — lazy `AsyncIterable` order pagination & acknowledgement
- [`examples/external-refs-batch.ts`](./examples/external-refs-batch.ts) — batch upsert & reverse lookup of external references
- [`examples/webhook-express.ts`](./examples/webhook-express.ts) — Express raw-body Standard Webhooks verification handler
- [`examples/webhook-cloudflare-worker.ts`](./examples/webhook-cloudflare-worker.ts) — Cloudflare Workers Web Crypto webhook receiver

## Development

```bash
pnpm install
pnpm run build
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run sync:spec:check
pnpm run check:deps
```

## License

MIT © [Code Visionary](./LICENSE)
