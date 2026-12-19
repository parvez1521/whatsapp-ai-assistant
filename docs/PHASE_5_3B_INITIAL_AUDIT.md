# Phase 5.3B Initial Audit

Date: 2026-12-16. Reviewed the 5.3A access map, tenant-context architecture, authentication bootstrap, webhook control-plane design, worker context, architecture guardrails, and 5.3A testing report against the current Prisma schema and route/service code.

## Results

- Converted tenant access paths use the transaction client supplied by `withTenantContext`, `withVerifiedUserContext`, or worker context derived from persisted channel/job state. Repositories accept `DatabaseTransaction` and verified context.
- Signup and pre-authentication email lookup remain bounded bootstrap exceptions. Narrow SECURITY DEFINER functions handle authentication lookup and member invitation lookup.
- User-only membership lookup and organization switching recheck the live membership. Business lookup occurs after organization scope is set.
- Conversations and messages use tenant/business filters and agent assignment checks. Lead, booking, FAQ, knowledge, AI usage, business settings, organization membership, and channel routes use verified context.
- Worker queue claims and state transitions remain cross-tenant control-plane operations; business reads use the separate worker role and derived tenant context.
- Webhook ingress verifies the raw-body Meta signature before calling its function-only database connection. It does not have direct table grants.
- Internal operations routes use verified user context with an explicit operations request marker. Rate-limit counters and heartbeats are platform infrastructure.
- `Contact` and `Profile` are not Prisma models or PostgreSQL tables. No table of either name is omitted from RLS coverage.
- Schema classification covers all 20 Prisma models: 18 tenant or identity rows with RLS, plus 2 platform/control tables. `_prisma_migrations` is Prisma internal metadata.

## Audit findings corrected during implementation

1. Correlated membership predicates used an unqualified `id`, which PostgreSQL resolved against the inner membership row. A forward migration now qualifies the outer `User.id` and `Organization.id`.
2. Several relationship predicates had potentially ambiguous outer `businessId` references. Migration `20261216080000_qualify_related_tenant_rows` explicitly qualifies the protected row in conversation, message, knowledge, lead, booking, and outbox checks.
3. Reassigning SECURITY DEFINER function ownership reinstated the new owner's default PUBLIC EXECUTE ACL. Migrations `20261216070000_revoke_public_definer_execute` and the catalog guard enforce post-ownership revocation and explicit caller grants.
4. Older direct database tests seeded records through the runtime role without context. Fixtures now use the dedicated migration connection only for synthetic setup/cleanup; security assertions still run as runtime, worker, or ingress roles.

## Remaining security boundary

PostgreSQL custom GUCs are transaction-local, but the shared runtime database credential can call `set_config` directly. RLS protects against omitted tenant predicates and ordinary application query bugs; it does not contain a fully compromised application process that holds the runtime credential. A deployment needing protection from that threat requires per-request database identity or a trusted context-setting proxy/function that prevents arbitrary GUC forgery.
