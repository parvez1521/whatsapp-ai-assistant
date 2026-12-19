#!/usr/bin/env bash
set -euo pipefail

: "${SUPABASE_ADMIN_DATABASE_URL:?Set SUPABASE_ADMIN_DATABASE_URL (postgres admin connection string)}"
: "${DB_MIGRATOR_PASSWORD:?Set DB_MIGRATOR_PASSWORD}"
: "${DB_RUNTIME_PASSWORD:?Set DB_RUNTIME_PASSWORD}"
: "${DB_WORKER_PASSWORD:?Set DB_WORKER_PASSWORD}"
: "${DB_INGRESS_PASSWORD:?Set DB_INGRESS_PASSWORD}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

psql "$SUPABASE_ADMIN_DATABASE_URL" \
  --set=ON_ERROR_STOP=1 \
  --set=migrator_password="$DB_MIGRATOR_PASSWORD" \
  --set=runtime_password="$DB_RUNTIME_PASSWORD" \
  --set=worker_password="$DB_WORKER_PASSWORD" \
  --set=ingress_password="$DB_INGRESS_PASSWORD" \
  --file="${ROOT_DIR}/docker/postgres/supabase-roles.sql"

echo "Supabase application roles bootstrapped successfully (idempotent)."
