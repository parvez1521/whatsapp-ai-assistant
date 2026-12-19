# Phase 6.3A.2 testing report

## Status: incomplete

The isolated database and final automated checks are healthy, and the requested AI response confidence field and business holiday schedules are implemented. The phase acceptance criteria are not met because durable domain event triggers and causal loop prevention remain unimplemented. Browser retry and end-to-end timeline verification are also incomplete.

## Final automated verification

| Check | Result |
| --- | --- |
| `npm run lint` | Passed with 0 errors and 2 existing warnings (unused catch variable; React Hook Form compiler memoization warning). |
| `npx tsc --noEmit` | Passed. |
| `npm test` | 35 files passed; 120 tests passed; zero skipped. Uses isolated runtime, worker, ingress, and migrator URLs. |
| `npm run build` | Passed; Next.js 16.5.1 production build. |
| `npx prisma validate` | Passed. |
| `npx prisma migrate status` | Up to date; all 33 migrations applied. |
| `npm run db:rls-architecture` | Passed: 30 tenant tables protected, two infrastructure/control tables classified outside tenant RLS, four roles/six SECURITY DEFINER functions audited. |
| `npm run db:architecture` | Passed: 10 transaction-bound repositories and 40 tenant entry points. |
| Restricted holiday integration test | Included in the 120-test full-suite run; owner writes, tenant separation, worker read-only, and AGENT write denial. |
| Docker Compose | Compose config/build succeeded; PostgreSQL, app, and worker health checks were healthy; app returned HTTP 200. App and worker were stopped gracefully afterward; isolated PostgreSQL volume retained. |

The first final test attempt was invalid because the live webhook worker competed with queue assertions, and a follow-up attempt omitted the ingress test URL. After stopping only the app/worker and setting the restricted ingress URL to the same isolated database, the complete suite passed. A recovery test's relation fetch was made explicitly ordered by persisted timestamp/id so its chronology assertion no longer depends on unspecified PostgreSQL row order.

## Browser QA completed

- Owner created an annual full-day synthetic holiday through **Settings → Holidays**. It appeared in the saved list and showed its annual date and description.
- Workflow list, starter-template flow, and workflow editor were opened as the synthetic owner. No WhatsApp channel was connected and no message was sent.
- Screenshots and viewport metrics are saved under [`docs/phase6-3a2-browser-qa`](phase6-3a2-browser-qa). Holiday manager and editor were reviewed at 1440, 1024, 768, 390, and 320px. Document/body widths did not overflow the viewport. At narrow widths the existing mobile navigation is horizontally scrollable.
- The synthetic owner, organization, holiday, and draft workflow were deleted after QA.

## Still incomplete

1. Eight durable domain triggers (`CONTACT_CREATED`, `LEAD_CREATED`, `BOOKING_REQUEST_CREATED`, `HUMAN_ASSISTANCE_REQUESTED`, `CONVERSATION_ASSIGNED`, `CONTACT_TAG_ADDED`, `CONTACT_TAG_REMOVED`, `CONVERSATION_STATUS_CHANGED`) and their event outbox/dispatch are not implemented.
2. Domain event causality, self/circular loop limits, `LOOP_DETECTED` persistence, and loop administrator notification are not implemented.
3. Manual retry was not exercised in a real browser against failed synthetic executions and real server responses.
4. The complete database-backed execution timeline was not exercised through a synthetic trigger-to-completion/failure run.
5. Responsive review did not cover all requested menus, dialogs, retry controls, timeline states, error/loading states, or keyboard interactions.
6. RLS for future event-processing records cannot be tested before those records exist.

Accordingly, Phase 6.3A.2 must remain marked **incomplete**. See the [environment audit](PHASE_6_3A_2_TEST_ENVIRONMENT_AUDIT.md), [event causality status](WORKFLOW_EVENT_CAUSALITY.md), and [RLS verification](RLS_INTEGRATION_VERIFICATION.md).
