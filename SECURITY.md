# Security Policy

## Supported Versions

Security fixes are released on the latest minor version of `@code-visionary/d-universe-core` and `@code-visionary/d-universe-api`.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, email **security@codevisionary.com.br** with:

- A description of the vulnerability and its potential impact.
- Minimal reproduction steps or a proof of concept.
- The affected package name and version.

We aim to acknowledge reports within 48 hours and coordinate a fix and disclosure timeline with you.

## Security Design Practices

- **Zero third-party runtime dependencies:** `@code-visionary/d-universe-core` ships with `dependencies: {}` and `@code-visionary/d-universe-api` depends solely on `@code-visionary/d-universe-core`.
- **Credential & token secrecy:** `clientSecret` and raw Bearer access tokens are stored in private fields and redacted from serialization/inspection and error messages.
- **Constant-time webhook verification:** Standard Webhooks HMAC-SHA256 verification uses Web Crypto (`crypto.subtle`) with constant-time byte comparison, mandatory `whsec_` prefix enforcement, multi-signature rotation overlap support, and ±5-minute replay protection.
- **Provenance:** npm packages are published via GitHub Actions OIDC Trusted Publishing with build provenance (`--provenance`).
