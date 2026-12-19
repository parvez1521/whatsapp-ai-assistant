# Workflow triggers and conditions

## Triggers

The only live trigger is a new incoming WhatsApp text message. Optional keyword matching is case-insensitive substring matching. It runs inside the existing durable webhook worker, not a second processor. A new conversation begins through the same inbound event path.

There is no scheduled worker, tag/contact event bus, lead/booking event bus, assignment/status event hook, or customer-language extraction contract. These triggers and operating-hours schedules are not registered as production nodes.

## Conditions

- **Message contains keyword** checks normalized incoming text, case-insensitively.
- **Conversation or record state** checks whether the current tenant conversation has a lead, has a booking request, is assigned, or has AI paused. Values are read from business-scoped queries during execution.

Both conditions require true and false outgoing edges. AND/OR groups, language, message type, channel, tags, lead/booking status comparisons, AI enabled configuration, knowledge confidence, and operating-hours conditions remain open. No arbitrary expression or user code runs.

Simulation uses a stated synthetic assumption for conversation-state conditions; it does not read or mutate production customer state.
