# Phase 6.3A.5 testing report

## Result

**Phase 6.3A.5 remains incomplete.** The requested safety and editor interaction improvements are implemented, and the final synthetic Chromium flow passes. Full keyboard-only canvas traversal, all condition variants, complete five-viewport interaction QA, and a direct published-definition comparison remain. The Docker app/worker image build also could not finish because Docker storage filled during the build.

## Changes

- Added dirty/save state, server-confirmed success and error feedback, saved timestamp, and navigation/unload warnings to the editor.
- Added a publish confirmation and validation summary, graph connection compatibility feedback, accessible connection controls, and guarded node/edge deletion with confirmation.
- Improved notification action pending/error behavior and reconciled read counts against server-confirmed state.
- Expanded condition registry/operator test coverage and added a synthetic Playwright flow and responsive screenshots.

## Verification

| Check | Result |
| --- | --- |
| Playwright synthetic workflow/inbox flow | Passed: 1 test, 7.0 seconds. Covers valid/invalid publish, dialog Escape and focus restoration, version 2 publish and rollback to version 1, actual pointer handle connection and independent edge deletion, node deletion cancel/confirm, unsaved navigation cancel, save failure/success and reload, nested AND/OR save/reload at desktop/mobile widths, notification read/mark-all/reload at 390px, and a separate owner B empty inbox. |
| Full Vitest suite | Passed: 141 tests across 40 files, zero skipped (including condition registry and notification tenant checks). |
| TypeScript | `npx tsc --noEmit` passed. |
| Lint | Passed with 0 errors and 2 warnings: existing contact-tags route unused variable and React Hook Form rule compatibility warning. |
| Local production build | `npm run build` passed. |
| Prisma schema | `npx prisma validate` passed. |
| Tenant DB architecture | `npm run db:architecture` passed: 10 transaction-bound repositories and 40 tenant entry points. |
| RLS architecture | `npm run db:rls-architecture` passed: 31 tenant tables and 2 platform/control tables; 7 SECURITY DEFINER functions; 4 application roles; FORCE RLS verified. |
| Isolated migration status | 37 migrations up to date on the retained isolated PostgreSQL database. No migrations were applied during this phase. |
| Compose configuration | `docker-compose --env-file /tmp/wa-phase632-isolated.env -p wa-phase632 config -q` passed. |
| Docker app/worker image build | Not completed. Docker's storage filesystem reached 100% during both concurrent and sequential build attempts; Postgres temporarily rejected connections. Removed only untagged layers/containers created by these attempts and restored the prior tagged app/worker images from a temporary local backup. The Next.js compile inside the image had completed in the first attempt, but final replacement app/worker images were not produced. Postgres recovered healthy with about 5.7 GB free. |

The passing suite and browser runs used the isolated database at `127.0.0.1:55439/whatsapp_ai_receptionist`. Browser data used synthetic `.invalid` identities and a fake WhatsApp channel; those organizations and fixtures were removed after the passing browser run. The isolated database volume was retained. No real WhatsApp message, paid service, migration, or public deployment was used.

### Test URL correction

Two earlier full-suite attempts did load database URLs from `.env`: the first omitted explicit runtime/worker test URLs, and the second omitted the webhook ingress test URL. Vitest loads `dotenv/config`, so those role URLs resolved to the configured `localhost:5432` database. The attempts failed on stale schema/permissions and webhook assertion mismatches. They may have left synthetic `rls-*` fixtures and webhook events there because test cleanup used the explicitly isolated migrator URL. No migration or reset was run. I stopped using that database; the successful 141-test run explicitly set runtime, worker, migrator, and ingress URLs to `127.0.0.1:55439`.

The original task disallows using the unspecified localhost database, so its possible synthetic test residue was not inspected or cleaned. That database remains untouched and uninspected; no cleanup was performed. See [Phase 6.3A.5.2 database safety](TEST_DATABASE_SAFETY.md) for the later fail-closed test configuration.

## Browser scope and screenshots

The editor screenshots cover 1440, 1024, 768, 390, and 320 pixels; publish and deletion dialogs are also captured at narrow widths in [phase6-3a5-browser-qa](phase6-3a5-browser-qa/). The responsive review verified node bounds and dialog fit. The Playwright flow also exercised nested condition editing and notification read states at 390px. Screenshot review exposed compressed condition controls in the desktop properties column; the builder now stacks its controls to fit the sidebar. Updated desktop and mobile screenshots show the fix.

## Remaining acceptance gaps

- No complete keyboard-only canvas sequence, including node focus traversal, moving a node, zooming, or keyboard destination selection. The accessible connection action used Enter; confirmation Escape and focus restoration were verified.
- Rollback from version 2 to version 1 was browser verified, and version 1 stayed live after draft changes. The stored version definition was not independently compared field by field before and after draft edits.
- Publish failure after a server-side error was not simulated; invalid publish was blocked in the browser.
- Condition UI was browser-tested for nested AND/OR and persistence, not every registered field, operator, value widget, execution result, and error state. Table tests cover registry pairs and evaluator semantics.
- Notification browser QA did not attempt a cross-tenant mark-read request as owner B or concurrent updates. Backend service tests and tenant architecture/RLS checks cover tenant isolation and recipient scope.
- Responsive interaction controls and states were not exercised at every viewport; the final flow covered condition editing and notifications at 390px, while remaining widths have layout and dialog screenshot review.
- Docker app and worker images need a fresh build after Docker storage has sufficient free space.

See [initial audit](PHASE_6_3A_5_INITIAL_AUDIT.md), [editor interaction QA](WORKFLOW_EDITOR_INTERACTION_QA.md), [condition builder QA](WORKFLOW_CONDITION_BUILDER_QA.md), [notification QA](WORKFLOW_NOTIFICATION_QA.md), [keyboard accessibility](WORKFLOW_KEYBOARD_ACCESSIBILITY.md), and [responsive QA](WORKFLOW_RESPONSIVE_INTERACTION_QA.md).
