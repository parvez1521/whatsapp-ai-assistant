# Phase 6.3A.3 testing report

## Implementation and test results

- Added all eight strict, tenant-owned domain event schemas and transactional service emissions.
- Added durable outbox claiming to the existing restricted worker, workflow priority/version dispatch, deterministic event/execution idempotency, and causal loop policy.
- Applied 37 migrations to the retained isolated test database after scratch rehearsal and verified the migration status is up to date. The previously configured local database and public deployment were untouched.
- RLS catalog guard passed: 31 tenant tables use RLS and FORCE RLS; two platform/control tables are outside tenant RLS; seven SECURITY DEFINER functions and four application roles were audited. Tenant architecture guard passed for 40 tenant entry points.
- Full suite: 38 files, 135 tests passed, zero skipped (single worker; isolated test URLs only).
- `npx tsc --noEmit`: passed. `npm run lint`: 0 errors, 2 warnings (unused catch variable in contact-tags route; React Hook Form `watch()` compiler compatibility warning in bot settings).
- Prisma validation and migration status passed. Local production build and Docker Compose web/worker builds passed. Docker app and worker reported healthy; app returned the real browser history page.
- Browser retry: queued and recovered by restricted worker, persisted attempt/recovery records, duplicate retry returned 409, agent retry returned 403, and tenant B could not retrieve tenant A's execution.
- Responsive browser checks at 1440, 1024, 768, 390, and 320 CSS pixels found no document horizontal overflow. Expanded desktop/mobile timelines were captured and visually reviewed.

## Acceptance status

**Phase 6.3A.3 is not fully accepted yet.** Domain event integration, duplicate prevention, core retry browser flow, tenant checks, and responsive overflow checks pass. Remaining gaps:

1. Browser timeline fixture excludes AI execution, real confidence context, and knowledge source references; no paid provider was called.
2. Direct and circular loop policies have unit coverage, but this phase did not execute a persisted recursive chain through the worker or visually inspect its loop panel.
3. An ambiguous WhatsApp outbox send was not created in the browser fixture; the route guard remains covered by implementation and existing logic but this browser case is not verified.
4. Responsive verification checked history list/detail overflow and visual wrapping. It did not exhaust dialogs, dropdown interactions, loading/empty/error states, or canvas touch/keyboard behavior.

See [manual retry QA](MANUAL_RETRY_BROWSER_QA.md), [timeline QA](EXECUTION_TIMELINE_BROWSER_QA.md), [domain events](DOMAIN_EVENT_INTEGRATION.md), and [loop policy](WORKFLOW_LOOP_PREVENTION.md). Screenshots are under [phase6-3a3-browser-qa](phase6-3a3-browser-qa/).
