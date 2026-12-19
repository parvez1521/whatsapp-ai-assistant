# Domain event integration

## Event types

The strict Zod payload schemas in `lib/automation/events/domain-event-schema.ts` cover `CONTACT_CREATED`, `LEAD_CREATED`, `BOOKING_REQUEST_CREATED`, `HUMAN_ASSISTANCE_REQUESTED`, `CONVERSATION_ASSIGNED`, `CONTACT_TAG_ADDED`, `CONTACT_TAG_REMOVED`, and `CONVERSATION_STATUS_CHANGED`. Unknown payload fields are rejected. Booking requests explicitly carry `confirmationRequired: true`; this event does not represent an appointment confirmation.

| Event | Source service | Emission rule |
| --- | --- | --- |
| `CONTACT_CREATED` | Contact service | Newly created contact only |
| `LEAD_CREATED` | CRM service | Newly persisted lead only |
| `BOOKING_REQUEST_CREATED` | CRM service | Newly persisted request only |
| `HUMAN_ASSISTANCE_REQUESTED` | Conversation and receptionist services | New transition into handover |
| `CONVERSATION_ASSIGNED` | Conversation service | Assignee actually changes |
| `CONTACT_TAG_ADDED` | Contact service | Assignment row is newly created |
| `CONTACT_TAG_REMOVED` | Contact service | Existing assignment row is deleted |
| `CONVERSATION_STATUS_CHANGED` | Conversation service | Persisted status changes; includes monotonic status revision |

Domain changes and outbox rows use the same tenant transaction. Events are not dispatched from the request path. `workers/webhook-worker.ts` polls the existing worker queues and claims domain events using the narrow `claim_domain_events` function. It validates payloads again and resolves a published version from active workflows in priority order. No second queue service was introduced.

Workflow-owned writes propagate the current event ID, correlation, workflow/execution IDs, depth, workflow path, and transition count to service calls. External and human-origin changes use distinct source kinds. The browser cannot submit trusted event metadata.

## Security

`DomainEvent` has RLS and FORCE RLS. The claim function is owned by the restricted worker owner and executable only by the worker role. Claimed payloads are then read and executed under worker tenant context. The isolated catalog guard passed with 31 tenant tables and 2 platform/control tables.

## Validation

`lib/database/domain-events.integration.test.ts` runs service mutations as restricted roles, checks the eight event types, no event for an ordinary update, cross-tenant read/write isolation, and a pinned published workflow dispatch exactly once. The tests use the isolated retained Compose database.

An AI reply on a domain event is currently rejected with `event_ai_reply_requires_customer_message`: a domain event has no new customer message body. This is intentionally surfaced as a failed execution rather than inventing customer text. A workflow can still use non-message actions for these triggers.
