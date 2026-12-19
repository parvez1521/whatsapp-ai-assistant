# Workflow execution engine

## Trigger matching and ordering

The webhook worker invokes the automation engine after persisting an inbound message. Candidate workflows are loaded for the resolved business and organization where status is `ACTIVE` and an active version exists. Ordering is priority ascending, then creation time, then ID. The first workflow with a matching trigger runs; additional matching workflows are not run for that message.

Trigger keywords use case-insensitive substring matching against normalized inbound text. Empty trigger keyword matches any inbound text. An invalid stored definition is ignored by trigger selection.

## Idempotency and persistence

The execution idempotency key is SHA-256 over workflow ID, active version, and provider message ID. Node sends use `automation:<executionId>:<nodeId>` as the outbox idempotency key. Execution history records status, current node, timing, and safe result summaries. The engine stores no inbound text in step summaries; AI source chunk identifiers and small action outcomes may be included.

Nodes progress through RUNNING and SUCCEEDED/FAILED. Executions and steps record attempt counts, capped at five. On webhook replay, completed steps are skipped; a RUNNING step within the 60-second lease is deferred, and an expired RUNNING or retryable FAILED step can resume. Missing conversation/lead/booking, empty reply, invalid graph, cycle, and step-limit errors are permanent. There is no independent scheduler or manual retry action.

## Side effects and takeover

Lead and booking request writes use business/conversation-scoped upserts or updates. Workflow booking status is limited to NEW, CONTACTED, and CLOSED; it cannot confirm an appointment. WhatsApp text is written as a Message and OutboundMessageJob in the same transaction. The provider send remains asynchronous in the existing outbox worker. That worker rechecks conversation state and newer inbound messages before sending. If replay finds the same outbox idempotency key (including an AMBIGUOUS job), it treats enqueue as completed and does not create another message or send. AI calls occur outside database transactions; persistence and outbox creation happen in tenant-scoped worker transactions afterward.

Human handover and pause are terminal actions for the current run. Incoming processing checks `autoReplyPaused` before starting automation. A send action also checks the pause flag and that its source inbound message belongs to the conversation.

## Simulation

Simulation traverses the validated graph and returns a safe step trace. Simulated text and branching do not create customer messages, conversation records, or outbox jobs. AI simulation uses the existing playground source and tenant usage accounting. Simulation verifies graph behavior; it does not guarantee provider delivery.
