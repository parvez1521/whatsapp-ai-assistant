# Automation security

- Tenant selection comes from the authenticated tenant context for authoring and persisted WhatsApp channel resolution for worker processing.
- Workflow authoring endpoints require the `manageAutomations` permission, currently Owner/Admin only. IDs from requests are always combined with tenant scope in service queries.
- PostgreSQL FORCE RLS policies protect workflow, version, execution, and execution-step tables. The worker role sees active definitions only in its resolved business and writes execution history in that same tenant. The runtime role is limited by request transaction context and permission checks.
- Published versions are immutable to application roles. Editing a draft does not mutate a version already used by an active execution.
- Zod strict schemas reject unknown node types/configuration; graph bounds, edge topology, reachability, branch rules, cycles, and supported interpolation tokens are validated before publishing and again before worker execution.
- The engine does not evaluate arbitrary code, SQL, URLs, or expressions from workflow data.
- Outbound delivery is delegated to the outbox, which handles idempotency, provider ambiguity, current conversation status, and human takeover.
- Execution history avoids storing the inbound customer message body in step summaries. Error details are reduced to bounded machine-readable codes.

The database transaction GUC trust boundary and tenant context model are described in [PostgreSQL RLS](POSTGRES_RLS.md) and [Tenant context architecture](TENANT_CONTEXT_ARCHITECTURE.md). Operators should treat execution records and customer conversation data as tenant-private.
