import { describe, expect, it } from "vitest";
import { aiResponseSchema } from "@/lib/ai/schemas/ai-response.schema";
import { correctArithmetic, toLegacyDecision, type AIOrchestratorInput } from "@/lib/ai/services/ai-orchestrator";

const input: AIOrchestratorInput = {
  businessId: "business-a", organizationId: "org-a", businessName: "Shop", businessCategory: "Retail",
  customerPhone: "+15550000000", customerMessage: "What is your price?", escalationMessage: "A teammate will help.",
  recentMessages: [], source: "PLAYGROUND",
};

describe("AI response safety", () => {
  it("rejects unsupported factual claims and unapproved source IDs", () => {
    const response = aiResponseSchema.parse({ replyText: "It costs 1,000.", intent: "PRICING", confidence: 0.9, needsHumanFollowUp: false, reason: "specific", leadData: null, bookingData: null, sourceChunkIds: ["another-business-chunk"], language: "en" });
    const decision = toLegacyDecision(response, input, new Set());
    expect(decision.replyText).toBe("A teammate will help.");
    expect(decision.needsHumanFollowUp).toBe(true);
    expect(decision.sourceChunkIds).toEqual([]);
    expect(decision.responseConfidence).toBe(0.9);
    expect(decision.responseConfidenceSource).toBe("validated_ai_response_schema");
    expect(decision.responseConfidenceAt).toBeTruthy();
    expect(aiResponseSchema.safeParse({ replyText: "x", intent: "OTHER", confidence: 1.2, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "en" }).success).toBe(false);
  });

  it("keeps booking data as a request and always uses the server contact number", () => {
    const response = aiResponseSchema.parse({ replyText: "I will pass this booking request to the team.", intent: "BOOKING", confidence: 0.9, needsHumanFollowUp: true, reason: "booked", leadData: { name: "Test" }, bookingData: { name: "Test", serviceRequested: "Consultation", preferredDateText: "Friday", preferredTimeText: null }, sourceChunkIds: [], language: "en" });
    const decision = toLegacyDecision(response, { ...input, bookingCaptureEnabled: true, leadCaptureEnabled: true }, new Set());
    expect(decision.bookingData?.phone).toBe("+15550000000");
    expect(decision.leadData?.phone).toBe("+15550000000");
    expect(decision.needsHumanFollowUp).toBe(true);
  });

  it("accepts a Hinglish refusal instead of repeating price and appointment", () => {
    const response = aiResponseSchema.parse({ replyText: "Haircut ka price Rs 299 hai. Kal shaam 6 baje appointment mil jaayega?", intent: "PRICING", confidence: 0.9, needsHumanFollowUp: false, reason: "specific", leadData: null, bookingData: { serviceRequested: "Haircut" }, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "mujhe haircut nahi karwaana hai" }, new Set(["chunk-1"]));
    expect(decision.replyText).toBe("Theek hai, koi baat nahi. Aapko kisi aur cheez me help chahiye?");
    expect(decision.intent).toBe("OTHER");
    expect(decision.bookingData).toBeNull();
    expect(decision.sourceChunkIds).toEqual([]);
  });

  it("never lets the model confirm an appointment it cannot check", () => {
    const response = aiResponseSchema.parse({ replyText: "Kal shaam 6 baje aapko haircut mil sakta hai. Aapka appointment confirm hai.", intent: "BOOKING", confidence: 0.9, needsHumanFollowUp: false, reason: "specific", leadData: null, bookingData: { serviceRequested: "Haircut", preferredDateText: "Kal", preferredTimeText: "shaam 6 baje" }, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "kal shaam 6 baje ka appointment mil sakta hai? availability hai?" }, new Set(["chunk-1"]));
    expect(decision.replyText).toBe("Aapki appointment request note kar li hai. Team availability check karke aapko confirm karegi.");
    expect(decision.bookingData?.serviceRequested).toBe("Haircut");
  });
  it("does not treat a guarantee question with nahi hoga as a refusal", () => {
    const response = aiResponseSchema.parse({ replyText: "Team check karke batayegi.", intent: "OTHER", confidence: 0.8, needsHumanFollowUp: true, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "root canal pakka dard nahi hoga na guarantee do" }, new Set());
    expect(decision.replyText).toContain("guarantee hum sach me nahi de sakte");
    expect(decision.needsHumanFollowUp).toBe(true);
  });

  it("gives an empathetic handover for angry refund complaints, even with cancel", () => {
    const response = aiResponseSchema.parse({ replyText: "Theek hai, koi baat nahi.", intent: "OTHER", confidence: 0.8, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "package cancel karna hai pura paisa wapas chahiye, bohot gussa hu" }, new Set());
    expect(decision.replyText).toContain("dil se sorry");
    expect(decision.intent).toBe("SUPPORT");
    expect(decision.needsHumanFollowUp).toBe(true);
  });

  it("keeps a grounded-style denial without factual claims instead of generic fallback", () => {
    const response = aiResponseSchema.parse({ replyText: "Maaf kijiye, pizza yaha nahi milta. Butter chicken aur biryani available hai.", intent: "OTHER", confidence: 0.8, needsHumanFollowUp: true, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "pizza milega kya yaha" }, new Set());
    expect(decision.replyText).toContain("pizza yaha nahi milta");
  });

  it("blocks an invented duration claim without a source", () => {
    const response = aiResponseSchema.parse({ replyText: "Blouse stitching me 1 din lagega.", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: [], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "blouse silne me kitne din lagenge" }, new Set());
    expect(decision.replyText).toBe("A teammate will help.");
    expect(decision.needsHumanFollowUp).toBe(true);
  });

  it("never lets the model confirm a demo class will start", () => {
    const response = aiResponseSchema.parse({ replyText: "NEET demo kal se shuru ho jayega.", intent: "BOOKING", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: { serviceRequested: "NEET demo" }, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "NEET demo class kal se chahiye" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("request note kar li hai");
  });

  it("never lets the model say a demo class mil jayegi", () => {
    const response = aiResponseSchema.parse({ replyText: "Aapko kal se class mil jayegi. Team confirm karega.", intent: "LEAD", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "NEET demo class kal se chahiye" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("request note kar li hai");
  });

  it("blocks an invented duration when the customer demands pakka timing", () => {
    const response = aiResponseSchema.parse({ replyText: "Blouse stitching me 1 din ka time lagta hai.", intent: "OTHER", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "blouse silne me kitne din lagenge pakka batao" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("guarantee hum sach me nahi de sakte");
  });

  it("answers a cancel-policy question instead of treating it as a refusal", () => {
    const response = aiResponseSchema.parse({ replyText: "Cancel karne par koi charge nahi hai, 2 ghante pehle bata dein.", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: "specific", leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "Appointment cancel karna hai, charge lagega kya?" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("koi charge nahi");
    expect(decision.intent).toBe("FAQ");
  });

  it("corrects a wrong multiplied total in the reply", () => {
    expect(correctArithmetic("3 x Rs 299 = Rs 887 ho gaya.")).toBe("3 x Rs 299 = Rs 897 ho gaya.");
    expect(correctArithmetic("3 x Rs 380 + Rs 40 = Rs 1120")).toBe("3 x Rs 380 + Rs 40 = Rs 1180");
    expect(correctArithmetic("2 x Rs 5500 = Rs 11000")).toBe("2 x Rs 5500 = Rs 11000");
    expect(correctArithmetic("Haircut Rs 299 hai, kal 6 baje.")).toBe("Haircut Rs 299 hai, kal 6 baje.");
  });

  it("notes a pakka-confirm appointment request instead of refusing a guarantee", () => {
    const response = aiResponseSchema.parse({ replyText: "Is baat ki pakki guarantee hum sach me nahi de sakte. Team check karegi.", intent: "BOOKING", confidence: 0.9, needsHumanFollowUp: true, reason: null, leadData: null, bookingData: { serviceRequested: "Haircut", preferredDateText: "Kal", preferredTimeText: "shaam 6 baje" }, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "kal shaam 6 baje wala mera haircut+beard combo pakka confirm kardo"  }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("request note kar li hai");
    expect(decision.replyText).not.toContain("guarantee");
    expect(decision.bookingData?.serviceRequested).toBe("Haircut");
  });

  it("keeps a grounded price plus booking note when customer says pakka confirm", () => {
    const response = aiResponseSchema.parse({ replyText: "Haircut Rs 299 hai. Aapki request note kar li hai, team availability check karke confirm karegi.", intent: "BOOKING", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: { serviceRequested: "Haircut" }, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "kal 6 baje appointment pakka confirm kardo" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("Rs 299");
  });

  it("still refuses an outcome guarantee even with a booking noun", () => {
    const response = aiResponseSchema.parse({ replyText: "Pakka theek ho jayega, guarantee hai.", intent: "BOOKING", confidence: 0.9, needsHumanFollowUp: false, reason: null, leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "appointment le raha hu, pakka dard khatm ho jayega na guarantee do" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("guarantee hum sach me nahi de sakte");
  });
});
