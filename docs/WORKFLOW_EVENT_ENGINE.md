# Workflow event engine

Live workflows still start from inbound WhatsApp messages. The worker chooses the highest-priority active workflow and executes a pinned immutable version through the existing webhook queue.

The requested persisted triggers remain unimplemented: contact created, lead created, booking request created, human support requested, conversation assigned, contact tag added/removed, and conversation status changed. Additional event origin and bounded causal ancestry are also not persisted, so loop prevention for these events is incomplete. Do not describe action nodes as dispatching these triggers.

Existing inbound protection includes stable execution deduplication, tenant-scoped transactions, immutable version pinning, and WhatsApp sends through the existing outbox.
