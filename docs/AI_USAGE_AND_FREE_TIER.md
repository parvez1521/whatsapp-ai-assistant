# AI usage and free-tier controls

All organizations using this deployment share its Cloudflare account. The application keeps a UTC daily global counter and per-organization counter for Cloudflare generation reservations. Defaults are 1,000 global requests and 50 requests per organization each UTC day. Override with `CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP` and `CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP`.

These are conservative application request caps, not an estimate or guarantee of Cloudflare Neurons. Cloudflare Free currently documents a 10,000-Neuron daily allocation, but actual model costs vary. Provider-reported prompt tokens, completion tokens, or neurons are stored only when returned. Missing values are not estimated or presented as actual usage.

Quota exhaustion marks the global daily counter and blocks further provider attempts for the day. Cap/quota denials use deterministic FAQ matching when reliable; otherwise the assistant hands over to a human. Rules and playground generations are also logged, while the Cloudflare request counters specifically track reserved provider calls.

The dashboard shows today's generations, successful and failed requests, limits reached, average successful response time, global/org request counters, and provider quota state. A comma-separated `CLOUDFLARE_AI_USAGE_ADMIN_USER_IDS` allowlist enables the all-organization daily breakdown; ordinary workspace members only see their organization.

See the current [Cloudflare Workers AI pricing and free plan details](https://developers.cloudflare.com/workers-ai/platform/pricing/). Free eligibility, quota, and prices are subject to Cloudflare changes.
