import { isGreeting } from "@/lib/ai/services/intent-detector";
import type { AIProvider, AIProviderInput, AIProviderResult } from "@/lib/ai/providers/ai-provider.interface";

function fallbackText(language: AIProviderInput["language"], message: string) {
  if (language === "hi") return "इस जानकारी के लिए हमारी टीम आपकी मदद करेगी। कृपया बताएं कि हम आपसे कब संपर्क करें।";
  if (language === "hinglish") return "Is jaankari ke liye hamari team aapki madad karegi. Aap chahen to apna sawaal thoda aur detail mein bhej sakte hain.";
  return message;
}

function bookingPrompt(language: AIProviderInput["language"]) {
  if (language === "hi") return "हम आपकी बुकिंग की जानकारी टीम तक पहुंचाएंगे। आपको कौन-सी सेवा चाहिए और कौन-सा दिन आपके लिए ठीक रहेगा?";
  if (language === "hinglish") return "Hum aapki booking request team tak bhejenge. Aapko kaunsi service chahiye aur kaunsa din theek rahega?";
  return "I can pass a booking request to the team. Which service do you need, and what day works for you?";
}

export class RulesProvider implements AIProvider {
  readonly name = "rules";
  readonly model = null;

  async generate(input: AIProviderInput): Promise<AIProviderResult> {
    const source = input.sources[0];
    let response: object;
    if (isGreeting(input.customerMessage) && input.sources.length === 0) {
      const greetings = {
        en: "Hello! How can I help you today?",
        hi: "नमस्ते! आज मैं आपकी किस तरह मदद कर सकता हूँ?",
        hinglish: "Namaste! Aaj main aapki kis tarah madad kar sakta hoon?",
      };
      response = { replyText: greetings[input.language], intent: "SUPPORT", confidence: 0.9, needsHumanFollowUp: false, reason: "greeting", leadData: null, bookingData: null, sourceChunkIds: [], language: input.language };
    } else if (input.intent === "BOOKING") {
      response = {
        replyText: bookingPrompt(input.language), intent: "BOOKING", confidence: 0.8,
        needsHumanFollowUp: true, reason: "booking_request_for_staff_review",
        leadData: null,
        bookingData: { name: input.customerName, serviceRequested: null, preferredDateText: null, preferredTimeText: null },
        sourceChunkIds: source ? [source.id] : [], language: input.language,
      };
    } else if (source && source.score >= 0.2 && input.language === "en") {
      const answer = source.content.trim().slice(0, input.maxReplyCharacters);
      response = { replyText: answer, intent: input.intent === "OTHER" ? "FAQ" : input.intent, confidence: Math.min(0.85, 0.5 + source.score / 2), needsHumanFollowUp: false, reason: "direct_business_source_match", leadData: null, bookingData: null, sourceChunkIds: [source.id], language: "en" };
    } else {
      response = { replyText: fallbackText(input.language, input.fallbackMessage), intent: input.intent, confidence: 0.2, needsHumanFollowUp: true, reason: "no_reliable_business_source", leadData: null, bookingData: null, sourceChunkIds: [], language: input.language };
    }
    return { responseText: JSON.stringify(response) };
  }
}
