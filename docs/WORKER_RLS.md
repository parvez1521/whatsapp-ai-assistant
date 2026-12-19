# Worker RLS and Queue Access

The worker uses its own non-owner `NOBYPASSRLS` credential. It does not have User or OrganizationMember table access. Queue discovery stays atomic with `FOR UPDATE SKIP LOCKED`; lease recovery and state transitions stay on the queue path. A worker resolves context from a persisted channel or exact outbound job ID plus `lockedAt`, then verifies the persisted business/channel/conversation/message relationships before accessing business rows.

The worker can read/update WebhookEvent and OutboundMessageJob across tenants to claim and advance queue state. Those records contain queue identifiers and encrypted webhook payload envelopes. This is intentional control-plane access. Tenant rows such as Business, WhatsAppChannel, BotSetting, FAQ, Conversation, Message, Lead, BookingRequest, knowledge, and usage remain under business/org RLS. Outbound job insertion must match the current org/business and every referenced row.

The worker can read its heartbeat and delete expired rate-limit counters as platform maintenance. It cannot delete tenant rows. Webhook processing and outbound sending perform provider calls outside DB transactions. No provider credentials or customer payload data are part of the public queue interface.

The integration suite verifies no-context worker reads return no tenant business rows, context is derived from persisted data, cross-tenant business rows remain invisible, forged outbox insertion fails, and queue claims and leases still work under the worker role.
