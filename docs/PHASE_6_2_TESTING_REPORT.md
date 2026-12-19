# Phase 6.2 testing report

## Passed

- Full suite on the scratch PostgreSQL environment: **28 test files, 100 tests passed, 0 skipped**.
- Focused contact-tag, internal-note, assignment, and workflow-validator suite: **4 files, 12 tests passed** before the additional tenant membership assertion; all are included in the full suite.
- `npx prisma validate` and `npx tsc --noEmit --pretty false` passed.
- `npm run db:architecture` passed: 10 tenant-context repositories and 40 tenant entry points verified.
- `npm run db:rls-architecture` passed against the scratch DB: 27 tenant tables have RLS and FORCE RLS; 2 platform/control tables are outside that set.
- Compose config and builds passed; Postgres, app, and worker all reported healthy; app returned HTTP 200. Stack stopped gracefully, retaining its QA volume.
- Browser QA exercised contact tag creation and the restaurant draft workflow editor. Contact page and editor were checked at 1440, 1024, 768, 390, and 320 pixels; no horizontal overflow was detected. Screenshots are in `docs/phase6-2-browser-qa/`.

## Not verified / incomplete

- Browser checks did not exercise note creation, assignment against a real customer conversation, live workflow execution, template selection, or booking availability. Those missing features remain unimplemented.
- No live Meta template credentials/status/opt-in are available; template support is not implemented.
- Event triggers beyond inbound messages, compound/expanded conditions, notify-team, calendar availability, independent recovery/manual retry, and complete execution detail remain incomplete.
- No production deployment was performed. New local migrations were rehearsed on scratch; the primary local database was not migrated.

The suite's role test was updated to reflect the narrow worker `OrganizationMember SELECT` grant: RLS limits returned membership rows to the worker's transaction-bound organization. This preserves tenant isolation while allowing agent eligibility validation.
