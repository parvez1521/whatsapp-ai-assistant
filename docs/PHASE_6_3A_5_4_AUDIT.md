# Phase 6.3A.5.4 audit — Muse handover (2026-12-17)

Muse took handover of this project from the ChatGPT "WhatsApp Chatbot Plan"
chat on 2026-12-17 (owner instruction) and verified the repo directly on the
Mac. This audit is from reading the repo, not from ChatGPT summaries.

## Verified directly

- Repo: `whatsapp-ai-receptionist` (package name `whats-app`), Next.js 16.5.1,
  React 19.2.4, Prisma 7.10.1, Node >= 24, TypeScript, Vitest 4.1.12,
  Playwright 1.66. Scripts include the fail-closed test-database guard in
  `npm test` / `test:browser` / `test:watch`.
- Latest completed phase: 6.3A.5.3. Per its testing report: 149 tests / 41
  files passed, worker suite 17/17, Playwright five-viewport QA passed,
  TypeScript/lint (0 errors, 2 warnings)/Prisma/RLS + architecture guards/
  Compose config/production build passed. 37 migrations up to date on the
  isolated `127.0.0.1:55439` database. RLS guard: 31 tenant tables.
- `localhost:5432` was not accessed in 6.3A.5.3 and was not accessed in this
  audit. It remains unauthorised without separate explicit owner approval.
- Docker (per 6.3A.5.3 Docker report): 5.7 GB free on a 98 GB Docker
  filesystem, 97 images / 92.71 GB, legacy builder (no buildx/BuildKit),
  existing `wa-phase632-app:latest` (1.83 GB) and `wa-phase632-worker:latest`
  (1.52 GB) preserved, isolated PostgreSQL healthy on 55439.

## Finding: no `.dockerignore` existed

Both `Dockerfile` and `Dockerfile.worker` run `COPY . .` in the builder
stage. With no `.dockerignore`, every build copied the host `node_modules`,
`.next`, `docs/` (including QA screenshot folders), `test-results/`,
`work/`, `outputs/` — and `.env` — into the builder layer. That inflates
build context and intermediate layers on every build (a direct contributor
to storage exhaustion at ~5.7 GB free) and puts secrets into an image layer.

Fix applied in this phase: added `.dockerignore` excluding `node_modules`,
`.next`, `.env*` (except `.env.example`), `.git`, `docs`, `e2e`, `tests`,
`test-results`, `work`, `outputs`, coverage and logs. Nothing the Next.js
build or worker imports is excluded; Prisma client is regenerated in the
builder stage as before.

## Still unverified (honest status)

- Docker image rebuild with the new `.dockerignore` has NOT been run yet.
  It needs a terminal/Docker run on this Mac; Muse's Mac access is
  file-level and cannot execute shell commands. Next step: sequential
  builds with temporary tags, then health/HTTP/worker verification, per the
  Phase 6.3A.5.4 plan. Do not overwrite `wa-phase632-app/worker` tags until
  the new images verify. No prune of shared/unrelated Docker resources.
- Live worker SIGTERM/recovery against the isolated queue still not executed
  (code-reviewed only), same as 6.3A.5.3.
- Test counts above are from the 6.3A.5.3 report; no test run was executed
  in this audit.
