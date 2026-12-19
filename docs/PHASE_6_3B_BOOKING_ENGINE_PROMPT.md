# Phase 6.3B — Calendar-aware booking engine (owner authorised 2026-12-18)

Owner is away 4-5 hours and authorised Muse to drive this project only,
via Antigravity, to full readiness. Work ONLY in this repo. Execute the
sub-phases below IN ORDER, one by one. After EACH sub-phase: run its
tests + full suite + worker suite + db guards + lint + tsc + build,
then update docs/DEVELOPMENT_PROGRESS.md with exact numbers and a
clear DONE/BLOCKED status for that sub-phase, before starting the next.
If a sub-phase is blocked, record exactly why and stop; do not invent
availability, do not weaken tests/RLS, do not skip ahead silently.

Current state (docs/BOOKING_AVAILABILITY_ENGINE.md,
BOOKING_AUTOMATION_NODES.md): business timezone stored, working
days/hours free text, workflow nodes create/update pending
BookingRequest only, no structured schedule/duration/buffer/blocked
dates/slot calculator/conflict check/lock/calendar adapter.

## 6.3B.1 Structured schedule + slot calculator
- Prisma models (tenant-scoped, RLS + FORCE RLS like existing tenant
  tables): business weekly schedule (weekday, start/end local time,
  enabled), schedule exceptions (date, closed or custom hours, reason),
  booking settings (slot duration minutes, buffer minutes, minimum
  notice, maximum advance days, capacity per slot default 1).
- Migration(s) applied only to isolated 127.0.0.1:55439; update RLS
  catalog/guards counts honestly.
- Pure slot calculator service: given business timezone, schedule,
  exceptions, settings, existing confirmed bookings, and a date range,
  returns candidate slots. DST-aware (use a proper tz library already
  in deps or Intl; no new paid deps). Unit tests: normal week, closed
  day, exception override, buffer, min notice, max advance, DST
  transition day, capacity full.

## 6.3B.2 Conflict-safe confirmation
- Confirmed appointment model or BookingRequest extension keeping
  request vs confirmed appointment distinct (confirmationRequired
  semantics preserved for workflow-created requests).
- Confirm/reschedule/cancel service: conflict check + write serialized
  in one transaction (advisory lock or serializable + retry), so two
  concurrent confirmations for the last slot cannot both succeed.
  Tests: concurrent confirm race (exactly one wins), reschedule frees
  old slot, cancel frees slot, tenant isolation (RLS) for all new
  tables, cross-tenant confirm rejected.

## 6.3B.3 Dashboard UI
- Settings UI for weekly schedule, exceptions, booking settings
  (existing design system, English copy, minimal).
- Bookings dashboard: staff can see candidate slots for a request and
  confirm/reschedule/cancel against real availability; conflicts shown
  honestly. Responsive QA at 1440/1024/768/390/320 like prior phases;
  inspect screenshots.

## 6.3B.4 Workflow + AI integration (no real WhatsApp)
- Booking workflow nodes can offer real candidate slots and create a
  request tied to a chosen slot; still staff-confirmation unless the
  business setting explicitly enables auto-confirm, and auto-confirm
  must go through the same conflict-safe service.
- In-app notification on new request/confirmation/cancellation.
- Tests with fakes only; no real Meta/WhatsApp/Cloudflare calls.

## Hard rules (never break)
- localhost:5432 is UNAUTHORISED: never connect/query/migrate/clean it.
- Only isolated DB 127.0.0.1:55439 with the existing fail-closed test
  guard; credentials never printed.
- No deploy, no push, no purchases, no new paid services.
- No docker prune of any kind beyond dangling-only already approved;
  check docker system df before any build, stop if free < 6 GB;
  temp image tags only, remove them after verification.
- Never weaken RLS, guards, or test assertions to pass.
- No real WhatsApp messages; official Cloud API only, fakes in tests.
- Work only inside this repo; touch nothing else on this Mac.
