# Architecture

The app uses Next.js App Router route handlers and pages, Auth.js sessions, live organization membership checks, server-side authorization, Prisma, and PostgreSQL. One Business belongs to each Organization; a Business can own multiple WhatsApp channels.

```text
Browser -> Next.js -> live membership -> tenant-scoped Prisma -> PostgreSQL
Meta webhook -> raw-body HMAC -> durable event fingerprint -> phone_number_id lookup -> tenant conversation
Tenant channel -> AES-256-GCM token decryption on server -> official Meta Graph API
```

## Tenant boundaries

Authenticated APIs derive `businessId` and role from a freshly resolved membership. Agent conversation reads and writes include their `assignedToUserId`. WhatsApp channel lookup and token decryption require both channel ID and business ID. Webhook payload tenant IDs are never trusted; the channel is resolved by Meta's `phone_number_id`.

## WhatsApp

`WhatsAppChannel` stores provider IDs, status, safe display metadata, and AES-256-GCM token material. Additional authenticated data binds ciphertext to channel and business. `MetaCloudApi` is the only provider client. Webhook signatures are checked against raw bytes before parsing. A unique SHA-256 request fingerprint protects webhook events from duplicate deliveries; inbound WhatsApp message IDs are also unique. Sends are synchronous and have no automatic retry; ambiguous sends remain `PENDING` to avoid duplicate customer messages.

## RLS review

PostgreSQL Row Level Security is not enabled. Prisma queries use a shared application role and do not consistently establish transaction-local tenant context. Enabling partial policies could break system flows or create false assurance. A follow-on RLS project must establish transaction-bound tenant context for every request, provide a separately controlled webhook resolution path, use the same restricted role as the app, consider table ownership and `FORCE ROW LEVEL SECURITY`, and test tenant denial across all query paths before enabling policies.

## Remaining architecture work

- Move synchronous webhook and outbound processing to a durable queue/outbox with safe recovery.
- Add Meta Embedded Signup after completing Tech Provider onboarding and App Review.
- Replace process-local rate limiting before multi-instance deployment.
- Add tested transaction-scoped RLS as a separate milestone.
- Real Meta delivery and current external credential lifecycle have not been verified in this workspace.
