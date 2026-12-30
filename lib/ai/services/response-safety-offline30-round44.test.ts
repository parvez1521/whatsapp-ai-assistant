import { describe, expect, it } from "vitest";
import { stripInventedTaxClaim } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 44: facts tax par silent hon tab bhi model
// "GST included hai / 18% GST extra lagega / GST nahi lagta" invent
// kar deta tha. Per-direction grounding: grounded direction rehti
// hai, baaki pakki claim strip, price clause bachta hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askTax = "Price me GST included hai kya?";

describe("stripInventedTaxClaim", () => {
  it("strips invented GST-included, keeps price", () => {
    const out = stripInventedTaxClaim("Haircut Rs 299 hai. Price me GST included hai.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toMatch(/gst/i);
  });

  it("strips invented 18% GST extra clause, keeps price clause", () => {
    const out = stripInventedTaxClaim("Haircut Rs 299 hai, 18% GST alag se lagega.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toMatch(/gst|18%/i);
  });

  it("answers honestly when customer asked about GST", () => {
    const out = stripInventedTaxClaim("GST included hai.", askTax, facts);
    expect(out).not.toMatch(/included hai/i);
    expect(out).toContain("team check karke confirm karegi");
  });

  it("strips invented no-GST claim", () => {
    const out = stripInventedTaxClaim("GST nahi lagta, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/gst/i);
    expect(out).toContain("Rs 299");
  });

  it("strips wrong direction even when opposite direction is grounded", () => {
    const out = stripInventedTaxClaim("GST extra lagega. Haircut Rs 299 hai.", askTax, ["Sab prices me GST included hai."]);
    expect(out).not.toMatch(/extra/i);
    expect(out).toContain("Rs 299");
  });

  it("leaves grounded GST-included untouched", () => {
    const ok = "Price me GST included hai, haircut Rs 299 hai.";
    expect(stripInventedTaxClaim(ok, askTax, ["Prices me GST included hai."])).toBe(ok);
  });

  it("leaves GST bill mention untouched", () => {
    const ok = "GST bill milega, haircut Rs 299 hai.";
    expect(stripInventedTaxClaim(ok, askTax, ["GST invoice milta hai."])).toBe(ok);
  });

  it("GST invoice fact does not ground included claim", () => {
    const out = stripInventedTaxClaim("GST included hai. Haircut Rs 299 hai.", askTax, ["GST invoice milta hai."]);
    expect(out).not.toMatch(/included/i);
    expect(out).toContain("Rs 299");
  });

  it("leaves hedged team-confirm untouched", () => {
    const ok = "GST included hai ya nahi team confirm karegi.";
    expect(stripInventedTaxClaim(ok, askTax, facts)).toBe(ok);
  });

  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedTaxClaim("GST included hai, team booking confirm karegi.", askTax, facts);
    expect(out).not.toMatch(/included hai/i);
  });

  it("leaves plain price untouched", () => {
    const ok = "Haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedTaxClaim(ok, askPrice, facts)).toBe(ok);
  });

  it("english honest line", () => {
    const out = stripInventedTaxClaim("Taxes are extra on top of the price.", "Is tax included?", facts);
    expect(out).not.toMatch(/taxes are extra/i);
    expect(out).toContain("team will check and confirm");
  });

  it("negated included fact does not ground included", () => {
    const out = stripInventedTaxClaim("GST included hai. Haircut Rs 299 hai.", askTax, ["GST included nahi hai, alag se lagta hai."]);
    expect(out).not.toMatch(/included hai/i);
    expect(out).toContain("Rs 299");
  });
});
