# Database Access Guardrails

## Tenant repository rule

Tenant service/repository code must receive a `DatabaseTransaction` and `TenantContext` explicitly. It must not import `prisma` from `@/lib/db`, start an independent global query, or infer a tenant from request payload data. The transaction client is only valid for the bounded callback that created it.

`npm run db:architecture` scans application, library, and worker TypeScript for global Prisma access. It compares findings with a reviewed exact-path exception map. New global callers and stale exceptions fail the check. Every exception has a stated reason; tenant-facing pending paths remain visible in the access map for conversion work.

## Approved global access categories

- Identity bootstrap before credentials are verified.
- Signup and organization membership control plane.
- Webhook channel/event resolution before a trusted persisted tenant is available.
- Worker queue claiming, leasing, and delivery state control plane.
- Platform operations and global rate limiting/quotas.
- Explicit legacy or pending tenant paths shown in the access map.

Exceptions are not evidence of tenant isolation. They are tracked debt and require narrow DB roles, explicit authorization, and eventual transaction/client conversion.

## Transaction and provider rules

- Validate request bodies before opening a transaction.
- Recheck live membership and role in the transaction that performs tenant reads/writes.
- Keep the transaction bounded and do not call WhatsApp, AI, email, file storage, or other network services inside it.
- Persist outbox work atomically, then process the external side effect separately.
- Use parameterized SQL for GUC context and transaction-local settings.
- Do not enable RLS in this phase. Later policies must be designed and tested together for every table and operation before `ENABLE ROW LEVEL SECURITY` is applied.

## Current guard coverage

`npm run db:architecture` checks the exact global Prisma exception map, transaction/context contracts for tenant repositories, tenant wrappers on route/page entry points, worker context resolution, and business filters in raw knowledge retrieval. `scripts/check-tenant-db-boundaries.test.ts` runs the guard against this repository and a fixture with an injected unreviewed Prisma singleton, proving it rejects new global access. The guard accepts a root argument for isolated fixture checks. Global paths are enumerated in `PHASE_5_3A_DATABASE_ACCESS_MAP.md`.

Current exceptions cover bootstrap/auth, transaction coordinators, worker queue/control plane, internal operations, rate limiting, platform audit fallback, and worker process infrastructure. Webhook ingress does not use global Prisma and has function execution only.
