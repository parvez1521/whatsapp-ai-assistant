# Automation architecture

## Request and execution paths

Automation authoring is available at `/automations` to organization Owners and Admins. The server page resolves a tenant session and the API uses `withApiTenantContext("manageAutomations", ...)`; browser payloads never choose an organization or business ID. The editor stores a draft JSON graph on `AutomationWorkflow`. Publishing validates and copies the graph into an immutable `AutomationWorkflowVersion`.

Inbound execution starts after `processInboundWhatsAppMessage` has persisted the inbound message and applied human takeover checks. `processInboundAutomation` resolves the tenant from the persisted WhatsApp channel, loads active workflows in deterministic priority order, and runs the first matching incoming-message trigger. If none matches, the existing receptionist flow runs.

The engine persists one `AutomationExecution` per workflow version and provider message, then records per-node progress in `AutomationExecutionStep`. AI replies use the existing receptionist/knowledge/usage services. Text sends create a message and outbound outbox job atomically; the existing outbox worker remains the only WhatsApp delivery path.

## Tenant boundaries

All four automation tables have FORCE RLS. Runtime authoring is scoped to the validated organization/business context and restricted to Owner/Admin routes. The worker can read active workflow definitions only in its resolved tenant and write execution history only in that tenant. Published version rows are append-only for application roles. See [Automation security](AUTOMATION_SECURITY.md), [RLS matrix](RLS_TABLE_POLICY_MATRIX.md), and [RLS architecture](POSTGRES_RLS.md).

## Limits

The supported product slice includes inbound WhatsApp text trigger, keyword and conversation-state conditions, AI/text replies, idempotent lead and booking request capture/update, handover, pause AI, and end. Only one matching workflow executes for an inbound message. The worker processes graphs synchronously inside the webhook event lease and enforces 40 nodes per run. Contact tags, internal notes, assignment actions, template sends, more event triggers, and calendar availability remain open.
