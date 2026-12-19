import type { AIProvider, AIProviderInput, AIProviderResult } from "@/lib/ai/providers/ai-provider.interface";

export class MockAIProvider implements AIProvider {
  readonly name = "mock";
  readonly model = "mock-model";
  calls: AIProviderInput[] = [];

  constructor(
    private readonly result: AIProviderResult = {
    responseText: JSON.stringify({ replyText: "Mock reply", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "en" }),
    },
    private readonly failure?: Error,
  ) {}

  async generate(input: AIProviderInput) {
    this.calls.push(input);
    if (this.failure) throw this.failure;
    return this.result;
  }
}
