# AI and Knowledge Browser QA

## Setup

The browser test used synthetic tenant A, a published incoming-message workflow, a synthetic customer, a connected test channel, and a tenant-specific Knowledge Base document with real persisted chunks. `AI_TEST_PROVIDER=deterministic` is allowed only outside production. It chooses a retrieved source chunk and returns a structured response that cites that chunk; it makes no Cloudflare request.

The editor simulation was run with `repair hours`. It returned the synthetic repair-hours response and source chunk `cmxr7core000hsgvsg4ofhvux` at retrieval score `0.858`. The actual message flow was also processed through the isolated worker and persisted as a successful automation execution.

## Persisted browser evidence

Execution `cmxr8b9o50004h6vsk7c2v940` is backed by the isolated database. Its AI step is `SUCCEEDED` and stores:

- The response preview and selected language (`en`).
- Deterministic provider and model metadata.
- Confidence (`0.91`) and its source.
- The actual Knowledge Base title, chunk ID, source type, and retrieval score.
- Ordered AI, lead-capture, notification, and completion steps with timestamps.

Execution history shows the AI result and source reference in the browser. Screenshots for the five viewport widths are in [phase6-3a4-browser-qa](phase6-3a4-browser-qa/).

The earlier failed fixture attempts remain visible in the synthetic execution history and are labeled `dead_letter`; they document the test setup failure and were not represented as successful AI runs. Synthetic tenant data is removed after the final report.
