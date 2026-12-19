# RLS Table and Policy Matrix

The Phase 6 schema contains 24 Prisma models. Twenty-two are protected with `ENABLE` and `FORCE ROW LEVEL SECURITY`; `RateLimitCounter` and `WorkerHeartbeat` are platform/control-plane tables without customer business rows. `Contact` and `Profile` do not exist in the schema. Every relationship check listed below is enforced by the named tenant policy and relevant foreign key.

| Table | Class; primary key | Tenant relationship / relevant foreign keys | Context and roles | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `User` | User-owned; `id` | Memberships; assigned conversations; audit actor | User ID; runtime, auth lookup owner | Self; organization managers see member profiles | Signup bootstrap only | None | None |
| `Organization` | Tenant control; `id` | Organization membership, business, usage, outbox | User + organization; runtime | Current live member; signup RETURNING | Signup bootstrap | OWNER | None |
| `OrganizationMember` | Tenant control; `id` | `organizationId`, `userId` | User + organization + validated role; runtime | Self; OWNER/ADMIN in current organization | Signup OWNER; OWNER/ADMIN, no OWNER assignment | OWNER/ADMIN, never self or OWNER; ADMIN only AGENT | OWNER/ADMIN, never self or OWNER; ADMIN only AGENT |
| `Business` | Tenant root; `id` | `organizationId` unique FK to Organization | Organization + business; runtime, worker | Current org/business; signup/business discovery | Signup only | OWNER/ADMIN | None |
| `BotSetting` | Tenant-owned; `id` | `businessId` unique | Business + role; runtime, worker | Current business | Signup or OWNER/ADMIN | OWNER/ADMIN | None |
| `FAQ` | Tenant-owned; `id` | `businessId` | Business + role; runtime, worker | Current business | OWNER/ADMIN | OWNER/ADMIN | OWNER/ADMIN |
| `WhatsAppChannel` | Tenant-owned; `id` | `businessId`; conversations/messages/outbox | Business; runtime, worker; resolver owners have narrow function-only exposure | Current business; worker channel context | OWNER/ADMIN | OWNER/ADMIN | OWNER/ADMIN |
| `KnowledgeDocument` | Tenant-owned; `id` | `businessId`; unique `(businessId,id)` parent key | Business + role; runtime, worker | Current business | OWNER/ADMIN | OWNER/ADMIN | OWNER/ADMIN |
| `KnowledgeChunk` | Tenant-owned; `id` | `businessId`, composite `(businessId,documentId)` FK | Business + role; runtime, worker | Current business | OWNER/ADMIN and same-business document | None (immutable chunk) | OWNER/ADMIN |
| `Conversation` | Tenant-owned; `id` | `businessId`; optional channel and assigned user | Business + user/role; runtime, worker | OWNER/ADMIN; AGENT only assigned; worker current business | Worker, persisted channel must belong to business | OWNER/ADMIN; AGENT assigned; worker; channel must match | None |
| `Message` | Tenant-owned; `id` | `businessId`, `conversationId`, optional channel | Business + conversation; runtime, worker | Business and conversation match | Runtime/worker; conversation and channel match | Worker delivery state; explicit operations update | None |
| `Lead` | Tenant-owned; `id` | `businessId`; optional conversation | Business + role; runtime, worker | OWNER/ADMIN; worker current business | OWNER/ADMIN or worker; conversation must match | OWNER/ADMIN or worker; conversation must match | None |
| `BookingRequest` | Tenant-owned; `id` | `businessId`; optional conversation | Business + role; runtime, worker | OWNER/ADMIN; worker current business | OWNER/ADMIN or worker; conversation must match | OWNER/ADMIN or worker; conversation must match | None |
| `AuditLog` | Tenant-owned audit; `id` | Optional business and actor user | Business + user/role; runtime, worker | OWNER/ADMIN | Runtime same-user actor, worker, or marked operations | None | None |
| `AIUsageRecord` | Tenant-owned; `id` | `organizationId`, `businessId` | Organization + business; runtime, worker | OWNER/ADMIN; worker own current tenant | Runtime/worker with both IDs matching context | None | None |
| `AutomationWorkflow` | Tenant-owned definition; `id` | Organization and business FKs; business must belong to organization | Org + business + role; runtime, worker | OWNER/ADMIN current business; worker sees active current business only | OWNER/ADMIN current business and matching organization | OWNER/ADMIN current business and matching organization | OWNER/ADMIN current business |
| `AutomationWorkflowVersion` | Immutable published version; `id` | `workflowId`; unique `(workflowId,version)` | Parent workflow business; runtime, worker | OWNER/ADMIN own business; worker only active version | OWNER/ADMIN for own workflow; publish service only | None to app roles | None to app roles |
| `AutomationExecution` | Tenant execution history; `id` | Organization, business, workflow/business, and workflow/version FKs | Org + business; runtime, worker | OWNER/ADMIN own business; worker own derived business | Worker only for active workflow in current business | Worker current business | None |
| `AutomationExecutionStep` | Execution detail; `id` | `executionId` FK | Parent execution business; runtime, worker | OWNER/ADMIN via execution; worker via execution | Worker via current-business execution | Worker via current-business execution | None |
| `AIUsageCounter` | Shared quota control; `(dateKey,scopeKey)` | Global row or `org:<current organization>` key | Organization context; runtime, worker | Global and current-org counter | Same | Same | None |
| `OutboundMessageJob` | Queue/control plane; `id` | Org, business, channel, conversation, message FKs | Runtime current tenant; worker queue identity | Runtime current tenant; worker queue discovery across tenants (envelope only) | Runtime/worker current tenant; all linked rows must agree | Runtime current tenant; worker queue state | None |
| `WebhookEvent` | Queue/control plane; `id` | Optional channel/org IDs; encrypted payload | Worker queue identity; ingress function owner; operations | Worker queue, ingress function, marked operations | Ingress function only; worker has no direct insert | Worker queue, ingress function, marked operations | None |
| `RateLimitCounter` | Platform infrastructure; `key` | HMAC-derived abuse-control key | Runtime, worker cleanup | Runtime infrastructure | Runtime infrastructure | Runtime infrastructure | Runtime/worker expired-row cleanup |
| `WorkerHeartbeat` | Platform infrastructure; `workerId` | Worker process identifier | Worker | No RLS; worker health probe | Worker | Worker | None |

## Notes on role access

- The runtime role has table grants but is not a table owner, superuser, or `BYPASSRLS` role. RLS is the row boundary.
- The worker role has no `User` or `OrganizationMember` grants. It has broad `SELECT`/`UPDATE` on queue envelopes for atomic discovery and queue transitions; tenant business rows still require derived context. Outbound inserts are tenant-scoped.
- The ingress role has no direct table grants. It can execute only `ingest_meta_webhook`; its NOLOGIN function owner can access the minimum channel mapping and event columns/tables required.
- The migration role owns app tables and has an explicit migration policy. It is never used for tenant-isolation assertions.
- Superusers and `BYPASSRLS` roles bypass policies even with FORCE RLS and are excluded from security tests.
