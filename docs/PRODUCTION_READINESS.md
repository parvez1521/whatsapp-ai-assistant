# Production Readiness — Phase 5.3B

Phase 5.3B has not deployed any public service. The local database RLS migration is applied only after successful restored-scratch verification and backup. Read the limitations in `POSTGRES_RLS.md` before using this design for a threat model involving application credential compromise.

## Verification record

- Restricted PostgreSQL role integration tests on clean restored scratch: 24 test files, 85 passed, 0 skipped.
- PostgreSQL catalog guard: 18 tenant tables with RLS and FORCE; catalog policies present; no tenant model omitted; runtime/worker/ingress are non-superuser, no-bypass, and non-owner; five SECURITY DEFINER functions have fixed search path, no PUBLIC EXECUTE, and expected caller grants.
- `npm run lint`: passed, with the existing React Hook Form/React Compiler warning in `components/forms/bot-settings-form.tsx`.
- `npx tsc --noEmit`: passed.
- `npx prisma validate`: passed.
- `npm run build`: passed.
- `npm audit`: zero vulnerabilities; `npm audit --omit=dev`: zero vulnerabilities. Compatible `semver` update applied without `--force`.
- `npm run db:architecture`: passed (9 reviewed global access paths, 10 transaction repositories, 34 entry points).
- Docker app and worker images built successfully. Fresh-install Compose migrations and runtime grants passed. App and PostgreSQL health checks passed; worker SIGTERM shutdown exited 0 without OOM. The isolated project and its dedicated volume were removed after verification.
- Backup checksum and row-count evidence: see `PHASE_5_3B_AUDIT.md`.
- Final local database counts matched the pre-migration backup across all 20 Prisma models; the three relationship integrity checks returned 0 invalid rows.

## Not covered

No live Meta webhook, Cloudflare AI provider, production secrets, deployment, or application-compromise threat test was performed. Runtime GUCs are client-settable by a process holding the database credential; use an identity-aware proxy or per-request DB identity if that threat is in scope.
