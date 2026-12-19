# Phase 8 — Free deployment preparation (owner chose Option B, 2026-12-18)

Target: Supabase free PostgreSQL (new separate project) + Oracle
Cloud Always Free VM running web + worker containers + Cloudflare
DNS/HTTPS. PREPARATION ONLY in this repo: no account creation, no
deploy, no purchases, no real credentials anywhere.

Execute sub-phases in order; after each: full suite + worker suite +
guards + lint + tsc + build, update docs/DEVELOPMENT_PROGRESS.md
exact numbers DONE/BLOCKED before next.

## 8.1 Supabase-ready database setup
- SQL/scripts to create the 4 least-privilege roles
  (runtime/worker/ingress/migrator) on a fresh Supabase Postgres,
  idempotent, passwords via placeholders/env only, never committed.
- Verify migrations + grants + RLS guards run against a fresh local
  isolated Postgres simulating Supabase constraints (no superuser
  assumptions in app code; document any extension/role differences).
- Connection pooling notes: Supabase pooler vs direct connection per
  process (web/worker/migrator), prepared-statement caveats for
  Prisma, exact DATABASE_URL shapes with placeholders.

## 8.2 VM deployment bundle
- Production docker-compose (web + worker only, external DB),
  Caddy reverse proxy with automatic HTTPS, healthchecks, restart
  policies, log rotation, resource limits sized for Oracle free
  ARM VM (document x86 fallback).
- .env.production.example with every variable from runbook,
  placeholder values only; secret generation commands documented.
- One-command deploy + update + rollback scripts (image tags,
  pre-deploy pg_dump backup to local + documented off-host copy).
- Validate compose config locally; build both images if free space
  allows, temp tags, remove after; smoke web health endpoint
  against isolated DB.

## 8.3 Free-tier guardrails + owner runbook
- Keep-alive/health monitoring doc: Supabase free pause behaviour,
  Oracle idle reclamation risk and honest mitigations (real usage,
  health pings within provider rules; no abuse/fake traffic).
- docs/FREE_DEPLOYMENT_RUNBOOK.md: exact owner steps in order
  (Supabase project, Oracle VM, DNS, secrets, first deploy, Meta
  webhook, beta gate, backup/restore drill), each step marked
  owner-action vs script.
- Update PRODUCTION_RUNBOOK.md cross-reference.

## Hard rules
- Only this repo; touch nothing else on this Mac.
- localhost:5432 UNAUTHORISED, never touch. Isolated 127.0.0.1:55439
  only for tests; credentials never printed or committed.
- No deploy, no push, no purchases, no account creation/sign-in.
- No docker prune beyond dangling-only; free-space check first.
- Never weaken RLS/guards/tests. Fakes only, no real Meta calls.
