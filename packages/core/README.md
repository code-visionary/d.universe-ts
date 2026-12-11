# @code-visionary/d-universe-core

Zero-dependency TypeScript core runtime and Standard Webhooks verifier for **d. Universe**.

Designed for **Node.js >= 20**, **Bun**, **Deno**, and **Cloudflare Workers** using only standard Web APIs (`fetch`, `crypto.subtle`, `TextEncoder`, `URLSearchParams`).

## Features

- **Zero runtime dependencies** (`dependencies: {}`)
- **Environment presets:** `UNIVERSES.production` (`https://management.vaidapp.com.br`), `UNIVERSES.staging` (`https://management.dgas.app`), or custom `baseUrl`
- **OAuth 2.0 `client_credentials` token manager:** in-memory caching, single-flight deduplication, proactive refresh 60s before expiry, optional RFC 6749 `scope` downscoping, and `invalidate()` for 1x `401` retry
- **Resilient HTTP transport:** full-jitter exponential backoff on `429`/`5xx`/network errors, `Retry-After` support, strict idempotency retry safety, `AbortSignal` + timeout, honest `User-Agent`
- **Typed error hierarchy:** `DUniverseError`, `AuthenticationError`, `PermissionError`, `NotFoundError`, `ValidationError`, `ConflictError`, `RateLimitError`, `ServerError`, `WebhookVerificationError`
- **Native auto-pagination:** `Page<T>` and `PageIterable<T>` (`for await`, `.page()`, `.pages()`, `.toArray()`)
- **Standard Webhooks verifier:** Web Crypto HMAC-SHA256 with constant-time comparison, `whsec_` decoding, multi-signature rotation overlap, ±5-minute replay tolerance, and discriminated TypeScript union for all 20 curated events

## Quickstart (Webhook-Only Receiver)

```ts
import { verifyWebhook } from '@code-visionary/d-universe-core/webhooks';

const event = await verifyWebhook(rawBody, request.headers, process.env.D_UNIVERSE_WEBHOOK_SECRET!);

switch (event.type) {
  case 'order.paid':
    console.log('Paid order:', event.data.order_id, event.data.total_cent_amount);
    break;
  case 'stock.low':
    console.log('Low stock:', event.data.variant_id, event.data.available);
    break;
}
```
