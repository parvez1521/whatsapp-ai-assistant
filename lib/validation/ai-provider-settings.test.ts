import { describe, expect, it } from "vitest";

import { aiProviderSettingInputSchema } from "@/lib/validation/ai-provider-settings";

describe("aiProviderSettingInputSchema", () => {
  it("accepts a catalog provider/model with a key", () => {
    const parsed = aiProviderSettingInputSchema.parse({
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKey: "AIza-test-key",
      enabled: true,
      priority: 10,
    });
    expect(parsed.provider).toBe("gemini");
  });

  it("rejects unknown providers, non-catalog models and bad priorities", () => {
    expect(
      aiProviderSettingInputSchema.safeParse({ provider: "mistral", model: "x", enabled: true, priority: 10 }).success,
    ).toBe(false);
    expect(
      aiProviderSettingInputSchema.safeParse({ provider: "gemini", model: "gpt-4o", enabled: true, priority: 10 }).success,
    ).toBe(false);
    expect(
      aiProviderSettingInputSchema.safeParse({ provider: "gemini", model: "gemini-3.5-flash-lite", enabled: true, priority: 0 }).success,
    ).toBe(false);
    expect(
      aiProviderSettingInputSchema.safeParse({ provider: "gemini", model: "gemini-3.5-flash-lite", enabled: true, priority: 1000 }).success,
    ).toBe(false);
  });

  it("rejects apiKey together with clearKey and too-short keys", () => {
    expect(
      aiProviderSettingInputSchema.safeParse({
        provider: "groq",
        model: "qwen/qwen3.8-27b",
        apiKey: "long-enough-key",
        clearKey: true,
        enabled: true,
        priority: 20,
      }).success,
    ).toBe(false);
    expect(
      aiProviderSettingInputSchema.safeParse({
        provider: "groq",
        model: "qwen/qwen3.8-27b",
        apiKey: "short",
        enabled: true,
        priority: 20,
      }).success,
    ).toBe(false);
  });
});
