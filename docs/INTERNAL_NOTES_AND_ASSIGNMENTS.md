# Internal notes and assignments

## Implemented

- Team members can add private conversation notes. Automation can add a private note with a deterministic execution/node key.
- Notes are stored separately from customer `Message` rows and are rendered in the team conversation view. The AI customer-message history reads only `Message` rows.
- Authorized users can assign conversations. Automation assignment accepts only an AGENT membership in the resolved organization and records an immutable assignment history row.
- Notes and assignment history are tenant-scoped under RLS/FORCE RLS. The worker can read membership rows only for its transaction-resolved organization.

## Not yet implemented

There is no internal notification model/action, notification permission system, round-robin assignment, or availability scheduling for agents.

## Verification

`lib/database/internal-notes.integration.test.ts` checks note persistence and idempotent retries. `lib/database/workflow-agent-assignment.integration.test.ts` checks eligible assignment, invalid assignment rejection, history idempotency, and tenant-limited membership reads.
