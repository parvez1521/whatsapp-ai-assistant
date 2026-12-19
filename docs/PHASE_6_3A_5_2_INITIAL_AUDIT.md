# Phase 6.3A.5.2 initial acceptance audit

## Evidence reviewed

- Phase 6.3A.5 testing report, editor interaction report, keyboard report and responsive QA report.
- `e2e/workflow-editor.spec.ts` and the existing screenshots in [phase6-3a5-browser-qa](phase6-3a5-browser-qa/).
- Current git status and workflow editor CSS.
- The 1024px editor screenshot was opened directly. It shows the properties panel cut off at the right edge; the former three-column minimum widths exceeded the dashboard content width. The CSS was adjusted in this phase, but no replacement browser screenshot has been captured yet.
- Test DB identity was checked against the running, healthy `wa-phase632` PostgreSQL container bound to `127.0.0.1:55439`, the `wa-phase632_postgres-data` volume, and the expected database name. No operation accessed port 5432.

## Acceptance matrix

| Original criterion | Status | Evidence and remaining work |
| --- | --- | --- |
| Node selection, pointer connection and independent edge deletion | Passed with browser evidence | Previous Playwright flow performed a handle drag, selected the edge and deleted it through the confirmation flow. |
| Node deletion: cancel, confirm, remove dependent edges, save and reload | Passed with browser evidence | Previous Playwright flow checked Escape cancellation, focus return, confirmed deletion and persisted node/edge counts after reload. |
| Published version remains intact when draft changes; rollback | Partially verified | Browser flow published v2, restored v1, and confirmed v1 remained live after draft changes. Stored definition payloads were not compared field by field. |
| Save states: unsaved marker, API success/error, duplicate-click guard and reload persistence | Partially verified | Browser flow covered unsaved marker, failed/successful responses and reload. Loading state and duplicate-click behavior were not asserted. |
| Publish validation, confirmation, version numbering and rollback | Partially verified | Browser flow verified invalid rejection, valid confirmation, publication and rollback. Publish failure after a server error was not simulated. |
| Every condition field/operator/value, invalid input, nested groups, group removal/depth/empty state and reload | Partially verified | Browser flow saved/reloaded nested AND/OR groups. Registry/evaluator unit coverage passed in Vitest. Full browser coverage of every value widget, invalid state, group removal, nesting limit and empty groups is absent. |
| Notification unread count, read, mark-all and persistence | Passed with browser evidence | Previous flow verified mobile unread count, read/mark-all, reload and a second tenant's empty inbox. Duplicate/concurrent updates and cross-tenant mutation denial were not attempted in the browser. |
| Keyboard-only canvas focus, traversal, selection, configuration and connection | Partially verified | Accessible connection action and confirmation keyboard behavior were exercised. Destination selection used Playwright's select helper; a complete keyboard-only traversal is not evidenced. |
| Keyboard node deletion, Escape, focus restoration and visible focus | Partially verified | Confirmation cancellation and focus restoration were verified; complete keyboard canvas-to-delete sequence was not. |
| Responsive editor at 1440/1024/768/390/320 | Partially verified | Existing screenshots cover these widths. Direct review found clipping at 1024px. CSS was tightened, pending fresh browser verification. |
| Responsive condition, dialogs, notifications, execution timeline and retry controls | Partially verified | Existing screenshots cover condition controls and narrow dialogs; browser interactions cover condition and notification states at 390px. Timeline/retry and all widths were not exercised. |
| Test DB fails closed without explicit isolated target | Passed with automated test evidence | Guard tests cover missing target, localhost:5432, mismatched role targets and alias mapping. Running `npm test` without explicit URLs exited before Vitest/database access. |
| `localhost:5432` remains untouched | Passed by execution boundary | No command in this phase connected to, inspected or queried that database. |
| Docker app and worker images build safely | Not verified | No build was attempted this phase. Inventory reports no build cache and no safe cache ownership; Docker storage remains constrained. Existing tags and database volume were verified present. |
| Full tests, RLS/tenant isolation, TypeScript, lint, Prisma and production build | Passed with automated evidence, with one optional worker-mode caveat | 147/147 Vitest tests passed, zero skipped; TypeScript, lint (0 errors, 2 warnings), Prisma validation/status, architecture/RLS guards and production build passed. An additional `WORKER_PROCESS=true` subset had 3/4 pass; details are in the testing report. |

Phase 6.3A.5.2 is **not complete**: replacement responsive evidence, full keyboard-only traversal, remaining condition variants, responsive timeline/retry interactions and Docker image builds are still open.
