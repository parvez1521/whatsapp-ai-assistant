# Supabase PostgreSQL Setup & Connection Pooling Guide

This project uses four least-privilege PostgreSQL login roles and three `NOLOGIN` function-owner roles with Row-Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`) on all tenant and control-plane tables.

## 1. Managed Postgres / Supabase Differences
- **No superuser assumptions:** Application migrations and runtime queries never require `SUPERUSER`, `CREATEDB`, `BYPASSRLS`, or `CREATE EXTENSION`.
- **Supabase `postgres` role:** On Supabase, `postgres` is a non-superuser role with `CREATEROLE`. `docker/postgres/supabase-roles.sql` avoids `CREATEDB` and `GRANT CREATE ON DATABASE` (which can fail on managed Postgres) and grants `USAGE, CREATE ON SCHEMA public` to `whatsapp_ai_migrator` and the owner roles.
- **Custom roles in Supavisor:** When connecting through the Supabase Pooler (`*.pooler.supabase.com`), Supabase usernames include the project ref suffix: `<role>.<project-ref>`. On a direct connection (`db.<project-ref>.supabase.co:5432`), use the bare `<role>`.
- **Extensions:** Supabase places managed extensions (such as `pgcrypto` or `pg_stat_statements`) in the `extensions` schema; this application relies only on Node `crypto` and built-in PostgreSQL primitives.

## 2. Bootstrap Roles (Idempotent)
Run `scripts/supabase-bootstrap-roles.sh` once against a fresh Supabase project (safe to re-run):
```bash
export SUPABASE_ADMIN_DATABASE_URL="postgresql://postgres:<ADMIN_PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres?sslmode=require"
export DB_MIGRATOR_PASSWORD="<STRONG_PASSWORD_1>"
export DB_RUNTIME_PASSWORD="<STRONG_PASSWORD_2>"
export DB_WORKER_PASSWORD="<STRONG_PASSWORD_3>"
export DB_INGRESS_PASSWORD="<STRONG_PASSWORD_4>"

bash scripts/supabase-bootstrap-roles.sh
```

## 3. Connection String Shapes & Pooling Per Process

| Process | Env Var | Recommended Endpoint | Why |
| --- | --- | --- | --- |
| Migrator (`prisma migrate deploy`, `db:grant-runtime-roles`) | `DIRECT_DATABASE_URL` | **Direct (`:5432`)** or **Session Pooler (`:5432`)** | Prisma migrations require DDL, advisory locks, and session-level role switching (`SET ROLE`). |
| Web (`whatsapp_ai_runtime`) | `DATABASE_URL` | **Session Pooler (`:5432`)** | Preserves prepared statements with `@prisma/adapter-pg` and avoids transaction-mode pooler quirks. |
| Worker (`whatsapp_ai_worker`) | `WORKER_DATABASE_URL` | **Session Pooler (`:5432`)** | Long-lived worker polling with `WORKER_DATABASE_POOL_MAX=4`. |
| Webhook Ingress (`whatsapp_ai_ingress`) | `WEBHOOK_INGRESS_DATABASE_URL` | **Session Pooler (`:5432`)** or **Transaction Pooler (`:6543`)** | Executes `public.ingest_meta_webhook(...)` in a single statement. |

### Exact Placeholder Shapes
- **Direct connection (IPv6, or IPv4 add-on):**
  ```text
  DIRECT_DATABASE_URL="postgresql://whatsapp_ai_migrator:<DB_MIGRATOR_PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres?sslmode=require"
  ```
- **Supabase Session Pooler (IPv4-compatible, port `5432` — recommended for Oracle Free VM):**
  ```text
  DATABASE_URL="postgresql://whatsapp_ai_runtime.<PROJECT_REF>:<DB_RUNTIME_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require"
  WORKER_DATABASE_URL="postgresql://whatsapp_ai_worker.<PROJECT_REF>:<DB_WORKER_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require"
  WEBHOOK_INGRESS_DATABASE_URL="postgresql://whatsapp_ai_ingress.<PROJECT_REF>:<DB_INGRESS_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require"
  ```
- **Transaction Pooler caveat (port `6543`):** If you ever switch `DATABASE_URL` to port `6543`, append `?sslmode=require&pgbouncer=true` to disable conflicting named prepared statements. Note that all tenant context variables (`set_config(..., true)`) are transaction-local (`is_local = true`), so RLS context never leaks across pooled connections.

## 4. Migration & Guard Verification
```bash
npx prisma migrate deploy
npm run db:grant-runtime-roles
npm run db:architecture
npm run db:rls-architecture
```
