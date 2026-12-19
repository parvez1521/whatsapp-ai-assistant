import type { AIProvider, AIProviderInput, AIProviderResult } from "@/lib/ai/providers/ai-provider.interface";

/** Deterministic local QA provider. It can only be selected outside production via AI_TEST_PROVIDER. */
export class DeterministicTestProvider implements AIProvider {
  readonly name = "deterministic-test";
  readonly model = "knowledge-grounded-fixture-v1";

  async generate(input: AIProviderInput): Promise<AIProviderResult> {
    const source = input.sources.find((item) => item.id && item.score >= 0.15);
    const response = source
      ? `From ${source.title}: ${source.content.trim().slice(0, Math.max(80, Math.min(260, input.maxReplyCharacters - source.title.length - 12)))}`
      : "I could not find a verified business source for that question. A team member can help.";
    return {
      responseText: JSON.stringify({
        replyText: response.slice(0, input.maxReplyCharacters),
        intent: input.intent === "OTHER" ? "FAQ" : input.intent,
        confidence: source ? 0.91 : 0.25,
        needsHumanFollowUp: !source,
        reason: source ? "deterministic_qa_grounded_in_retrieved_source" : "deterministic_qa_no_relevant_source",
        leadData: null,
        bookingData: null,
        sourceChunkIds: source ? [source.id] : [],
        language: input.language,
      }),
      promptTokens: Math.ceil(input.userPrompt.length / 4),
      completionTokens: Math.ceil(response.length / 4),
    };
  }
}
