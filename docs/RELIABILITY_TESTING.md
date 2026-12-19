# Phase 5 reliability testing

Current automated tests cover PostgreSQL rate-limit concurrency, durable webhook insertion and deduplication, `SKIP LOCKED` claims, lease recovery, transactional manual message/outbox creation, retry classifications, ambiguous-send protections, and role privilege checks. Meta calls remain mocked; no external message is sent.

Vitest runs test files serially because the database integration tests share one local PostgreSQL database and exercise competing queue claims. The concurrent claim test still runs two independent claim transactions at once.

The role assertions run using actual `whatsapp_ai_runtime`, `whatsapp_ai_worker`, and `whatsapp_ai_migrator` credentials when `RUNTIME_TEST_DATABASE_URL`, `WORKER_TEST_DATABASE_URL`, and `MIGRATION_TEST_DATABASE_URL` are set. The CI job bootstraps these roles before migrating. The full suite passed under the restricted runtime role, and webhook/outbox tests passed under the worker role. Cross-tenant authorization remains covered only by application-level tests: no RLS policies or transaction-local tenant wrapper exist yet, so no-context denial, cross-tenant RLS denial, or pool-context isolation is not claimed.

The local database is PostgreSQL 17. Before each migration, back up and rehearse against a restored scratch database. Run `npx prisma validate`, `npm run prisma:generate`, migration status, `npx tsc --noEmit`, `npm run lint`, `npm test`, and `npm run build`. Prisma CLI configuration uses `DIRECT_DATABASE_URL`; the app and worker use their separate runtime URLs.
