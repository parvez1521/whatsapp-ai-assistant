# Phase 5 initial audit

Audit date: 2026-12-14

## Database and tenant security

- Prisma 6.19.3 uses one process-wide `PrismaClient` in `lib/db.ts`. API handlers revalidate live OrganizationMember membership and derive `businessId` from the selected organization. Most business-owned queries include a business/organization filter; cross-tenant protection is currently application-level.
- PostgreSQL RLS is not enabled. No transaction-local tenant setting is established by the request handlers. Direct Prisma calls occur across route handlers, server components, services, webhook processing, and tests.
- The local connection role is `whatsapp_ai_local`, with `rolsuper=false`, `rolbypassrls=false`, and `rolcreaterole=false`; it owns the current application tables. It is not a safe distinct runtime role for RLS policies because table ownership bypasses RLS unless `FORCE ROW LEVEL SECURITY` is used, and it can’t provision a separate migration role.
- Business-owned records include Business, BotSetting, FAQ, WhatsAppChannel, KnowledgeDocument/Chunk, Conversation, Message, Lead, BookingRequest, AuditLog, and AIUsageRecord. Usage counters are platform/org scope. WebhookEvent currently has no tenant foreign key and is a platform processing ledger. There is no Contact or business automation table in this schema.

## Webhooks and sends

- The POST route verifies the Meta signature over raw bytes, validates normalized payloads, hashes the event body, and records a unique webhook fingerprint.
- Processing is synchronous after the event row is claimed: message persistence, AI generation, and Meta status handling run before the route returns. A processing error returns 500 and marks the event failed; a later duplicate can be reclaimed, but its body is not retained for a durable worker.
- AI and manual replies create message rows then call Meta directly. Client request IDs protect manual API retries, but there is no transactional message outbox. Network timeouts are marked pending/ambiguous at the provider boundary and not automatically retried; later DB persistence failure after Meta acceptance cannot be reconciled reliably.
- Per-channel Meta credentials are AES-GCM encrypted at rest and server-only. Raw customer payloads and provider response bodies are not logged.

## Rate limits, dependencies, and deployment assumptions

- Auth and webhook rate limiting uses `MemoryRateLimiter`, a process-local map. It does not share counters between instances or survive restarts.
- `npm audit` reports four high findings through Prisma 6.19.3 → `@prisma/config` → `deepmerge-ts` / `effect`; details and the non-trivial major upgrade path are recorded in `PRISMA_SECURITY_REVIEW.md`.
- The app is a Next.js 16 App Router server. Existing webhook work runs inside request handlers. No durable worker process or production host process contract is present. Vercel-style request functions cannot be assumed to keep background work alive.
- PostgreSQL 17 is local. CI has a PostgreSQL 17 service. The local `.env` remains ignored. Meta, Cloudflare, and hosting credentials are not committed.

## Safe implementation boundaries

RLS requires a full data-access boundary migration: transaction-local organization context for every tenant query, an explicit signed-in user/organization lookup path, a separate webhook channel resolver, worker-specific service access, and distinct owner/migration versus runtime database roles. Enabling policies only for selected tables while current callers use ordinary pooled Prisma operations would make the result incomplete and may silently deny required routes. No partial RLS migration will be applied. The RLS implementation remains explicitly incomplete until those prerequisites and real runtime-role tests are available.
