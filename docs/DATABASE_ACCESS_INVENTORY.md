# Database access inventory — Phase 5.2

Audit date: 2026-12-15. This inventories the Prisma schema and runtime database call sites found by searching `app/`, `lib/`, and `workers/` for Prisma client operations and raw SQL. Tests are excluded from the runtime access-path summary. No RLS policies were added because the listed platform, bootstrap, webhook, operations, and worker paths do not yet have a complete tenant-context design.

## Table classification

| Model | Classification | Current access notes / policy dependency |
| --- | --- | --- |
| `User` | User-owned / identity control plane | Login, signup, assignee relations, invitation lookup. Membership bootstrap must work before a tenant context exists. |
| `Organization` | Tenant root / organization control plane | Created during signup and selected after auth; organization list and switching require a user-scoped path. |
| `OrganizationMember` | Tenant relationship / auth control plane | Read on every membership validation, role management and organization switch. A naive policy that queries this table from its own policy risks recursion. |
| `Business` | Tenant-owned | One per organization; business settings and all business-owned tables depend on this relationship. |
| `BotSetting` | Tenant-owned via `Business` | Read by AI, dashboard and business settings; writes by settings service. |
| `FAQ` | Tenant-owned via `Business` | Business settings and AI context; create/update/delete paths. |
| `WhatsAppChannel` | Tenant-owned via `Business`, with ingress lookup exception | Settings and sending use tenant/business scope. Webhook ingress looks up `phoneNumberId` globally before it knows a tenant. Contains encrypted provider credentials that must not be exposed by ingress lookup. |
| `KnowledgeDocument` | Tenant-owned via `Business` | CRUD and AI knowledge services. |
| `KnowledgeChunk` | Tenant-owned via `Business` and parent document | Retrieval uses raw SQL; policy must validate the document/business composite relationship. |
| `Conversation` | Tenant-owned via `Business` | Inbox, assignment, dashboard, AI, manual replies and worker processing. |
| `Message` | Tenant-owned via `Business` and parent conversation | Inbox and worker paths; parent conversation and optional channel must agree with the tenant. |
| `Lead` | Tenant-owned via `Business`, optional conversation | CRM and receptionist AI writes. Parent conversation must agree when set. |
| `BookingRequest` | Tenant-owned via `Business`, optional conversation | CRM and receptionist AI writes. Parent conversation must agree when set. |
| `AuditLog` | Tenant-owned when `businessId` is set; platform/user-linked when null | Tenant business activity and signup/system events share this table; null-business operations need an explicit policy. |
| `AIUsageRecord` | Tenant-owned, also read by platform operations | Tenant analytics uses organization/business IDs. Operations route aggregates all rows. |
| `OutboundMessageJob` | Tenant-owned data plus internal queue control | Organization/business/channel/conversation/message foreign keys; global worker claims, lease recovery, updates and send sequence currently run through the worker URL. |
| `WebhookEvent` | Platform-wide ingress ledger / internal queue | Optional organization/channel scalar IDs, no foreign keys; valid unknown and multi-channel events. Ingress persists and worker claims/updates through broad runtime/worker grants. |
| `AIUsageCounter` | Platform-wide quota control with global/org/user scopes | Composite `scopeKey` is polymorphic; both global and tenant counters share the table and transaction path. |
| `RateLimitCounter` | Platform-wide infrastructure data with mixed IP/org keys | Shared rate-limit reads/upserts and worker expiry cleanup. The key is an HMAC digest, not a relational organization FK. |
| `WorkerHeartbeat` | Platform-wide worker health control | Worker upsert/update and health/operations reads. |

`Contact` and automation models are not present. The schema contains 20 models.

## Runtime access paths

| Path | Entry points / modules | Data scope and context required |
| --- | --- | --- |
| Authentication and signup | `lib/auth/config.ts`, `lib/auth/session.ts`, `lib/tenant/api.ts`, `app/api/auth/signup/route.ts` | Global `User`, membership, organization and business bootstrap. Signup creates the initial tenant in a transaction. Must validate the live membership without trusting a browser-selected tenant. |
| Organization listing, switching and team management | `app/api/organizations/**`, `app/(app)/settings/organization/page.tsx`, `lib/services/organization-service.ts`, `components/layout/organization-switcher.tsx`, `components/settings/team-manager.tsx` | User-scoped membership discovery, then organization context for tenant reads/writes; role changes/removals change the access basis and need transaction-consistent authorization. |
| Tenant server components | `app/(app)/dashboard/page.tsx`, `app/(app)/conversations/**`, `app/(app)/settings/knowledge/page.tsx`, `app/(app)/settings/organization/page.tsx` | Membership lookup and tenant dashboards/inbox/knowledge settings. Direct Prisma reads occur in server components in addition to service calls. |
| Tenant API routes | `app/api/businesses/current`, `bot-settings/current`, `bookings/**`, `conversations/**`, `faqs/**`, `knowledge/**`, `leads/**`, `organizations/current`, `settings/whatsapp/**`, `ai/playground` | Require authenticated user, current live membership, server-resolved organization/business, then scoped tenant queries. Several handlers directly use the global Prisma singleton. |
| Business, CRM and analytics services | `lib/services/business-service.ts`, `crm-service.ts`, `dashboard-service.ts`, `audit-service.ts`, `organization-service.ts` | Business settings, FAQs, leads, bookings, dashboard aggregates, audit events and membership operations. Service parameters currently carry IDs but do not carry a transaction client/context. |
| AI and knowledge | `lib/ai/services/knowledge-service.ts`, `retrieval-service.ts`, `usage-service.ts`, `lib/services/receptionist-service.ts`, `app/api/ai/playground/route.ts` | Tenant business context, raw SQL vector/text retrieval, global/org quota counters, tenant usage records, inbound message persistence and AI response writes. External provider calls must remain outside short DB transactions. |
| WhatsApp settings and send | `lib/whatsapp/channel-service.ts`, `app/api/settings/whatsapp/**` | Tenant-scoped channel CRUD and credential decryption. Provider send must happen outside a database transaction; subsequent message/job persistence must use tenant context. |
| Webhook ingress | `app/api/webhook/whatsapp/route.ts`, `lib/whatsapp/webhook.ts`, `lib/queue/webhook-queue.ts` | Signature verification and payload normalization precede event persistence. `persistWebhookEvent` currently uses runtime credentials to look up phone IDs in `WhatsAppChannel` and create/update global `WebhookEvent` rows. This is a separate ingress access boundary. |
| Worker and queues | `workers/webhook-worker.ts`, `workers/healthcheck.ts`, `lib/queue/worker-service.ts`, `lib/queue/webhook-queue.ts`, `lib/services/receptionist-service.ts`, `lib/whatsapp/channel-service.ts` | Global `SKIP LOCKED` webhook/outbox claims, lease recovery/dead-letter updates, heartbeat, per-tenant message/AI work, and provider sends. Current claims are atomic, but worker processing does not establish RLS tenant context and claims can span organizations. |
| Operations dashboard and retries | `app/api/internal/operations/**` | Platform aggregates mix webhook, outbox, message, AI usage and heartbeat data; retry APIs mutate global queue records. Must use an explicitly privileged, narrow platform operations boundary, not an ordinary tenant policy. |
| Shared rate limiting | `lib/rate-limit/postgres.ts`, `lib/queue/worker-service.ts` | Mixed global, IP and organization-keyed counter transactions and global expired-row cleanup. Needs an infrastructure access design separate from tenant row policy. |

There are no database-backed Next.js server actions (`"use server"`) found in the source scan. React client components call the listed API routes; their inputs are not valid tenant context by themselves.

## RLS implementation gate

Current authorization is application-side membership checks plus organization/business filters. `lib/db.ts` exports one Prisma client per process; direct queries are not required to use a validated interactive transaction. The tenant context is therefore not established for every access path, and bootstrap, webhook, operations, quotas, rate limits, and worker claims require separate control-plane access. No policy migration was applied. The next implementation must first introduce/route a transaction client through the tenant-owned service and route paths, then rehearse complete policies on a restored database under the exact runtime and worker roles.

