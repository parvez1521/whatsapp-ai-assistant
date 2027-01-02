import { describe, expect, it } from "vitest";
import { verifyAdvanceBase } from "./ai-orchestrator";

const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";
const history = [
  { role: "customer" as const, content: "2 baar Chicken biryani aur 1 baar Paneer tikka ka total kitna? Us par 10 percent discount ke baad kitna?" },
  { role: "assistant" as const, content: "Items total Rs 980 hai, delivery Rs 99, total Rs 1079. 10% discount ke baad Rs 971.10, team confirm karegi." },
];

describe("verifyAdvanceBase round93 discounted-total label", () => {
  it("replaces computed discounted total mislabelled as advance (pc92 T012)", () => {
    const reply = "Last agreed total Rs 980 (ya 10% discount ke baad Rs 980) ka 50 percent advance Rs 882 hoga, aur baaki payment kaam ke baad dena hoga. Note: discount team confirm karegi, isliye advance items total Rs 980 ka 50% = Rs 490 dena hoga, baaki kaam ke baad.";
    const o = verifyAdvanceBase(reply, ask, history);
    expect(o).not.toContain("882");
    expect(o).toContain("Rs 490");
  });
  it("replaces discounted total advance without a correct note present", () => {
    const o = verifyAdvanceBase("Items total Rs 980 hai, 10% discount team confirm karegi. 50 percent advance Rs 882 dena hoga, baaki baad me.", ask, history);
    expect(o).not.toContain("882");
    expect(o).toContain("Rs 490");
  });
  it("keeps a correct advance untouched", () => {
    const ok = "50 percent advance Rs 490 dena hoga, baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, history)).toBe(ok);
  });
  it("keeps discounted total stated as total, not advance", () => {
    const ok = "10% discount ke baad total Rs 882 hoga, team confirm karegi. Advance Rs 490 dena hoga.";
    const o = verifyAdvanceBase(ok, ask, history);
    expect(o).toContain("Rs 882");
    expect(o).toContain("Rs 490");
  });
  it("confirmed discount left alone", () => {
    const ok = "Discount confirm ho gaya hai. 50 percent advance Rs 441 dena hoga.";
    expect(verifyAdvanceBase(ok, ask, history)).toBe(ok);
  });
});
