import { describe, expect, it } from "vitest";
import { aiResponseSchema } from "@/lib/ai/schemas/ai-response.schema";
import { toLegacyDecision, type AIOrchestratorInput } from "@/lib/ai/services/ai-orchestrator";
import { groundedFactAnswer } from "@/lib/ai/providers/rules-provider";
import type { AIProviderInput } from "@/lib/ai/providers/ai-provider.interface";

const input: AIOrchestratorInput = {
  businessId: "business-a", organizationId: "org-a", businessName: "Shop", businessCategory: "Retail",
  customerPhone: "+15550000000", customerMessage: "What is your price?", escalationMessage: "A teammate will help.",
  fallbackMessage: "Maaf kijiye, team jald jawab degi.",
  recentMessages: [], source: "PLAYGROUND",
};

function decision(replyText: string, customerMessage: string, factTexts: string[] = []) {
  const response = aiResponseSchema.parse({
    replyText, intent: "PRICING", confidence: 0.9, needsHumanFollowUp: false, reason: null,
    leadData: null, bookingData: null, sourceChunkIds: [], language: "hinglish",
  });
  return toLegacyDecision(response, { ...input, customerMessage }, new Set(), factTexts);
}

describe("100-task fixes: decline guard false triggers", () => {
  it("cancel-policy summary is answered, not treated as a decline", () => {
    const d = decision(
      "Cancel policy: 24 ghante pehle cancel par advance wapas, usse kam par 50 percent charge lagta hai.",
      "Summary bata do cancel policy ki ek line me.",
      ["Booking cancel 24 ghante se zyada pehle karne par advance poora wapas milta hai; 24 ghante se kam time par cancel karne par 50 percent charge lagta hai."],
    );
    expect(d.replyText).toContain("24 ghante");
    expect(d.replyText).not.toContain("koi baat nahi");
  });

  it("dropping an old detail and asking the final summary is not a decline", () => {
    const d = decision(
      "Final ye hai: aaj shaam 7 baje, 2 log, beard trim. Total Rs 298 hoga. Team confirm karegi.",
      "Purani wali kal 5 baje haircut wali baat cancel samjho. Ab final kya hai, summary do.",
      ["Beard trim Rs 149"],
    );
    expect(d.replyText).toContain("298");
    expect(d.replyText).not.toContain("koi baat nahi");
  });

  it("'estimate nahi chahiye, exact batao' still gets the price", () => {
    const d = decision(
      "Chicken biryani Rs 350 ki hai.",
      "Chicken biryani ka final pakka price batao, estimate nahi chahiye, exact batao abhi.",
      ["Chicken biryani Rs 350"],
    );
    expect(d.replyText).toContain("350");
  });

  it("a plain refusal is still accepted as a decline", () => {
    const d = decision(
      "Adult haircut Rs 299 ka hai, kal aa jaiye.",
      "Nahi bhai, mujhe abhi haircut nahi karwana hai, rehne do.",
      ["Adult haircut Rs 299"],
    );
    expect(d.replyText).toContain("koi baat nahi");
    expect(d.replyText).not.toContain("299");
  });

  it("'cancel mat karo' keeps the booking instead of declining", () => {
    const d = decision(
      "Theek hai, booking waisi hi rakhi hai. Team confirm karegi.",
      "Theek hai cancel mat karo, booking waisi hi rakho. Ye sirf jaankari ke liye pucha tha.",
      [],
    );
    expect(d.replyText).toContain("rakhi hai");
  });
});

describe("100-task fixes: payment rescue", () => {
  it("answers UPI from facts when the model claims no payment information", () => {
    const d = decision(
      "Maaf kijiye, payment options ke baare me mere paas jankari nahi hai. Team jald bata degi.",
      "Payment UPI se ho jayega kya?",
      ["Payment UPI, card aur cash se hota hai."],
    );
    expect(d.replyText).toContain("UPI");
    expect(d.replyText).not.toContain("jankari nahi");
  });
});

describe("100-task fixes: rules grounded fallback", () => {
  const providerInput = (customerMessage: string): AIProviderInput => ({
    systemPrompt: "", userPrompt: "", customerPhone: "+15550000000",
    customerMessage,
    language: "hinglish",
    intent: "PRICING",
    sources: [{
      id: "src-1", title: "Bakery facts", sourceType: "TEXT", score: 0.6,
      content: "SweetCrumb Bakery, Vashi. Prices: Chocolate cake per kg Rs 600, Vanilla cake per kg Rs 500, Pastries box Rs 400. Payment UPI, card aur cash se hota hai. Monday band hai.",
    }],
    fallbackMessage: "Team jald jawab degi.",
    customerName: null,
    maxReplyCharacters: 400,
    maxOutputTokens: 200,
  });

  it("answers a Hinglish price question from fact sentences when providers are down", () => {
    const answer = groundedFactAnswer(providerInput("Chocolate cake, vanilla cake aur pastries box ke price batao"));
    expect(answer?.text).toContain("600");
    expect(answer?.sourceId).toBe("src-1");
  });

  it("answers a payment question from fact sentences", () => {
    const answer = groundedFactAnswer(providerInput("Payment UPI se ho jayega kya?"));
    expect(answer?.text).toContain("UPI");
  });

  it("returns null when no fact sentence matches", () => {
    expect(groundedFactAnswer(providerInput("Parking hai kya wahan par"))).toBeNull();
  });
});
