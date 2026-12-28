import { describe, expect, it } from "vitest";
import {
  appendAdvanceAmount,
  stripCitationIds,
  verifyAdvanceBase,
} from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec round 7 guards, from the Gemini retest b9 3 remaining
// fails (18/21): advance computed on the discounted total instead of the
// pre-discount items total (T012/T024/T036), plus an internal citation ID
// leaked into a customer reply (T012).
const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";

describe("verify advance base", () => {
  it("corrects T012: advance on discounted 971.10, items total 980", () => {
    const out = verifyAdvanceBase(
      "Last agreed total Rs 971.10 ka 50% advance = Rs 485.55 dena hoga, aur baaki payment kaam ke baad dena hota hai.",
      ask,
      [{ role: "assistant", content: "Items total Rs 980 hai, delivery Rs 99, total Rs 1079. 10% discount ke baad Rs 971.10, team confirm karegi." }],
    );
    expect(out).toContain("advance items total Rs 980 ka 50% = Rs 490 dena hoga");
  });
  it("corrects T024: advance on discounted 11700, items total 13000", () => {
    const out = verifyAdvanceBase(
      "Aapka last agreed total Rs 11700 hai. Iska 50 percent advance Rs 5850 hoga jo abhi dena hoga, aur baaki amount kaam ke baad dena hoga.",
      ask,
      [{ role: "assistant", content: "Items Total = Rs 13000. 10 percent discount ke baad Rs 11700, team confirm karegi." }],
    );
    expect(out).toContain("advance items total Rs 13000 ka 50% = Rs 6500 dena hoga");
  });
  it("corrects T036 even when the discount math itself is wrong (4955)", () => {
    const out = verifyAdvanceBase(
      "Aapka pichhla discounted items total Rs 4955 tha, jiska 50 percent advance Rs 2477.50 hoga jo aapko abhi dena hoga, aur baaki payment kaam ke baad dena hota hai.",
      ask,
      [{ role: "assistant", content: "Pichle items total Rs 5500 par 10% discount ke baad Rs 4955 hota hai. Team is discount ko check karke confirm karegi." }],
    );
    expect(out).toContain("advance items total Rs 5500 ka 50% = Rs 2750 dena hoga");
  });
  it("leaves a correct advance untouched", () => {
    const ok = "Advance items total Rs 980 ka 50% = Rs 490 dena hoga, baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, [{ role: "assistant", content: "Items total Rs 980 hai." }])).toBe(ok);
  });
  it("does nothing without an items total in history", () => {
    const ok = "Total Rs 971.10 ka 50% advance = Rs 485.55 dena hoga.";
    expect(verifyAdvanceBase(ok, ask, [{ role: "assistant", content: "Chicken biryani Rs 350 hai." }])).toBe(ok);
  });
  it("leaves a confirmed-discount advance untouched", () => {
    const ok = "Discount confirm ho gaya hai. Total Rs 11700 ka 50 percent advance Rs 5850 dena hoga.";
    expect(verifyAdvanceBase(ok, ask, [{ role: "assistant", content: "Items Total = Rs 13000, discount confirm ho gaya." }])).toBe(ok);
  });
  it("appends the English note for an English reply", () => {
    const out = verifyAdvanceBase(
      "Your total is Rs 11700, so the 50 percent advance is Rs 5850, payable now.",
      "How much advance do I pay now, half of it?",
      [{ role: "assistant", content: "Items total Rs 13000. After 10 percent discount Rs 11700, team will confirm." }],
    );
    expect(out).toContain("advance is 50% of the items total Rs 13000 = Rs 6500");
  });
  it("no stated amount: verify is a no-op and appendAdvanceAmount still rescues once", () => {
    const reply = "Total Rs 980 hai, 50 percent advance lagta hai.";
    const verified = verifyAdvanceBase(reply, ask, []);
    expect(verified).toBe(reply);
    const out = appendAdvanceAmount(verified, ask, []);
    expect(out).toContain("Advance (50% of Rs 980) = Rs 490");
    expect(out.match(/Advance \(/g)).toHaveLength(1);
  });
  it("does not fire on a non-advance question", () => {
    const ok = "Total Rs 971.10 hai, 50% advance Rs 485.55 lagega.";
    expect(verifyAdvanceBase(ok, "Total kitna hua?", [{ role: "assistant", content: "Items total Rs 980 hai." }])).toBe(ok);
  });
});

describe("strip citation ids", () => {
  it("strips the T012 leaked internal ID", () => {
    expect(stripCitationIds("Chicken biryani ka price Rs 350 hai [cmy2pccm900ly01mqp0rp9xgq]."))
      .toBe("Chicken biryani ka price Rs 350 hai.");
  });
  it("leaves normal bracket text untouched", () => {
    const ok = "Aaj [offer] hai, sirf [Rs 500] me milega.";
    expect(stripCitationIds(ok)).toBe(ok);
  });
  it("strips an ID mid-sentence and two IDs in one reply", () => {
    expect(stripCitationIds("Price [cmy2pccm900ly01mqp0rp9xgq] Rs 350 hai [cmx1234567890abcdefghij], delivery free hai."))
      .toBe("Price Rs 350 hai, delivery free hai.");
  });
});
