# Phase 6.3A.5 initial audit

## Scope and baseline

The working tree contained the Phase 6.3A.4 implementation and documentation, plus unrelated preexisting modifications. This work preserves those changes. The Phase 6.3A.4 report records 138 passing tests, 40 files, zero skipped tests, TypeScript, lint, production build, migration status, RLS/architecture guards, Docker image builds, and five responsive widths.

The repository had no Playwright dependency, config, or browser spec. Existing notification service integration coverage verifies recipient targeting, idempotent creation, read state, and a second organization's empty view. Existing condition tests verify nested logic, schema rejection, and several evaluator cases.

## Exact interaction gaps found

- Drag handles existed, but there was no keyboard route for connecting nodes. Connection validation happened mainly at publish time; output compatibility and duplicate-output prevention were not explained at connection time.
- The node delete button removed nodes and attached edges immediately. React Flow's Delete and Backspace keys also deleted directly.
- Publish immediately saved and published without confirmation. Draft saves had no dirty state, unload/navigation warning, or save timestamp in the editor.
- Edge deletion was not independently exposed in the property panel/footer.
- The condition editor rendered registered schema fields and operators, but test coverage did not iterate every registered pair or every implemented operator semantic.
- Notification list updates silently ignored server errors; unread counts were locally decremented by the requested ID count, which could drift during concurrent or repeated updates.
- The editor did not document its keyboard model or provide an accessible connection alternative.
- No repeatable Playwright suite existed for the requested UI flows. Existing responsive screenshots did not cover dialogs, these state transitions, or notification read controls.

## Test environment

The normal `.env` values target `localhost:5432` and were not used. Verification used the retained `wa-phase632` PostgreSQL container at `127.0.0.1:55439/whatsapp_ai_receptionist`; `pg_isready` reported it accepting connections. The standalone `docker-compose` binary was used because `docker compose` was unavailable. The test schema was not migrated or reset in this phase. Synthetic browser data used `.invalid` accounts and a fake WhatsApp channel; no provider request or message send was made.

## Changes in this phase

Added guarded node/edge deletion confirmation, a publish confirmation with validation summary, dirty state and unload warning, save feedback and timestamp, graph connection checks, keyboard connection controls, React Flow keyboard descriptions, and notification failure feedback/count reconciliation. Added a registry-driven condition test and a Playwright config/spec. The remaining reports record exercised flows and any verification still blocked.
