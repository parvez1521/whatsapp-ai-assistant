# Database Role Verification

Role tests connect independently using the actual credentials, not `SET ROLE` from a superuser. The runtime, worker, ingress, and migration principals were confirmed non-superuser and `NOBYPASSRLS`; runtime/worker/ingress own zero public tables. Runtime and worker cannot create public schema objects. Worker cannot SELECT User or OrganizationMember, DELETE Message, or access ungranted tables. Ingress cannot SELECT channels or write events directly and can execute the approved function.

App tables are owned by `whatsapp_ai_migrator`, not the runtime or worker. FORCE RLS still applies to the table owner; migration-role policy exceptions support Prisma migration operations. Function owner roles are NOLOGIN and NOINHERIT. Their functions use `search_path=pg_catalog, public`; direct PUBLIC execution is revoked after ownership changes, with explicit grants only to runtime, worker, or ingress as needed.

Run `npm run db:rls-architecture` against the restricted runtime URL for the table-by-table catalog report. The script fails on unclassified Prisma models, missing tenant-table RLS/FORCE/policies, application-role ownership or bypass, and unsafe SECURITY DEFINER ACLs/search paths. Role state tests are included in the full suite when test URLs are configured.

Superuser and `BYPASSRLS` connections are for backup, restore, database provisioning, and catalog administration only. They are never used to prove tenant row isolation.
