# WhatsApp Webhook Control Plane

Webhook ingress is a control-plane boundary because the provider sends an unauthenticated workspace selector (phone number ID) before the application can identify a tenant. The existing signature verification and channel lookup must remain the first trust steps. A webhook's posted business or organization IDs must never become tenant context.

Current flow: verify provider signature, resolve the configured WhatsApp channel by provider phone number ID, normalize and durably enqueue the event, then return the provider response. `lib/queue/webhook-queue.ts` and `lib/whatsapp/channel-service.ts` still use global Prisma for channel/event resolution. This is an explicit ingress exception, not a tenant-facing API exemption.

Minimum privilege plan:

- Keep signature verification before database side effects.
- Restrict the ingress credential to selecting the minimum channel fields needed for a known phone number ID and inserting webhook event rows.
- Do not grant it business profile, conversation history, leads, bookings, or knowledge reads.
- Carry only the persisted event/channel foreign key into the queue. Resolve business and organization IDs from trusted persisted rows after claiming the job.
- If processing needs broader access, have the worker use its separate credential and trusted lease row to build tenant context.
- Keep provider network calls outside database transactions.

This phase documents the boundary and does not change webhook grants or alter the ingress/worker deployment credentials. Actual grants and row policies need a dedicated migration and verification in the RLS phase.

## Restricted ingress principal

The HTTP handler verifies Meta's signature on the raw body and validates normalized payload metadata before persistence. Persistence uses `WEBHOOK_INGRESS_DATABASE_URL`; its principal can only execute `public.ingest_meta_webhook`. The function has fixed `search_path` (`pg_catalog, public`), revoked PUBLIC execution, resolves only an unambiguous phone-number mapping, writes the encrypted event and deduplicates atomically, and returns only `{event_id, duplicate}`. It never returns channel credentials. Unknown phone IDs are durably recorded with null tenant/channel mapping and safely ignored by the worker. Integration tests use this restricted connection.
