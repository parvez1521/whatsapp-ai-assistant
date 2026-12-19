# Test database safety

## Guard behavior

Vitest no longer imports `dotenv/config`. Before Vitest loads any test modules, `vitest.config.ts` requires an explicit `TEST_DATABASE_URL` and all four role-specific test URLs. The guard accepts only the isolated `127.0.0.1:55439/whatsapp_ai_receptionist` identity, requires each runtime, worker, migrator and ingress URL to use the same host, port and database, and checks each URL uses its restricted role. Local test startup also inspects `wa-phase632-postgres-1` and requires its `wa-phase632` project label, healthy state and `wa-phase632_postgres-data` mount. GitHub Actions uses its job-scoped PostgreSQL service, pinned to port 55439 in CI configuration. The guard emits only generic success/failure messages; it never prints a URL or credential.

After validation, Prisma's ordinary runtime aliases are mapped to the restricted runtime, worker and ingress test URLs. An inherited `DATABASE_URL` cannot silently redirect test connections. `npm test`, `npm run test:watch` and `npm run test:browser` run the guard first; direct Vitest invocation also runs it during config loading. CI provisions a dedicated PostgreSQL service on port 55439 and supplies the same explicit identity.

## Automated evidence

`scripts/test-database-safety.test.ts` checks that missing `TEST_DATABASE_URL`, a localhost:5432 target, a privileged primary role, a role URL pointing at another database, or a missing role URL all fail closed. It also checks that the validated URL replaces an inherited unsafe `DATABASE_URL` alias.

This phase verified the isolated container as running and healthy on `127.0.0.1:55439`; its data directory remains on the existing `wa-phase632_postgres-data` volume. The complete suite ran against the restricted role URLs: 149 tests passed, zero skipped. The worker-only process suite passed 17 tests. Browser QA used that same Compose database and removed only the exact synthetic workspace recorded by the fixture script. A test invocation without explicit URLs fails immediately at the guard, before Vitest starts.

## Database boundary

The potentially affected `localhost:5432` database was not contacted, inspected, queried, migrated, reset, or cleaned during this phase. Its possible historical synthetic residue remains unverified and untouched. No cleanup authorization was requested.

For local checks, provide `TEST_DATABASE_URL`, `RUNTIME_TEST_DATABASE_URL`, `WORKER_TEST_DATABASE_URL`, `MIGRATION_TEST_DATABASE_URL`, and `INGRESS_TEST_DATABASE_URL` in the process environment. Never source the repository's default `.env` to satisfy the test guard.
