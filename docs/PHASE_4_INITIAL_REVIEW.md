# Phase 4 initial review

Review date: 2026-12-14

## Repository state

- Next.js 16 App Router, React 19, TypeScript, Prisma 6, PostgreSQL, Auth.js membership-based workspaces, and Vitest.
- Phase 3 is present: encrypted per-channel Meta credentials, channel-scoped webhook routing, durable webhook event fingerprints, message status updates, and human inbox takeover.
- Prisma has four applied migrations through `20261214003000_human_inbox_takeover`. The current local PostgreSQL is 17.
- The current AI implementation is `lib/ai/receptionist.ts`: it directly imports the OpenAI SDK, sends one assembled FAQ/business prompt, parses JSON from text, and falls back to keyword checks when OpenAI is absent or errors. It does not retrieve document knowledge or record AI usage.
- `FAQ` and `BotSetting` are the only current business knowledge/configuration tables. FAQs are already business-scoped and can be preserved as a native source.
- Inbound WhatsApp processing in `lib/services/receptionist-service.ts` invokes AI synchronously after checking the business auto-reply and per-conversation human takeover flags. Leads and booking requests are persisted based on the AI decision; bookings are requests only, not confirmed appointments.
- Existing dashboard navigation exposes bot settings and FAQs to roles with their corresponding permissions. No knowledge document upload, playground, provider usage panel, or AI provider abstraction exists.
- `openai` is a direct runtime dependency and `OPENAI_API_KEY` / `OPENAI_MODEL` are environment settings. No other runtime module depends on the SDK.
- No PDF parser or pgvector package was a direct dependency. PostgreSQL full-text search is the initial retrieval path; the local PostgreSQL 17 reports no `vector` extension available, so no embedding model/vector storage is added in this phase.
- `pdfjs-dist@6.5.438` was added for required text-based PDF extraction. It is Apache-2.0, supports the repository's Node 24 runtime, and was reviewed with npm audit before use; OCR is out of scope.

## Current Cloudflare selection

Cloudflare's current catalog lists `@cf/zai-org/glm-4.7-flash` as a multilingual dialogue/instruction model supporting 100+ languages. Cloudflare's July 2026 free-plan changelog lists it among models available on Workers Free. `@cf/baai/bge-m3` is a multilingual embedding model, but vector storage will remain optional. The Cloudflare Free plan documents a shared 10,000-Neuron daily allocation and a UTC reset; application request limits are only an additional safeguard and are not a conversion to Neurons. See [Cloudflare model catalog](https://developers.cloudflare.com/workers-ai/models/), [GLM-4.7-Flash model page](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/), [BGE-M3 model page](https://developers.cloudflare.com/workers-ai/models/bge-m3/), and [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).

## Implementation plan

1. Add versioned business AI settings, knowledge documents/chunks, and daily/global usage accounting with additive migrations.
2. Add an AI provider contract, Cloudflare REST implementation, deterministic rules provider, mock provider, structured response schema, intent/language detection, context building, retrieval ranking, confidence checks, and usage reservations.
3. Add safe document CRUD and upload endpoints, PDF text extraction, content chunking, PostgreSQL full-text retrieval, FAQ participation, and tenant isolation tests.
4. Extend existing bot settings for language, tone, business description, instructions, greeting, fallback, and reply length; keep model choice server-configured so a tenant cannot select a paid provider/model.
5. Integrate the orchestrator into the existing WhatsApp pipeline without changing channel or webhook boundaries; make fallback and human handover safe.
6. Add a separate playground, workspace usage dashboard, and knowledge management UI; protect owner/admin actions and keep playground messages out of real conversation storage.
7. Remove the OpenAI package/config once no runtime references remain; document free-tier limits, model selection, security, and tests.
8. Back up the local database, rehearse migrations on a scratch database, apply locally, then run Prisma validation/generation, lint, type checks, tests, and production build.

No Cloudflare credentials were found in the checked-in environment template. Live provider verification will remain pending unless credentials are present in ignored local configuration.

## Completion update

The provider contract, Cloudflare REST provider, deterministic and mock providers, Zod response validation, business-scoped PostgreSQL full-text retrieval, text/PDF/Markdown/TXT knowledge management, AI usage caps and records, settings, test playground, and usage dashboard are implemented. OpenAI has been removed as a runtime dependency. The Phase 4 additive migration was rehearsed from a local backup and applied without resetting the local database. Automated test/build results are in `AI_TESTING_REPORT.md`. Live Cloudflare verification remains pending exact account credentials.
