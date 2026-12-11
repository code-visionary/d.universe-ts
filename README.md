# d.universe-ts

Official open-source TypeScript monorepo for **d. Universe** — the machine-to-machine integration platform for d.App.

## Packages

| Package | Description | Runtime Dependencies |
| --- | --- | --- |
| [`@code-visionary/d-universe-core`](./packages/core) | Zero-dependency runtime: OAuth 2.0 `client_credentials` token manager, resilient HTTP retry transport, typed error hierarchy, `AsyncIterable` pagination, and Standard Webhooks `whsec_` verifier with 20 curated event types | `0` |
| `@code-visionary/d-universe-api` | Full 122-operation typed API client built on `@code-visionary/d-universe-core` *(next stacked PR)* | `@code-visionary/d-universe-core` only |

> The official `duniverse` CLI lives exclusively in Rust (`code-visionary/d.universe-rs`).

## Compatibility

Built strictly on standard Web APIs (`fetch`, `crypto.subtle`, `TextEncoder`, `URLSearchParams`) for **Node.js >= 20**, **Bun**, **Deno**, and **Cloudflare Workers**.

## License

MIT © [Code Visionary](./LICENSE)
