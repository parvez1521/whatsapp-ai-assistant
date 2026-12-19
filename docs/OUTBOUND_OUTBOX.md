# Outbound message outbox

Authorized human replies and AI replies create the `Message` and `OutboundMessageJob` in one PostgreSQL transaction. The job uses a unique idempotency key, tenant/channel/conversation IDs, a bounded attempt counter, scheduling time, processing lease, send-start timestamp, and safe error code. Human takeover pauses AI before the outbox transaction commits.

The worker resolves and decrypts the tenant channel token only when it sends. It marks `sendStartedAt` before the network request, then stores the provider message ID and `SENT` status atomically. Meta delivery receipts later advance status to delivered/read. A 429 may retry with jitter and a hard cap; invalid credentials and other permanent 4xx errors fail without retry.

Any timeout, 5xx, process crash, or persistence failure after the send-start marker is `AMBIGUOUS`; it is never automatically retried. An operator cannot resend ambiguous jobs through the operations screen. This prevents duplicate replies where the provider may have accepted a send. Manual retry is offered only for `FAILED` or `DEAD_LETTER`, requires an allowlisted operator, resets attempts, and writes an audit log.

WhatsApp free-form window validation still occurs before manual reply enqueue. Template messages are not implemented. Delivery status arrival before the worker persists the returned Meta message ID can race; the queue is durable but that provider race may require manual reconciliation.
