#!/usr/bin/env bash
set -euo pipefail

# One-command initial deploy / tagged release for docker-compose.prod.yml.
# Takes a pre-deploy pg_dump backup, runs Prisma migrations + role grants,
# builds tagged app/worker images, and starts app + worker + caddy.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f .env.production ]]; then
  echo "ERROR: .env.production not found. Copy .env.production.example first." >&2
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
else
  COMPOSE=(docker-compose)
fi

set -a
# shellcheck disable=SC1091
source .env.production
set +a

: "${DIRECT_DATABASE_URL:?Set DIRECT_DATABASE_URL in .env.production}"

TAG="${1:-$(date -u +%Y%m%dT%H%M%SZ)}"
mkdir -p backups .deploy-state

if [[ -f .deploy-state/current-tag ]]; then
  cp .deploy-state/current-tag .deploy-state/previous-tag
fi

BACKUP_FILE="backups/predeploy_${TAG}.dump"
echo "[1/5] Taking pre-deploy backup -> ${BACKUP_FILE}"
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --dbname="$DIRECT_DATABASE_URL" \
  --file="$BACKUP_FILE"
echo "NOTE: Copy ${BACKUP_FILE} off-host (e.g. scp or rclone) per FREE_DEPLOYMENT_RUNBOOK.md."

echo "[2/5] Building tagged images (APP_IMAGE_TAG=${TAG})"
APP_IMAGE_TAG="$TAG" "${COMPOSE[@]}" -f docker-compose.prod.yml --env-file .env.production build app worker

echo "[3/5] Running database migrations and role grants"
APP_IMAGE_TAG="$TAG" "${COMPOSE[@]}" -f docker-compose.prod.yml --env-file .env.production --profile migrate run --rm migrate

echo "[4/5] Starting app, worker, and caddy"
APP_IMAGE_TAG="$TAG" "${COMPOSE[@]}" -f docker-compose.prod.yml --env-file .env.production up -d app worker caddy

echo "[5/5] Recording deployed tag (${TAG}) and verifying health"
printf '%s\n' "$TAG" > .deploy-state/current-tag
"${COMPOSE[@]}" -f docker-compose.prod.yml --env-file .env.production exec -T app \
  node -e "fetch('http://127.0.0.1:3000/api/health?requireWorker=true').then(async r => { const b = await r.text(); console.log(r.status, b); process.exit(r.ok ? 0 : 1); })"
