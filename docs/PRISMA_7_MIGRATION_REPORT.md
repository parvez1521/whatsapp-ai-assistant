# Prisma 7 migration report

Date: 2026-12-14.

## Version and advisory result

- Before: `prisma@6.19.3`, `@prisma/client@6.19.3`.
- After: `prisma@7.10.1`, `@prisma/client@7.10.1`, `@prisma/adapter-pg@7.10.1`.
- Prisma 8 was available only as an 8.0.0 release candidate in npm's `latest` tag, so Prisma 7.10.1 was selected as the newest appropriate stable release. Prisma documents Prisma 7 as maintained and Prisma 6 as unsupported; see [release status](https://www.prisma.io/docs/orm/release-status).
- GHSA-ggr8-5vv4-36mx affects `deepmerge-ts <8.0.0`, fixed in 8.0.0. Prisma config 7.10.1 resolves `deepmerge-ts@8.0.2`.
- GHSA-7589-6fvf-x4pw affects `effect <=3.22.0`, fixed in 3.22.1. Prisma config 7.10.1 pins `effect@3.20.0`; the Prisma config advisory remains unless corrected. A narrowly scoped npm override pins `@prisma/config`'s Effect dependency to 3.22.1. The override was tested through Prisma validate/generate/migrate status/deploy, database migration, seed, the full app tests, and the production build.
- The former four audit rows were dependency roll-up entries. Current `npm audit` and `npm audit --omit=dev` both report zero vulnerabilities. The Prisma/`@prisma/config` audit rows disappeared when `deepmerge-ts` was patched and Prisma 7.10.1 was installed; Effect required the tested override. No audit finding is suppressed.

## Migration details

- Switched from `prisma-client-js` to `prisma-client` and explicit `generated/prisma` output; generated code is ignored and generated during setup/build.
- Added `prisma.config.ts` with explicit dotenv loading, schema, migration path, seed command, and `DIRECT_DATABASE_URL` for Prisma CLI operations.
- Added the official PostgreSQL `PrismaPg` adapter. Runtime uses `DATABASE_URL`; the worker process uses `WORKER_DATABASE_URL`; migrations use `DIRECT_DATABASE_URL`.
- Configured explicit pool caps (10 app, 4 worker), 5-second connection timeout, and 300-second idle timeout to avoid inheriting `pg`'s no-connection-timeout/short idle defaults.
- Updated runtime/type imports, seed initialization, scripts, CI, Docker builds, and removed the `db push` script. Prisma 7 migrate commands explicitly generate the client.

## Data and migration verification

- Saved `work/pre-phase5-1-prisma.dump` before changes.
- Restored it to a scratch PostgreSQL database and confirmed the existing migration history is current with Prisma 7; no migration was needed for the generator/adapter change.
- Separately created an empty scratch database, applied all seven existing migrations using `whatsapp_ai_migrator`, granted runtime/worker access, and verified the seed command using the runtime role.
- Applied the role ownership/grant transition to the local database after the scratch checks; local migration status remains up to date. No schema or business data migration was introduced in this phase.

## Verification

Prisma CLI/client 7.10.1, generation, validation, migration status, empty-database migration, seed, `npm audit`, `npm audit --omit=dev`, 19 test files / 63 tests under the restricted runtime role, 10 worker webhook/outbox tests under the worker role, TypeScript, ESLint, and Next production build passed. ESLint retains the existing React Hook Form compiler warning.

This migration follows the [official Prisma 6→7 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7). The Effect override is tied to a specific Prisma config dependency pin; re-check the override and audit after every Prisma config upgrade.
