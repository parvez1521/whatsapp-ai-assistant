#!/bin/bash
set -euo pipefail

: "${DB_MIGRATOR_PASSWORD:?DB_MIGRATOR_PASSWORD is required}"
: "${DB_RUNTIME_PASSWORD:?DB_RUNTIME_PASSWORD is required}"
: "${DB_WORKER_PASSWORD:?DB_WORKER_PASSWORD is required}"
: "${DB_INGRESS_PASSWORD:?DB_INGRESS_PASSWORD is required}"

psql --set=ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=migrator_password="$DB_MIGRATOR_PASSWORD" \
  --set=runtime_password="$DB_RUNTIME_PASSWORD" \
  --set=worker_password="$DB_WORKER_PASSWORD" \
  --set=ingress_password="$DB_INGRESS_PASSWORD" \
  --file=/docker/postgres/roles.sql
