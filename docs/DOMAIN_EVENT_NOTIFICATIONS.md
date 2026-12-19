# Domain event notifications

The existing `BusinessNotification` table/service is reused. Inserts are in the same Prisma transaction as the associated domain operation and use per-recipient idempotency keys. Current emitters cover new lead creation, new booking creation and pending confirmation, AI/workflow human handoff, changed manual/automation assignment, and workflow execution failure. Admin notices target organization OWNER/ADMIN members; assignment notices target the assigned member. No email/SMS is sent.

This does not yet cover durable domain-event delivery, loop detection, nor all workflow failure/repeated-failure states. The new emitters have not been exercised against a migrated scratch database with restricted RLS roles, so tenant isolation and recipient behavior still require integration verification.
