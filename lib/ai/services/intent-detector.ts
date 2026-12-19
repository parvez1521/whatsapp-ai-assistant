import type { AIResponse } from "@/lib/ai/schemas/ai-response.schema";

const romanHindi = new Set(["hai", "hain", "kya", "kaise", "kitna", "kitne", "kitni", "chahiye", "karna", "karoge", "mera", "meri", "aap", "mein", "ka", "ki", "ke", "haii"]);

export function detectLanguage(text: string): "en" | "hi" | "hinglish" {
  const hasDevanagari = /[\u0900-\u097f]/u.test(text);
  const words = new Set(text.toLowerCase().match(/[\p{L}]+/gu) ?? []);
  const hindiRomanCount = [...words].filter((word) => romanHindi.has(word)).length;
  if (hindiRomanCount >= 2 && hasDevanagari) return "hinglish";
  if (hasDevanagari) return "hi";
  if (hindiRomanCount >= 2) return "hinglish";
  return "en";
}

/** Heuristic confidence is intentionally conservative; it is not a model confidence. */
export function detectLanguageWithConfidence(text: string): { language: "en" | "hi" | "hinglish" | null; confidence: number | null; source: "SCRIPT_HEURISTIC" | "ROMAN_HINDI_HEURISTIC" | "UNKNOWN" } {
  const hasDevanagari = /[\u0900-\u097f]/u.test(text);
  const words = new Set(text.toLowerCase().match(/[\p{L}]+/gu) ?? []);
  const hindiRomanCount = [...words].filter((word) => romanHindi.has(word)).length;
  if (hasDevanagari) return { language: hindiRomanCount >= 2 ? "hinglish" : "hi", confidence: hindiRomanCount >= 2 ? 0.9 : 0.98, source: "SCRIPT_HEURISTIC" };
  if (hindiRomanCount >= 2) return { language: "hinglish", confidence: Math.min(0.9, 0.55 + hindiRomanCount * 0.1), source: "ROMAN_HINDI_HEURISTIC" };
  if (/^[\x00-\x7F\s\p{P}]+$/u.test(text) && /[a-z]/iu.test(text)) return { language: "en", confidence: 0.65, source: "UNKNOWN" };
  return { language: null, confidence: null, source: "UNKNOWN" };
}

export function preferredLanguage(preference: string, text: string): "en" | "hi" | "hinglish" {
  if (preference === "ENGLISH") return "en";
  if (preference === "HINDI") return "hi";
  if (preference === "HINGLISH") return "hinglish";
  return detectLanguage(text);
}

export function detectIntent(text: string): AIResponse["intent"] {
  const value = text.toLowerCase();
  if (/(book|booking|appointment|reserve|reservation|schedule|slot|बुक|अपॉइंटमेंट|आरक्षण|समय ले)/u.test(value)) return "BOOKING";
  if (/(price|pricing|cost|fee|rate|kitna|kitne|kitni|daam|kimat|कीमत|दाम|कितना|कितने)/u.test(value)) return "PRICING";
  if (/(service|services|product|menu|offer|available|सेवा|उत्पाद|मेन्यू|सुविधा)/u.test(value)) return "FAQ";
  if (/(name is|my name|mera naam|मेरा नाम|naam hai|interested|looking for|मुझे चाहिए|रुचि)/u.test(value)) return "LEAD";
  if (/(help|problem|issue|support|complaint|मदद|समस्या|शिकायत)/u.test(value)) return "SUPPORT";
  return "OTHER";
}

export function isGreeting(text: string) {
  return /^(hi|hello|hey|namaste|नमस्ते|हैलो|नमस्कार)[.!\s]*$/iu.test(text.trim());
}
