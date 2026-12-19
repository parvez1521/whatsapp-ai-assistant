# Free-Tier Guardrails & Health Monitoring

> **Scope:** Operational notes for running the Option B free stack (Supabase Free PostgreSQL + Oracle Cloud Always Free VM + Cloudflare DNS/HTTPS). No fake traffic or provider-abuse workarounds are recommended or used.

## 1. Supabase Free Tier — Inactivity Pause Behaviour
- **Risk:** Supabase pauses Free-plan projects after prolonged inactivity (typically 7 days without database activity). While paused, `DATABASE_URL` and `DIRECT_DATABASE_URL` refuse connections until manually resumed in the Supabase dashboard.
- **Honest Mitigation:**
  1. **Real Worker Heartbeat + Health Monitoring:** The `worker` service (`workers/webhook-worker.ts`) maintains a `WorkerHeartbeat` row in PostgreSQL during active operation, and an external uptime monitor (e.g., UptimeRobot / Better Stack / Cloudflare Health Check) polling `GET https://<APP_DOMAIN>/api/health?requireWorker=true` every 5 minutes executes `SELECT 1` + a `WorkerHeartbeat` read while verifying live service health.
  2. **Alerting:** Configure your uptime monitor to alert immediately on non-`200` responses so a paused database or stopped worker is caught within minutes rather than discovered by customers.
  3. **Backups:** Because Free-plan Supabase does not include automated daily PITR backups, run scheduled `pg_dump --format=custom` backups from the VM and copy dumps off-host (see [FREE_DEPLOYMENT_RUNBOOK.md](./FREE_DEPLOYMENT_RUNBOOK.md)).

## 2. Oracle Cloud Always Free — Idle Reclamation Risk
- **Risk:** Oracle Cloud may reclaim Always Free compute instances that appear idle over a 7-day window (very low CPU, memory, and network utilization).
- **Honest Mitigation:**
  1. **Legitimate Workload:** Running `app` (Next.js), `worker` (queue processor), and `caddy` (TLS reverse proxy) with real webhook/dashboard traffic and 5-minute `/api/health?requireWorker=true` checks reflects genuine service operation.
  2. **Keep-Ready Rebuilds:** Keep `.env.production` (backed up securely off-host) and `backups/*.dump` off-host so a replacement VM can be brought up cleanly with `scripts/deploy-prod.sh`.
  3. **Official Upgrade Path:** When ready for production SLA without idle reclamation risk, upgrading the Oracle account to Pay-As-You-Go while staying inside Always Free Ampere A1 limits (`<= 4 OCPU`, `<= 24 GB RAM`) removes idle reclamation without incurring compute charges.

## 3. Recommended Health Checks
- **External Monitor URL:** `https://<APP_DOMAIN>/api/health?requireWorker=true`
- **Expected `200` Payload:** `database: "ok"`, `worker.status: "ok"`, `activeWorkers >= 1`.
- **Alert Threshold:** Alert on 2 consecutive `503` or timeout responses (DB unreachable or worker heartbeat stale > 3 minutes).
