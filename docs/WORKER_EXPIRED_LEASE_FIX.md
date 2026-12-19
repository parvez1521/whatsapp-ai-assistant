# Worker expired-lease diagnosis and fix

## Diagnosis

The failing worker-process assertion expected an expired webhook job to be released and claimed in the same transaction. In the isolated DB the persisted row after a missed claim was `FAILED`, `attempts = 1`, `lockedAt = NULL`, and `lastErrorCode = worker_lease_expired`; `availableAt` was set at the transaction time. The worker SELECT/UPDATE policies were present and permissive for queue rows, ruling out a role denial.

The previous implementation compared host `Date.now()` values during recovery with PostgreSQL `NOW()` in the later claim query. `NOW()` is fixed at transaction start, while the columns have millisecond (`timestamp(3)`) precision. The recovered `availableAt` could therefore round just beyond the transaction timestamp used by the query. The lease was correctly released but remained temporarily ineligible for the same claim.

## Fix

`claimWebhookEvents` now makes expiry comparisons, availability, selection, and new lease timestamps with PostgreSQL `clock_timestamp()`. A recovered retry is made available one millisecond before the live DB clock to absorb timestamp(3) rounding. The claim still uses a transaction and `FOR UPDATE SKIP LOCKED`, increments attempts only when a worker successfully claims, clears the prior error on claim, and returns the new lock timestamp used by lease ownership checks.

The change preserves lease ownership checks in `processClaimedWebhook` and the worker’s transaction boundaries. The `WORKER_PROCESS=true` suite passed with concurrency, active lease, expired lease, completed event, retry, worker-context and webhook-route coverage.

## Verification

- Pending job claimed once under two concurrent claimers; the other worker skipped the locked row.
- Active lease stayed processing and was not reclaimed.
- Expired lease was immediately reclaimed; attempts moved from 1 to 2 and the new lock timestamp advanced.
- Completed event remained completed and was not reclaimed.
- Worker tenant-context tests verified channel context and exact lease/organization ownership.
- Full worker-process subset: 17 tests passed across 5 files.

Worker shutdown code was reviewed: SIGTERM/SIGINT stops new loop iterations, the in-flight `Promise.all` iteration settles before `finally` marks the heartbeat `STOPPING` and disconnects. No live worker process was started against the retained database because doing so could consume unrelated queued work; runtime shutdown-under-load was not independently exercised.
