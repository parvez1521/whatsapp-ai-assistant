# Dependency security audit

Historical Phase 1.5 snapshot, 2026-12-14. The Phase 5.1 Prisma upgrade changed the lockfile and resolved the audit findings described below. See [`PRISMA_7_MIGRATION_REPORT.md`](./PRISMA_7_MIGRATION_REPORT.md) for current versions and re-run audit results.

## Direct package updates

| Package | Previous lock version | Updated version | Reason | Compatibility notes |
|---|---:|---:|---|---|
| `next` | 16.2.3 | 16.5.1 | Critical Next.js advisories, including denial of service, middleware bypass, cache issues, and RCE advisories | Same major; package engine is Node >=20.9; production build passes on Node 24 |
| `eslint-config-next` | 16.2.3 | 16.5.1 | Keep the framework lint config aligned with Next | Same major |
| `next-auth` | 4.24.13 | 4.24.15 | Critical Auth.js v4 advisories | Same v4 line; credentials flow remains in use |
| `zod` | 4.3.6 | 4.6.6 | Fixes oversized constrained collection memory exhaustion | Same major; existing schemas and tests pass |
| `vitest` | 4.1.4 | 4.1.12 | Fixes mock path traversal/code injection advisories | Same major; test suite passes |
| `@vitest/coverage-v8` | 4.1.4 | 4.1.12 | Keep coverage peer version aligned with Vitest | Same release |

`npm audit fix` then updated semver-compatible transitive packages. It was not run with `--force`. The Next patch also updates vulnerable transitive PostCSS and sharp paths; compatible fixes update packages such as cross-spawn, brace-expansion, js-yaml, browserslist, minimatch, and uuid.

## Advisories at the Phase 1.5 snapshot

The remaining four high findings are:

- `prisma@6.19.3` → `@prisma/config@6.19.3` → `deepmerge-ts@7.1.5` and `effect@3.21.0`.
- npm offers a fix by upgrading Prisma to 7.10.1, a major version change. The project uses Prisma 6.19.3 and its current schema/client setup. Prisma 7 requires a separately planned migration and runtime/client configuration review; it was not applied as an automatic security fix.
- `npm audit --omit=dev` still reports the same four findings because `@prisma/client@6.19.3` declares Prisma CLI as a peer dependency and npm includes it in the production graph. The advisory path is in Prisma CLI configuration dependencies, not in a server route; this is still a reported production-graph risk and is not classified as resolved.

At the time of this historical snapshot, no critical, moderate, or low findings remained and four high entries were open. After Phase 5.1, both full and production-only npm audits report zero vulnerabilities. Re-run audits for each release because advisory data changes over time.

## Runtime

The repository's `.nvmrc` pins Node 24.24.0, installed under the existing nvm manager. The system Node/Homebrew links and nvm default alias were not changed.
