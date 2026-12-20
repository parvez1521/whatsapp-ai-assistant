# Production Runbook & Deployment Checklist

> **Status:** Local readiness & documentation only. For Option B (Supabase Free PostgreSQL + Oracle Cloud Always Free VM + Cloudflare), see:
> - [FREE_DEPLOYMENT_RUNBOOK.md](./FREE_DEPLOYMENT_RUNBOOK.md) — step-by-step owner & script deployment guide
> - [SUPABASE_DATABASE_GUIDE.md](./SUPABASE_DATABASE_GUIDE.md) — managed-Postgres role bootstrap & pooling shapes
> - [FREE_TIER_GUARDRAILS.md](./FREE_TIER_GUARDRAILS.md) — Supabase pause & Oracle idle-reclamation guardrails

## 1. Environment Variables (`lib/env.ts` & `docker-compose.yml`)

### Database & Pool Configuration
| Variable | Role / Process | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Web (`whatsapp_ai_runtime`) | Required in production for web process |
| `DIRECT_DATABASE_URL` | Migrator (`whatsapp_ai_migrator`) | Required for `prisma migrate deploy` & `db:grant-runtime-roles` |
| `WORKER_DATABASE_URL` | Worker (`whatsapp_ai_worker`) | Required when `WORKER_PROCESS=true` |
| `WEBHOOK_INGRESS_DATABASE_URL` | Webhook ingress (`whatsapp_ai_ingress`) | Required in production for `/api/webhook/whatsapp` |
| `DATABASE_POOL_MAX` | Web pool size | Default `10` (1–100) |
| `WORKER_DATABASE_POOL_MAX` | Worker pool size | Default `4` (1–50) |

### Auth, Secrets & URLs
| Variable | Default (dev/placeholder) | Production Requirement |
| --- | --- | --- |
| `NEXTAUTH_URL` | `http://localhost:3000` | Public HTTPS origin |
| `NEXTAUTH_SECRET` | `development-only-secret-change-me` | **Required** in production (min 16 chars, cannot use dev default) |
| `APP_BASE_URL` | `http://localhost:3000` | Public HTTPS origin |
| `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY` | `""` | **Required** in production (32-byte base64/hex key) |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | `development-verify-token` | **Required** in production (cannot use dev default) |

### Meta / WhatsApp Cloud API
| Variable | Default | Notes |
| --- | --- | --- |
| `META_APP_ID` | `""` | Meta App ID |
| `META_APP_SECRET` | `""` | Meta App Secret (webhook HMAC-SHA256 verification) |
| `META_GRAPH_API_VERSION` | `v27.0` | Regex `^v\d+\.\d+$` |
| `META_TEST_PROVIDER` | `""` | `""` or `"accepted-timeout"` (test-only; never enable in prod) |

### AI & Rate Limiting
| Variable | Default | Notes |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | `""` | Cloudflare Workers AI account ID |
| `CLOUDFLARE_API_TOKEN` | `""` | Cloudflare Workers AI API token |
| `CLOUDFLARE_AI_TEXT_MODEL` | `@cf/meta/llama-3.1-8b-instruct-fast` | Text model identifier |
| `CLOUDFLARE_AI_EMBEDDING_MODEL` | `""` | Optional embedding model |
| `CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP` | `1000` | Global daily AI request cap |
| `CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP` | `50` | Per-organization daily AI request cap |
| `CLOUDFLARE_AI_REQUEST_TIMEOUT_MS` | `15000` | `1000`–`60000` ms |
| `AI_TEST_PROVIDER` | `""` | `""` or `"deterministic"` (test-only) |
| `LOG_LEVEL` | `info` | `fatal\|error\|warn\|info\|debug\|trace\|silent` |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window in ms |
| `RATE_LIMIT_MAX_AUTH_ATTEMPTS` | `10` | Auth attempts per window |
| `RATE_LIMIT_MAX_WEBHOOK_EVENTS` | `120` | Webhook requests per window |
| `RATE_LIMIT_MAX_ORGANIZATION_ACTIONS` | `120` | Org API actions per window |

### Beta Gate, Usage Guardrails & Admin IDs (Placeholder Defaults)
| Variable | Default | Notes |
| --- | --- | --- |
| `BETA_INVITE_GATE_ENABLED` | `"false"` | `"true"` enforces `BetaInviteCode` at signup |
| `TENANT_MONTHLY_MESSAGE_LIMIT` | `1000` | Monthly inbound/outbound message guardrail |
| `TENANT_MONTHLY_AI_REPLY_LIMIT` | `500` | Monthly AI reply guardrail |
| `TENANT_MONTHLY_AUTOMATION_LIMIT` | `500` | Monthly automation execution guardrail |
| `CLOUDFLARE_AI_USAGE_ADMIN_USER_IDS` | `""` | Comma-separated user IDs |
| `OPERATIONS_ADMIN_USER_IDS` | `""` | Comma-separated user IDs |

## 2. Migration & Role Grant Order

Always run migrations and role grants as `whatsapp_ai_migrator` (`DIRECT_DATABASE_URL`) **before** starting updated `app` or `worker` containers:

1. Take a pre-migration database backup (see Section 3).
2. Apply Prisma migrations:
   ```bash
   npx prisma migrate deploy
   ```
3. Re-apply least-privilege role grants (`docker/postgres/grant-app-roles.sql`):
   ```bash
   npm run db:grant-runtime-roles
   ```
4. Verify database architecture and RLS catalog coverage:
   ```bash
   npm run db:architecture
   npm run db:rls-architecture
   ```

## 3. PostgreSQL Backup & Restore

### Backup (Custom Format)
```bash
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --dbname="$DIRECT_DATABASE_URL" \
  --file="backup_$(date -u +%Y%m%dT%H%M%SZ).dump"
```

### Restore into a Clean Target Database
1. Ensure base roles exist (`docker/postgres/00-create-roles.sh` and `docker/postgres/roles.sql`).
2. Restore schema + data:
   ```bash
   pg_restore \
     --clean \
     --if-exists \
     --no-owner \
     --no-privileges \
     --dbname="$DIRECT_DATABASE_URL" \
     backup_YYYYMMDDTHHMMSSZ.dump
   ```
3. Re-run `npm run db:grant-runtime-roles` and verify `npm run db:rls-architecture`.

## 4. Health Checks & Rollback Steps

### Health Endpoints
- `GET /api/health` — verifies PostgreSQL (`SELECT 1`) and `WorkerHeartbeat` freshness (3-minute window). Returns `200` when DB is healthy (`status: "ok"` if worker active, `"degraded"` if worker heartbeat missing/stale), `503` if DB is unreachable.
- `GET /api/health?requireWorker=true` — returns `503` unless both DB and at least one active worker heartbeat are healthy.
- Worker container healthcheck: `node --import tsx workers/healthcheck.ts`.

### Rollback Procedure
1. **Application / Worker rollback:** Stop the new `app` and `worker` containers and redeploy the previous known-good image tags.
2. **Database rollback:** Never run destructive `DROP` commands against production data. If a migration introduced a backward-incompatible schema change:
   - Prefer deploying a forward-fix migration.
   - If a full point-in-time rollback is required, stop `app` and `worker`, restore the pre-migration `.dump` via `pg_restore`, re-run `npm run db:grant-runtime-roles`, and start the previous `app`/`worker` image tags.

## 5. Pre-Deployment Checklist (Pending Owner Decisions)
- [ ] Final brand name, domain, and `APP_BASE_URL` / `NEXTAUTH_URL` configured
- [ ] Production secrets generated (`NEXTAUTH_SECRET`, `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, DB role passwords)
- [ ] Pricing & tenant guardrail limits finalized (`TENANT_MONTHLY_*_LIMIT`, `BETA_INVITE_GATE_ENABLED`)
- [ ] Real Meta WhatsApp Business Account, phone number, and approved templates provisioned
- [ ] Production PostgreSQL backup schedule & off-host storage configured
- [ ] `GET /api/health?requireWorker=true` verified returning `200`
