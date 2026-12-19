# Worker operations

Install dependencies and apply migrations, then run the Next.js server and worker as separate processes:

```bash
npm run dev
npm run worker:dev
```

Production uses `npm run worker` under a persistent process supervisor/container with restart policy, graceful SIGINT/SIGTERM delivery, private network access to PostgreSQL, and outbound HTTPS access to Meta/Cloudflare. Configure `WORKER_BATCH_SIZE` (default 10, max 50), `WORKER_POLL_INTERVAL_MS` (default 1,000), and `WORKER_CLEANUP_INTERVAL_MS` (default 60,000). The worker polls with bounded sleeps and processes only bounded batches.

The worker writes a heartbeat and last successful processing time. Queue jobs use a 60-second lease and five attempts maximum. It loads only `.env.worker`, sets worker process mode before importing the database client, and requires `WORKER_DATABASE_URL`. It does not load the web app's `DATABASE_URL`. The pool defaults to four connections. Local PostgreSQL and Compose have a distinct worker role with explicit queue/business table grants and no schema-create, table-owner, superuser, or RLS-bypass privilege.

Serverless functions are not a supported worker runtime: a request may terminate after responding, and polling/background promises are not durable. Use a persistent VM/container or a hosting platform with a long-running worker process. No paid queue service is required; PostgreSQL is the durable queue. The web and worker images and private Compose service have been built and run locally; see `DOCKER_BUILD_REPORT.md`.

The worker role currently has access to multiple tenant-bearing tables because RLS and tenant transaction context are not yet implemented. Role separation alone does not provide row-level isolation. Production use remains blocked; see `POSTGRES_RLS.md` and `PRIVATE_WORKER_DEPLOYMENT.md`.
