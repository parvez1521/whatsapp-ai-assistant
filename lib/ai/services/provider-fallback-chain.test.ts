import { describe, expect, it } from "vitest";

import { AIProviderError } from "@/lib/ai/errors/ai-errors";
import { generateReceptionistDecision, type AIOrchestratorInput } from "@/lib/ai/services/ai-orchestrator";
import type { AIStorage, AIUsageWrite } from "@/lib/ai/services/ai-storage";
import type { AIProvider } from "@/lib/ai/providers/ai-provider.interface";

const input: AIOrchestratorInput = {
  businessId: "business-a",
  organizationId: "org-a",
  businessName: "Salon",
  businessCategory: "Salon",
  customerPhone: "+910000000000",
  customerMessage: "haircut ka price kya hai?",
  escalationMessage: "Team will help.",
  recentMessages: [],
  source: "PLAYGROUND",
};

function fakeStorage(records: AIUsageWrite[]): AIStorage {
  return {
    searchKnowledge: async () => [],
    reserve: async () => ({ dateKey: "2026-12-23", globalScope: "global", organizationScope: "org:org-a" }),
    record: async (record) => {
      records.push(record);
    },
    recordLimit: async () => {},
    loadProviderSettings: async () => [],
  };
}

const okProvider: AIProvider = {
  name: "groq",
  model: "qwen/qwen3.8-27b",
  generate: async () => ({
    responseText: JSON.stringify({
      replyText: "Haircut Rs 299 hai.",
      intent: "PRICING",
      confidence: 0.9,
      needsHumanFollowUp: false,
      reason: null,
      leadData: null,
      bookingData: null,
      sourceChunkIds: [],
      language: "hinglish",
    }),
  }),
};

describe("provider fallback chain in orchestrator", () => {
  it("falls through on rate limit and records provider/model/failures", async () => {
    const records: AIUsageWrite[] = [];
    const rateLimited: AIProvider = {
      name: "gemini",
      model: "gemini-3.5-flash-lite",
      generate: async () => {
        throw new AIProviderError("gemini_rate_limited", true);
      },
    };
    const decision = await generateReceptionistDecision(
      { ...input, providerChainOverride: [rateLimited, okProvider] },
      fakeStorage(records),
    );
    expect(decision.provider).toBe("groq");
    expect(decision.model).toBe("qwen/qwen3.8-27b");
    expect(decision.fallbackReason).toContain("gemini:gemini_rate_limited");
    expect(decision.providerChainFailures).toEqual(["gemini:gemini_rate_limited"]);
    expect(records.map((record) => `${record.provider}:${record.status}`)).toEqual([
      "gemini:ERROR",
      "groq:SUCCESS",
    ]);
  });

  it("falls through on invalid JSON to the next provider", async () => {
    const records: AIUsageWrite[] = [];
    const broken: AIProvider = {
      name: "gemini",
      model: "gemini-3.5-flash-lite",
      generate: async () => ({ responseText: "not json at all" }),
    };
    const decision = await generateReceptionistDecision(
      { ...input, providerChainOverride: [broken, okProvider] },
      fakeStorage(records),
    );
    expect(decision.provider).toBe("groq");
    expect(decision.providerChainFailures).toEqual(["gemini:invalid_structured_output"]);
  });

  it("uses rules last when every provider fails", async () => {
    const records: AIUsageWrite[] = [];
    const down: AIProvider = {
      name: "gemini",
      model: "gemini-3.5-flash-lite",
      generate: async () => {
        throw new AIProviderError("gemini_server_error", true);
      },
    };
    const decision = await generateReceptionistDecision(
      { ...input, providerChainOverride: [down] },
      fakeStorage(records),
    );
    expect(decision.provider).toBe("rules");
    expect(decision.model).toBeNull();
    expect(decision.fallbackReason).toContain("gemini:gemini_server_error");
  });
});
