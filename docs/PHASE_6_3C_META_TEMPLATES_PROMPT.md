# Phase 6.3C — Meta WhatsApp templates (owner authorised 2026-12-18)

Phase 6.3B is DONE (6.3B.1-6.3B.4, full suite 160/160). Owner is away
and authorised Muse to drive this project only, via Antigravity, to
full readiness. Work ONLY in this repo. Execute the sub-phases below
IN ORDER, one by one. After EACH sub-phase: run its tests + full suite
+ worker suite + db guards + lint + tsc + build, then update
docs/DEVELOPMENT_PROGRESS.md with exact numbers and a clear
DONE/BLOCKED status for that sub-phase, before starting the next.
If a sub-phase is blocked, record exactly why and stop; do not invent
template approval, do not weaken tests/RLS, do not skip ahead silently.

Current state (docs/WHATSAPP_TEMPLATE_INTEGRATION.md,
WHATSAPP_TEMPLATE_NODES.md): Cloud API channel + encrypted per-channel
credentials + transactional outbox support free-form text only. No
template catalog, no status sync, no component/parameter validation,
no opt-in ledger, no template outbox payload/node. No verified live
tenant template inventory or opt-in evidence exists here, so fixtures
must never be shown as APPROVED or sent. Meta rules: template needs
APPROVED status to send; templates are the only message type allowed
outside the 24h customer service window; status can change and is
queried from the tenant WABA Template API.

## 6.3C.1 Template catalog + status sync (fakes only)
- Prisma models (tenant-scoped, RLS + FORCE RLS like existing tenant
  tables): WhatsApp template catalog entry (channel/WABA reference,
  Meta template id, name, language, category, status
  APPROVED/PENDING/REJECTED/PAUSED/DISABLED, components JSON,
  last-synced-at, rejection reason), migration applied only to
  isolated 127.0.0.1:55439; update RLS catalog/guards counts honestly.
- Sync service behind an injectable Meta client interface: list
  templates from tenant WABA, upsert by (business, channel, name,
  language), record status changes. Production client uses existing
  encrypted per-channel credentials; tests use a fake client only,
  zero real Meta calls. Handle pagination, API errors (keep last known
  status, mark sync error honestly), and templates deleted at Meta
  (mark missing, never silently keep APPROVED).
- Tests: sync create/update/status-change, tenant isolation (RLS),
  AGENT write denial if consistent with existing settings policy,
  fake API failure leaves prior state + error recorded.

## 6.3C.2 Parameter validation + opt-in/window eligibility
- Pure validator: given catalog components + supplied parameters
  (header/body/button variables, media header types), verify count,
  order, non-empty, and type constraints; build the exact Meta
  template payload components. Unit tests: valid text/media/button
  params, missing/extra/empty params rejected with clear errors.
- Opt-in ledger model (tenant-scoped, RLS): contact, source,
  opted-in-at, opted-out-at, evidence note; service to record/check.
  Eligibility check: template send allowed only if template APPROVED
  + contact opted in and not opted out; free-form text only inside
  24h window (use existing conversation timestamps), template
  required outside it. Tests for each denial reason.

## 6.3C.3 Outbox template dispatch (fakes only)
- Extend transactional outbox payload to carry template messages
  (template name/language/components) alongside free-form text,
  keeping idempotency, lease/claim, retry, ambiguous-send and
  status-webhook reconciliation semantics unchanged.
- Worker dispatch builds Meta template payload via 6.3C.2 validator
  and re-checks APPROVED + opt-in at send time (status may have
  changed since queueing); denial fails the job with a clear reason,
  never falls back to free-form outside window.
- Tests with fake provider: queued template sends correct payload,
  status flip to PAUSED before dispatch blocks send, opt-out blocks
  send, duplicate dispatch stays idempotent, tenant isolation.

## 6.3C.4 Dashboard UI + workflow node
- Templates dashboard: list catalog with honest status/last-synced,
  sync-now action (fake in QA), template detail with components and
  parameter preview; opt-in status visible on contact/conversation.
  Never display fixtures as approved. English copy, minimal, existing
  design system. Responsive QA 1440/1024/768/390/320, inspect
  screenshots.
- Workflow node whatsapp.send_template: pick APPROVED template, map
  parameters from context variables, validated at publish and at
  runtime; ineligible (not approved / no opt-in) fails the node with
  a clear recorded reason. Tests with fakes only.

## Hard rules (never break)
- localhost:5432 is UNAUTHORISED: never connect/query/migrate/clean it.
- Only isolated DB 127.0.0.1:55439 with the existing fail-closed test
  guard; credentials never printed.
- No deploy, no push, no purchases, no new paid services.
- No docker prune of any kind beyond dangling-only already approved;
  check docker system df before any build, stop if free < 6 GB;
  temp image tags only, remove them after verification.
- Never weaken RLS, guards, or test assertions to pass.
- No real WhatsApp messages and no real Meta API calls; official
  Cloud API shape only, fakes in tests and QA.
- Work only inside this repo; touch nothing else on this Mac.
- Decisions only the owner can make (brand/pricing/deployment/beta/
  localhost:5432 cleanup/paid anything): record as BLOCKED in
  docs/DEVELOPMENT_PROGRESS.md and stop that sub-phase; do not decide.
