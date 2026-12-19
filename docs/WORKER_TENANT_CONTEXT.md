# Worker Tenant Context

Workers do not receive an Auth.js session. The queue row and successfully acquired lease are the trust anchor. The worker must load the persisted event/job by ID, validate that the lease is still owned, and derive the channel, organization, and business from persisted relationships. It must ignore tenant identifiers in webhook JSON or job payload fields.

Queue polling and lease transitions are worker control-plane work. `lib/queue/worker-service.ts` retains `FOR UPDATE SKIP LOCKED` claiming so concurrent workers do not claim the same job. Queue state updates must remain short transactions. Provider calls, LLM calls, and file access occur after claim and outside the DB transaction.

After the trusted job row yields its tenant, business logic should use a tenant transaction context backed by the worker's least-privilege DB identity. Tenant context cannot be fabricated from serialized payload data. The current worker message processor still contains global Prisma reads/writes in `lib/services/receptionist-service.ts`; it is listed as pending conversion. This phase adds no new worker DB grants and does not claim that worker-side tenant isolation is complete.

Tests must cover concurrent claim behavior, rejection of forged tenant payload fields, valid lease-derived tenant selection, and that provider work is not enclosed in a DB transaction. Existing queue tests exercise claims and webhook payload handling; full restricted worker-role tenant-context coverage remains a production blocker for the next increment.

## Persisted lease validation

Webhook processing resolves organization/business from the persisted channel mapping inside the worker transaction. Outbound processing validates persisted job ID, `PROCESSING` status, and exact `lockedAt`, then checks channel, conversation, message, and business relationships before setting transaction-local tenant context. Queue payload organization fields are not authorization. Queue claims, lease recovery, and state transitions remain worker control-plane operations; tenant business work uses derived context. The worker role has no User/OrganizationMember access and no table DELETE grants. With RLS disabled, this remains application-level scoping rather than row isolation.
