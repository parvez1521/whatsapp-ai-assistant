# WhatsApp AI Business Assistant

Multi-tenant WhatsApp AI receptionist built on the official WhatsApp Cloud API, currently being integrated into **OpenDM**. Originally based on [BuildWithAbid/whatsapp-ai-receptionist](https://github.com/BuildWithAbid/whatsapp-ai-receptionist) and licensed under Apache-2.0 (see [LICENSE](./LICENSE), Copyright Abid Ali retained).

---

# WhatsApp AI Receptionist

Production-minded MVP for a multi-tenant SaaS that helps local businesses automate WhatsApp customer conversations for FAQs, lead capture, and booking requests.

[![CI](https://github.com/BuildWithAbid/whatsapp-ai-receptionist/actions/workflows/ci.yml/badge.svg)](https://github.com/BuildWithAbid/whatsapp-ai-receptionist/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

## Open Source Status

This repository is intentionally open source under the Apache License 2.0.

You can:

- use it commercially
- self-host it
- fork it
- modify it
- build products or agency offerings on top of it

You should still review the license, secure your own deployment, and comply with local privacy and messaging regulations.

## Stack

- Next.js 16 App Router
- TypeScript
- Tailwind CSS v4
- Prisma ORM + PostgreSQL
- Auth.js credentials authentication
- OpenAI API for structured AI decisions
- WhatsApp Cloud API webhook + outbound messaging
- Zod validation
- React Hook Form
- Docker

## Features

- Secure email/password sign-up and sign-in
- Organization workspaces with OWNER, ADMIN, and AGENT memberships
- Users can belong to multiple organizations and switch active workspaces
- Tenant-isolated data model using live organization membership and `businessId` scoped records
- Dashboard with:
  - total conversations
  - leads captured
  - booking requests
  - unanswered / human follow-up counts
- Business settings for:
  - profile
  - bot behavior
  - per-tenant WhatsApp channels
  - FAQ knowledge base
- WhatsApp Cloud API integration with:
  - verification handshake
  - fail-closed raw-body signature verification (requires `META_APP_SECRET`)
  - durable webhook event deduplication and channel routing
  - encrypted per-channel credentials, outbound messages, and delivery status updates
  - authorized human inbox replies
- OpenAI-powered assistant decisions with:
  - short WhatsApp-friendly responses
  - FAQ/context grounding
  - lead extraction
  - booking request extraction
  - human handoff escalation
- Basic audit-friendly logging and audit log table
- Dockerized local setup

## Community and Maintainer Docs

- [Contributing guide](./CONTRIBUTING.md)
- [Code of conduct](./CODE_OF_CONDUCT.md)
- [Security policy](./SECURITY.md)
- [Apache 2.0 license](./LICENSE)
- [Roadmap](./ROADMAP.md)
- [Demo deployment guide](./DEMO_DEPLOYMENT.md)

## Screenshots

### Landing page

![Landing page](./.github/assets/landing-page.png)

### Sign-in

![Sign-in page](./.github/assets/sign-in.png)

### Sign-up

![Sign-up page](./.github/assets/sign-up.png)

## Architecture Summary

### Application layers

- `app/`: App Router pages and route handlers
- `components/`: UI, forms, layout, and dashboard building blocks
- `lib/auth/`: Auth.js config, session helpers, password hashing
- `lib/services/`: tenant-safe business logic orchestration
- `lib/validation/`: Zod schemas for forms, API handlers, and webhook payloads
- `lib/whatsapp/`: Meta Cloud API provider, AES-256-GCM credential storage, channel service, and webhook normalization
- `lib/ai/`: prompt construction and AI decision generation
- `lib/logging/`: structured logger
- `prisma/`: schema and seed data

### Multi-tenant model

- Every business-owned record contains `businessId`
- All dashboard reads and mutations resolve the active business from the authenticated session
- Route handlers never accept tenant IDs from the client
- Webhook processing resolves `WhatsAppChannel` from `metadata.phone_number_id`
- Channel tokens are encrypted and scoped to channel and business; no global token fallback exists

### Auth model

- Auth.js credentials provider
- Passwords hashed with bcrypt
- JWT-backed sessions
- Protected workspace layout redirects unauthenticated users to `/sign-in`

## Database Models

- `User`
- `Organization`
- `OrganizationMember`
- `Business`
- `BotSetting`
- `FAQ`
- `Conversation`
- `Message`
- `Lead`
- `BookingRequest`
- `AuditLog`
- `WhatsAppChannel`
- `WebhookEvent`

## Webhook and AI Flow

1. Meta sends a webhook event to `POST /api/webhook/whatsapp`
2. The app requires and verifies `X-Hub-Signature-256` using `META_APP_SECRET` before parsing the body
3. The payload is normalized into inbound messages and status updates
4. The channel is resolved from `metadata.phone_number_id`
5. The app claims a durable SHA-256 request fingerprint and de-duplicates inbound message IDs
6. The inbound message is stored under the tenant conversation
7. Recent conversation history, business settings, and FAQs are assembled
8. The AI layer returns structured JSON:
   - `replyText`
   - `needsHumanFollowUp`
   - `leadData`
   - `bookingData`
9. Leads and booking requests are created or updated
10. If auto-reply is enabled, the app decrypts the selected channel token server-side, sends the reply, and stores the provider result
11. The conversation is marked `OPEN` or `NEEDS_HUMAN`

## Environment Variables

For WhatsApp setup, configure `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY`, `META_APP_SECRET`, and `WHATSAPP_WEBHOOK_VERIFY_TOKEN` on the server. Each workspace connects its own Phone Number ID, WABA ID, and access token from settings. See [WhatsApp integration](./docs/WHATSAPP_INTEGRATION.md) and [channel security](./docs/WHATSAPP_CHANNEL_SECURITY.md).

PostgreSQL RLS is not enabled. Current authorization uses live membership checks and scoped Prisma queries; see [architecture](./docs/ARCHITECTURE.md).

Copy `.env.example` to `.env` and fill in the values.

```bash
cp .env.example .env
```

Required:

- `DATABASE_URL`
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`

Optional but needed for live Cloudflare AI and full production behavior:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN` (Workers AI Read and Edit permission)
- `CLOUDFLARE_AI_TEXT_MODEL` (defaults to `@cf/meta/llama-3.1-8b-instruct-fast`)
- `CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP`
- `CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP`
- `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY`
- `META_APP_ID`
- `META_APP_SECRET`
- `META_GRAPH_API_VERSION`
- `APP_BASE_URL`
- `LOG_LEVEL`
- `RATE_LIMIT_WINDOW_MS`
- `RATE_LIMIT_MAX_AUTH_ATTEMPTS`
- `RATE_LIMIT_MAX_WEBHOOK_EVENTS`
- `SEED_OWNER_EMAIL`
- `SEED_OWNER_PASSWORD`

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Start PostgreSQL

Option A: Docker

```bash
docker-compose up -d postgres
```

Option B: use your own local or managed PostgreSQL instance.

### 3. Configure environment

Update `.env` with your PostgreSQL connection string and app secrets.

### 4. Generate Prisma client and apply migrations

```bash
npm run prisma:generate
npm run prisma:migrate:deploy
```

For a new local migration, use:

```bash
npm run prisma:migrate
```

The checked-in migration history includes an initial baseline and an additive organization/membership migration. Existing databases that were previously initialized with `prisma db push` should be backed up and baselined before running `prisma migrate deploy`; see `docs/MIGRATION_REPORT.md`.

### 5. Seed demo data

```bash
npm run prisma:seed
```

Demo credentials come from:

- `SEED_OWNER_EMAIL`
- `SEED_OWNER_PASSWORD`

### 6. Run the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## WhatsApp Cloud API Setup

1. Create a Meta app and enable WhatsApp Cloud API
2. Configure your webhook callback URL:
   - `GET /api/webhook/whatsapp` for verification
   - `POST /api/webhook/whatsapp` for events
3. Set the same verification token in Meta and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
4. Add the WhatsApp `phone_number_id` and `business_account_id` in the workspace settings page
5. Connect a WhatsApp channel in workspace settings; its token is stored encrypted per channel
6. Configure `META_APP_SECRET`; signed webhook delivery is required

## Cloudflare Workers AI Setup

1. Create a Cloudflare API token with Workers AI Read and Edit permission.
2. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` on the server.
3. Optionally override `CLOUDFLARE_AI_TEXT_MODEL` with a compatible Workers AI chat model.

Without Cloudflare credentials, the app uses deterministic business knowledge matching and human handover. It does not call a paid provider. See [Cloudflare AI setup](./docs/CLOUDFLARE_AI_SETUP.md), [architecture](./docs/AI_ARCHITECTURE.md), and [usage/free tier notes](./docs/AI_USAGE_AND_FREE_TIER.md).

## Quality Checks

Run:

```bash
npm run lint
npm run test
npm run build
```

## Docker

Build and run the whole stack:

```bash
docker-compose up --build
```

The compose file expects `.env` to exist.

## Suggested Deployment Path

### Recommended

- Frontend / app runtime: Vercel
- Database: Neon, Supabase Postgres, Railway Postgres, or RDS
- WhatsApp: Meta WhatsApp Cloud API
- Secrets: Vercel environment variables

### Container-based

- Build with the included `Dockerfile`
- Deploy to Fly.io, Railway, Render, ECS, or another container platform
- Point `DATABASE_URL` at a managed PostgreSQL instance

## Open-Source Usage Notes

- The repository is open source. Hosted operations are not included.
- Do not commit real credentials, tokens, customer data, or production logs.
- If you deploy this for real businesses, you are responsible for operational hardening, backups, privacy compliance, abuse prevention, and support.
- The current in-memory rate limiter is suitable for development and small single-instance deployments, not large distributed production traffic.

## How To Help

Useful contributions include:

- stronger tests around tenant isolation and webhook flows
- queue-based processing for webhook scalability
- better observability and metrics
- richer booking workflows
- member invitations and ownership transfer
- deployment guides for more hosting platforms

## Notes and MVP Boundaries

- One primary business profile per organization
- One primary WhatsApp number per business
- WhatsApp access tokens remain global; per-tenant encrypted channel credentials are a follow-on
- PostgreSQL RLS is not enabled; tenant authorization is enforced in server code and scoped Prisma queries
- Booking requests are not calendar-synced appointments
- AI escalation is the fallback when confidence is low or business data is incomplete
- Rate limiting is in-memory for MVP simplicity; replace it with a shared adapter before multi-instance production deployment

## License

Licensed under the Apache License 2.0. See [LICENSE](./LICENSE).
