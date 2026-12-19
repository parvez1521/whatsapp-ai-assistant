#!/usr/bin/env bash
set -euo pipefail

# Roll back app + worker containers to a previous image tag (never mutates DB destructively).
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f .env.production ]]; then
  echo "ERROR: .env.production not found." >&2
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
else
  COMPOSE=(docker-compose)
fi

TARGET_TAG="${1:-}"
if [[ -z "$TARGET_TAG" && -f .deploy-state/previous-tag ]]; then
  TARGET_TAG="$(cat .deploy-state/previous-tag)"
fi

if [[ -z "$TARGET_TAG" ]]; then
  echo "ERROR: Provide target tag as argument or ensure .deploy-state/previous-tag exists." >&2
  exit 1
fi

echo "Rolling back app and worker to APP_IMAGE_TAG=${TARGET_TAG}"
APP_IMAGE_TAG="$TARGET_TAG" "${COMPOSE[@]}" -f docker-compose.prod.yml --env-file .env.production up -d --no-build app worker caddy
printf '%s\n' "$TARGET_TAG" > .deploy-state/current-tag

"${COMPOSE[@]}" -f docker-compose.prod.yml --env-file .env.production exec -T app \
  node -e "fetch('http://127.0.0.1:3000/api/health').then(async r => { const b = await r.text(); console.log(r.status, b); process.exit(r.ok ? 0 : 1); })"

echo "Container rollback complete. If a database schema rollback is required, restore a pre-deploy dump with pg_restore (see docs/PRODUCTION_RUNBOOK.md)."
