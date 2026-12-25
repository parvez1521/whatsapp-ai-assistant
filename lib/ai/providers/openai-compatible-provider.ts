import { AIProviderError } from "@/lib/ai/errors/ai-errors";
import type { AIProvider, AIProviderInput, AIProviderResult } from "@/lib/ai/providers/ai-provider.interface";

type ChatCompletionResponse = {
  choices?: Array<{ message?: { content?: unknown } }>;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  error?: { message?: unknown; code?: unknown };
};

function tokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function extractContent(payload: ChatCompletionResponse | null): string {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part && typeof (part as { text?: unknown }).text === "string" ? (part as { text: string }).text : ""))
      .join("");
  }
  return "";
}

/** Reasoning models (Qwen/GLM/GPT-OSS) sometimes leak <think> blocks. */
export function stripReasoningBlocks(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export type OpenAICompatibleProviderOptions = {
  providerId: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
};

/**
 * Generic OpenAI-compatible chat/completions provider used for every
 * free provider in the catalog except Cloudflare (native API).
 * Sends response_format json_object first and retries once without it
 * when a provider/model rejects that parameter (400/422).
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: OpenAICompatibleProviderOptions) {
    this.name = options.providerId;
    this.model = options.model;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.fetcher = options.fetcher ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  private mapError(status: number): AIProviderError {
    const id = this.name;
    if (status === 401 || status === 403) return new AIProviderError(`${id}_authentication`, false);
    if (status === 429) return new AIProviderError(`${id}_rate_limited`, true);
    if (status === 404) return new AIProviderError(`${id}_model_unavailable`, false);
    if (status === 413) return new AIProviderError(`${id}_input_too_large`, false);
    if (status >= 500) return new AIProviderError(`${id}_server_error`, true);
    return new AIProviderError(`${id}_http_${status}`, false);
  }

  private async request(input: AIProviderInput, withJsonFormat: boolean): Promise<Response> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
    if (this.name === "openrouter") headers["X-Title"] = "WhatsApp AI Business Assistant";
    try {
      return await this.fetcher(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: "system", content: input.systemPrompt },
            { role: "user", content: input.userPrompt },
          ],
          temperature: 0.2,
          // Reasoning models spend tokens thinking; the orchestrator's
          // reply-sized budget would truncate them into empty/invalid
          // JSON (seen in the Cloudflare Gemma/GPT-OSS benchmark).
          max_tokens: Math.max(1024, input.maxOutputTokens),
          ...(withJsonFormat ? { response_format: { type: "json_object" } } : {}),
          // Local Qwen models think by default and can spend the whole
          // token budget (and minutes of CPU) before answering; the
          // receptionist reply does not need chain-of-thought.
          ...(this.name === "ollama" ? { reasoning_effort: "none" } : {}),
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new AIProviderError(`${this.name}_timeout`, true);
      }
      throw new AIProviderError(`${this.name}_network_error`, true);
    }
  }

  async generate(input: AIProviderInput): Promise<AIProviderResult> {
    // HTTPS everywhere, except a local Ollama endpoint on this machine /
    // Docker host, which only serves plain HTTP.
    const localHttp = /^http:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal)(:\d+)?(\/|$)/.test(this.baseUrl);
    if (!this.apiKey.trim() || !this.model.trim() || !(/^https:\/\//.test(this.baseUrl) || localHttp)) {
      throw new AIProviderError(`${this.name}_configuration_missing`, false);
    }
    let response = await this.request(input, true);
    let payload = (await response.json().catch(() => null)) as ChatCompletionResponse | null;
    if (!response.ok && (response.status === 400 || response.status === 422)) {
      // Some free models reject response_format; retry once without it.
      response = await this.request(input, false);
      payload = (await response.json().catch(() => null)) as ChatCompletionResponse | null;
    }
    if (!response.ok) throw this.mapError(response.status);
    if (!payload) throw new AIProviderError(`${this.name}_malformed_response`, true);
    const responseText = stripReasoningBlocks(extractContent(payload));
    if (!responseText) throw new AIProviderError(`${this.name}_malformed_response`, true);
    return {
      responseText,
      promptTokens: tokenCount(payload.usage?.prompt_tokens),
      completionTokens: tokenCount(payload.usage?.completion_tokens),
    };
  }
}
