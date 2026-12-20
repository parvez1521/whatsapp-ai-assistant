# AI architecture

The chatbot uses a server-only provider contract at `lib/ai/providers/ai-provider.interface.ts`. `CloudflareWorkersAIProvider` calls the Workers AI REST API; `RulesProvider` provides deterministic FAQ, greeting, booking-request, and safe-handover behavior; `MockAIProvider` supports tests. `lib/ai/services/ai-orchestrator.ts` retrieves business context, builds prompts, enforces request limits, validates model JSON with Zod, filters citations to retrieved IDs, records usage, and selects fallback behavior.

The WhatsApp service keeps Phase 3 channel resolution, webhook verification, deduplication, encrypted channel credentials, message persistence, and human takeover. It calls the orchestrator only after auto-reply and takeover checks. Booking records remain requests for staff review and are never confirmed by AI.

The provider model is server-configured; workspaces cannot select a provider or model. If Cloudflare credentials are absent, the deterministic provider is used. No paid provider fallback exists. Playground requests use the same tenant settings and accounting, but never persist into real conversation or WhatsApp tables.

Current text model: `@cf/meta/llama-3.1-8b-instruct-fast`, chosen on 2026-12-19 for low latency and clean structured JSON in Hinglish customer chats; the previous GLM default returned empty final content within the app token budget and silently fell back to rules replies. Embeddings are not used. The database does not have pgvector available, so retrieval uses tenant-scoped PostgreSQL full-text search plus lexical overlap ranking.
