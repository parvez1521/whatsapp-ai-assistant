import { describe, expect, it } from "vitest";
import { appendMinimumOrderLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 23: minimum-order ask + rule in facts, generic reply.
const facts = [
  "Minimum order Rs 499 hai, usse kam par order nahi hota.",
  "Rs 1000 se kam total par delivery charge Rs 99 lagta hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("minimum order: generic reply rescue", () => {
  it("replaces a generic team line with the minimum", () => {
    const out = appendMinimumOrderLine("Team check karke bata degi.", "Bhai minimum order kitna hai?", facts);
    expect(out).toContain("Rs 499");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendMinimumOrderLine("Biryani Rs 350 ki hai.", "Minimum order kitna hai?", facts);
    expect(out).toContain("Rs 350");
    expect(out).toContain("Rs 499");
  });
  it("answers English minimum ask in English", () => {
    const out = appendMinimumOrderLine("The team will check and confirm.", "What is the minimum order?", facts);
    expect(out).toContain("Minimum order:");
    expect(out).toContain("Rs 499");
  });
  it("states an honest no-minimum fact", () => {
    const out = appendMinimumOrderLine("Team bata degi.", "Minimum order hai kya?", ["Koi minimum order nahi hai, chhota order bhi chalega."]);
    expect(out).toContain("minimum order nahi");
  });
  it("handles kam-se-kam phrasing", () => {
    const out = appendMinimumOrderLine("Jaankari nahi hai.", "Kam se kam kitne ka order karna padega?", facts);
    expect(out).toContain("Rs 499");
  });
  it("leaves a reply already stating the minimum untouched", () => {
    const reply = "Minimum order Rs 499 hai.";
    expect(appendMinimumOrderLine(reply, "Minimum order kitna hai?", facts)).toBe(reply);
  });
  it("never substitutes a delivery-charge threshold for a minimum", () => {
    const reply = "Team bata degi.";
    expect(appendMinimumOrderLine(reply, "Minimum order kitna hai?", ["Rs 1000 se kam total par delivery charge Rs 99 lagta hai."])).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendMinimumOrderLine(reply, "Minimum order ke naam par fraud hai, complaint hai!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no minimum rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendMinimumOrderLine(reply, "Minimum order kitna hai?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores a plain price ask", () => {
    const reply = "Rs 299 hai.";
    expect(appendMinimumOrderLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });
  it("ignores a delivery-charge ask", () => {
    const reply = "Delivery charge Rs 99 hai.";
    expect(appendMinimumOrderLine(reply, "Delivery charge kitna lagega?", facts)).toBe(reply);
  });
  it("handles minimum billing phrasing", () => {
    const out = appendMinimumOrderLine("Team confirm karke bata degi.", "Minimum billing kitni hai?", ["Minimum billing Rs 999 hai."]);
    expect(out).toContain("Rs 999");
  });
});
