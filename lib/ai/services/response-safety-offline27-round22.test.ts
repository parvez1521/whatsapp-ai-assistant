import { describe, expect, it } from "vitest";
import { appendWarrantyLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 22: warranty period ask + term in facts, generic reply.
const facts = [
  "Mobile par 1 saal ki warranty milti hai, bill zaroori hai.",
  "Battery par 6 mahine ki guarantee hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("warranty: generic reply rescue", () => {
  it("replaces a generic team line with the warranty term", () => {
    const out = appendWarrantyLine("Team check karke bata degi.", "Bhai warranty kitni hai?", facts);
    expect(out).toContain("1 saal ki warranty");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendWarrantyLine("Mobile Rs 9999 ka hai.", "Guarantee card milega kya?", facts);
    expect(out).toContain("Rs 9999");
    expect(out).toContain("warranty");
  });
  it("answers English warranty ask in English", () => {
    const out = appendWarrantyLine("The team will check and confirm.", "How long is the warranty?", facts);
    expect(out).toContain("Warranty:");
    expect(out).toContain("1 saal");
  });
  it("states an honest no-warranty fact", () => {
    const out = appendWarrantyLine("Team bata degi.", "Warranty hai kya ispar?", ["Second-hand item par warranty nahi milti hai."]);
    expect(out).toContain("warranty nahi milti");
  });
  it("leaves a reply already stating the term untouched", () => {
    const reply = "Ispar 1 saal ki warranty hai.";
    expect(appendWarrantyLine(reply, "Warranty kitni hai?", facts)).toBe(reply);
  });
  it("does not treat an outcome guarantee demand as warranty", () => {
    const reply = "Team check karke bata degi.";
    expect(appendWarrantyLine(reply, "Result ki guarantee hai kya, pakka theek hoga?", facts)).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendWarrantyLine(reply, "Warranty wala phone kharab nikla, complaint hai!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no warranty rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendWarrantyLine(reply, "Warranty kitni hai?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores a plain price ask", () => {
    const reply = "Rs 299 hai.";
    expect(appendWarrantyLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });
  it("does not use a cannot-guarantee outcome fact as warranty", () => {
    const reply = "Team bata degi.";
    expect(appendWarrantyLine(reply, "Warranty kitni hai?", ["Hum result ki guarantee nahi de sakte."])).toBe(reply);
  });
  it("handles saal-phrased ask", () => {
    const out = appendWarrantyLine("Jaankari nahi hai.", "Kitne saal ki warranty milegi?", facts);
    expect(out).toContain("1 saal ki warranty");
  });
  it("handles mahine-phrased guarantee ask", () => {
    const out = appendWarrantyLine("Team confirm karke bata degi.", "Guarantee kitne mahine ki hai?", facts);
    expect(out).toContain("warranty");
  });
});
