export class AIProviderError extends Error {
  constructor(readonly code: string, readonly retryable = false) {
    super("AI provider request failed.");
    this.name = "AIProviderError";
  }
}

export class AIUsageLimitError extends Error {
  constructor(readonly scope: "global" | "organization" | "provider") {
    super("AI usage limit reached.");
    this.name = "AIUsageLimitError";
  }
}
