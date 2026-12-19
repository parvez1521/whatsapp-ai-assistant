# Private worker deployment

The worker is a separate long-running process. It must run on a private VM/container service that supports persistent processes; a serverless Next.js function alone does not run this polling loop reliably. No paid queue or external queue service is required: PostgreSQL stores webhook and outbound jobs.

## Local source mode

```bash
npm ci
npm run prisma:generate
npm run prisma:migrate:deploy
npm run dev
npm run worker
```

The web app loads `.env` with `DATABASE_URL`; Prisma CLI additionally loads `.env.migration` for `DIRECT_DATABASE_URL`; the worker loads only `.env.worker` for `WORKER_DATABASE_URL` and AI/provider settings. The worker handles SIGINT/SIGTERM, polls bounded webhook/outbox batches, writes a database heartbeat, and exits after its current iteration. Jobs use leases, bounded retries, and safe ambiguous-send handling.

## Container mode

For a new local Compose volume, copy `.env.compose.example` to ignored `.env.compose`, set independent random values for `POSTGRES_PASSWORD`, `DB_MIGRATOR_PASSWORD`, `DB_RUNTIME_PASSWORD`, and `DB_WORKER_PASSWORD`, then run:

```bash
docker-compose --env-file .env.compose up --build
```

Compose starts PostgreSQL, a one-shot migration/grant container, the web app, and a separate worker. The worker has no published port and uses `WORKER_DATABASE_URL`; its Compose health check requires a `RUNNING` heartbeat updated within 45 seconds. Restart policy is `unless-stopped`; resource limits are specified in Compose. Compose uses an explicit per-service environment allowlist: app and worker do not receive migration or PostgreSQL superuser URLs/passwords.

PostgreSQL's init scripts execute only when the data directory is empty. For an existing volume, take a dump, restore to a scratch DB, create roles and transfer object ownership using the old owner, apply grants, and verify with the role integration tests before changing credentials. RLS is not currently enabled, so do not use this configuration for a production multi-tenant workload yet.

## Verification and limitation

The worker source was launched with the actual worker database role; webhook/outbox integration tests and the DB-heartbeat healthcheck passed. The worker image and full local Compose stack were also built and started; the container passed its health check and exited cleanly on SIGTERM. See `DOCKER_BUILD_REPORT.md`.

Before a real deployment, build both images in Docker-capable CI, verify migrations and least-privilege roles on a restored database, complete RLS/context isolation, monitor heartbeat age and queue depth, and configure private network egress to PostgreSQL and provider APIs. Do not expose a health endpoint publicly.
