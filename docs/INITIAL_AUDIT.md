# Initial repository audit

Audit date: 2026-12-14 (Asia/Kolkata)

This document is a historical snapshot of the repository before the Phase 1.5, Phase 2, and Phase 3 changes recorded in `DEVELOPMENT_PROGRESS.md`. Findings below describe that initial code state, not the current implementation.

## Repository and license

- Source: `https://github.com/BuildWithAbid/whatsapp-ai-receptionist`
- Checked out commit: `81cf871b1123700f18069dc1043009e7b36413c8` (`Add roadmap, demo guide, and README screenshots`)
- License: Apache License 2.0. The root `LICENSE` grants commercial use, modification, and distribution subject to its terms. `NOTICE` attributes the project to Abid Ali and calls out third party components. Preserve these notices and review each dependency's license before redistribution.
- No uncommitted source changes were present after cloning.

## Stack and existing functionality

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4.
- Prisma 6 with PostgreSQL; Docker Compose supplies a local PostgreSQL 17 service.
- Auth.js 4 credentials authentication with bcrypt password hashing and JWT sessions.
- Zod validation, React Hook Form, Vitest, ESLint.
- The repository includes signup/sign-in, a single business workspace per user, business and bot settings, FAQs, dashboard, conversations, leads, booking requests, audit logs, a WhatsApp Cloud API webhook and outbound client, and an OpenAI-powered assistant with a simple FAQ/keyword fallback.
- Existing test files cover authentication and webhook schemas. CI runs Prisma generation, lint, tests, and a Next production build.

## Architecture and tenant isolation

`User` owns one `Business` (`ownerUserId` is unique). Business-owned tables carry `businessId`; workspace pages resolve the session business, and API routes use the business ID in the session rather than taking a tenant ID from request data. Webhook routing maps `metadata.phone_number_id` to a business. This is a useful single-owner MVP boundary, but it does not implement the requested organization/member model, roles, multiple businesses per account, or database Row Level Security. Prisma queries and the application server are the only tenant enforcement layer today. Message-to-conversation/business consistency is not enforced by a composite database constraint.

## WhatsApp and AI

- Webhook handshake and message normalization exist; inbound messages are deduplicated with the unique `channelMessageId` field; outbound status updates and text sends are implemented.
- `verifyWhatsAppSignature` accepts every request when `WHATSAPP_APP_SECRET` is empty. This is suitable only for local fixtures, not production. Status updates are matched globally by external message ID, and the callback has no persistent webhook event ledger.
- The outbound access token is one global environment variable, while the requested design needs credentials scoped to each business and encrypted at rest. The UI stores phone and account IDs, not tokens.
- AI calls OpenAI (`openai` package, default `gpt-4.1-mini`); it is not the requested zero-cost modular Cloudflare Workers AI provider. Without a key, the fallback only matches FAQ keywords and a few English booking/pricing/hour terms; Hindi and Hinglish behavior is not implemented or tested.
- The assistant includes FAQ context and fallback escalation, but there is no document, web, or product knowledge ingestion/retrieval pipeline. There is no model/provider abstraction.

## Missing requested product areas

Organizations and member invitations/roles; per-tenant encrypted WhatsApp credentials; Cloudflare Workers AI; contacts management; inbox search/unread/assignment/manual replies/AI pause; knowledge base beyond FAQs; website/PDF ingestion; explicit automation workflows; usage counters/limits; richer analytics; appointment availability validation; durable webhook event deduplication; persistent/distributed rate limiting; Supabase Auth/Postgres or RLS; database migration history; and the requested guides and operational reports are absent or partial.

## Security and reliability findings

1. **Critical production configuration:** webhook signature verification is optional and fails open when `WHATSAPP_APP_SECRET` is missing.
2. **Credential scope:** a global WhatsApp token cannot safely serve each tenant's own number/account. Error responses from Meta are logged and returned in service objects without redaction review.
3. **Rate limits:** auth and webhook throttling use an in-memory process map, so limits reset on restart and do not coordinate across instances.
4. **Webhook idempotency:** inbound message uniqueness is present, but duplicate checks and writes are not one transaction; concurrent deliveries can race. No durable webhook event record exists.
5. **External sends:** webhook processing calls AI and the Meta API inline, without a queue/outbox, retry policy, or guaranteed atomicity across database and network operations.
6. **Auth/package age:** Auth.js v4 is used; dependency audit reported known advisories in the installed version.
7. **No migrations checked in:** only `prisma/schema.prisma` exists; README defaults to `prisma db push`, and schema evolution is not tracked.
8. **Demo seed:** seed data includes example customer personal data and a default password. Keep this confined to explicit local demo use; do not seed production.

## Installation and dependency audit

- Environment: macOS 26.0.1, Apple Silicon (`arm64`); Node.js v22.23.4, npm 10.9.9, Git 2.54.0, Python 3.14.6, Docker 29.9.0; 181 GiB available at audit time.
- The repository declares Node `>=24`, while this machine has Node 22. Current Next.js package engine metadata allows Node >=20.9, but the repository's declared runtime contract is not met. Installation proceeded under Node 22; establish Node 24 before production CI parity or revise the engine only after confirming framework support.
- `npm ci` completed with the lockfile and installed 549 packages. npm reported 32 advisories: 3 critical, 13 high, 14 moderate, and 2 low. Direct affected dependencies include `next@16.2.3`, `next-auth@4.24.13`, `prisma@6.19.3` (via Prisma config advisories), `vitest@4.1.4`, and `zod@4.3.6`. npm indicates a non-major fix for Next, Auth.js, Vitest, and Zod; Prisma's suggested automatic fix is a major upgrade to 7.10.1. Do not run blanket `npm audit fix --force`; review compatible patches and Prisma's migration path separately.
- npm emitted `allow-scripts` warnings for Prisma, esbuild, sharp, and related native/build packages. Prisma client generation was explicitly run and succeeded. Review and allow only required install scripts when needed for build/runtime.
- No `.env` or credentials were present at initial inspection. No Meta, AI, or hosted database credentials are available in the repository.

## Recommendation

Use this repo as a practical UI and workflow prototype, retaining useful business/FAQ/conversation patterns. Before treating it as a commercial multi-tenant service, patch security advisories, require verified webhook signatures in production, move WhatsApp credentials to encrypted tenant-scoped storage, define organization membership and server-side role checks, add durable webhook idempotency and queue-safe send handling, and select a compliant database/auth/AI hosting configuration. Phase 1 establishes the baseline and local setup; these architectural changes should be delivered incrementally with migrations and tests.
