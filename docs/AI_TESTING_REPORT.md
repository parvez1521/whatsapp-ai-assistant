# Phase 4 AI testing report

This report records local automated checks only. Mocked provider results are not evidence of authenticated Cloudflare connectivity. No live Cloudflare API verification has been performed because the ignored local environment has no Cloudflare account ID or API token configured.

Coverage added for provider success/auth/quota/timeout/malformed handling, response grounding and action validation, language and intent detection, prompt trust boundaries, knowledge chunking and business-scoped enabled-source retrieval, PDF rejection, permission boundaries, and webhook AI bypass/takeover behavior. Tests mock Cloudflare calls and do not spend provider quota.

Final local results: Prisma validation and client generation passed; the additive Phase 4 migration passed on a restored scratch database and was applied locally; migration status is up to date; `npm test` passed 15 files / 54 tests; `npm run lint` passed with one React Hook Form React Compiler warning; `npx tsc --noEmit` passed; `npm run build` passed. The migration rehearsal restored the pre-change backup and verified all four new tables and both full-text indexes.

`npm audit` reports four high findings in the existing Prisma 6.19.3 → `@prisma/config` → `deepmerge-ts` / `effect` dependency path; `pdfjs-dist` has no current advisory in that audit. See `DEPENDENCY_SECURITY_AUDIT.md` for the Prisma upgrade tradeoff.

Live Workers AI is pending. Required values: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (Workers AI Read and Edit permission). The model can remain `@cf/zai-org/glm-4.7-flash` or be changed through server configuration.
