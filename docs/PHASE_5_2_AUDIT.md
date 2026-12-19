# Phase 5.2 audit

Audit date: 2026-12-15. Work was performed in the existing repository and in a local isolated Docker Compose project. No deployment, paid service, existing Docker volume deletion, or schema/role change to the native PostgreSQL database was performed. Integration-test webhook fixtures generated during verification were removed after their test-only origin was confirmed.

## Inspection result

- Reviewed the Phase 5.1 production readiness, RLS, Prisma, worker and reliability reports, the actual Prisma schema, migrations, database client, authentication/membership paths, API routes, server components, services, webhook intake, worker queues, operations paths, Compose and Dockerfiles.
- Added [`DATABASE_ACCESS_INVENTORY.md`](./DATABASE_ACCESS_INVENTORY.md), classifying all 20 schema models and grouping current database access paths. No Next.js database server actions were found.
- Confirmed runtime and worker roles have no superuser, `BYPASSRLS`, `CREATEROLE`, or `CREATEDB` privilege in the fresh Compose database; migrator has `CREATEDB` only for migration/shadow DB needs. The migrator owns 21 public tables in this fresh database.

## RLS and tenant context

**Incomplete. No tenant RLS policy was added.** Direct Prisma operations still occur in routes, server components, auth/membership bootstrap, services, webhook persistence, global operations, quotas/rate limits, and worker claims. The access inventory identifies those paths, but there is no complete transaction-client refactor, validated transaction-local organization/user context, narrow membership bootstrap, webhook ingress function/role, or restricted queue-claim function. Applying policies now would either break legitimate access or leave unprotected control-plane paths.

Cross-tenant RLS reads/writes/deletes, missing/invalid context, membership revocation, join behavior, and pooled-context reuse remain untested because there is no policy layer to test. See [`POSTGRES_RLS.md`](./POSTGRES_RLS.md), [`WEBHOOK_INGRESS_SECURITY.md`](./WEBHOOK_INGRESS_SECURITY.md), and [`WORKER_RLS.md`](./WORKER_RLS.md).

## Docker and Compose

- Started the existing stopped Colima profile without resetting it. Installed the free Homebrew Docker Compose plugin. Existing unrelated containers and volumes were not touched.
- Added OpenSSL/CA certificates for Prisma generation in the slim Node build stages, production-only runtime dependency stages, direct non-root web/worker entrypoints, app health check, and configurable loopback host ports.
- Built the web and worker images and the migration build target. The Next.js production build and Prisma 7.10.1 client generation succeeded in the image build. Runtime images use the `node` user; the worker contains `tsx` but not the Prisma CLI; the app image omits `prisma` and `vitest`.
- Started the isolated `codex-phase52` Compose project with a fresh named database volume and host ports 33000/55432 to avoid existing local listeners. PostgreSQL and app health checks passed; app returned HTTP 200; worker health check passed. The migration service applied all seven migrations using the migrator role and applied runtime/worker grants.
- A first SIGTERM test found that launching the worker through `npm` produced a signal exit rather than a clean worker shutdown. The worker Docker command was changed to invoke the `tsx` binary directly; it then logged the SIGTERM handler and exited with code 0.
- The web image starts Next directly so its SIGTERM cleanup runs; it exited with Next's signal-based code 143 before the stop timeout.
- Compose config is isolated by project name. Do not use `down -v` or prune commands; the new database volume is retained.

## Remaining acceptance blockers

1. Route every tenant-owned access through a transaction-scoped client after live membership validation.
2. Implement complete `USING`/`WITH CHECK` and appropriate `FORCE ROW LEVEL SECURITY` policies, including relationship checks, without recursive membership policy behavior.
3. Add narrow webhook ingress and worker queue-control functions/roles; scope each tenant's worker work and lease updates.
4. Test RLS with exact restricted runtime and worker credentials, including pool reuse and all no-context/cross-tenant cases.

## Final verification

- `npm audit` and `npm audit --omit=dev`: zero vulnerabilities.
- `npm run lint`: passed with one existing React Hook Form / React Compiler warning.
- `npm test`: 19 files / 63 tests passed using the restricted runtime role.
- Worker queue/webhook suite: 3 files / 10 tests passed using `WORKER_PROCESS=true` and the restricted worker URL.
- TypeScript, `npm run build`, `npx prisma validate`, and `npx prisma migrate status`: passed; seven migrations are current on the native development database.
- `docker-compose config --quiet`, web/worker/migration image builds, app HTTP 200, PostgreSQL/app/worker health checks, seven fresh-database migrations, role flags, and direct worker SIGTERM shutdown: passed.
- Restored the saved pre-upgrade dump to a temporary comparison database and matched row counts for all 18 business tables. The 12 webhook rows created by this verification's route tests were removed in a transaction; no live Meta deliveries were configured. The isolated Docker volume was retained.

Do not mark this product production-ready for multiple customer tenants until the database isolation and restricted-role tests pass.

