# Local setup

## Prerequisites

- Node.js 24 or newer (the repository declares `node >=24` and `.nvmrc` pins 24.24.0). Run `nvm use` when using nvm, or install the pinned release with your Node version manager.
- npm 10 or newer.
- Docker Desktop or another Docker-compatible engine for the bundled PostgreSQL service, or a reachable PostgreSQL database.

## Install

```bash
npm ci
```

Copy `.env.example` to `.env`, `.env.migration.example` to `.env.migration`, and `.env.worker.example` to `.env.worker`. Set separate runtime, migrator, and worker URLs and a unique `NEXTAUTH_SECRET`; the app does not load the migration or worker credential files. Keep all local env files ignored.

```bash
npx prisma validate
npm run prisma:generate
```

For the bundled database and all app services, copy `.env.compose.example` to `.env.compose`, set independent random role passwords, then run `docker-compose --env-file .env.compose up --build`. Compose bootstraps roles on a fresh PostgreSQL volume and runs migrations/grants before starting the app and worker. Compose uses separate database URLs and does not pass migration/superuser credentials to the app or worker. Existing volumes need the documented ownership/grant transition; see `DATABASE_ROLES.md`.

For a host-run app and worker, use `localhost` URLs in the three role files and run `npm run prisma:migrate:deploy` followed by `npm run db:grant-runtime-roles`. Seed optional demo content with `npm run prisma:seed`; never use the sample owner password or seeded customer data in production.

Start the app with `npm run dev` and open `http://localhost:3000`.

## Verification commands

```bash
npm run lint
npm run test
npm run build
```

Review `FINAL_SECURITY_AUDIT.md`, `POSTGRES_RLS.md`, `DATABASE_ROLES.md`, and `PRIVATE_WORKER_DEPLOYMENT.md` before deployment. Do not use multi-tenant production data until the RLS/context blockers are closed.
