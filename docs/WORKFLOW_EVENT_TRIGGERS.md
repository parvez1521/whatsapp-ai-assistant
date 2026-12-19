# Workflow event triggers

## Current entry point

Published workflows are selected by priority for inbound WhatsApp messages. An execution is keyed by workflow/version and the provider message identifier. The existing durable webhook queue drives processing.

## Not yet implemented

There are no persisted dispatchable workflow events for new contact, lead creation, booking request creation, handover, assignment, tag changes, or conversation status changes. These must be added to the existing PostgreSQL queue with deterministic event IDs and active-version/priority selection; the current inbound-message trigger must not be mistaken for those event triggers.

## Guardrails

Future event handlers must resolve a tenant transaction before reading workflow state, be idempotent on event identity, and pause customer-facing actions when human takeover is active. Do not create a parallel event-processing system.
