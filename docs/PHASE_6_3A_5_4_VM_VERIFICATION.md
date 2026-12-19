# Phase 6.3A.5.4 — VM verification (2026-12-17, Muse)

Owner instruction: "Tu hi karde terminal me." Mac Terminal is not accessible
to Muse (file-level access only), so verification ran in Muse's VM terminal
on a clean repo copy (no `.env`, no `node_modules`). No deploy, no push, no
real WhatsApp/Meta/Cloudflare calls, `localhost:5432` never touched; the only
database was an isolated VM PostgreSQL 16.16 on `127.0.0.1:55439`
(Mac Compose uses PG17 — disclosed difference).

## Results

- Install: `npm ci` failed twice on Prisma engine download (TLS reset via
  proxy); `npm ci --ignore-scripts` (682 packages) + schema-engine fetched
  with sha256-verified checksum → `prisma generate` and `prisma validate` pass.
- Lint 0 errors / 2 warnings (same as Mac), `tsc --noEmit` pass,
  `npm run build` pass.
- Isolated DB: repo roles created (none superuser/BYPASSRLS), **37/37
  migrations applied**, runtime grants pass, migrate status up to date.
- Full suite: **148/149 passed, 0 skipped, 41 files**. The one failure is
  the test-database guard's Mac-container identity test (no
  `wa-phase632` container exists in the VM; guard's CI path was used) —
  expected VM-only, guard working as designed.
- Worker suite (`WORKER_PROCESS=true`): **17/17, 5 files**.
  `db:architecture` and `db:rls-architecture` guards pass
  (31 tenant tables RLS+FORCE).
- Live worker: empty queues verified, heartbeat RUNNING → SIGTERM →
  exit 0, heartbeat STOPPING. SIGTERM during active processing and live
  second-worker recovery were NOT exercised (test-level coverage only).
- Container build (Podman): build context with new `.dockerignore` =
  **6.4 MB** (repo was 1.2 GB with node_modules/.next). App builder stage
  passed end-to-end in container (npm ci → prisma generate → next build).
  Final image assembly blocked by VM disk quota (vfs layer duplication),
  worker image not built, no container health check. VM artifact, not a
  Dockerfile failure beyond the fix below.

## Two real bugs found and fixed (applied to this repo 2026-12-17)

1. `lib/queue/worker-service.ts` `claimOutboundBatch` still used
   transaction-start `NOW()` (webhook path was fixed in 6.3A.5.3, outbound
   missed): a recovered job's `availableAt` (JS clock) could be after
   `NOW()`, so it was never claimed in that pass. Deterministic 3/3 test
   failure in VM; passed on Mac plausibly due to Docker PG clock skew.
   Fix: `NOW()` → `clock_timestamp()` at all sites in `claimOutboundBatch`.
   After fix: test 3/3 and full suite green except the guard test above.
2. `.dockerignore` excluded `tests/` but not `**/*.test.ts`; Next build
   type-checks test files importing `@/tests/rls-test-helpers`, failing the
   container build with 167 TS errors. Fix: added `**/*.test.ts` and
   `**/*.test.tsx` to `.dockerignore`.

## Remaining Mac-only

- Re-run full suite on Mac after fix 1 (expect 149/149 there).
- Sequential Docker builds with temporary tags, watching 5.7 GB free;
  6.4 MB context should cut build-time storage sharply. Do not overwrite
  `wa-phase632-app/worker` tags until new images verify. No prune of
  shared/unrelated Docker resources.
- Live SIGTERM-during-processing + second-worker recovery test, or accept
  test-level coverage.
- `localhost:5432` cleanup still needs separate explicit owner
  authorisation — untouched.
