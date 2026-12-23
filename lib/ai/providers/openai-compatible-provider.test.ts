import { describe, expect, it, vi } from "vitest";

import { AIProviderError } from "@/lib/ai/errors/ai-errors";
import { OpenAICompatibleProvider } from "@/lib/ai/providers/openai-compatible-provider";
import type { AIProviderInput } from "@/lib/ai/providers/ai-provider.interface";

const input: AIProviderInput = {
  systemPrompt: "sys",
  userPrompt: "user",
  customerMessage: "hi",
  language: "hinglish",
  intent: "FAQ",
  sources: [],
  fallbackMessage: "fallback",
  customerName: null,
  customerPhone: "+910000000000",
  maxReplyCharacters: 400,
  maxOutputTokens: 200,
};

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function provider(fetcher: typeof fetch) {
  return new OpenAICompatibleProvider({
    providerId: "groq",
    model: "qwen/qwen3.8-27b",
    baseUrl: "https://api.groq.com/openai/v1/",
    apiKey: "test-key",
    fetcher,
  });
}

describe("OpenAICompatibleProvider", () => {
  it("posts chat/completions with json_object and parses content + usage", async () => {
    const fetcher = vi.fn(async () =>
      jsonResponse(200, {
        choices: [{ message: { content: '{"replyText":"ok"}' } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    ) as unknown as typeof fetch;
    const result = await provider(fetcher).generate(input);
    expect(result.responseText).toBe('{"replyText":"ok"}');
    expect(result.promptTokens).toBe(10);
    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.model).toBe("qwen/qwen3.8-27b");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.max_tokens).toBeGreaterThanOrEqual(1024);
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer test-key" });
  });

  it("strips reasoning blocks and array content parts", async () => {
    const fetcher = vi.fn(async () =>
      jsonResponse(200, { choices: [{ message: { content: [{ text: "<think>secret plan</think>" }, { text: '{"replyText":"ok"}' }] } }] }),
    ) as unknown as typeof fetch;
    await expect(provider(fetcher).generate(input)).resolves.toMatchObject({ responseText: '{"replyText":"ok"}' });
  });

  it("retries once without response_format on 400", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(400, { error: { message: "response_format unsupported" } }))
      .mockResolvedValueOnce(jsonResponse(200, { choices: [{ message: { content: '{"replyText":"ok"}' } }] })) as unknown as typeof fetch;
    await expect(provider(fetcher).generate(input)).resolves.toMatchObject({ responseText: '{"replyText":"ok"}' });
    const secondBody = JSON.parse(((fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[1][1] as RequestInit).body as string);
    expect(secondBody.response_format).toBeUndefined();
  });

  it.each([
    [401, "groq_authentication", false],
    [429, "groq_rate_limited", true],
    [404, "groq_model_unavailable", false],
    [503, "groq_server_error", true],
  ])("maps HTTP %s to %s retryable=%s", async (status, code, retryable) => {
    const fetcher = vi.fn(async () => jsonResponse(status, { error: {} })) as unknown as typeof fetch;
    const error = await provider(fetcher).generate(input).catch((caught) => caught);
    expect(error).toBeInstanceOf(AIProviderError);
    expect(error.code).toBe(code);
    expect(error.retryable).toBe(retryable);
  });

  it("treats empty content as malformed (reasoning ate the budget)", async () => {
    const fetcher = vi.fn(async () => jsonResponse(200, { choices: [{ message: { content: "" } }] })) as unknown as typeof fetch;
    const error = await provider(fetcher).generate(input).catch((caught) => caught);
    expect(error.code).toBe("groq_malformed_response");
  });
});
