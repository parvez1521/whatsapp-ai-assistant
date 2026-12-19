# Phase 6.3A.5.2 verification report

## Code and safety changes

- Removed implicit `dotenv/config` loading from Vitest and added a pre-test guard requiring explicit, matching isolated test database URLs.
- Mapped normal Prisma aliases to the verified restricted roles only after validation; added automated tests for missing, unsafe and mismatched targets.
- Updated CI's dedicated PostgreSQL service to port 55439 and supplied an explicit `TEST_DATABASE_URL`.
- Tightened the workflow editor grid so its 1024px layout can fit the dashboard content column. A replacement screenshot is still needed to verify that visual change.
- Preserved existing workflow/editor implementation and existing tests.

## Results

| Check | Result |
| --- | --- |
| Fail-closed test guard | Passed. `npm test` without explicit test URLs exited before Vitest started. Guard unit cases passed in the full suite. |
| Full Vitest suite | Passed: 147 tests across 41 files; zero skipped. It ran with runtime, worker, migrator and ingress URLs on the isolated 127.0.0.1:55439 database. |
| TypeScript | `npx tsc --noEmit` passed. |
| Lint | Passed with 0 errors and 2 warnings: unused route error binding and existing React Hook Form compiler warning. |
| Production build | `npm run build` passed. |
| Prisma validation | Passed. |
| Isolated migration status | 37 migrations found; schema up to date on `127.0.0.1:55439`. |
| Tenant architecture | Passed: 10 transaction-bound repositories and 40 tenant entry points. |
| RLS catalog guard | Passed: 31 tenant tables and 2 platform/control tables; 7 SECURITY DEFINER functions and 4 application roles audited. |
| Compose config | `docker-compose --env-file /tmp/wa-phase632-isolated.env -p wa-phase632 config -q` passed. |
| Additional worker-mode subset | `WORKER_PROCESS=true` run: 3 of 4 selected tests passed; the expired webhook lease re-claim assertion failed because the expected claim was absent. The complete default suite, including worker-role integration tests, passed. Treat the extra worker-process-mode result as an unresolved focused-test discrepancy, not as a full-suite pass. |
| Docker app/worker builds | Not run. Safe storage capacity could not be established without affecting shared images or volumes. See [Docker report](PHASE_6_3A_5_2_DOCKER_REPORT.md). |
| Browser regression | Not rerun. Existing Phase 6.3A.5 browser evidence was reviewed; the discovered 1024px clipping fix needs fresh browser evidence. |

During guard development, one full run used the migrator URL as the default `DATABASE_URL`; its RLS assertions were invalid and it failed. The guard was corrected to require the restricted runtime URL as `TEST_DATABASE_URL`, then the full suite was rerun and passed. No test used or contacted localhost:5432.

## Remaining acceptance gaps

- Capture and inspect a new 1024px workflow editor screenshot after the CSS adjustment.
- Complete keyboard-only canvas traversal, connection destination selection, focus behavior and operation sequence.
- Browser-test the full condition registry/value/operator surface, invalid and empty conditions, group removal and maximum depth.
- Exercise save loading/duplicate-click behavior and server-side publish failure.
- Run responsive interaction checks for timeline and retry controls across the requested widths.
- Investigate the additional `WORKER_PROCESS=true` expired-lease test discrepancy.
- Build and health-check web and worker images after isolated build storage is available.

See the [acceptance audit](PHASE_6_3A_5_2_INITIAL_AUDIT.md), [database safety report](TEST_DATABASE_SAFETY.md), [Docker report](PHASE_6_3A_5_2_DOCKER_REPORT.md), and existing browser evidence in [phase6-3a5-browser-qa](phase6-3a5-browser-qa/).
