# Workflow recovery

## Replay path

Webhook events already have bounded attempts and a 60-second worker lease. If a worker exits mid-event, the existing queue reclaims the event and retains its encrypted payload until terminal processing. Automation execution and step records store attempt counts capped at five and reuse the same deterministic execution key.

On replay, completed steps are skipped. A RUNNING step whose start time is within the 60-second lease returns a busy result so the webhook event is retried later. After lease expiry, a timestamp compare-and-swap reclaims the step. Retryable FAILED steps may resume while attempts remain. Missing conversation/lead/booking, empty reply, invalid graph/cycle, and step-limit errors are permanent.

Lead and booking actions are conversation-scoped and update an existing record when replayed. Text and AI nodes first check the stable outbox idempotency key. If a job exists, including an AMBIGUOUS job, the action is treated as already enqueued; the workflow never creates another message or retries a provider send. The existing outbox worker remains solely responsible for WhatsApp delivery and ambiguity reconciliation.

## Human takeover and limits

Pause/takeover is checked before automation and before outbox send. If the conversation is taken over during a replay, conversation-scoped reply actions fail permanently and no assistant message is queued.

The worker independently claims expired RUNNING and retry-due FAILED executions using a narrow `FOR UPDATE SKIP LOCKED` SECURITY DEFINER claim function. It validates tenant/channel, pinned workflow version, inbound message, and human takeover before resuming. Attempts are bounded, backoff uses exponential delay with jitter, and terminal recovery outcomes are recorded. Completed nodes are skipped; internal actions and outbound jobs use stable execution/node keys.

A crash after an AI provider call but before outbox persistence can still invoke the AI provider again. WhatsApp sends remain behind the durable outbox; ambiguous jobs are never blindly retried.

## Phase 6.2 internal actions

Internal note actions use a unique execution/node key and store notes outside the customer message table. Contact tag assignments are unique and add/remove actions are safe to replay. Agent assignment validates the resolved organization's AGENT membership and stores an immutable assignment-history record; a replay that finds the same assignee does not add another history row. These actions do not yet have generic persisted event dispatch, so their changes do not trigger workflows.

Manual retry is available to owners/admins after checking the pinned active version, failure category, retry deadline, takeover state, inbound event, and outbound ambiguity. The retry transition is a restricted tenant-context compare-and-swap. Never expose retry for an execution whose external provider outcome is ambiguous.
