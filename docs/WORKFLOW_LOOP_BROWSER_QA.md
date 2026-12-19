# Persisted Workflow Loop Browser QA

## Persisted chain

The isolated PostgreSQL worker processed this actual chain:

1. A synthetic `CONTACT_TAG_ADDED` event dispatched workflow A, which removed the tag.
2. The resulting `CONTACT_TAG_REMOVED` event dispatched workflow B, which restored the tag.
3. The resulting `CONTACT_TAG_ADDED` event reached workflow A again. The engine persisted `LOOP_DETECTED` and stopped the repeated execution.
4. A separate `CONTACT_CREATED` event dispatched an unrelated notification workflow and completed successfully.

The loop record retains the correlation ID, originating event, causation ID, workflow path, origin workflow and execution, depth, stopped status, and detection reason. A workflow recovery/notification record was also persisted for the authorized owner.

## Browser check

Execution history was opened and the actual `LOOP_DETECTED` execution expanded. Its panel displayed the stored event and correlation IDs, causality chain, origin workflow/execution, repeated workflow, depth, detection reason, timestamp, and stopped status. The unrelated workflow appears as `SUCCEEDED` in the same history.

Loop-panel screenshots at 1440, 1024, 768, 390, and 320 pixels are in [phase6-3a4-browser-qa](phase6-3a4-browser-qa/).

The suite also includes unit cases for direct self-repetition, two-workflow and three-workflow cycles, depth/transition limits, and unrelated chains. The retained Phase 6.3A.3 suite covers duplicate event idempotency and worker recovery; final test counts are recorded in the testing report.
