# Phase 6.3A.1 initial audit

## 1. Domain event triggers and causality

- **Current:** only `trigger.incoming_message` is in `lib/automation/schemas/workflow.schema.ts`; `WebhookEvent` is the PostgreSQL leased queue for Meta events. The worker decrypts Meta payloads in `lib/queue/worker-service.ts` and calls `processInboundAutomation`.
- **Missing:** typed domain trigger schemas, atomic event insertion from successful operations, dispatch into pinned workflow versions, event-level idempotency and causal-chain guards.
- **Files:** workflow schema, workflow executor/service, `lib/queue/webhook-queue.ts`, `lib/queue/worker-service.ts`, `workers/webhook-worker.ts`, contact/conversation/CRM services, notification service.
- **Database:** extend existing `WebhookEvent` queue metadata/payload and use a narrowly granted definer insertion function; extend execution trigger metadata. Keep the same queue and its lease model.
- **Security/tests:** validate business/organization/source relationships, keep payload encrypted, preserve RLS and worker/ingress role boundaries, test all eight types, duplicate deliveries, priority, loops and tenant isolation.

## 2. Visual condition builder

- **Current:** `lib/automation/conditions.ts` validates/evaluates four-level AND/OR trees; the node editor uses a JSON textarea in `components/automation/workflow-editor.tsx`.
- **Missing:** point-and-click groups/rules, compatible field/operator/value controls, preview and accessible validation.
- **Database:** none expected; retain the published JSON expression format and legacy node compatibility.
- **Security/tests:** strict Zod validation remains authoritative; test field/operator compatibility, malformed values, deep nesting, keyboard/touch operation and workflow version rollback.

## 3. Runtime language, confidence and operating hours

- **Current:** inbound AI orchestration has a heuristic language detector and outputs AI intent, a numeric model response confidence, language, and retrieved knowledge source scores. The legacy decision preserves only categorical confidence and source IDs. Business timezone and free-text opening hours exist; no structured schedule exists.
- **Missing:** explicit detected-language metadata/confidence, separate intent/response/retrieval confidence in execution context, a trustworthy structured operating-hours schedule, local-time calculation, and condition fields for these values.
- **Files:** `lib/ai/services/intent-detector.ts`, `ai-orchestrator.ts`, `types/api.ts`, `receptionist-service.ts`, `workflow-executor.ts`, BotSetting model/form/validation.
- **Database:** likely add structured hours JSON while preserving free-text hours; additive migration only if schedule is actually configured.
- **Security/tests:** do not repeat AI calls solely for detection; distinguish sources and nulls; test fixed instants, invalid timezones, DST, schedules, and confidence unknown states.

## 4. Domain-event notifications

- **Current:** `BusinessNotification`, recipient read state, RLS and notification UI exist. `createWorkflowNotifications` currently runs only from the workflow alert node.
- **Missing:** notifications emitted from persisted domain events for lead, booking, handover, assignment, workflow failure/loop, and pending appointment states.
- **Files:** `lib/services/notification-service.ts`, CRM/conversation/contact services, worker executor, notification API/page.
- **Database:** reuse the notification model and idempotency key; persist alongside domain event processing.
- **Security/tests:** owner/admin and assignee recipients must be tenant members; test idempotency, role-based recipients, unread/read and cross-tenant isolation.

## 5. Manual retry browser verification

- **Current:** retry API and history control exist with role, workflow version, backoff, takeover, inbound, and ambiguous-outbound checks.
- **Missing:** real browser checks for owner retry, repeat-click behavior, agent denial, ineligible reasons and user feedback.
- **Files:** retry route, `lib/automation/services/workflow-service.ts`, `components/automation/manual-retry-button.tsx`, execution history page.
- **Database:** no new table expected; uses execution, audit, recovery history.
- **Security/tests:** verify UI never offers retry for ambiguous sends and route remains owner/admin-only.

## 6. Execution timeline browser verification

- **Current:** history shows pinned version, node summaries, branches, failures, retry and recovery history.
- **Missing:** live browser validation with a varied synthetic execution, responsive screenshots, context display, sensitive-field redaction, and tenant denial.
- **Files:** execution history server page/service and automation components.
- **Database:** avoid storing raw prompts or credentials; event/runtime summary fields may need bounded additions.
- **Security/tests:** assert ordering, redaction, permission scope, branch rendering, and accessible status labels.

## Scope

No public deploy or production database changes are authorized. No real WhatsApp messages may be sent. Phase 6.3A.1 is incomplete until all items above pass their targeted tests and browser checks.

## Progress update (2026-12-16)

- Replaced the JSON editor with a recursive point-and-click AND/OR builder, compatible field/operator controls, preview, removal guards, and Zod validation. Existing `knowledge_confidence` and `greater_than_or_equal` workflow expressions remain readable.
- Condition evaluation now provides explicit `unknown` outcomes for omitted runtime values. A conservative language heuristic populates language only above its confidence threshold. Business-local time and day use `Intl` with the configured timezone. Explicit weekday-row opening hours are parsed, including closed days and overnight ranges; unsupported prose and invalid timezones remain unknown.
- Added transactional in-app notifications for new lead and booking creation, pending booking confirmation, human handoff, changed assignment, and failed workflow execution.
- Added deterministic evaluator, language, timezone, DST, and opening-hours unit tests.
- Still missing: the eight durable typed event triggers, causal metadata and loop limits; intent/model/retrieval confidence propagation into the condition context; holiday schedules/structured hours; loop/repeated-failure notification; end-to-end tenant/RLS proof of new notifications; and the requested browser retry/timeline and viewport checks.
- The full test run hit the default local PostgreSQL database, which is missing the existing `Contact` table and `Conversation.contactId` column. No migration was applied because the available test URL resolved to that stale database and safe scratch credentials were unavailable. RLS catalog and migration status therefore could not be verified against a current scratch DB in this turn.
