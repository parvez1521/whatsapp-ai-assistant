# WhatsApp template nodes

No production template node is enabled. The current provider/outbox sends free-form text only. There is no tenant template catalog, approval-status cache/webhook handler, parameter/component schema, consent record, or template payload dispatch in the outbox.

Meta's current [template fundamentals](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview) state that a template needs `APPROVED` status before it can be sent and that template messages are the only message type allowed outside the customer service window. Status can change and can be queried from the Template API.

This workspace has no verified channel template inventory or customer opt-in ledger to safely enable template sends. We did not add a decorative production node or represent test fixtures as approved. A production implementation needs live status verification tied to the tenant WABA/channel, parameter validation, customer eligibility/opt-in evidence, and outbox template payload support before editor exposure.
