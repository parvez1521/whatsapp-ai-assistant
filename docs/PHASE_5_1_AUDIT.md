# Phase 5.1 audit

Audit date: 2026-12-14. Scope: the existing repository and local PostgreSQL 17 instance. No public deployment, paid service, or external provider call was made.

## Verified before changes

- The repository used Prisma and `@prisma/client` 6.19.3 with the `prisma-client-js` generator and direct `new PrismaClient()` initialization. Prisma 6 used `DATABASE_URL` in the schema; the app, tests, and worker shared one URL.
- `npm audit` reported four high-severity entries: `deepmerge-ts`, `effect`, `@prisma/config`, and `prisma`. The underlying advisories were GHSA-ggr8-5vv4-36mx (`deepmerge-ts <8.0.0`) and GHSA-7589-6fvf-x4pw (`effect <=3.22.0`). The parent `@prisma/config` and Prisma rows were dependency effects, not separate advisory IDs.
- PostgreSQL contained 21 public application tables owned by `whatsapp_ai_local`. That role could create roles and databases. It was not superuser or `BYPASSRLS`. There were no RLS policies.
- Queries are issued directly across route handlers, server components, auth, AI and WhatsApp services, webhook intake, operations endpoints, and workers. A source scan found roughly 190 direct Prisma/raw-query call sites. They do not all run within one transaction-scoped tenant context.
- `WebhookEvent` stores optional organization/channel IDs without foreign keys; some valid webhook deliveries span more than one channel or have no known channel. `AIUsageCounter` uses polymorphic scope keys. `RateLimitCounter` and `WorkerHeartbeat` are infrastructure data. These need explicit platform/service access designs rather than a broad organization policy.
- `Contact` and automation models are not present in the actual schema.

## Implemented in Phase 5.1

- Upgraded Prisma CLI, client, and PostgreSQL adapter to stable Prisma 7.10.1; moved to the ESM `prisma-client` generator with explicit `generated/prisma` output and `prisma.config.ts`.
- Added PostgreSQL pool sizes and explicit 5-second connection and 5-minute idle timeouts. The web pool defaults to 10 connections and the worker pool to 4.
- Added distinct direct migration, app runtime, and worker URLs. Local PostgreSQL now has separate migrator/runtime/worker roles; existing application tables and schema are owned by the migrator. The retired `whatsapp_ai_local` login has been disabled and its role-creation/database-creation privileges revoked.
- Added local/Docker role bootstrap and grants, Prisma 7 CI wiring, worker Dockerfile, private Compose worker service, DB-heartbeat health check, and deployment guidance.
- Tested a clean seven-migration install under the non-superuser migration role, grant application, restricted app test suite, and worker webhook/outbox tests.
- Restored the pre-change backup and compared row counts for all 18 business tables after removing post-backup webhook test fixtures; counts match. Differences are limited to ephemeral `RateLimitCounter` rows and worker heartbeat records. Both temporary scratch databases were removed after verification; the mode-600 pre-change dump remains under ignored `work/`.
- Final `npm audit` and `npm audit --omit=dev` each report zero vulnerabilities; local Prisma migration status is up to date.

## Still incomplete

- No RLS policies are enabled. Runtime and worker roles have no `BYPASSRLS` and own no application tables, but without policies they can still read or change rows allowed by their table grants across tenants.
- Webhook channel lookup still runs through the app runtime credential. There is no narrow webhook role/function.
- Tenant query paths are not uniformly transaction-scoped; no-context denial, cross-tenant RLS enforcement, and connection-pool context isolation have not been tested.
- The worker Docker image was not built because the local Docker daemon/Compose plugin is unavailable. Compose YAML parses, and the source worker was started with the restricted worker URL, health-checked, and stopped gracefully.
- This repository is not production-ready until the RLS/context refactor and restricted-role tenant tests pass, and the worker image is built in a Docker-capable environment.
