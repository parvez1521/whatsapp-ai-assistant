# Workflow event causality

## Status: implemented; full acceptance still open

Eight domain event triggers now use a tenant-owned durable outbox and restricted worker dispatch. Event/execution rows preserve event ID/type, tenant, source, correlation/causation, origin workflow/execution, workflow depth/path, and transition count. Published workflow versions are pinned and duplicate dispatch is guarded by deterministic keys and database uniqueness.

The cross-workflow loop guard and `LOOP_DETECTED` status/recovery/notification path are implemented. Unit tests cover direct self, two-workflow, three-workflow, limits, and a legitimate short chain. Restricted-role database tests cover actual event service mutations and duplicate dispatch. However, no persisted recursive chain was driven through the worker and inspected in the browser in this phase, so the user-facing loop-panel acceptance remains unverified.

The manual retry path was browser-verified against the isolated Compose database. The database-backed timeline verified trigger, condition/branch, CRM, notification, and completion. AI/knowledge references and ambiguous-send browser checks remain incomplete. See [Phase 6.3A.3 testing report](PHASE_6_3A_3_TESTING_REPORT.md), [domain event integration](DOMAIN_EVENT_INTEGRATION.md), and [causality design](WORKFLOW_CAUSALITY.md).
