# Workflow loop prevention

`lib/automation/events/loop-guard.ts` applies these conservative limits:

| Limit | Default |
| --- | ---: |
| Workflow depth | 6 |
| Executions per originating event | 12 |
| Repeats of one workflow for one event | 1 |
| Actions per execution | 40 |
| Repeated state transitions per origin | 12 |

The event writer carries the origin execution, workflow path, depth, correlation/causation IDs, and transition count. The dispatcher checks whether the next workflow is already in that path or would exceed any limit before creating its execution. A blocked event is marked `LOOP_DETECTED`; the engine writes a sanitized recovery record and authorized owner/admin notification, while unrelated events remain dispatchable. Status is shown in the execution history details.

The policy unit tests cover a direct self-trigger, two-workflow cycle, three-workflow cycle, depth/count limits, and a legitimate short chain plus a human-origin event. The database integration test covers duplicate event dispatch and normal published workflow execution. Browser QA did not create a persisted circular event chain or inspect its visible loop panel; that acceptance item is still open.
