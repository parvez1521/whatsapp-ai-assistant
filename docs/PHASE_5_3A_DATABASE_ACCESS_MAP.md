# Phase 5.3A Database Access Map

Updated: 2026-12-16 after Phase 5.3A.1. RLS remains disabled: PostgreSQL reports no RLS-enabled public tables and no public policies. Tenant isolation is enforced by verified application context, transaction scoping, and repository filters. This is not database row isolation.

## Tenant access paths converted

Tenant services accept `DatabaseTransaction` and verified context: business settings, dashboard/CRM, conversations, organization controls, receptionist processing, knowledge documents, retrieval, AI usage, and WhatsApp channel settings. Tenant routes and server pages establish context with `withApiTenantContext` or `withTenantContext`. Agent conversation reads and mutations are assignment-scoped. Replies atomically create a message and queue job after validating the persisted channel; provider calls happen outside the request transaction. Knowledge SQL filters chunks and FAQ rows by `context.businessId` and requires enabled/ready documents or active FAQs.

| Module | Access | Required context | Status |
| --- | --- | --- | --- |
| Conversation APIs/pages and `conversation-service.ts` | Conversation, Message, WhatsAppChannel, OrganizationMember, OutboundMessageJob, AuditLog | Live membership, business, role; AGENT assignment | Transaction-scoped |
| Knowledge APIs/pages and `knowledge-service.ts` | KnowledgeDocument, KnowledgeChunk, Business, AuditLog | Live membership, `manageKnowledge`, business | Transaction-scoped |
| AI retrieval and playground | FAQ, KnowledgeChunk, KnowledgeDocument, BotSetting, AIUsageCounter, AIUsageRecord | Verified tenant business; playground has no customer conversation | Short DB transactions; provider outside transaction |
| Organization routes/pages and `organization-service.ts` | Organization, OrganizationMember, Business, AuditLog | User context for discovery; live OWNER/ADMIN for mutations | Transaction-scoped; self-elevation and last-owner removal guarded |
| WhatsApp settings | WhatsAppChannel and Business | Verified tenant business and permission | Transaction-scoped; Meta verification outside transaction |
| Worker tenant processing | Business, BotSetting, FAQ, channel, conversation, messages, leads/bookings, usage, outbox | Persisted channel mapping or exact persisted job lease; org/business resolved from DB | Tenant transactions; queue control plane remains global |
| Webhook ingress | WhatsAppChannel mapping and WebhookEvent insert/dedup | Verified raw-body signature and validated metadata; no browser identity | Narrow `whatsapp_ai_ingress` function only |

## Remaining global Prisma paths

These are all direct singleton access paths under `app/`, `lib/`, and `workers/`. The architecture guard enforces exact paths and reasons. `runtime` remains broadly privileged for legacy/platform duties; these exceptions do not prove isolation.

| File | Operation / tables | Role | Context and authorization | Status |
| --- | --- | --- | --- | --- |
| `app/api/auth/signup/route.ts` | Create User, Organization, membership, Business, settings, audit | runtime/bootstrap | No tenant exists; validated signup | Explicit bootstrap transaction |
| `app/api/internal/operations/route.ts` | Global health, queue and usage aggregation | runtime | Operations allowlist | Platform control plane |
| `app/api/internal/operations/retry/route.ts` | Queue retry state | runtime | Operations allowlist and validated job state | Platform control plane |
| `lib/auth/config.ts` | User credential lookup and identity bootstrap | runtime | Email lookup precedes verified identity; post-verification checks use user context | Explicit auth exception |
| `lib/database/tenant-context.ts` | Membership/business resolution and transaction-local GUC setup | runtime | Verified session user and live membership | Coordinator; passes transaction to tenant services |
| `lib/database/worker-tenant-context.ts` | Persisted channel/business or job relationships and lease | worker | Trusted phone ID or exact job ID + lockedAt | Coordinator; derives context before tenant reads |
| `lib/queue/worker-service.ts` | Claim, lease, retry, completion, heartbeat and cleanup for WebhookEvent/OutboundMessageJob/WorkerHeartbeat | worker | Queue state machine and persisted lease | Global worker control plane; tenant work uses worker context |
| `lib/rate-limit/postgres.ts` | RateLimitCounter increment/expiry cleanup | runtime | HMAC-derived global/IP/org keys | Shared infrastructure |
| `lib/services/audit-service.ts` | Platform/bootstrap AuditLog fallback | runtime | No tenant context only for bootstrap/platform callers | Tenant audit accepts transaction |
| `workers/healthcheck.ts` | WorkerHeartbeat health probe | worker | Worker identity | Infrastructure health |
| `workers/webhook-worker.ts` | Poll/composition and process heartbeat | worker | Queue poller | Infrastructure composition |

`lib/webhook-ingress-db.ts` has no table privileges and does not use the global singleton. It can execute only `public.ingest_meta_webhook`. The SECURITY DEFINER function has fixed `search_path = pg_catalog, public`, revoked PUBLIC execution, returns only event ID and duplicate status, and does not expose credentials. It resolves a tenant only for one unambiguous phone-number ID.

## Data classification

| Model | Classification and scope |
| --- | --- |
| User, Organization, OrganizationMember | Identity and membership control plane; resolve live membership before tenant access. |
| Business, BotSetting, FAQ, WhatsAppChannel, KnowledgeDocument | Business-owned; use verified business context. |
| KnowledgeChunk | Tenant-owned through its document; retrieval also checks parent business. |
| Conversation, Message, Lead, BookingRequest | Tenant-owned; related business/channel/conversation IDs must agree. AGENT conversations require assignment. |
| AuditLog | Tenant writes use the same tenant transaction; null-business bootstrap/platform audit is an exception. |
| AIUsageRecord | Tenant-attributed usage; quota counters are shared control-plane state. |
| WebhookEvent, OutboundMessageJob, WorkerHeartbeat | Queue/worker control-plane data; claims are leased atomically and tenant context comes from persisted rows. |
| AIUsageCounter, RateLimitCounter | Shared quota/abuse-prevention infrastructure with explicit global/org/user keys. |

## RLS and role limits

No RLS is enabled and no policies are installed. The worker has no User or OrganizationMember privileges and no DELETE privileges; its table grants are listed in `docker/postgres/grant-app-roles.sql`. Tenant reads still rely on application filters because RLS is off. Runtime retains broad existing DML grants. This phase does not claim database-level tenant isolation.
