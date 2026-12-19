# Ambiguous WhatsApp Send and Recovery QA

## Controlled send

The development-only `META_TEST_PROVIDER=accepted-timeout` path returns an ambiguous outcome for outbound message POSTs before any network fetch. It models provider acceptance followed by a lost response. The synthetic channel credential is test-only and is encrypted with the local worker key.

An outbound job was persisted with `attempts=1`, `status=AMBIGUOUS`, error code `meta_mock_accepted_then_timeout`, and the associated message was visibly marked ambiguous. The conversation reply form showed the explanation and disabled ordinary replies. The job never received a second send attempt.

The browser then called the ordinary operations retry API for an ambiguous job. It returned HTTP 409, `This job is not eligible for retry.` The API selects only failed/dead-letter jobs, and the ambiguous job remained unchanged.

## Signed status reconciliation

A synthetic `delivered` status payload with `recipient_id` was HMAC-signed with the local fixture secret and submitted to the real webhook route. The durable webhook worker processed it. Reconciliation linked the provider message ID to the unique matching ambiguous outbound message, updated message delivery status to `DELIVERED`, changed the job to `SENT`, and appended a persisted `deliveryEvents` entry with provider and receive timestamps.

The conversation page rendered `delivered` and `provider status reconciled`. The processed webhook status was `PROCESSED`, with a single send attempt retained. No real Meta request was made.

## Regression found

Durable queue JSON turns timestamps into strings. Reconciliation now converts them to `Date` before matching the send window and serializing delivery metadata. [receptionist-service.status.test.ts](../lib/services/receptionist-service.status.test.ts) covers this case.
