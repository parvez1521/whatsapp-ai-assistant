# Phase 6.3A.2 test environment audit

## Result

The previously configured local database resolved to `localhost:5432/whatsapp_ai_receptionist` with the runtime role and was left untouched. Its migration history was missing 11 of the 30 migrations present at the start of this phase. Its intended use could not be established, so no migration, reset, schema push, or cleanup was run against it.

A fresh Compose project named `wa-phase632` was created with its own PostgreSQL 17 container, database, credentials, and named volume. PostgreSQL was bound to loopback port 55439 and the app to loopback port 33301. A temporary mode-0600 environment file outside the repository holds the generated secrets. It must not be committed or copied into reports. The isolated database was created from an empty volume and all 33 checked-in migrations were applied by Prisma Migrate. `prisma migrate status` reports the database up to date.

Test processes used distinct runtime, worker, ingress, and migrator connections. Runtime and worker integration assertions used their restricted roles; fixture cleanup and catalog inventory used the migrator. The worker and app were stopped during the final suite to prevent the live queue consumer racing webhook queue assertions. The isolated PostgreSQL volume is retained for this report and was not deleted.

## Failure classification and repair

| Observation | Classification | Resolution |
| --- | --- | --- |
| Existing configured database lacked 11 migrations | Environment/setup | Left unchanged; moved tests to the fresh isolated database. |
| Fresh test run initially could not find webhook rows | Environment/setup | Set `WEBHOOK_INGRESS_DATABASE_URL` to the isolated database's restricted ingress role. The webhook ingress tests then passed. |
| Four webhook tests failed while the Compose worker was running | Environment/setup race | Stopped only the isolated app and worker; retained PostgreSQL. Full suite passed afterward. |
| Recovery integration test occasionally returned `end` before `trigger` | Test determinism defect | The relation was fetched without an order clause. The assertion now reads steps and recovery events in explicit timestamp/id order and verifies the same expected chronology. |
| Earlier ACL failures on current worker feature tables | Application/database role defect | Added a narrow worker grant migration for the existing domain operations. No RLS policy was weakened. |
| Notification policy rejected supported lead/booking domain notices | Application policy mismatch | Added an additive policy for supported domain notification types, retaining tenant/member and role restrictions. |
| Docker build attempted to fetch Google Fonts | Build environment/reproducibility | Switched to checked-in local font assets from the existing Next cache; the app image builds without a Google Fonts network request. |

No unresolved full-suite failures remain in the final run. The test suite reported 35 files and 120 tests passed, zero skipped.

## Final database and service checks

- 33/33 Prisma migrations applied; migration status up to date.
- Prisma schema validates.
- RLS catalog guard reports 30 tenant tables with RLS, FORCE RLS, and policies, plus two platform/control tables (`RateLimitCounter`, `WorkerHeartbeat`) intentionally outside tenant RLS.
- Catalog guard found four application roles and six audited SECURITY DEFINER functions; no application role has SUPERUSER or BYPASSRLS, and no runtime, worker, or ingress role owns application tables.
- Tenant database architecture guard passed: 10 transaction-bound repositories and 40 tenant entry points.
- Browser QA used a synthetic owner account and synthetic workspace only. The synthetic organization, user, holiday, and draft workflow were removed after screenshots; no connected WhatsApp channel was used and no messages were sent.

## Remaining acceptance gaps

This phase is not complete. The eight durable domain event triggers and causal loop prevention are not implemented. Browser QA did not exercise the manual retry endpoint against synthetic failed executions or a complete database-backed execution timeline. Responsive screenshots cover the holiday manager and workflow editor, not every requested dialog, notification menu, error/loading state, retry control, and timeline state. See the phase testing report and event causality document.
