# Tenant Context Architecture

Phase 5.3A introduces transaction-scoped tenant context without enabling PostgreSQL RLS. The context is an application authorization boundary and a foundation for a later RLS phase; it does not itself make an unrestricted database role tenant-safe.

## Request path

`withTenantContext` obtains the Auth.js server session, takes the signed session user ID and requested organization ID, then starts a bounded interactive Prisma transaction. Inside that transaction it sets transaction-local `app.user_id`, verifies that the user still exists, looks up the live `(organizationId, userId)` membership and its business, and only then sets `app.organization_id` and `app.business_id`. A callback receives both the same transaction client and a context made from the live membership role and database rows.

`withApiTenantContext(permission, callback)` checks the live role and performs the API's reads or writes in that same callback. Services under the migrated boundary receive `DatabaseTransaction` and `TenantContext`; they cannot import the global Prisma client. No provider call is made inside these transactions.

GUC writes use parameterized `set_config(name, value, true)`. The final `true` makes each value transaction-local. The operation is bounded to 5 seconds waiting for a connection and 15 seconds executing. An absent session, deleted user, removed membership, or organization without a business returns no tenant context. The role is re-read for every operation, so changed roles take effect immediately.

## Organization selection

The active organization ID from the signed session is a selector, not proof of authorization. Explicit selection is accepted only if the live membership lookup succeeds in the transaction. The Auth.js switch callback clears organization, business, and role claims when selection is not authorized; it does not retain a previous workspace silently. Multi-organization membership is supported by passing an explicitly requested organization ID through a server-verified switch flow.

## User-only bootstrap

`withVerifiedUserContext` sets only `app.user_id`, verifies the user, and executes a callback in the same transaction. It is reserved for verified credential/token bootstrap flows that need user-scoped membership reads. Email/password identity lookup necessarily precedes this scope; that exception is listed in the access map. There is no disabled-user column in the current schema, so account disablement is not enforced by this helper.

## Transaction rules

- Tenant repository functions take a `DatabaseTransaction` as an explicit argument.
- A service may not open its own global Prisma access or start a nested transaction.
- HTTP parsing and validation happen before the transaction.
- Provider/API/network operations happen outside the transaction.
- For mixed operations, commit a durable outbox/job or state transition in the transaction and perform the provider action afterward.
- `createTenantAuditLog` accepts the same transaction client so the audit row commits or rolls back with the business change.
- Prisma transaction clients are not exported to client components or returned from server actions.

## Current scope and limits

Converted server paths include dashboard summary/list pages and APIs, current business profile and bot settings, FAQ APIs, and lead/booking status APIs. Conversation detail/messaging/assignment, document knowledge ingestion, AI retrieval/playground, organization control-plane services, and several worker/ingress paths remain on global Prisma and are enumerated in `PHASE_5_3A_DATABASE_ACCESS_MAP.md`.

RLS is deliberately not enabled in this phase. No policies are created and no migration has been applied to activate RLS. `app.*` settings are currently metadata for context continuity and tests only.

## Phase 5.3A.1 completion

Conversation detail, status, AI pause/resume, assignment, message history, and manual replies use verified tenant transactions. AGENT access is limited to assigned conversations. Reply creation validates the stored channel and atomically queues outbound work; provider calls stay outside the transaction. Knowledge CRUD and full-text retrieval accept transaction and context; both raw SQL branches filter by business ID and enabled/active state. AI provider calls run after the DB transaction closes; usage reservation and recording use separate short tenant-aware transactions. Organization mutations use live membership and enforce role, self-elevation, and last-owner safeguards.

Worker context comes from the persisted channel mapping or an outbound job's exact `lockedAt` lease. The caller cannot provide an organization ID as proof. The global worker service remains responsible for queue claims, recovery, and completion. These application checks do not provide row-level enforcement while RLS is disabled.
