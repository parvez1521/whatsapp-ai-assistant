import { describe, expect, it } from "vitest";
import { verifyAdvanceBase } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 66 (pc65 retest, T012): reply me DO galat
// advance ek saath aaye — primary discounted-base wala
// (Rs 485.55 = 971.10 ka 50%) aur parenthetical alternative
// "(ya discount ke bina Rs 539.50)" (1079 delivery-samet total ka
// 50%). Purana verifyAdvanceBase sirf pehle stated amount ke
// bases se wrongValues banata tha: primary Rs 490 ho gaya par
// 539.50 leak ho gaya. Sahi advance items total Rs 980 ka 50%
// = Rs 490 hai; 539.50 bilkul nahi aana chahiye. Ab saare
// provable galat candidates badle jate hain aur alternative
// parenthetical poora hat jata hai.
const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";
const history = [
  { role: "customer" as const, content: "2 baar Chicken biryani aur 1 baar Paneer tikka total? 10 percent discount ke baad?" },
  { role: "assistant" as const, content: "Items total Rs 980 hai, delivery Rs 99, total Rs 1079. 10% discount ke baad Rs 971.10, team confirm karegi." },
];

describe("verifyAdvanceBase round66 dual wrong advance", () => {
  it("parenthetical discount-ke-bina variant stripped, primary corrected", () => {
    const out = verifyAdvanceBase(
      "Advance Rs 485.55 dena hoga (ya discount ke bina Rs 539.50), baaki kaam ke baad.", ask, history);
    expect(out).not.toContain("539");
    expect(out).not.toContain("485");
    expect(out).toContain("Rs 490");
  });
  it("correct primary with wrong parenthetical alternative", () => {
    const out = verifyAdvanceBase(
      "Advance Rs 490 dena hoga (ya discount ke bina Rs 539.50), baaki kaam ke baad.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
  it("non-parenthetical alternative amount corrected", () => {
    const out = verifyAdvanceBase(
      "Aadha abhi Rs 485.55 dena hoga, ya discount ke bina Rs 539.50 dena hoga, baaki baad me.", ask, history);
    expect(out).not.toContain("539");
    expect(out).not.toContain("485");
    expect(out).toContain("490");
  });
  it("plain numbers without Rs in parenthetical", () => {
    const out = verifyAdvanceBase(
      "Advance aadha 485.55 dena hoga (ya discount ke bina 539.50), baaki baad me.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("490");
  });
  it("english or-without-discount parenthetical", () => {
    const out = verifyAdvanceBase(
      "The advance is Rs 485.55 (or Rs 539.50 without discount), the rest after the work.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
  it("rounded dual variants both corrected", () => {
    const out = verifyAdvanceBase(
      "Advance Rs 486 dena hoga (ya discount ke bina Rs 540), baaki kaam ke baad.", ask, history);
    expect(out).not.toContain("540");
    expect(out).not.toContain("486");
    expect(out).toContain("Rs 490");
  });
  it("parenthetical without alternative marker amount corrected", () => {
    const out = verifyAdvanceBase(
      "Advance Rs 485.55 dena hoga (Rs 539.50 wala option), baaki kaam ke baad.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
  it("second sentence discount-ke-bina amount corrected", () => {
    const out = verifyAdvanceBase(
      "Advance Rs 485.55 dena hoga. Discount ke bina wala Rs 539.50 hoga, baaki baad me.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
  it("single wrong advance still corrected", () => {
    const out = verifyAdvanceBase("Advance Rs 539.50 dena hoga, baaki kaam ke baad.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
  it("correct advance untouched", () => {
    const ok = "Advance Rs 490 dena hoga, baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, history)).toBe(ok);
  });
  it("correct parenthetical untouched", () => {
    const ok = "Advance Rs 490 dena hoga (ya UPI se Rs 490 bhej dijiye), baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, history)).toBe(ok);
  });
  it("confirmed discount untouched even with dual amounts", () => {
    const ok = "Advance Rs 485.55 dena hoga (ya discount ke bina Rs 539.50), baaki kaam ke baad.";
    const confirmed = [
      { role: "assistant" as const, content: "Items total Rs 980 hai, total Rs 1079, discount confirm ho gaya, discounted total Rs 971.10 hai." },
    ];
    expect(verifyAdvanceBase(ok, ask, confirmed)).toBe(ok);
  });
  it("no items total in history untouched", () => {
    const ok = "Advance Rs 485.55 dena hoga (ya discount ke bina Rs 539.50), baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, [{ role: "assistant" as const, content: "Chicken biryani Rs 350 hai." }])).toBe(ok);
  });
  it("unrelated price in separate sentence not treated as advance", () => {
    const out = verifyAdvanceBase(
      "Advance Rs 485.55 dena hoga, baaki kaam ke baad. Hair spa Rs 539.50 hai.", ask, history);
    expect(out).toContain("Hair spa Rs 539.50");
    expect(out).toContain("Rs 490");
  });
  it("non-advance question untouched", () => {
    const ok = "Advance Rs 485.55 dena hoga (ya discount ke bina Rs 539.50).";
    expect(verifyAdvanceBase(ok, "Total kitna hua?", history)).toBe(ok);
  });
});
