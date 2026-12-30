import { describe, expect, it } from "vitest";
import {
  advancePercent,
  appendAdvanceAmount,
  verifyAdvanceBase,
} from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 41 (T012 retest fail): galat advance Rs 539.50
// reply me bacha raha, sahi Rs 490 note ke saath. Do wajah: (1) reply me
// pehle "10% discount" aane par advance percent 10 maan liya jata tha,
// (2) plain amount bina Rs / bina "advance" shabd ke pakda nahi jata tha.
const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";
const history = [
  {
    role: "assistant" as const,
    content:
      "Items total Rs 980 hai, delivery Rs 99, total Rs 1079. 10% discount ke baad Rs 971.10, team confirm karegi.",
  },
];

describe("advance percent resolution round41", () => {
  it("customer aadha beats reply discount percent", () => {
    expect(advancePercent("10% discount ke baad Rs 971.10 hoga.", ask)).toBe(50);
  });
  it("customer explicit percent wins", () => {
    expect(advancePercent("Advance 50% lagta hai.", "Advance 30 percent du to kitna dena hoga?")).toBe(30);
  });
  it("advance-adjacent percent beats discount percent", () => {
    expect(
      advancePercent("10% discount hai, advance 50 percent lagta hai.", "Advance kitna dena hoga?"),
    ).toBe(50);
  });
  it("discount percent alone is never the advance percent", () => {
    expect(advancePercent("10% discount team confirm karegi.", "Advance kitna dena hoga?")).toBe(0);
  });
});

describe("verify advance base round41", () => {
  it("discount percent first, wrong Rs advance corrected", () => {
    const out = verifyAdvanceBase(
      "Total Rs 1079 hai, 10% discount ke baad Rs 971.10 hoga. Advance aadha Rs 539.50 dena hoga, baaki kaam ke baad.",
      ask,
      history,
    );
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
  it("plain amount with aadha/abhi corrected", () => {
    const out = verifyAdvanceBase("Aadha abhi 539.50 dena hoga, baaki kaam ke baad de dijiye.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("490");
  });
  it("plain amount with only abhi/baaki corrected", () => {
    const out = verifyAdvanceBase("Abhi 539.50 de dijiye, baaki baad me.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("490");
  });
  it("percent-of-base plain amount corrected and base swapped", () => {
    const out = verifyAdvanceBase("Rs 1079 ka 50% matlab 539.50 abhi dena hoga.", ask, history);
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 980 ka 50%");
  });
  it("plain discounted-base amount corrected", () => {
    const out = verifyAdvanceBase(
      "10 percent discount team confirm karegi. Aadha advance 485.55 dena hoga.",
      ask,
      history,
    );
    expect(out).not.toContain("485");
    expect(out).toContain("490");
  });
  it("correct plain advance untouched, no duplicate note", () => {
    const ok = "Aadha abhi 490 dena hoga, baaki kaam ke baad.";
    const verified = verifyAdvanceBase(ok, ask, history);
    expect(verified).toBe(ok);
    expect(appendAdvanceAmount(verified, ask, history)).toBe(ok);
  });
  it("correct Rs advance untouched", () => {
    const ok = "Advance items total Rs 980 ka 50% = Rs 490 dena hoga, baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, history)).toBe(ok);
  });
  it("confirmed discount untouched even plain", () => {
    const ok = "Discount confirm ho gaya hai. Aadha abhi 539.50 dena hoga.";
    expect(verifyAdvanceBase(ok, ask, history)).toBe(ok);
  });
  it("no items total in history: untouched", () => {
    const ok = "Aadha abhi 539.50 dena hoga, baaki baad me.";
    expect(verifyAdvanceBase(ok, ask, [{ role: "assistant", content: "Chicken biryani Rs 350 hai." }])).toBe(ok);
  });
  it("appendAdvanceAmount no longer uses discount percent", () => {
    const out = appendAdvanceAmount("10 percent discount team confirm karegi, advance lagta hai.", ask, history);
    expect(out).toContain("Rs 490");
    expect(out).not.toMatch(/Rs 98\b/);
  });
});
