# Workflow node reference

The graph registry is `lib/automation/schemas/workflow.schema.ts`. Unknown node kinds and unknown config fields are rejected. Graphs are limited to 40 nodes and 80 edges, require exactly one incoming-message trigger, and must be connected, reachable, and acyclic.

| Node | Configuration | Runtime behavior |
| --- | --- | --- |
| Incoming message | Optional trigger keyword (up to 80 characters) | Starts on an inbound WhatsApp text containing the keyword, case-insensitively; blank means any inbound text. |
| Keyword condition | Required keyword | Routes through the `true` or `false` output based on case-insensitive substring matching in the inbound text. Both branches must connect. |
| Conversation state condition | Lead exists, booking exists, assigned, AI paused | Reads state for the current tenant conversation and selects a true/false branch. Both branches must connect. |
| AI reply | None | Calls the existing AI receptionist with business context, recent conversation history, knowledge retrieval, and usage accounting. Reply goes to the outbox. |
| Send text | Required text, up to 4096 characters | Queues a text reply through the durable outbox. Supports `{{customerName}}`, `{{businessName}}`, and `{{message}}`. |
| Capture lead | Optional enquiry category | Reuses the receptionist's idempotent lead upsert, linked to the current conversation and business. |
| Update lead | At least one of category or status | Updates the latest lead linked to the current conversation. Supported statuses are `NEW`, `CONTACTED`, and `CLOSED`. |
| Create booking request | Optional service, preferred date/time text, staff note | Creates or updates a pending booking request. It never checks availability or confirms an appointment. |
| Update booking request | At least one supported request field or status | Updates the latest request linked to the current conversation. Workflow updates cannot set `CONFIRMED`. |
| Human handover | None | Sets conversation status to `NEEDS_HUMAN` and pauses automatic replies. Terminal step. |
| Pause AI | None | Pauses automatic replies for the conversation. Terminal step. |
| End workflow | None | Completes the execution without another action. |

Non-condition nodes must have exactly one outgoing connection, except `End workflow`, which has none. Conditions require exactly one `true` and one `false` connection. A workflow must have exactly one trigger, and it cannot have an incoming edge.

This release does not include approved WhatsApp template messages, contact tags, internal conversation notes, agent assignment actions, lead/booking event triggers, scheduled or operating-hours triggers, attachments, or non-WhatsApp channels. Booking dates remain customer-provided text because there is no availability/calendar service.
