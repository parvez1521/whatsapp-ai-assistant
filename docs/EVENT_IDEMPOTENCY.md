# Domain event idempotency

`lib/automation/events/domain-event-writer.ts` derives a deterministic SHA-256 event ID and idempotency key from the organization, event type, source record, and durable state-change identity. `DomainEvent.id` and its idempotency key are unique in PostgreSQL. Event inserts use `createMany({ skipDuplicates: true })` inside the same tenant transaction as the domain mutation.

The dispatcher uses the event/workflow/published-version identity for the execution idempotency key. A unique database constraint and transaction advisory lock serialize duplicate dispatch. Completed and failed event rows are not recreated by redelivery; the worker claim operation leases pending work, and recovery reclaims expired leases after restarts.

`CONVERSATION_STATUS_CHANGED` includes a persisted monotonic status revision as its state-change identity. Other writes use newly created or deleted row identity or a stable before/after state identity; wall-clock timestamps are not used alone.

Verification: the restricted-role integration test asserts only one `CONTACT_CREATED` event on create followed by update, dispatches the same event twice, and observes one execution; the second worker batch claims zero duplicate work. Database constraints remain the final concurrency guard.
