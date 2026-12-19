# Docker build and local Compose report — Phase 5.2

Date: 2026-12-15. This report covers local container verification only; it is not a deployment.

## Environment

- Docker CLI was installed (`docker` 29.9.0).
- The configured `colima` profile existed but was stopped. It was started in place without deleting or resetting its VM, containers, or volumes.
- Docker Compose CLI was missing. Installed the open-source Homebrew `docker-compose` plugin (version 5.8.1). The plugin is invoked with `docker-compose`; no Docker Desktop installation or subscription was used.
- The Docker daemon contained unrelated stopped `omnirush` containers and existing Supabase/anonymous volumes. They were not modified or deleted.
- Native PostgreSQL already occupied host port 5432 and a local Node app occupied port 3000. Compose now supports configurable loopback host ports; verification used project name `codex-phase52` and host ports 55432/33000. Its database volume is separate from the pre-existing volumes.

## Build and stack verification

- `docker-compose --env-file .env.compose --env-file work/docker-local.env -p codex-phase52 config --quiet`: passed.
- Built the web, worker, and migration target images. Prisma Client 7.10.1 generation and Next.js production compilation/type checking/static generation completed in the image build. Runtime images use the `node` user; app production dependencies omit `prisma` and `vitest`; worker production dependencies include `tsx` and omit the Prisma CLI.
- Inspected container settings: app is limited to 1 CPU / 1 GiB, worker to 1 CPU / 512 MiB; the worker has no published ports.
- Compose started PostgreSQL, completed migrations/grants, and started the app and worker. PostgreSQL and app health checks passed; GET `/` returned HTTP 200; worker heartbeat health check passed.
- The isolated database reports seven applied migrations. Migrator, runtime, and worker are not superusers or `BYPASSRLS`; only the migrator has `CREATEDB`; none has `CREATEROLE`. The migrator owns 21 public tables in this fresh database.
- The first worker SIGTERM attempt through npm exited with code 1. `Dockerfile.worker` now invokes `tsx` directly. Retest passed: the worker logged its SIGTERM handler and exited with code 0 after `docker stop --timeout 30`.
- The web image invokes Next directly so its SIGTERM cleanup can drain the server. The stopped container exited with 143, Next's signal-based exit code, before the stop timeout; the npm wrapper was removed.

The installed Homebrew Compose plugin is available as standalone `docker-compose`. Its plugin directory was not added to the user's Docker CLI configuration, so local instructions use `docker-compose` and do not modify `~/.docker/config.json`.

## Safety boundary

Do not run `down -v`, prune commands, or delete volumes. This temporary stack is isolated by Compose project name; its volume is retained after test containers stop. Test-generated native-database webhook rows are covered in `PHASE_5_2_AUDIT.md`.

