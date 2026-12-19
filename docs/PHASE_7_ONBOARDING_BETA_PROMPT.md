# Phase 7 — SaaS onboarding + beta readiness (owner authorised 2026-12-18)

Execute sub-phases IN ORDER, one by one. After EACH: full suite +
worker suite + db guards + lint + tsc + build (+ Playwright QA where
UI), then update docs/DEVELOPMENT_PROGRESS.md exact numbers +
DONE/BLOCKED before next. Blocked = record why and stop that sub-phase.

Owner decisions NOT made yet: final brand name, pricing, deployment
target, beta customers. Do NOT invent brand/pricing/deployment.
Use existing product name/config placeholders; pricing/limits must be
config-driven with clearly marked placeholder defaults, no fake
claims, no public deployment.

## 7.1 Guided onboarding flow
- Post-signup onboarding checklist/wizard: business profile + timezone,
  WhatsApp channel connect step (official Cloud API credential form
  with validation + test-connection using fakes in tests; never real
  Meta calls in tests), knowledge base first entries, booking schedule
  quick setup (reuse 6.3B), template sync step (reuse 6.3C, honest
  status), test conversation simulator step.
- Progress persisted per tenant (RLS), resumable, skippable steps
  marked honestly. English minimal UI, existing design system.
- Tests: onboarding state transitions, tenant isolation, resume.

## 7.2 Beta access + usage guardrails
- Invite-code beta gate (admin-generated codes, single/multi use,
  expiry, revocation) enforced at signup/onboarding; config flag to
  disable gate. RLS on new tables.
- Per-tenant usage counters + configurable limits (messages, AI
  replies, automations) with honest over-limit behaviour (queue/pause
  + in-app notice, never silent drop). Placeholder defaults in config.
- Tests: invite lifecycle, limit enforcement, tenant isolation.

## 7.3 Production readiness hardening (local only)
- Health/readiness endpoints (DB, worker heartbeat), structured error
  responses, request IDs, rate limiting on public/webhook/API routes,
  security headers, secret-redaction in logs.
- Backup/restore runbook + deployment checklist docs (no actual
  deploy): env vars list, migration order, rollback steps, Docker
  image build verification with temp tags (check free space first,
  remove temp images after).
- Tests for health, rate limit, headers; docs verified against code.

## 7.4 End-to-end beta journey QA
- Playwright E2E: signup -> invite -> onboarding -> KB -> schedule ->
  template catalog (fake sync) -> simulated conversation -> booking
  request -> confirm -> template send eligibility, all fakes/isolated
  DB. 5 viewports 1440/1024/768/390/320, screenshots inspected.
- Final full verification gate + DEVELOPMENT_PROGRESS summary of what
  remains owner-decision-only (brand, pricing, deployment, real Meta
  number/template approval, beta customers, localhost:5432 cleanup).

## Hard rules
- Only this repo; touch nothing else on this Mac.
- localhost:5432 UNAUTHORISED, never touch. Isolated 127.0.0.1:55439
  only, fail-closed guard, credentials never printed.
- No deploy, no push, no purchases, no paid services.
- No docker prune beyond dangling-only; free-space check before builds.
- Never weaken RLS/guards/tests. No real WhatsApp/Meta/Cloudflare
  calls in tests; fakes only.
