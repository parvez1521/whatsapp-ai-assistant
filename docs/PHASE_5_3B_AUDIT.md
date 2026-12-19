# Phase 5.3B Security Audit

Date: 2026-12-16. Phase result: **complete for local PostgreSQL after migration and final verification**.

## Implementation

- Added PostgreSQL RLS and FORCE RLS for all 18 tenant and identity models. `RateLimitCounter` and `WorkerHeartbeat` remain separately classified platform/control-plane tables. `Contact`/`Profile` do not exist in Prisma or PostgreSQL.
- Added transaction-local context GUC setup and tenant access wrappers for web requests, signup/bootstrap, and worker persisted-row resolution.
- Added actual-role tests for runtime, worker, ingress, and migration connections; fixtures are synthetic and cleaned with the migration connection.
- Added catalog guard `npm run db:rls-architecture`. It checks every Prisma model is classified, tenant tables have RLS/FORCE/policies, app roles do not own or bypass RLS, and SECURITY DEFINER functions have fixed `search_path`, no PUBLIC EXECUTE, and only their designated role grant.
- Added the detailed table matrix, role and ingress documentation, integration-test instructions, and a non-destructive RLS rollback procedure.
- Fixed two policy correlation ambiguities and corrected ACL ownership sequencing after scratch testing exposed them.
- Fixed fresh Docker migration grants to enter NOLOGIN function owner roles instead of attempting function ACL changes as NOINHERIT migrator.

## Scratch evidence

- Initial rehearsal source backup: `/tmp/whatsapp-ai-receptionist-phase53b-f4bbf39a818a.dump` (SHA-256 `2fa2f2dc1fa3d5520545239ff9863fb97dfea026c7b172f1a182e4468c56b59c`).
- Before migrating the existing local database, created `/tmp/whatsapp-ai-receptionist-phase53b-local-final.dump` (SHA-256 `989d505c39a805fa394c97d2e3e4cd1ae649fff5ce8d197b1566f8062558516c`). The final baseline contained 20 Prisma models: User 1, Organization 1, OrganizationMember 1, Business 1, BotSetting 1, AuditLog 10, RateLimitCounter 14, WebhookEvent 147, WorkerHeartbeat 2; every other model had 0 rows.
- Restored the final backup into `whatsapp_ai_receptionist_phase53b_final_scratch`, applied all 17 migrations, installed runtime grants, and ran the full suite. `npm test`: 24 files passed, 85 tests passed, 0 skipped. Post-test local counts were restored to the exact baseline for every Prisma model; the three relationship checks (`Business`→`Organization`, memberships→user/organization, and outbox→business/organization) all remained at 0 invalid rows. The local migration count and these totals were verified after the final test run.
- With all four restricted-role test URLs configured to scratch, `npm test`: 24 files passed, 85 tests passed, no skipped tests. The catalog guard verified 18 tenant tables ENABLE/FORCE and 2 classified infrastructure tables without RLS.
- A second restored scratch database had synthetic tests run repeatedly while debugging; its counts include prior temporary fixtures. It is not used as the clean row-count evidence.
- Isolated Docker Compose validation applied the fresh-install migrations and role grants, and app/PostgreSQL health checks passed. The worker received SIGTERM and exited cleanly (exit code 0, no OOM). The temporary project and its own PostgreSQL volume were removed after verification.

## Remaining trust boundary

RLS trusts transaction-local custom GUC context. The shared runtime credential can directly call `set_config` with another tenant's values, so RLS does not isolate tenants from a fully compromised application process holding that credential. Production models that require that threat coverage need per-request DB identities or a trusted context-setting proxy/function. PostgreSQL FK/unique checks also bypass row policies for integrity and can expose limited existence information.
