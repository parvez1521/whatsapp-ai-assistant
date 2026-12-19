# Security hardening

This document records earlier implementation phases. Phase 5.1 supersedes its memory-limiter and Prisma advisory status: the active limiter is PostgreSQL-backed and the Prisma 6 audit path was upgraded; see `RATE_LIMITING.md`, `PRISMA_7_MIGRATION_REPORT.md`, and `FINAL_SECURITY_AUDIT.md`. RLS remains incomplete as described below and in `POSTGRES_RLS.md`.

## Webhook signatures

The POST handler reads the request as raw bytes and verifies a strict lowercase `sha256=` HMAC-SHA256 signature over those bytes before parsing JSON. Missing secrets, missing signatures, invalid digests, altered bodies, and malformed headers are rejected. HMAC digest comparison is constant-time after equal-length validation. The Meta GET verification handshake is unchanged.

The literal `test:mock` marker is accepted only when `NODE_ENV=test`; production and development requests cannot use that marker. Tests use known HMAC fixtures. No production bypass is configured.

## Logging

Webhook and signup failure logs record error names without error payloads. AI failures log the error name only. WhatsApp provider failures log only the HTTP status and return a generic status string; provider response bodies are neither logged nor surfaced. Pino redaction covers common authorization, token, signature, phone, email, message-content, payload, and error fields.

## Rate limiting

Auth and webhook limits now use an asynchronous `RateLimiter` interface. The active adapter remains process-local memory, intended for local development and single-process use. It does not coordinate instances, survives no restart, and is not production-grade distributed throttling. It caps retained keys and fails closed on capacity exhaustion. Replace it with a shared store before horizontally scaling. The current IP helper trusts forwarding headers supplied by the hosting proxy; configure a trusted proxy that overwrites those headers before public deployment.

## Remaining security work

- Per-organization WhatsApp tokens remain unimplemented; the legacy global environment token still exists. Do not connect multiple production tenants until tokens are stored encrypted and scoped by channel.
- No PostgreSQL RLS policies were enabled. Server-side membership checks and business-scoped queries are enforced on current application reads/writes; deployment must use only the app's protected routes.
- Webhook processing remains synchronous and has no durable event ledger/outbox.
- Four high npm advisories remain in Prisma 6 configuration dependencies. npm reports them even with `--omit=dev` because Prisma CLI is in the `@prisma/client` peer dependency graph; see `DEPENDENCY_SECURITY_AUDIT.md`.
- No Meta credentials or public webhook URL are configured, so signature handling has not been tested against a real Meta delivery.
