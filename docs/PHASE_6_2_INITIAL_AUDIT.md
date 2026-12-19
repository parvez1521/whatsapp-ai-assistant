# Phase 6.2 initial audit

## Already implemented

- Organization/business tenant context, PostgreSQL RLS with FORCE across 22 tenant-owned tables, restricted runtime/worker roles, and cross-tenant integration tests.
- Workflow draft/publish/version rollback, priority selection, inbound WhatsApp text trigger, keyword and conversation-state branches, AI/text reply, lead and booking request actions, handover/pause/end, simulation and execution list.
- PostgreSQL webhook queue, worker leases and bounded webhook replay. Workflow steps persist status/attempts; completed steps are skipped during recovery. All customer sends use the transactional outbound outbox, which parks uncertain provider outcomes as AMBIGUOUS and does not resend them on webhook replay.
- Business timezone exists, but no structured hours/availability model or availability service exists. A booking request remains a request and does not itself reserve or confirm an appointment.
- Human conversation assignment exists in the inbox; automation assignment, note and notification nodes do not exist.
- Official Meta Cloud API text sending and per-channel encrypted credentials exist; approved-template catalog sync and template outbox payloads do not exist.
- Execution history list exists; there is no detailed step timeline or safe manual retry UI.

## Missing in this phase

- Contact identity/tag storage, tag management, tag-based contact/conversation filters and tag workflow conditions/events.
- Private internal conversation notes and workflow assignment/notification actions with audit/history.
- Persisted deterministic workflow events for contact, lead, booking, handover, assignment, tag and status changes.
- Strict typed conditions for contact, statuses, channel, message type, language, AI/takeover, confidence and business hours; AND/OR composition.
- Verified Meta template sync, parameter schema validation and template message outbox support. Live verification also requires valid tenant WABA credentials and real provider approval state.
- Structured booking hours, buffers, holidays, timezone-aware DST-safe availability, conflict prevention and concurrency controls.
- Independent workflow execution recovery/sweeper and manual retry eligibility UI. Current recovery is webhook-replay driven; ambiguous sends must remain ineligible for retry.
- Execution-detail timeline with sanitized node summaries and retry/history information.
- Phase 6.2 feature tests and browser evidence.

## Security/data migration requirements

- New tenant entities must include business ownership, tenant-scoped foreign keys/indexes, RLS and FORCE RLS policies, explicit runtime/worker grants, catalog inventory, and negative runtime/worker isolation tests.
- Migrations are additive. Back up the local DB, rehearse the migration and full suite on a scratch DB, then apply locally only after verification.
- Never persist raw prompts or unnecessary inbound content in execution summaries. Do not expose secrets or internal notes to customer-facing AI/send paths.

## Environment observations

- Docker Engine 29.9.0 is connected to the running Colima context. `docker compose` is not registered as a CLI plugin, but the standalone Homebrew `docker-compose` 5.8.1 executable is already installed. Use that executable for safe config/build/lifecycle checks; do not change Docker configuration or remove volumes.
- No real Meta template credentials/status or customer opt-in evidence has been established in this audit. No live template may be represented as approved without provider verification.

## Implementation order

1. Complete tenant contact/tag models and scoped CRM APIs, filters, tag condition and idempotent executor actions.
2. Add internal note, assignment-history and notification records/actions using existing organization membership/authorization.
3. Extend strict workflow definition/schema and safe execution summaries; add branch expression validation without eval.
4. Add business schedule/availability configuration and transactional booking checks; preserve request-vs-confirmed semantics.
5. Inspect Meta template endpoint requirements, implement verified provider sync and outbox payload only where credentials/status can be checked, with mocked tests.
6. Extend deterministic event persistence/dispatch and recovery/detail views; keep provider ambiguity non-retryable.
7. Validate all six starter templates, add isolated DB tests and responsive browser evidence, then run Docker Compose with a new isolated project/volume and unique local ports.

Phase 6.2 is not complete at audit time.
