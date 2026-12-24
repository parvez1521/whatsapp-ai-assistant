import { describe, expect, it } from "vitest";
import { aiResponseSchema } from "@/lib/ai/schemas/ai-response.schema";
import { replyAmountsGrounded, toLegacyDecision, type AIOrchestratorInput } from "@/lib/ai/services/ai-orchestrator";

const input: AIOrchestratorInput = {
  businessId: "business-a", organizationId: "org-a", businessName: "Shop", businessCategory: "Retail",
  customerPhone: "+15550000000", customerMessage: "What is your price?", escalationMessage: "A teammate will help.",
  recentMessages: [], source: "PLAYGROUND",
};
const facts = ["Cleaning Rs 1200, X-ray Rs 300, PT Rs 8000 per month, monthly Rs 1500, yearly Rs 10000"];

describe("long-chat response safety", () => {
  it("grounds listed prices and their totals even without cited sources", () => {
    expect(replyAmountsGrounded("Cleaning Rs 1200 + X-ray Rs 300 = Rs 1500", facts)).toBe(true);
    expect(replyAmountsGrounded("2 x Rs 1200 = Rs 2400", facts)).toBe(true);
    expect(replyAmountsGrounded("Total Rs 9999 hai", facts)).toBe(false);
    const response = aiResponseSchema.parse({ replyText: "Dono ki cleaning 2 x Rs 1200 = Rs 2400 hogi.", intent: "PRICING", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "hum dono ki cleaning ka total kitna hoga?" }, new Set(), facts);
    expect(decision.replyText).toContain("Rs 2400");
  });

  it("answers a refund policy question instead of angry handover", () => {
    const response = aiResponseSchema.parse({ replyText: "Admission ke 7 din ke andar cancel to fees wapas mil jati hai.", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "Admission ke baad mann badal gaya to paisa wapas milega kya?" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("7 din");
    expect(decision.intent).toBe("FAQ");
  });

  it("answers a cancel advance policy question instead of treating it as refusal", () => {
    const response = aiResponseSchema.parse({ replyText: "Bulk order 1 din pehle cancel to advance wapas mil jata hai.", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "Order cancel karna pade to advance wapas milega kya?" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("advance wapas");
  });

  it("keeps a batch-time answer that ends with team will confirm", () => {
    const response = aiResponseSchema.parse({ replyText: "Batch shaam 4 se 9 baje tak hota hai. Demo class ke liye team confirm karegi.", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "Batch ka time kya hai?" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("4 se 9");
  });

  it("keeps an empathetic model reply that answers the return policy", () => {
    const response = aiResponseSchema.parse({ replyText: "Sorry Kamla ji, kharab dal 2 din ke andar badal dete hain.", intent: "SUPPORT", confidence: 0.9, needsHumanFollowUp: true, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "Pichli baar dal kharab nikli thi, badal doge kya? Gussa aaya tha mujhe." }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("badal dete hain");
    expect(decision.needsHumanFollowUp).toBe(true); 
  });
});
