# Contributing to d.universe-ts

Thank you for your interest in contributing to the official TypeScript monorepo for **d. Universe**.

## Architecture & Guardrails

This repository is a public MIT-licensed `pnpm` workspace monorepo structured around two packages (leaving room for future `@code-visionary/d-*` shareables):

- `packages/core` (`@code-visionary/d-universe-core`) — shareable runtime primitives (OAuth 2.0 `client_credentials` token manager, resilient HTTP transport, typed error hierarchy, `AsyncIterable` pagination, and Standard Webhooks verification + 20 curated event types). **Must keep zero runtime dependencies (`dependencies: {}`).**
- `packages/api` (`@code-visionary/d-universe-api`) — ergonomic 122-operation API client and OpenAPI-generated types. **May depend only on `@code-visionary/d-universe-core` (zero third-party runtime dependencies).**

> Note: The official `duniverse` CLI lives exclusively in Rust (`code-visionary/d.universe-rs`). Do not add a TypeScript CLI package here.

## Development Workflow

Requires Node.js >= 20 and `pnpm` (via `corepack enable`).

Nix users can load the pinned Node 22 + `pnpm` environment with `nix develop`
(or `echo "use flake" > .envrc && direnv allow`).

```bash
pnpm install
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run check:deps
```

## Syncing the OpenAPI & Webhooks Contracts

The single source of truth for the public API schema and webhook catalog lives in `dapp-api` (`spec/dapp-api-universe.yml` and `spec/dapp-api-universe-webhooks.json`).

```bash
# Regenerate from checked-in spec/ files
pnpm run sync:spec

# Sync from a local dapp-api checkout's docs/openapi directory
node scripts/sync-openapi.mjs --from-local /path/to/dapp-api/docs/openapi

# Verify checked-in generated files are up to date
pnpm run sync:spec:check
```

## Pull Requests & Releases

- Include unit/contract tests for behavior changes.
- Use a [Conventional Commits](https://www.conventionalcommits.org/) PR title (enforced by `.github/workflows/pr-title.yml` once a PR is marked ready for review):
  - Allowed types: `feat`, `fix`, `chore`, `docs`, `test`, `ci`, `build`, `refactor`, `perf`, `style`, `revert` (with optional lowercase scope `(scope)` and `!` for breaking changes).
  - SemVer bump rules (configured in `cog.toml`): `feat` bumps minor; `fix`, `chore`, and `perf` bump patch; `!` / `BREAKING CHANGE` bumps major; `refactor`, `docs`, `ci`, `test`, and `build` do not trigger a version bump on their own.
- Keep `packages/core` compatible with Node >= 20, Bun, Deno, and Cloudflare Workers (standard Web APIs only: `fetch`, `crypto.subtle`, `TextEncoder`/`TextDecoder`).

### Publishing a Release

Releases are tag-driven and triggered manually via **Actions → Release → Run workflow** (`workflow_dispatch`) on `main` (`.github/workflows/release.yml`):

1. Validates all release gates (`check:deps`, `sync:spec:check`, `build`, `check:exports`, `lint`, `typecheck`, `test`, and ESM/CJS entrypoint checks).
2. Computes and pushes the next `vX.Y.Z` annotated tag via Cocogitto (`cog.toml`, with no bump commit on `main`). When no `v*` tag exists yet, the optional `first_release_version` input (default `v0.1.0`) is used.
3. Stamps the release version into `packages/core/package.json`, `packages/api/package.json`, and `packages/core/src/version.ts` using `node scripts/stamp-version.mjs <tag>`, rebuilds and verifies the stamped artifacts, and publishes both packages in lockstep to npm via OIDC Trusted Publishing (`--provenance`).
4. Publishes a GitHub Release with commit notes generated since the previous `v*` tag.
