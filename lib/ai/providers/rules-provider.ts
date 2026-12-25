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

const stopwords = new Set(["hai", "hain", "kya", "kitna", "kitne", "kitni", "ka", "ki", "ke", "mein", "me", "aur", "bhi", "toh", "to", "aap", "mera", "meri", "mujhe", "chahiye", "karna", "karwana", "batao", "bata", "do", "the", "is", "what", "how", "much", "for", "and", "please", "kal", "aaj", "parso", "baje", "shaam", "subah", "raat", "log", "logo", "hoga", "hogi", "milega", "lagega", "padega", "wala", "wali", "summary", "final"]);

/**
 * When every model provider is unavailable (quota/capacity), answer from the
 * retrieved business facts directly: pick the fact sentences that match the
 * customer's words instead of a generic "team will help" in every language.
 * Only sentences present in the sources are used, so nothing is invented.
 */
export function groundedFactAnswer(input: AIProviderInput): { text: string; sourceId: string } | null {
  const terms = [...new Set(input.customerMessage.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter((term) => term.length > 2 && !stopwords.has(term));
  if (!terms.length) return null;
  const wantsNumber = /\b(kitna|kitne|kitni|price|total|charge|fees|rent|advance|discount|percent|policy|cancel|refund|payment|upi|hours|timing|band|khula)\b/iu.test(input.customerMessage);
  const scored: { sentence: string; score: number; sourceId: string }[] = [];
  for (const source of input.sources) {
    if (source.score < 0.15) continue;
    for (const raw of source.content.split(/(?<=[.।])\s+/u)) {
      const sentence = raw.trim();
      if (sentence.length < 8 || sentence.length > 220) continue;
      const lower = sentence.toLowerCase();
      let score = terms.filter((term) => lower.includes(term)).length;
      if (score === 0) continue;
      if (wantsNumber && /\d/.test(sentence)) score += 1;
      scored.push({ sentence, score, sourceId: source.id });
    }
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  const picked: typeof scored = [];
  const seen = new Set<string>();
  for (const item of scored) {
    if (seen.has(item.sentence)) continue;
    seen.add(item.sentence);
    picked.push(item);
    if (picked.length >= 2) break;
  }
  const text = picked.map((item) => item.sentence).join(" ").slice(0, input.maxReplyCharacters);
  return text ? { text, sourceId: picked[0].sourceId } : null;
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
    } else {
      const grounded = groundedFactAnswer(input);
      if (grounded) {
        response = { replyText: grounded.text, intent: input.intent === "OTHER" ? "FAQ" : input.intent, confidence: 0.6, needsHumanFollowUp: false, reason: "grounded_fact_sentence_match", leadData: null, bookingData: null, sourceChunkIds: [grounded.sourceId], language: input.language };
      } else if (source && source.score >= 0.2 && input.language === "en") {
        const answer = source.content.trim().slice(0, input.maxReplyCharacters);
        response = { replyText: answer, intent: input.intent === "OTHER" ? "FAQ" : input.intent, confidence: Math.min(0.85, 0.5 + source.score / 2), needsHumanFollowUp: false, reason: "direct_business_source_match", leadData: null, bookingData: null, sourceChunkIds: [source.id], language: "en" };
      } else {
        response = { replyText: fallbackText(input.language, input.fallbackMessage), intent: input.intent, confidence: 0.2, needsHumanFollowUp: true, reason: "no_reliable_business_source", leadData: null, bookingData: null, sourceChunkIds: [], language: input.language };
      }
    }
    return { responseText: JSON.stringify(response) };
  }
}
