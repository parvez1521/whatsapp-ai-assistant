# Webhook architecture

`GET /api/webhook/whatsapp` preserves Meta's subscribe handshake and compares the verify token. `POST` applies the existing rate limit, reads the raw bytes, validates `X-Hub-Signature-256` using HMAC-SHA256 and constant-time comparison, then parses and validates the payload.

The raw payload is not persisted. The route computes a SHA-256 fingerprint and claims it in `WebhookEvent` under a unique constraint before processing. Concurrent duplicates receive a successful duplicate acknowledgement. Failed claims can be retried; event rows retain only object name, counts, fingerprint, status, and safe error code.

For each normalized event, `metadata.phone_number_id` resolves the unique `WhatsAppChannel`. The owning Business is derived from that row. Unknown or disconnected channels are ignored. Inbound `wamid` values are unique in `Message`; a duplicate cannot start another AI reply. Status updates locate outbound messages only when message ID, channel ID, business ID, and direction match. Status transitions are monotonic; an error does not downgrade a delivered or read message.

Webhook processing currently runs synchronously. A queue/outbox and recovery worker are follow-on work. Webhook signatures and Meta HTTP responses are mocked in automated tests; live delivery still requires a public HTTPS callback and Meta credentials.
