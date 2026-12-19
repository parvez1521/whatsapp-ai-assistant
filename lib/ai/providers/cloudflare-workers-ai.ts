import { env } from "@/lib/env";
import { AIProviderError } from "@/lib/ai/errors/ai-errors";
import type { AIProvider, AIProviderInput, AIProviderResult } from "@/lib/ai/providers/ai-provider.interface";

type CloudflareResponse = {
  success?: boolean;
  result?: { response?: unknown; choices?: Array<{ message?: { content?: unknown } }>; usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; total_tokens?: unknown; neurons?: unknown } };
  errors?: Array<{ code?: unknown }>;
};

function tokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function mapProviderError(status: number, body: CloudflareResponse | null) {
  const code = body?.errors?.find((error) => typeof error.code === "number")?.code;
  if (code === 3036) return new AIProviderError("cloudflare_daily_quota", false);
  if (status === 401 || status === 403 || code === 10000) return new AIProviderError("cloudflare_authentication", false);
  if (status === 404 || code === 3042) return new AIProviderError("cloudflare_model_unavailable", false);
  if (status === 429 || code === 3040) return new AIProviderError("cloudflare_capacity", true);
  if (status === 413 || code === 3006) return new AIProviderError("cloudflare_input_too_large", false);
  if (status >= 500) return new AIProviderError("cloudflare_server_error", true);
  return new AIProviderError(`cloudflare_http_${status}`, false);
}

export class CloudflareWorkersAIProvider implements AIProvider {
  readonly name = "cloudflare-workers-ai";
  readonly model: string;

  constructor(
    private readonly fetcher: typeof fetch = fetch,
    private readonly accountId = env.CLOUDFLARE_ACCOUNT_ID,
    private readonly apiToken = env.CLOUDFLARE_API_TOKEN,
    model = env.CLOUDFLARE_AI_TEXT_MODEL,
    private readonly timeoutMs = env.CLOUDFLARE_AI_REQUEST_TIMEOUT_MS,
  ) {
    this.model = model;
  }

  static isConfigured() {
    return Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
  }

  async generate(input: AIProviderInput): Promise<AIProviderResult> {
    if (!this.accountId || !this.apiToken || !/^@cf\/[a-z0-9-]+\/[a-z0-9.-]+$/i.test(this.model)) {
      throw new AIProviderError("cloudflare_configuration_missing");
    }
    const modelPath = this.model.split("/").map(encodeURIComponent).join("/");
    let response: Response;
    try {
      response = await this.fetcher(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.accountId)}/ai/run/${modelPath}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: input.systemPrompt },
            { role: "user", content: input.userPrompt },
          ],
          max_tokens: input.maxOutputTokens,
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new AIProviderError("cloudflare_timeout", true);
      }
      throw new AIProviderError("cloudflare_network_error", true);
    }

    const payload = await response.json().catch(() => null) as CloudflareResponse | null;
    if (!response.ok || payload?.success === false) throw mapProviderError(response.status, payload);
    if (!payload) throw new AIProviderError("cloudflare_malformed_response");
    const rawResponse = payload?.result?.response ?? payload?.result?.choices?.[0]?.message?.content;
    const responseText = typeof rawResponse === "string" ? rawResponse : rawResponse && typeof rawResponse === "object" ? JSON.stringify(rawResponse) : "";
    if (!responseText.trim()) throw new AIProviderError("cloudflare_malformed_response");
    return {
      responseText,
      promptTokens: tokenCount(payload.result?.usage?.prompt_tokens),
      completionTokens: tokenCount(payload.result?.usage?.completion_tokens),
      reportedNeurons: tokenCount(payload.result?.usage?.neurons),
    };
  }
}
