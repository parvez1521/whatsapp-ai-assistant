# Execution Timeline Verification

## Persisted event chain

The worker-created loop execution was inspected against `DomainEvent`, `AutomationExecution`, `AutomationExecutionStep`, recovery, and notification records in the isolated database. The expanded browser panel matched the persisted correlation ID, event type/ID, causation ID, workflow path, origin IDs, depth, detection reason, timestamps, and final `LOOP_DETECTED` status.

## AI workflow

The successful AI execution shows the incoming trigger, keyword branch, AI action, CRM lead capture, owner notification, and completion in recorded step order. The AI step's preview, provider/model, language, confidence, and retrieved Knowledge Base chunk references are persisted in `resultSummary`. The browser presents score only when the stored retrieval result contains a numeric score.

## Ordering and privacy

The history UI uses persisted step timestamps and renders `step.resultSummary`; it does not manufacture missing workflow actions. Sensitive prompts and full customer message copies are excluded. Failed fixture attempts are visible with their actual dead-letter state. Execution list retrieval is bounded to 100 records; pagination was not added or load-tested in this phase.

## Idempotency and recovery

The loop chain ran through the durable worker and did not create duplicate executions for its event transitions. Existing event idempotency and recovery tests remain in the suite. A synthetic duplicate inbound ID exercised the unique-message guard during setup; it did not create a second outbound send.
