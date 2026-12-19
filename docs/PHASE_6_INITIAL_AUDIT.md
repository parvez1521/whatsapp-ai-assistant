# Phase 6 Initial Audit

## Existing paths reused

- `app/api/webhook/whatsapp/route.ts` verifies the Meta signature, stores a deduplicated encrypted webhook event, and returns quickly. Phase 6 keeps this ingress unchanged.
- `workers/webhook-worker.ts` and `lib/queue/worker-service.ts` claim webhook work with leases and `FOR UPDATE SKIP LOCKED`; inbound messages enter `processInboundWhatsAppMessage` in `lib/services/receptionist-service.ts`.
- The receptionist service resolves channel and business from a persisted channel using `withWorkerChannelContext`, persists inbound messages, checks human takeover, calls `generateReceptionistDecision`, writes leads/bookings, and queues outbound replies through `enqueueOutboundMessage`.
- `generateReceptionistDecision` reuses the existing AI provider, knowledge retrieval and usage accounting. The existing WhatsApp sender enforces channel credentials and uses the durable outbox.
- Tenant routes use `withApiTenantContext`; user work must stay inside that validated transaction. Worker work uses persisted channel context. Phase 5.3B policies use `app_context_business_id()` and require FORCE RLS on tenant tables.
- The dashboard uses the shared `(app)` layout and role-based navigation. Existing pages use server-side data access and forms; the workflow editor will be an isolated client component inside the tenant-protected dashboard.

## Schema observations

- Existing CRM models are `Lead` and `BookingRequest`; there is no `Contact` or contact-tag model. Customer identity is currently on `Conversation` (`customerPhone`, `customerName`).
- `OutboundMessageJob` is the only supported outbound delivery path. Workflow send actions must create a `Message` and outbox job in the same worker tenant transaction.
- Conversation `autoReplyPaused` and `NEEDS_HUMAN` are the existing takeover controls. The engine must stop before legacy AI generation when a workflow handles an inbound message and must skip automation after a human takeover.
- No visual-canvas dependency existed. `@xyflow/react` was evaluated: the package metadata reports MIT and peer support for React >=18, fitting the installed React 19 app. The editor is a Next client component; server pages and API routes remain server-side.

## Build plan

1. Add tenant-owned workflow, immutable published version, execution and step models. Add custom SQL migration with FORCE RLS and narrow runtime/worker policies.
2. Add a Zod node registry and deterministic graph validator. Reject unknown node kinds, malformed edges, cycles, unreachable nodes and graphs over bounded node/edge/step limits.
3. Add tenant-scoped CRUD, publish, activate, simulation and history endpoints. Published definitions are copied into immutable version rows; active executions point at their starting version.
4. Integrate the first supported trigger (incoming WhatsApp message) in the existing leased worker. Keep execution idempotent by workflow/version/message; send replies only through the current outbox; honor takeover and newer-message cancellation.
5. Add a visual editor, starter flows and execution history under the existing role-aware dashboard navigation.
6. Back up the local DB, rehearse the migration and role grants on a restored scratch database, run tests and schema/build checks, then apply locally only if scratch verification passes.

## Editor direction

Canvas palette: midnight ink `#101B27`, slate `#263647`, chalk `#F5F7F4`, WhatsApp leaf `#25D366`, and handover coral `#F17C66`. Use the app's current sans-serif stack for legibility. Canvas nodes are compact white instruments with a single colored type rail; coral is reserved for human handover. Keep side panels quiet and controls explicit.

```text
┌ Automations / Dinner enquiry          Draft   Test   Publish ┐
├ Triggers ─┬──────────────── canvas ─────────────────┬ Settings ┤
│ Incoming  │   [Incoming message] → [AI reply]       │ AI reply │
│ Condition │                        ↘ [Handover]     │ Tone     │
│ AI        │   zoom · minimap · validation            │ Inputs   │
│ Actions   │                                          │ Save     │
└───────────┴─────────────────────────────────────────┴─────────┘
```

## Phase scope and limits to verify

The initial implementation targets incoming-message workflows and a registered core node set. Triggers for operating hours, lead/booking events, keyword-start triggers, channel/message-type filters, tags, and scheduled execution do not exist in the current worker/event architecture. Contact tags, approved template sends, appointment availability and booking confirmation also have no current product model. These must be implemented as explicit follow-up capabilities; do not represent them as active or verified in the editor.
