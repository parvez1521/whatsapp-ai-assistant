-- Idempotent role bootstrap for managed PostgreSQL (e.g. Supabase).
-- Run as the project's non-superuser admin role (e.g. `postgres` on Supabase) via psql:
--   psql "$SUPABASE_ADMIN_DATABASE_URL" --set=ON_ERROR_STOP=1 \
--     --set=migrator_password="..." --set=runtime_password="..." \
--     --set=worker_password="..." --set=ingress_password="..." \
--     --file=docker/postgres/supabase-roles.sql

SELECT format(
  'CREATE ROLE whatsapp_ai_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L',
  :'migrator_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_migrator')
\gexec

SELECT format(
  'CREATE ROLE whatsapp_ai_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L',
  :'runtime_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_runtime')
\gexec

SELECT format(
  'CREATE ROLE whatsapp_ai_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L',
  :'worker_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_worker')
\gexec

SELECT format(
  'CREATE ROLE whatsapp_ai_ingress LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L',
  :'ingress_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_ingress')
\gexec

SELECT 'CREATE ROLE whatsapp_ai_auth_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_auth_owner')
\gexec
SELECT 'CREATE ROLE whatsapp_ai_worker_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_worker_owner')
\gexec
SELECT 'CREATE ROLE whatsapp_ai_ingress_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'whatsapp_ai_ingress_owner')
\gexec

GRANT whatsapp_ai_auth_owner, whatsapp_ai_worker_owner, whatsapp_ai_ingress_owner TO whatsapp_ai_migrator;

SELECT format('GRANT CONNECT, TEMPORARY, CREATE ON DATABASE %I TO whatsapp_ai_migrator', current_database())
\gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO whatsapp_ai_runtime, whatsapp_ai_worker, whatsapp_ai_ingress', current_database())
\gexec

GRANT USAGE, CREATE ON SCHEMA public TO whatsapp_ai_migrator;
GRANT USAGE ON SCHEMA public TO whatsapp_ai_runtime, whatsapp_ai_worker, whatsapp_ai_ingress;
GRANT USAGE, CREATE ON SCHEMA public TO whatsapp_ai_auth_owner, whatsapp_ai_worker_owner, whatsapp_ai_ingress_owner;
