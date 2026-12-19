# Phase 6.3A.4 Testing Report

## Verification summary

This report records browser and database evidence before synthetic cleanup. Verification used only the retained isolated Compose database at `127.0.0.1:55439/whatsapp_ai_receptionist`.

| Area | Evidence |
| --- | --- |
| Actual AI and knowledge | Successful persisted execution; history rendered response preview, language, real chunk ID/title, and score. |
| Event loop | Worker ran tag-added → tag-removed → tag-added; repeated workflow persisted `LOOP_DETECTED`; unrelated contact workflow succeeded. |
| Ambiguous send | Fake provider produced `AMBIGUOUS` after one attempt; conversation reply disabled; ordinary retry endpoint returned 409. |
| Reconciliation | HMAC-signed status webhook processed; unique job moved to `SENT`, message to `DELIVERED`, provider ID and delivery timeline persisted. |
| Tenant isolation | Tenant B received not-found for tenant A conversation and saw no tenant A workflows in history. |
| Responsive UI | Five viewport widths checked for the editor, AI and loop history, and resolved and ambiguous conversations. |
| Real providers | No Cloudflare request and no Meta network request. |
| Full tests | 40 test files, 138 tests passed, zero skipped. Includes restricted runtime/worker integration tests. |
| TypeScript / lint | `npx tsc --noEmit` passed. `npm run lint` had zero errors and two warnings. |
| Production build | `npm run build` passed. |
| Prisma / migrations | `npx prisma validate` passed; 37 migrations are up to date on the isolated database. |
| Tenant architecture | Database boundary guard passed for 10 transaction-bound repositories and 40 tenant entry points. |
| RLS catalog | Passed: 31 tenant tables and 2 platform/control tables; FORCE RLS remains enabled on tenant tables. |
| Docker / Compose | Web and worker images built; Compose configuration parsed and listed the expected services. |

## Changes made during verification

- AI storage context checks now distinguish a missing tenant result (`null`) from a valid write callback returning `void`.
- Queue status timestamps are normalized after JSON serialization.
- Long conversation descriptions wrap; the mobile navigation rail is clipped to its viewport.
- A regression test covers the serialized timestamp reconciliation path.

## Scope still requiring follow-up

The browser pass did not exercise every editor mutation dialog, all condition-builder variants, notification mark-as-read, or keyboard canvas gestures. Timeline pagination is bounded at 100 records and was not stress-tested. These limits are not claimed as verified.

Docker emitted a warning that the Buildx plugin was unavailable and used the classic builder; both requested images built successfully. Lint retained two warnings: an unused catch binding in the contact-tags API route and the React Compiler warning for `react-hook-form`'s `watch()` call in the bot settings form. The Prisma CLI also printed its available major-version update notice; no dependency update was performed.

An initial read-only `prisma migrate status` invocation resolved through the placeholder `.env.migration` URL at `localhost:5432`. It made no database changes. The check was rerun with explicit `DIRECT_DATABASE_URL` pointing to the isolated port and reported the schema up to date; no migration was applied in this phase.

## Cleanup

Only synthetic Phase 6.3A.4 organizations/users and their cascaded tenant data were removed after final test results were written. Post-cleanup counts are zero for both synthetic users and organizations, synthetic channel, and synthetic knowledge document. The isolated PostgreSQL container remains healthy on `127.0.0.1:55439`; its prior fixtures remain preserved.

## Acceptance status

Phase 6.3A.4 remains **incomplete** because the requested full interaction matrix was not exercised: editor connection creation/deletion and save/publish confirmation, every condition-builder state, notification read-state, and keyboard canvas pan/gesture paths remain unverified. The AI evidence, persisted event loop, ambiguous-send guard, signed reconciliation, five-width responsive checks, tenant isolation spot checks, and automated/build/database verification listed above are verified.
