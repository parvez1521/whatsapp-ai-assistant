# Phase 6.1 testing report

## Implemented in this pass

- Reused receptionist lead/booking upserts for workflow capture; added update nodes for current-conversation lead and booking records.
- Added conversation-state conditions (lead exists, booking exists, assigned, AI paused).
- Booking updates cannot set `CONFIRMED`; generated requests explicitly require staff confirmation.
- Added execution/step attempt counters and bounded webhook replay. Existing outbox idempotency prevents replay from creating duplicate customer messages, including when an outbox job is ambiguous.
- Corrected graph validation so handover/pause are terminal. All six starter templates validate; salon and real-estate/coaching use implemented booking/lead nodes.
- Fixed server environment import in client navigation and improved mobile navigation/canvas behavior.

## Verified

- `npm test` against the restored Phase 6.1 scratch database: 25 test files and 92 tests passed. This includes cross-tenant RLS, lead/booking create/update idempotency, outbox queueing, failed-step recovery, webhook ingress, and monotonic status updates.
- `npm run lint`: passes with one existing React Hook Form/React Compiler warning in `components/forms/bot-settings-form.tsx`.
- `npx tsc --noEmit --pretty false` and `npm run build`: passed.
- `npx prisma validate` and `npx prisma migrate status`: passed; local schema is up to date with 19 migrations.
- `npm run db:architecture` and `npm run db:rls-architecture`: passed. The catalog guard verified FORCE RLS on 22 tenant tables, audited 5 `SECURITY DEFINER` functions and 4 application roles, and recognized 2 platform/control tables without tenant RLS.
- `docker build -f Dockerfile -t whatsapp-ai-phase61-web .` and `docker build -f Dockerfile.worker -t whatsapp-ai-phase61-worker .`: both passed with the available legacy Docker builder.
- `docker-compose.yml` parses as YAML. Full Compose configuration validation could not run because the installed Docker CLI has no Compose subcommand/plugin (`docker compose config --quiet` returns `unknown flag: --quiet`, and `docker --help` lists no Compose command).
- The recovery attempt-counter migration was rehearsed on the restored scratch database and applied locally. The pre-migration backup remains at `/tmp/whatsapp-ai-phase61-pre-recovery.dump` (SHA-256 `fdfe82bc79c97eb59181a6fcff2ed8c752346a1bdeceda81457e5dee8cb69b22`).
- Browser QA covered listing, booking configuration, simulation, save, publish, activation, rollback, history empty state, and widths 1440/1024/768/390/320. The refreshed screenshots are in `docs/phase6-1-browser-qa/`; the narrowest viewport had no document-width overflow and the captured screens were visually reviewed.
- The temporary browser QA organization and user were removed after captures. No real WhatsApp sends or public deployment were performed.

## Not complete or verified

- No contact/tag data model, tag actions/filtering, internal note node, or assignment node.
- No Meta template inventory/status verification or template send. Requires tenant WABA inventory, verified credentials, live approval status, consent evidence, and outbox template payload support. See `WHATSAPP_TEMPLATE_NODES.md`.
- No lead/booking/tag/status/assignment event triggers or scheduler. Only inbound WhatsApp text trigger exists.
- Only keyword and four conversation-state conditions exist; no AND/OR builder or language/channel/opening-hours/knowledge-confidence filters.
- No real calendar availability, timezone-aware slot reservation, missing-field collection, booking notification, or appointment confirmation.
- Recovery is bounded and coupled to webhook replay; no independent sweeper/manual retry UI. AI calls may repeat after a crash before outbox commit; provider sends are not repeated when an outbox job exists or is ambiguous.
- Browser QA is manual and does not cover every keyboard/error/loading edge. Execution history empty state was checked; live execution history UI was not populated in browser.
- Compose configuration validation remains unavailable because this Docker CLI does not expose `docker compose` (`unknown flag: --quiet`, and no Compose command in `docker --help`).

Phase 6.1 remains in progress and must not be called complete. No public deployment was performed.
