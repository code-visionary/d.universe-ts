# @code-visionary/d-universe-api

Official TypeScript SDK for the **d. Universe** public integration API — covering all **123 Integration-callable operations** across 9 public tags plus Standard Webhooks verification.

- Depends solely on `@code-visionary/d-universe-core` (**zero third-party runtime dependencies**).
- Re-exports all core errors, runtime types, and `verifyWebhook` / `DUniverse.webhooks.verify`.
- Dual ESM + CJS with full `.d.ts` / `.d.cts` declarations and OpenAPI-synced schemas (`@code-visionary/d-universe-api/schema`).

## Installation

```bash
pnpm add @code-visionary/d-universe-api
```

## Quickstart

```ts
import { DUniverse } from '@code-visionary/d-universe-api';

const universe = new DUniverse({
  clientId: process.env.D_UNIVERSE_CLIENT_ID!,
  clientSecret: process.env.D_UNIVERSE_CLIENT_SECRET!,
  environment: 'production', // 'production' | 'staging' (or explicit `baseUrl`)
});

// Auto-paginate orders
for await (const order of universe.orders.list({ status: ['completed'], limit: 50 })) {
  console.log(order.id, order.total_amount.cent_amount);
}

// Reconcile variant stock idempotently (safe transient retries enabled automatically)
const stock = await universe.stock.reconcile(variantId, {
  on_hand: 15,
  idempotency_key: 'erp-sync-2026-12-11-sku-1',
});

// Verify incoming Standard Webhooks
const event = await DUniverse.webhooks.verify(rawBody, headers, webhookSecret);
```

## Resource Map (123 Operations)

| Resource | Operations | Highlights |
| --- | --- | --- |
| `universe.orders` | 6 | `list`, `get`, `acknowledge`, `updatePicking`, `updateStatus`, `salesRepCommissionsSummary` |
| `universe.stock` | 6 | `listLowStock`, `listUnitStock`, `listMovements`, `adjust`, `receive`, `reconcile` |
| `universe.externalRefs` | 4 | `list`, `upsertBatch`, `lookup`, `delete` |
| `universe.catalog` | 60 | `categories`, `contentCategories`, `properties`, `templates`, `orgUnits`, `units`, `unitFulfillmentSettings`, `variants`, `prices`, `media` |
| `universe.fulfillments` | 13 | `list`, `get`, `counts`, `getCurrentByAssignee`, `advance`, `assign`, `setEstimatedDelivery`, `updateStatus`, `moveBooking`, `rescheduleDelivery`, `findRescheduleSlots`, `rescheduleBooking`, `findBookingStartTimes` |
| `universe.agendas` | 6 | `get`, `update`, `replaceAvailability`, `getHubAgenda`, `listHubAgendas`, `attendantCommissionsSummary` |
| `universe.hubs` | 3 | `list`, `get`, `getDashboard` |
| `universe.settings` | 17 | `get`, `update`, `replaceAvailability`, `replaceMethods`, work-area CRUD, exceptions, methods, windows |
| `universe.clients` | 3 | `list`, `get`, `listCustomers` |
| `universe.finance` | 3 | `get`, `listStatement`, `exportStatementCsv` |
| `universe.oauth` | 2 | `issueToken`, `getJwks` |
| `universe.raw` | escape hatch | Typed `raw.request(method, path, opts)` and arbitrary `raw.fetch(req)` |

## Subpath Exports

- `@code-visionary/d-universe-api` — `DUniverse` client, all resources, OpenAPI types, and full `@code-visionary/d-universe-core` re-exports
- `@code-visionary/d-universe-api/webhooks` — Standard Webhooks verifier (`verifyWebhook`, `WebhookVerificationError`, and all 20 curated event types)
- `@code-visionary/d-universe-api/schema` — Raw OpenAPI-generated `paths`, `components`, and `operations` types

## License

MIT © Code Visionary
