# Testing report

Date: 2026-12-14

This is a historical Phase 1–4 test snapshot. Phase 5.1 results with Prisma 7 and restricted database roles are recorded in `PRISMA_7_MIGRATION_REPORT.md` and `FINAL_SECURITY_AUDIT.md`.

## Phase 1.5 and Phase 2

- Node: `nvm exec 24.24.0 node --version` returned `v24.24.0`; npm `11.21.3`. `.nvmrc` pins the version without changing system defaults.
- `npm ci`: passed on Node 24; installed 555 packages. npm install-script allow-list warnings remain; Prisma client was generated explicitly.
- `npm audit`: reduced from 32 advisories (3 critical, 13 high, 14 moderate, 2 low) to 4 high. `npm audit --omit=dev` also reports those same four because Prisma CLI is included through the `@prisma/client` peer dependency graph. No critical, moderate, or low findings remain. See `DEPENDENCY_SECURITY_AUDIT.md`.
- `npm run prisma:generate`: passed on Prisma Client 6.19.3.
- `npx prisma validate`: passed.
- `npm run prisma:migrate:status`: passed; two migrations recorded, database up to date.
- Live database diff from Prisma schema: no difference detected.
- Scratch migration rehearsal: fresh baseline plus legacy owner/business/bot/FAQ/conversation/message/lead/booking/audit records migrated; all records remained and the owner received OWNER membership.
- `npm run lint`: passed with one pre-existing React Hook Form compiler warning in `components/forms/bot-settings-form.tsx`.
- `npm run test`: passed; 5 test files, 24 tests. Covers signature validation/test mock, role matrix, membership CRUD, cross-organization IDOR, data scoping, and assigned-agent conversation updates.
- `npm run build`: passed on Node 24 after framework updates and organization UI/routes.
- Live registration/sign-in smoke: signup returned 200, Auth.js credentials sign-in returned an OWNER session with organization and business context, `/dashboard`, `/settings/team`, `/settings/organization`, `/api/organizations`, and `/api/leads` returned 200. Temporary account and tenant records were removed afterward.
- App server restarted on `http://127.0.0.1:3000` under Node 24 and remains running.
- Local database remains on Homebrew PostgreSQL 17.11. Credentials and secrets are only in ignored `.env`.
- Landing-page smoke check previously returned HTTP 200.
- Meta webhook or real WhatsApp message: not tested; requires Meta credentials and public HTTPS callback.
- AI provider response: not tested; requires configured provider credentials. The app's fallback behavior is not a real generative AI integration.

Meta webhook delivery and AI provider behavior remain untested without external credentials. Multi-tenant database/authorization behavior was tested locally with isolated Org A/Org B fixtures; production PostgreSQL RLS is not implemented.

## Phase 3 WhatsApp integration

- Generated Prisma Client 6.19.3 and validated the schema successfully.
- Applied `20261214002000_whatsapp_channels` and `20261214003000_human_inbox_takeover` locally after backing up the DB. A failed first attempt was marked rolled back after detecting a SQL quote error; the corrected migration then applied successfully.
- `npm run lint`: passed with one existing React Hook Form compiler warning in `components/forms/bot-settings-form.tsx`.
- `npx tsc --noEmit`: passed.
- `npm test`: passed; 10 test files and 43 tests. Added mocked Graph API behavior, tenant token selection, channel verification/update/disconnect, cross-channel webhook routing, event/message dedupe, status scoping/order, paused AI takeover, and assigned-agent idempotent manual reply coverage.
- `npm run build`: passed on Next.js 16.5.1.
- No live Meta API request was made. Real delivery, webhook signature with a live app secret, Meta callback reachability, and onboarding remain unverified.
- PostgreSQL RLS is not enabled. Tenant isolation tests cover server-side authorization and scoped Prisma use, not database policies.
