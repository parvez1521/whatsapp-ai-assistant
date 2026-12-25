import { describe, expect, it } from "vitest";
import {
  appendAdvanceAmount,
  appendPerPersonTotal,
  correctArithmetic,
  stripEchoAndDuplicates,
} from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec round 4 guards: advance-aadha (5 fails), fraction percent,
// Ollama echo/duplicate sentences, per-person totals.
describe("advance amount from equation/current reply", () => {
  it("uses the last equation result from history when no 'total Rs' wording", () => {
    const out = appendAdvanceAmount(
      "Advance booking ke liye total ka 50 percent advance lagta hai, baaki kaam ke baad dena hota hai.",
      "Advance aadha abhi du to kitna dena hoga, baaki kab?",
      [{ role: "assistant", content: "2 x Rs 350 + 1 x Rs 280 = Rs 980 hoga." }],
    );
    expect(out).toContain("Rs 490");
  });
  it("uses a total stated in the current reply itself", () => {
    const out = appendAdvanceAmount(
      "Total Rs 980 hai, 50 percent advance lagta hai.",
      "Advance aadha kitna dena hoga?",
      [],
    );
    expect(out).toContain("Rs 490");
  });
  it("does not double-append when the advance amount is already stated", () => {
    const ok = "Total Rs 980 hai, advance Rs 490 dena hoga.";
    expect(appendAdvanceAmount(ok, "Advance aadha kitna dena hoga?", [])).toBe(ok);
    const ok2 = "Rs 490 advance dena hoga, baaki baad me.";
    expect(appendAdvanceAmount(ok2, "Advance aadha kitna dena hoga?", [])).toBe(ok2);
  });
  it("still refuses to guess when history mentions a discount", () => {
    const reply = "50 percent advance lagta hai.";
    const out = appendAdvanceAmount(reply, "Advance aadha kitna dena hoga?", [
      { role: "assistant", content: "Discount ke baad total Rs 882 hoga." },
    ]);
    expect(out).toBe(reply);
  });
});

describe("fraction percent arithmetic", () => {
  it("corrects 50/100 * Rs 9900 = Rs 990000 slip", () => {
    const out = correctArithmetic("Aapka total Rs 9900 hai. 50 percent advance, to advance: 50/100 * Rs 9900 = Rs 990000 hoga.");
    expect(out).toContain("= Rs 4950");
    expect(out).not.toContain("990000");
  });
  it("leaves correct fraction math untouched", () => {
    const ok = "Advance: 50/100 * Rs 9900 = Rs 4950 hoga.";
    expect(correctArithmetic(ok)).toBe(ok);
  });
});

describe("echo and duplicate sentences", () => {
  it("strips the customer's question echoed back as a sentence", () => {
    const out = stripEchoAndDuplicates(
      "Theek hai, maine note kiya. Ab total kitna hua? Sirf papa ke liye Car course Rs 6000 hai.",
      "Ab total kitna hua?",
    );
    expect(out).not.toContain("Ab total kitna hua?");
    expect(out).toContain("Rs 6000");
  });
  it("removes exact duplicate sentences, keeps the first", () => {
    const out = stripEchoAndDuplicates(
      "Team jald confirm karegi. Price Rs 299 hai. Team jald confirm karegi.",
      "price batao",
    );
    expect(out).toBe("Team jald confirm karegi. Price Rs 299 hai.");
  });
  it("never empties a reply", () => {
    const only = "Ab total kitna hua?";
    expect(stripEchoAndDuplicates(only, "Ab total kitna hua?")).toBe(only);
  });
  it("leaves a normal reply untouched", () => {
    const ok = "Haircut Rs 299 hai. Team confirm karegi.";
    expect(stripEchoAndDuplicates(ok, "haircut kitne ka hai?")).toBe(ok);
  });
});

describe("per-person total", () => {
  const facts = ["Goa package per person Rs 15000, Manali package per person Rs 12000."];
  it("multiplies a per-person price for N people", () => {
    const out = appendPerPersonTotal(
      "Goa package per person Rs 15000 hai. Total Rs 15000 hoga.",
      "Hum 2 log hain, total kitna hoga?",
      facts,
    );
    expect(out).toContain("2 x Rs 15000 = Rs 30000");
  });
  it("understands worded counts (teen log)", () => {
    const out = appendPerPersonTotal("Goa package Rs 15000 per person hai.", "Teen log ka total kitna padega?", facts);
    expect(out).toContain("3 x Rs 15000 = Rs 45000");
  });
  it("never multiplies rent/room prices without per-person facts", () => {
    const ok = "2BHK rent Rs 25000 hai. Total Rs 25000 hoga.";
    expect(appendPerPersonTotal(ok, "Hum 2 log hain, total kitna hoga?", ["2BHK rent Rs 25000 per month."])).toBe(ok);
  });
  it("leaves an already-multiplied total untouched", () => {
    const ok = "Goa package per person Rs 15000 hai. 2 logo ka total Rs 30000 hoga.";
    expect(appendPerPersonTotal(ok, "Hum 2 log hain, total kitna hoga?", facts)).toBe(ok);
  });
});
