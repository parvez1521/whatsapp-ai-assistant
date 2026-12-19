# Cloudflare Workers AI setup

Configure these server-side variables:

```env
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_API_TOKEN=
CLOUDFLARE_AI_TEXT_MODEL=@cf/zai-org/glm-4.7-flash
```

Create a Cloudflare API token with Workers AI Read and Edit permission for the target account. The application sends authenticated JSON requests to `POST /accounts/{account_id}/ai/run/{model_name}`. Credentials are never returned to dashboard code. Set `CLOUDFLARE_AI_REQUEST_TIMEOUT_MS` (default 15 seconds) and application request caps to suit your deployment.

The selected model is a multilingual instruction model suitable for customer support and Cloudflare lists it as available on Workers Free. Free plan allocations and model availability can change; confirm current account eligibility and terms in [Cloudflare's REST API guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/), [API reference](https://developers.cloudflare.com/workers-ai/api-reference/), [model page](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/), and [pricing page](https://developers.cloudflare.com/workers-ai/platform/pricing/).

The app uses the response's reported token and neuron fields only when present. It handles auth, quota, model, capacity, payload, timeout, and malformed-response errors without logging provider response bodies or customer prompts. A provider failure invokes the rules fallback or human handover, never another paid provider.

Live integration is not verified until a real authenticated request succeeds. Do not put account credentials in client variables or commit `.env`.
