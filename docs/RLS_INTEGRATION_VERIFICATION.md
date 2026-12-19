# RLS integration verification

The Phase 6.3A.2 isolated PostgreSQL catalog contains 30 tenant-owned tables and two platform/control tables. The catalog guard confirmed RLS and FORCE RLS plus at least one policy on every tenant-owned table. `RateLimitCounter` and `WorkerHeartbeat` are infrastructure/control records, not tenant data, and remain outside tenant RLS.

The guard connected with the restricted runtime role and inspected PostgreSQL catalog state, role attributes, table ownership, and SECURITY DEFINER function grants. The four application roles have no SUPERUSER or BYPASSRLS attribute. Runtime, worker, and ingress own no application tables. The six SECURITY DEFINER functions have constrained search paths and explicit caller grants; PUBLIC execution was not found.

Integration tests use two synthetic organizations and restricted runtime/worker connections for tenant-scoped reads and writes. Holiday integration coverage verifies owner writes, cross-tenant invisibility, worker read access, and agent write denial. Existing integration tests cover tenant transaction context, missing context, role-limited paths, and connection reuse. Fixture setup and teardown use a separate migrator connection and are not used as evidence for isolation.

Catalog result: **30 tenant tables protected; 2 platform/control tables excluded by classification; 6 definer functions audited; 4 roles audited.** Architecture guard: 10 transaction-bound repositories and 40 tenant entry points.

This does not verify event-processing records because a durable domain event/outbox table has not been implemented. Accordingly, the event-processing portion of the requested RLS integration verification remains incomplete.
