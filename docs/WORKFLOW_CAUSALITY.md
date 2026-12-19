# Workflow causality

## Persisted lineage

Domain events store the organization/business, event type, source kind and source ID, idempotency key, correlation and causation IDs, origin workflow/execution IDs, workflow depth/path, transition count, status, and timestamps. Executions preserve the domain event relation and their own `sourceType`, `sourceId`, `correlationId`, `causationId`, origin workflow/execution, and depth. Event-trigger executions pin the published workflow version selected by the dispatcher.

Incoming WhatsApp messages use `inbound:<externalMessageId>` correlation. Workflow-produced domain changes preserve that correlation and increment causal depth/path; human actions are recorded as human-origin. The event schema rejects malformed or extra fields, and these fields are set by trusted service/worker context rather than accepted from browser form data.

## Loop and notification behavior

The worker evaluates the causal path and configured limits before starting a new execution. A detected loop persists the event/execution recovery state and a sanitized notification for tenant owners/admins. Regular event dispatch continues for other eligible workflows. See [loop prevention](WORKFLOW_LOOP_PREVENTION.md) and [domain event integration](DOMAIN_EVENT_INTEGRATION.md).

## Limits in verified browser coverage

The browser timeline verified the actual persisted incoming-message cause, correlation, root depth, pinned version, steps, and retry history. It did not include a persisted recursive event chain, AI node, or knowledge references. Those portions are not represented by decorative rows and remain explicit QA gaps.
