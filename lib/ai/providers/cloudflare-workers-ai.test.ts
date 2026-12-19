import { describe, expect, it, vi } from "vitest";
import { AIProviderError } from "@/lib/ai/errors/ai-errors";
import { CloudflareWorkersAIProvider } from "@/lib/ai/providers/cloudflare-workers-ai";

const input = { systemPrompt: "safe", userPrompt: "hello", customerMessage: "hello", language: "en" as const, intent: "OTHER" as const, sources: [], fallbackMessage: "help", customerName: null, customerPhone: "x", maxReplyCharacters: 400, maxOutputTokens: 128 };
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("Cloudflare Workers AI provider", () => {
  it("sends a server-authenticated request and parses the response", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ success: true, result: { response: "{}", usage: { prompt_tokens: 7, completion_tokens: 8, neurons: 9 } } }));
    const provider = new CloudflareWorkersAIProvider(fetcher as typeof fetch, "account", "secret", "@cf/zai-org/glm-4.7-flash", 1000);
    await expect(provider.generate(input)).resolves.toMatchObject({ responseText: "{}", promptTokens: 7, completionTokens: 8, reportedNeurons: 9 });
    const [, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer secret");
    expect(String(init.body)).toContain('"role":"system"');
  });

  it("maps authentication and quota failures without exposing provider bodies", async () => {
    const unauthorized = new CloudflareWorkersAIProvider(async () => response({ errors: [{ code: 10000 }] }, 403) as Response, "a", "b", "@cf/zai-org/glm-4.7-flash", 1000);
    await expect(unauthorized.generate(input)).rejects.toMatchObject({ code: "cloudflare_authentication" });
    const quota = new CloudflareWorkersAIProvider(async () => response({ errors: [{ code: 3036 }] }, 400) as Response, "a", "b", "@cf/zai-org/glm-4.7-flash", 1000);
    await expect(quota.generate(input)).rejects.toMatchObject({ code: "cloudflare_daily_quota" });
  });

  it("handles timeouts, malformed responses, and invalid model configuration", async () => {
    const timeout = new CloudflareWorkersAIProvider(async () => { throw new DOMException("timeout", "TimeoutError"); }, "a", "b", "@cf/zai-org/glm-4.7-flash", 1);
    await expect(timeout.generate(input)).rejects.toMatchObject({ code: "cloudflare_timeout" });
    const malformed = new CloudflareWorkersAIProvider(async () => response({ success: true, result: { response: null } }) as Response, "a", "b", "@cf/zai-org/glm-4.7-flash", 1000);
    await expect(malformed.generate(input)).rejects.toMatchObject({ code: "cloudflare_malformed_response" });
    const invalid = new CloudflareWorkersAIProvider(fetch, "a", "b", "untrusted-model-id", 1000);
    await expect(invalid.generate(input)).rejects.toBeInstanceOf(AIProviderError);
  });
});
