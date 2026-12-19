# Phase 6.1 initial audit

## Fully implemented before Phase 6.1

- Tenant-scoped workflow draft CRUD, publish, immutable published version rows, activation/rollback and bounded execution history.
- React Flow editor with drag/drop, connection handles, pan/zoom/minimap, save, publish, simulation and priority ordering.
- One incoming WhatsApp text trigger, keyword condition, AI reply, text outbox send, human handover, pause AI and end.
- Worker tenant context, execution idempotency by workflow/version/provider message, per-node progress, RLS/FORCE across the four automation tables, and cross-tenant denial coverage.
- Outbox delivery is the only live WhatsApp send path; ambiguous provider sends are parked by the existing outbox process.
- Six starter drafts and pure simulation; existing Phase 1–5 security and data paths are retained.

## Partial capabilities / behavior gaps

- Execution records have no lease, retry count, recoverable cursor, or timeout. A RUNNING step replay is marked failed, so a worker crash is safe from duplicate sends but does not resume.
- Existing outbound outbox handles ambiguity but automation history does not expose delivery reconciliation/retry eligibility.
- Booking and lead rows exist. The receptionist has internal `upsertLeadForConversation` and `upsertBookingRequest` helpers, but the workflow engine cannot invoke these actions. Existing booking status is a request state, not a confirmed calendar reservation.
- Conversation assignment and status services exist for human routes; automation actions do not use them. There is no internal-note model.
- AI reply calls the current receptionist decision engine; there are no separate intent/extraction/classification nodes.
- The current trigger uses an optional text keyword filter. Trigger events for tag/lead/booking/assignment changes and a scheduler do not exist.
- The editor exposes only its seven registered node types and does not support multi-condition expressions or metadata filters.

## Missing capabilities

- Contact identity/tag storage and tag-aware conversation/contact UI.
- Workflow CRM actions (lead create/update/status, tags, internal notes, assignment) and booking request actions.
- Meta approved-template catalogue, status verification, parameter validation and template outbox payload support. Existing provider supports free-form text only.
- Additional deterministic event triggers and typed conditions.
- Automatic recovery, execution leases, retry policy, explicit retry eligibility and operator recovery UI.
- Phase 6-specific Playwright/browser visual QA across the requested six viewport sizes. No repository-owned Playwright configuration or browser suite was found; a connected Playwright tool is available in this session.
- Phase 6.1 tests and docs listed in the task.

## Existing defects/risk observations

- Concurrent duplicate webhook processing can race between `findUnique` and `create`; the unique execution idempotency key protects storage but the create path does not catch/reload a uniqueness conflict.
- Creating an execution step has no lease/atomic claim; parallel attempts could both run the same node before the unique `(executionId,nodeId)` constraint rejects one.
- Restart currently fails a RUNNING node instead of resuming. Re-running external AI blindly is undesirable; external WhatsApp effects must continue to rely on outbox state and must never be resent when acceptance is ambiguous.
- Simulation only implements the existing node set and returns generic behavior for actions that do not exist yet.
- Version numbering is read-then-insert and is not serialized for concurrent publishes.
- Template and trigger requirements depend on available Meta credentials, contact schema, worker event model, and the absence of a scheduler/calendar; these need explicit limits rather than fabricated functionality.

## Migration and verification plan

1. Reuse the existing lead/booking fields and services. Add only a business-owned contact-tag join model if needed; every new tenant table needs FORCE RLS, role grants, catalog inventory and cross-tenant tests.
2. Add execution lease/recovery columns and safe transactional idempotency before enabling automatic recovery. Preserve the outbox's `NEEDS_RECONCILIATION` semantics for ambiguous sends.
3. Add node schemas, editor config controls, executor behavior, simulation behavior, and unit/integration coverage as one vertical slice per action family.
4. Inspect official Meta template API requirements before extending the provider; keep template verification unavailable/disabled without real channel credentials and Meta approval evidence.
5. Save a database backup, rehearse additive migrations on a restored scratch database with original ownership/ACLs, then apply locally after scratch verification.
6. Use the connected browser automation to exercise existing and new UI at 1440, 1024, 768, 390 and 320px. Capture and review screenshots, with no live sends.
7. Run lint, tests, TypeScript, Prisma validation/status, RLS and tenant-boundary guards, production build, Docker web/worker builds, and Compose config checks. Do not deploy.
