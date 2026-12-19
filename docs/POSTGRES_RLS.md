# PostgreSQL Row-Level Security

## Scope

Migrations enable and force RLS on all 18 tenant/identity tables listed in [the policy matrix](RLS_TABLE_POLICY_MATRIX.md). Platform counter and heartbeat tables are explicitly classified separately. Policies are installed before RLS is enabled. Missing or empty context evaluates to NULL and fails closed for tenant rows.

## Context flow

Web requests begin with the authenticated session user ID. The transaction coordinator sets only that ID, verifies the user and live membership, then sets the selected organization and role. It loads the organization's business before setting business context and running tenant operations on the same Prisma transaction client. User-only discovery follows the same verified-user process. Signup uses an isolated request context for bootstrap. Worker context is built from a persisted channel or an exact job lease and relationships; caller-supplied tenant fields are ignored.

Context uses parameterized `set_config(name, value, true)` calls. The third argument makes each value transaction-local, and wrappers write empty values for absent context so pooled connections cannot retain a prior tenant. The code performs no provider/AI network calls inside these database transactions.

## Roles and policy design

- `whatsapp_ai_runtime` and `whatsapp_ai_worker` are non-superuser, non-owner, `NOBYPASSRLS`; each table has FORCE RLS.
- `whatsapp_ai_migrator` is separate and has migration policies needed for schema operations. It is not used for isolation verification.
- Three NOLOGIN function-owner roles are narrowly granted table/function privileges. The migrator is NOINHERIT and uses explicit `SET ROLE` only in the function ACL migration.
- Webhook ingress has no table grants and only executes the event-ingest function.
- Queue tables have dedicated policies for worker discovery/state transitions. Queue envelope access does not allow worker access to tenant business tables without a separately derived business context.

Policy correlation columns are fully qualified when an inner relation uses the same column names. Cross-tenant writes are checked with `WITH CHECK`; deletes are absent where the product does not require them. Organization membership policies disallow self-role changes and OWNER removal/demotion; application service logic retains the last-owner guard.

## Security limit

PostgreSQL custom GUCs are not an unforgeable identity. A process holding the shared runtime database credential can set a forged `app.current_*` value directly. RLS provides robust protection against accidental unscoped queries and many application bugs, but a compromised runtime process with the credential can impersonate another tenant. Production threat models requiring isolation from a compromised application credential need per-request database identities or a trusted DB proxy/context setter that cannot be bypassed by direct SQL. Foreign-key and unique checks also bypass RLS for integrity and may expose limited existence information.

## Verification

Run `npm run db:rls-architecture` with `RUNTIME_TEST_DATABASE_URL` set to a restricted runtime connection. It checks schema-model coverage, catalog RLS/FORCE state, owners, role flags, and SECURITY DEFINER search paths and PUBLIC ACLs. Run `npm test` with runtime, worker, ingress, and migration test URLs to enable the actual-role integration suites. See [RLS integration tests](RLS_INTEGRATION_TESTS.md) and [database role verification](DATABASE_ROLE_VERIFICATION.md).
