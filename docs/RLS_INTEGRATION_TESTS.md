# RLS Integration Tests

The test suite uses separate PostgreSQL connections with actual `whatsapp_ai_runtime`, `whatsapp_ai_worker`, `whatsapp_ai_ingress`, and `whatsapp_ai_migrator` credentials. Security assertions run only through runtime, worker, or ingress connections. The migration client is limited to synthetic fixture setup/cleanup and catalog observation.

`lib/database/rls.integration.test.ts` builds two synthetic workspaces and channel/conversation/message, FAQ, knowledge, lead, booking, usage, and queue fixtures. It exercises no-context denial, tenant A/B reads, forged writes, cross-linked references, owner/admin access, agent assignment, scoped worker reads, queue control-plane visibility, workspace switching, membership revocation, and RLS/FORCE catalog state. Pool reuse checks verify transaction-local context does not leak.

`lib/database/worker-tenant-context.test.ts`, `lib/db-roles.test.ts`, `lib/queue/webhook-ingress.test.ts`, and `lib/queue/worker-claims.test.ts` cover worker leases, role privileges, restricted ingress, and atomic queue claims. A previous report showed three skipped tests; with all four scratch test URLs configured, the current full run executed 24 files and passed 85 tests with no skips.

## Scratch execution

The complete suite passed against the restored database `whatsapp_ai_receptionist_rls_scratch_1591ecf9` after all 17 migrations. Environment URLs were rewritten to that database for the duration of the test process. No real WhatsApp tokens or customer fixtures were used. The deterministic test setup is in `tests/rls-test-helpers.ts`.

To reproduce locally, set these to restricted credentials on the same test database before running `npm test`:

- `RUNTIME_TEST_DATABASE_URL`
- `WORKER_TEST_DATABASE_URL`
- `INGRESS_TEST_DATABASE_URL`
- `MIGRATION_TEST_DATABASE_URL`
- `DATABASE_URL`, `WORKER_DATABASE_URL`, and `WEBHOOK_INGRESS_DATABASE_URL` for app modules used by tests

Tests are environment-gated when the URLs are absent. A test run that reports skips is not equivalent to the RLS verification run.
