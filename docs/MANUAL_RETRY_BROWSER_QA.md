# Manual retry browser QA

## Environment and fixture

QA ran on the retained `wa-phase632` Compose project against PostgreSQL bound to `127.0.0.1:55439`, after the Phase 6.3A.3 migrations were backed up, rehearsed, and deployed. The test data uses `.invalid` emails, a fake WhatsApp channel ID, synthetic customer messages, and an internal-note action. No provider credentials were used and no WhatsApp send was attempted.

## Results

| Check | Result |
| --- | --- |
| Owner opens tenant-scoped execution history and expands failed execution | Pass |
| Failure reason and failed node are persisted and visible | Pass (`node_execution_failed`, private internal-note fixture) |
| Owner queues permitted retry | Pass; UI returned “Retry queued: RUNNING.” |
| Retry uses existing execution lease and restricted worker recovery | Pass; worker recorded `AUTOMATIC_RETRY_CLAIMED`, then execution reached `SUCCEEDED` |
| Retry history persisted | Pass; `MANUAL_RETRY` and automatic recovery entries visible |
| Attempt count | Pass; advanced from 1 to 2 exactly once |
| Repeated retry after success | Pass; API returned HTTP 409 (`Only failed executions can be retried.`) |
| Agent retry | Pass; API returned HTTP 403 |
| Organization B inspection | Pass; history omitted tenant A execution and retry returned HTTP 409 (`Execution not found.`) |
| Ambiguous WhatsApp sends | Not explicitly exercised in this browser session; route retains its persisted `AMBIGUOUS` outbox guard |

The execution details are persisted records, not mocked browser data. The worker update can arrive after the initial optimistic queued status; reloading history shows the resulting state. The isolated browser and database fixture are synthetic; owner/admin/agent passwords are not stored in this document.

Screenshots: [1440px history](phase6-3a3-browser-qa/history-1440.png), [390px expanded details](phase6-3a3-browser-qa/history-expanded-390.png).
