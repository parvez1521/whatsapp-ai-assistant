# Database roles

## Local and Compose roles

| Role | Purpose | Privileges |
| --- | --- | --- |
| `whatsapp_ai_migrator` | Prisma migration and seed administration | Owns migrated schema objects; can create schema objects and databases for `migrate dev`; no superuser, role creation, or RLS bypass. Not used by app/worker. |
| `whatsapp_ai_runtime` | Web/API Prisma runtime | No superuser, `BYPASSRLS`, table ownership, or schema `CREATE`; DML grants on application tables except `_prisma_migrations`. |
| `whatsapp_ai_worker` | Background worker runtime | No superuser, `BYPASSRLS`, table ownership, or schema `CREATE`; explicit DML grants for the worker's queue and referenced business-data tables. |

The local PostgreSQL database now uses those roles. Role flags, table ownership, schema privileges, runtime CRUD paths, migration access, and worker queue paths were checked using the actual credentials. `whatsapp_ai_local` was retired as a login and lost `CREATEDB`/`CREATEROLE`.

The Docker bootstrap creates roles on a fresh PostgreSQL volume. The one-shot `migrate` service applies the migrations and grants. Existing Docker volumes do not rerun PostgreSQL initialization scripts: stop the stack, back up the database, create the roles as the existing owner, transfer schema-object ownership to the migrator, apply grants, verify with the integration test URLs, and only then switch runtime/worker URLs. Do not change ownership on a production database without a rehearsed backup restore.

The migrator has `CREATEDB` because `prisma migrate dev` creates a shadow database when one is not configured. This credential is administrative and must be limited to a private migration job. Runtime and worker roles have `NOCREATEDB` and `NOCREATEROLE`.

## Current security boundary

RLS is still disabled. The runtime role has broad table-level DML, and the worker role can access multiple tenant-bearing tables needed to process messages. Their lack of `BYPASSRLS` and ownership does **not** itself isolate tenant rows; PostgreSQL has no active policy to enforce. These credentials are not a production tenant-isolation boundary until RLS and transaction-scoped context are deployed.

The webhook endpoint uses the app runtime credential for channel lookup and event persistence. There is no separate narrow webhook role/function yet. Do not grant either runtime role to a public database endpoint.

## Environment variables

- `DATABASE_URL`: app runtime role only.
- `DIRECT_DATABASE_URL` in `.env.migration`: migrator-only CLI/schema operations; Prisma config loads this file but app code does not.
- `WORKER_DATABASE_URL` in `.env.worker`: worker role only; the worker process loads only this file, so it does not inherit the web runtime or migrator URL.
- `DATABASE_POOL_MAX`: web-process pool maximum (default 10).
- `WORKER_DATABASE_POOL_MAX`: worker pool maximum (default 4).
- `DB_MIGRATOR_PASSWORD`, `DB_RUNTIME_PASSWORD`, `DB_WORKER_PASSWORD`: fresh local Compose role bootstrap; use independent random secrets.
- `POSTGRES_PASSWORD`: local Compose bootstrap superuser only; never use in app or worker URLs.

The checked-in `.env.example`, `.env.migration.example`, `.env.worker.example`, and `.env.compose.example` contain placeholders. Local `.env` files are ignored and mode 600. The worker loads only `.env.worker`. Compose reads `.env.compose` only for interpolation; it explicitly passes each service an allowlist of environment variables, so migrator/superuser credentials do not enter the app or worker containers.
