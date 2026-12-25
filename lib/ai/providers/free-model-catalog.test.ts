import { describe, expect, it } from "vitest";

import {
  FREE_MODEL_CATALOG,
  defaultModelFor,
  getFreeProvider,
  isCatalogModel,
} from "@/lib/ai/providers/free-model-catalog";

describe("free model catalog", () => {
  it("is quality-first ordered with unique providers and models", () => {
    expect(FREE_MODEL_CATALOG.map((provider) => provider.id)).toEqual([
      "gemini",
      "groq",
      "cloudflare",
      "ollama",
      "openrouter",
      "sambanova",
      "cerebras",
      "nvidia",
    ]);
    const priorities = FREE_MODEL_CATALOG.map((provider) => provider.priority);
    expect([...priorities].sort((a, b) => a - b)).toEqual(priorities);
    for (const provider of FREE_MODEL_CATALOG) {
      expect(provider.models.length).toBeGreaterThan(0);
      expect(new Set(provider.models.map((model) => model.id)).size).toBe(provider.models.length);
      expect(provider.signupUrl).toMatch(/^https:\/\//);
      if (provider.id === "ollama") expect(provider.baseUrl).toMatch(/^http:\/\/host\.docker\.internal/);
      else if (provider.id !== "cloudflare") expect(provider.baseUrl).toMatch(/^https:\/\//);
    }
  });

  it("has the verified models, limits and warnings", () => {
    expect(defaultModelFor("gemini")).toBe("gemini-3.5-flash-lite");
    expect(isCatalogModel("gemini", "gemini-3.8-flash")).toBe(true);
    expect(getFreeProvider("gemini")?.warnings.join(" ")).toMatch(/improve its models/);
    expect(defaultModelFor("groq")).toBe("qwen/qwen3.8-27b");
    // Benchmark winner is the Cloudflare default; Gemma stays listed with its warning.
    expect(defaultModelFor("cloudflare")).toBe("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
    expect(isCatalogModel("cloudflare", "@cf/google/gemma-4-26b-a4b-it")).toBe(true);
    expect(isCatalogModel("openrouter", "google/gemma-4-31b-it:free")).toBe(true);
    expect(isCatalogModel("sambanova", "gemma-4-31B-it")).toBe(true);
    expect(getFreeProvider("cerebras")?.warnings.join(" ")).toMatch(/trial-only/i);
    expect(getFreeProvider("nvidia")?.defaultDisabled).toBe(true);
    expect(getFreeProvider("ollama")?.defaultDisabled).toBe(true);
    expect(isCatalogModel("ollama", "qwen3.5:9b")).toBe(true);
    expect(getFreeProvider("nvidia")?.warnings.join(" ")).toMatch(/trial\/evaluation only/i);
    expect(isCatalogModel("mistral", "anything")).toBe(false);
    expect(isCatalogModel("gemini", "not-a-model")).toBe(false);
  });
});
