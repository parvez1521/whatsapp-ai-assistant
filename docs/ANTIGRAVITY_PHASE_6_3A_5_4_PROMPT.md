# Phase 6.3A.5.4 — Mac rerun prompt (paste into Antigravity on the Mac)

Work only inside this repo. Read `docs/PHASE_6_3A_5_4_AUDIT.md` and
`docs/PHASE_6_3A_5_4_VM_VERIFICATION.md` first. Two fixes were applied on
2026-12-17 (`claimOutboundBatch` clock_timestamp, `.dockerignore`
`**/*.test.ts(x)`); do not revert them.

Hard rules: never connect/query/migrate/reset/clean `localhost:5432`;
never `docker system prune -a`, volume prune, `image prune -a`,
`compose down -v`, or factory reset; no real WhatsApp/Meta/Cloudflare
calls; never weaken RLS or tests; no deploy, no push; never print secrets.

Tasks, in order, report exact numbers after each:
1. Confirm isolated PostgreSQL `wa-phase632-postgres-1` healthy on
   127.0.0.1:55439. Run the full test suite with the existing isolated
   test env (TEST_DATABASE_URL + 4 restricted-role URLs). Expect 149/149,
   0 skipped. If anything fails, diagnose root cause, fix minimally,
   rerun the failing file then the full suite.
2. Run worker suite (`WORKER_PROCESS=true`), `db:architecture`,
   `db:rls-architecture`, lint, `tsc --noEmit`, Prisma validate/status,
   production build.
3. Docker: report `docker system df` first. Build sequentially with
   temporary tags only — `whatsapp-ai-web:phase654-test`, then
   `whatsapp-ai-worker:phase654-test` — watching free space (was 5.7 GB;
   build context should now be ~6.4 MB). Do NOT overwrite
   `wa-phase632-app`/`wa-phase632-worker` tags. If free space drops below
   2 GB, stop and report instead of pruning shared resources.
4. If both images build: run each briefly against the isolated Compose
   network, check HTTP/health response, stop and remove the test
   containers (keep images).
5. Live worker kill-and-recover: seed one synthetic outbound job in the
   isolated DB, start worker, SIGTERM during processing if a
   deterministic barrier exists, start a second worker, verify the job
   completes exactly once. No real sends — use the existing test fakes.
   If not deterministically feasible, say exactly what was not exercised.
6. Update `docs/DEVELOPMENT_PROGRESS.md` Phase 6.3A.5.4 section with
   exact results and remaining blockers. Honest reporting only.
