import type { AIResponse } from "@/lib/ai/schemas/ai-response.schema";

export type AIProviderInput = {
  systemPrompt: string;
  userPrompt: string;
  customerMessage: string;
  language: "en" | "hi" | "hinglish";
  intent: AIResponse["intent"];
  sources: Array<{ id: string; title: string; content: string; sourceType: string; score: number }>;
  fallbackMessage: string;
  customerName: string | null;
  customerPhone: string;
  maxReplyCharacters: number;
  maxOutputTokens: number;
};

export type AIProviderResult = {
  responseText: string;
  promptTokens?: number;
  completionTokens?: number;
  reportedNeurons?: number;
};

export interface AIProvider {
  readonly name: string;
  readonly model: string | null;
  generate(input: AIProviderInput): Promise<AIProviderResult>;
}
