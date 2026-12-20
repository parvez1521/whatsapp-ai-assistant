import { describe, expect, it } from "vitest";
import { aiResponseSchema } from "@/lib/ai/schemas/ai-response.schema";
import { toLegacyDecision, type AIOrchestratorInput } from "@/lib/ai/services/ai-orchestrator";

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
  it("answers a cancel-policy question instead of treating it as a refusal", () => {
    const response = aiResponseSchema.parse({ replyText: "Cancel karne par koi charge nahi hai, 2 ghante pehle bata dein.", intent: "FAQ", confidence: 0.9, needsHumanFollowUp: false, reason: "specific", leadData: null, bookingData: null, sourceChunkIds: ["chunk-1"], language: "hinglish" });
    const decision = toLegacyDecision(response, { ...input, customerMessage: "Appointment cancel karna hai, charge lagega kya?" }, new Set(["chunk-1"]));
    expect(decision.replyText).toContain("koi charge nahi");
    expect(decision.intent).toBe("FAQ");
  });});
