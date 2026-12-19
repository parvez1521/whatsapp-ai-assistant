import { describe, expect, it } from "vitest";
import { aiResponseSchema } from "@/lib/ai/schemas/ai-response.schema";
import { DeterministicTestProvider } from "@/lib/ai/providers/deterministic-test-provider";
import type { AIProviderInput } from "@/lib/ai/providers/ai-provider.interface";

const input: AIProviderInput = {
  systemPrompt: "synthetic", userPrompt: "synthetic", customerMessage: "When are you open?", language: "en", intent: "FAQ",
  sources: [{ id: "actual-chunk-123", title: "Synthetic business hours", content: "Open weekdays from 09:00 to 17:00.", sourceType: "HOURS", score: 0.87 }],
  fallbackMessage: "Team follow up", customerName: null, customerPhone: "+15551230000", maxReplyCharacters: 400, maxOutputTokens: 200,
};

describe("deterministic browser QA AI provider", () => {
  it("returns structured grounded output tied only to a retrieved source", async () => {
    const result = await new DeterministicTestProvider().generate(input);
    const parsed = aiResponseSchema.parse(JSON.parse(result.responseText));
    expect(parsed.replyText).toContain("Open weekdays from 09:00 to 17:00");
    expect(parsed.sourceChunkIds).toEqual(["actual-chunk-123"]);
    expect(parsed.confidence).toBe(0.91);
    expect(parsed.language).toBe("en");
  });

  it("does not invent a knowledge source when retrieval is empty", async () => {
    const result = await new DeterministicTestProvider().generate({ ...input, sources: [] });
    const parsed = aiResponseSchema.parse(JSON.parse(result.responseText));
    expect(parsed.sourceChunkIds).toEqual([]);
    expect(parsed.needsHumanFollowUp).toBe(true);
  });
});
