# WhatsApp channel security

## Credential storage

Access tokens are encrypted with AES-256-GCM using a random 12-byte IV for each encryption. The authentication tag is stored separately, and additional authenticated data includes both `businessId` and `channelId`. The row records key version `1`. Missing, malformed, or wrong keys fail closed; there is no plaintext fallback. The encryption key is never checked into source control and `.env` is ignored.

Back up the encryption key in a managed secret store separately from database backups. Losing the key makes stored tokens unrecoverable. Rotation requires a staged key ring: support decrypting old key versions, re-encrypt each token with a fresh IV and new key version, verify rows, then retire the old key. Do not replace the key before re-encrypting stored credentials.

## Access controls

- Channel settings routes require a fresh membership and `manageWhatsApp` permission (OWNER/ADMIN).
- Agents cannot list or manage channel credentials.
- Public channel serializers omit ciphertext, IV, tag, and key version.
- Sends query by both `businessId` and `channelId`, require `CONNECTED`, and decrypt only within server code.
- Webhooks verify HMAC-SHA256 against raw request bytes before parsing and route only from `phone_number_id`.
- Provider response bodies and access tokens are not logged or returned to clients.
- Manual inbox replies scope by business and assigned agent, and use the conversation's channel.

## Remaining controls

PostgreSQL RLS is not enabled. The app currently depends on server-side live membership authorization and scoped Prisma operations. Synchronous sends can have ambiguous outcomes; these are persisted as `PENDING` and must not be blindly retried. Webhook event deduplication is durable, while reliable queue recovery remains follow-on work.

The only `WHATSAPP_APP_SECRET` references remaining are in the historical initial audit, which records the pre-hardening environment name. Runtime uses `META_APP_SECRET`; no runtime `WHATSAPP_ACCESS_TOKEN` reference or send fallback remains.
