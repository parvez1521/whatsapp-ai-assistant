# Free Deployment Runbook (Option B: Supabase + Oracle Always Free VM + Cloudflare)

> **Preparation Only:** Execute these steps when the owner is ready to provision live infrastructure. Never commit `.env.production`, database passwords, or backup dumps.

## Step 1 — Create Separate Supabase Free PostgreSQL Project `[OWNER ACTION]`
1. Create a **new, separate** Supabase Free project (do not reuse any existing database).
2. Save the project reference (`<PROJECT_REF>`), region (`<REGION>`), and `postgres` admin password.
3. Note both connection endpoints:
   - Direct (`db.<PROJECT_REF>.supabase.co:5432`) for `SUPABASE_ADMIN_DATABASE_URL` and `DIRECT_DATABASE_URL` (IPv6; or use Session Pooler `:5432` if your host is IPv4-only).
   - Session Pooler (`aws-0-<REGION>.pooler.supabase.com:5432`) for `DATABASE_URL`, `WORKER_DATABASE_URL`, and `WEBHOOK_INGRESS_DATABASE_URL`.

## Step 2 — Bootstrap Least-Privilege Database Roles `[SCRIPT]`
From a machine with `psql` network access to the Supabase database:
```bash
export SUPABASE_ADMIN_DATABASE_URL="postgresql://postgres:<ADMIN_PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres?sslmode=require"
export DB_MIGRATOR_PASSWORD="$(openssl rand -hex 24)"
export DB_RUNTIME_PASSWORD="$(openssl rand -hex 24)"
export DB_WORKER_PASSWORD="$(openssl rand -hex 24)"
export DB_INGRESS_PASSWORD="$(openssl rand -hex 24)"

bash scripts/supabase-bootstrap-roles.sh
```
See [SUPABASE_DATABASE_GUIDE.md](./SUPABASE_DATABASE_GUIDE.md) for pooling details and caveats.

## Step 3 — Provision Oracle Cloud Always Free VM `[OWNER ACTION]`
1. Create an **Ampere A1 ARM** Ubuntu VM (recommended: 2–4 OCPU, 12–24 GB RAM).
   - *x86 E2.1.Micro (1 GB RAM) fallback:* Add a 2 GB swap file on the host and set `APP_MEM_LIMIT=600M` and `WORKER_MEM_LIMIT=256M` in `.env.production`.
2. Open TCP ports `80` and `443` in both the Oracle VCN Security List and the VM firewall (`ufw`/`iptables`).
3. Install Docker Engine + Docker Compose plugin (`docker compose version`) and `postgresql-client` (`pg_dump` / `pg_restore`).
4. Clone this repository onto the VM.

## Step 4 — Configure Cloudflare DNS & HTTPS `[OWNER ACTION]`
1. In Cloudflare DNS, add an `A` record for `<APP_DOMAIN>` pointing to the Oracle VM public IPv4 address.
2. Start with DNS-only (grey cloud) while Caddy obtains its initial Let's Encrypt certificate, or use Cloudflare **Full (strict)** SSL/TLS once Caddy HTTPS is live.

## Step 5 — Generate Secrets & Create `.env.production` `[OWNER ACTION]`
1. Copy `.env.production.example` to `.env.production`:
   ```bash
   cp .env.production.example .env.production
   chmod 600 .env.production
   ```
2. Generate secrets:
   ```bash
   openssl rand -base64 32   # NEXTAUTH_SECRET
   openssl rand -hex 32      # WHATSAPP_CREDENTIAL_ENCRYPTION_KEY (64 hex chars)
   openssl rand -hex 24      # WHATSAPP_WEBHOOK_VERIFY_TOKEN
   ```
3. Fill in `SITE_ADDRESS`, `APP_BASE_URL`, `NEXTAUTH_URL`, the 4 Supabase database URLs (using the passwords from Step 2), Meta app credentials, and Cloudflare Workers AI credentials.

## Step 6 — Initial Deploy, Migrations & Health Check `[SCRIPT]`
```bash
bash scripts/deploy-prod.sh
```
This script:
1. Takes a pre-deploy `pg_dump` into `./backups/`.
2. Builds tagged `whatsapp-ai-web` and `whatsapp-ai-worker` images.
3. Runs `npx prisma migrate deploy` and `npm run db:grant-runtime-roles` via the `migrate` profile.
4. Starts `app`, `worker`, and `caddy`.
5. Verifies `GET /api/health?requireWorker=true` returns `200`.

Verify externally from your workstation:
```bash
curl -fsS "https://<APP_DOMAIN>/api/health?requireWorker=true"
```

## Step 7 — Configure Meta WhatsApp Cloud API Webhook `[OWNER ACTION]`
1. In Meta App Dashboard → WhatsApp → Configuration, set:
   - Callback URL: `https://<APP_DOMAIN>/api/webhook/whatsapp`
   - Verify Token: exact value of `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
2. Subscribe to `messages` webhook fields.
3. Sign in to the app, complete `/onboarding`, connect your WhatsApp channel in `/settings/whatsapp`, and sync templates in `/settings/templates`.

## Step 8 — Beta Invite Gate & Usage Guardrails `[OWNER ACTION]`
1. Ensure `BETA_INVITE_GATE_ENABLED=true` is set in `.env.production`.
2. Insert initial `BetaInviteCode` records for beta testers (with `maxUses` and optional `expiresAt`) using `DIRECT_DATABASE_URL`.
3. Review placeholder guardrail defaults (`TENANT_MONTHLY_MESSAGE_LIMIT=1000`, `TENANT_MONTHLY_AI_REPLY_LIMIT=500`, `TENANT_MONTHLY_AUTOMATION_LIMIT=500`).

## Step 9 — Off-Host Backup & Restore Drill `[OWNER ACTION + SCRIPT]`
1. Copy every dump in `backups/` off the VM (e.g., encrypted `scp` or `rclone` to object storage):
   ```bash
   scp backups/predeploy_<TAG>.dump user@backup-host:/secure/backups/
   ```
2. Practice restoring a dump into a temporary scratch database with `pg_restore` (see [PRODUCTION_RUNBOOK.md](./PRODUCTION_RUNBOOK.md#3-postgresql-backup--restore)) and verify `npm run db:rls-architecture`.
3. For future code updates and rollbacks:
   - Update: `bash scripts/update-prod.sh`
   - Rollback: `bash scripts/rollback-prod.sh`
