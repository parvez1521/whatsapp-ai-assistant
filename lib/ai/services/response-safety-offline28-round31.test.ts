import { describe, expect, it } from "vitest";
import { verifyAdvanceBase } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 31: PC retest T036 me model ne "Rs 4950 ka 50% =
// Rs 2475" likha aur round30 ka in-place replace miss ho gaya — reply me
// galat 2475 + sahi note 2750 dono reh gaye. Ab wrong advance ke saare
// variants (plain, ₹, comma, decimal, rounded, truncated) replace hote
// hain, equation ka base bhi items total ho jata hai.
const hist = (content: string) => [{ role: "assistant" as const, content }];
const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";
const caHist = hist("Items total Rs 5500 hai, 10% discount ke baad Rs 4950 hota hai. Team discount confirm karegi.");

describe("advance base round31: wrong amount variants replaced", () => {
  it("T036 equation: base and wrong advance both corrected, no 2475/4950 left", () => {
    const out = verifyAdvanceBase("Advance ke liye Rs 4950 ka 50% = Rs 2475 dena hoga, baaki kaam ke baad.", ask, caHist);
    expect(out).toContain("Rs 5500 ka 50% = Rs 2750");
    expect(out).not.toContain("2475");
    expect(out).not.toContain("4950");
  });
  it("plain advance amount without Rs, base stated after it", () => {
    const out = verifyAdvanceBase("Advance 2475 dena hoga, ye discounted total Rs 4950 ka aadha hai.", ask, caHist);
    expect(out).toContain("2750");
    expect(out).not.toContain("2475");
  });
  it("rupee sign with comma grouping and decimals", () => {
    const out = verifyAdvanceBase("Advance ₹2,475.00 dena hoga, baaki kaam ke baad.", ask, caHist);
    expect(out).toContain("Rs 2750");
    expect(out).not.toContain("2,475");
  });
  it("rounded wrong amount (2477.50 written as 2478) replaced", () => {
    const out = verifyAdvanceBase(
      "50 percent advance = Rs 2478 dena hoga.",
      ask,
      hist("Items total Rs 5500 hai, discounted items total Rs 4955 hai, discount team confirm karegi."),
    );
    expect(out).toContain("Rs 2750");
    expect(out).not.toContain("2478");
  });
  it("truncated wrong amount (2477.50 written as 2477) replaced", () => {
    const out = verifyAdvanceBase(
      "50 percent advance = Rs 2477 dena hoga.",
      ask,
      hist("Items total Rs 5500 hai, discounted items total Rs 4955 hai, discount team confirm karegi."),
    );
    expect(out).toContain("Rs 2750");
    expect(out).not.toContain("2477");
  });
  it("discounted total stated on its own stays, only advance corrected", () => {
    const out = verifyAdvanceBase("Discounted total Rs 4950 hai. Advance Rs 2475 dena hoga, baaki kaam ke baad.", ask, caHist);
    expect(out).toContain("Discounted total Rs 4950 hai");
    expect(out).toContain("Advance Rs 2750");
    expect(out).not.toContain("2475");
  });
  it("every occurrence of the wrong amount is replaced", () => {
    const out = verifyAdvanceBase("Advance Rs 2475 hai, matlab abhi Rs 2475 dena hoga.", ask, caHist);
    expect(out).not.toContain("2475");
    expect(out.match(/2750/gu)?.length).toBeGreaterThanOrEqual(2);
  });
  it("unrelated plain same number in a non-advance sentence is untouched", () => {
    const out = verifyAdvanceBase("Advance Rs 2475 dena hoga. Salon ka token number 2475 hai.", ask, caHist);
    expect(out).toContain("token number 2475 hai");
    expect(out).toContain("Advance Rs 2750");
  });
  it("correct advance with discounted total mentioned is untouched", () => {
    const reply = "Discounted total Rs 4950 hai, lekin advance Rs 2750 dena hoga.";
    expect(verifyAdvanceBase(reply, ask, caHist)).toBe(reply);
  });
  it("confirmed discount is untouched even with equation variant", () => {
    const reply = "Rs 4950 ka 50% = Rs 2475 advance dena hoga.";
    expect(verifyAdvanceBase(reply, ask, hist("Items total Rs 5500 hai, discount confirm ho gaya, discounted total Rs 4950 hai."))).toBe(reply);
  });
  it("unprovable amount is untouched", () => {
    const reply = "Advance Rs 2000 dena hoga.";
    expect(verifyAdvanceBase(reply, ask, caHist)).toBe(reply);
  });
  it("English equation variant corrected with English note", () => {
    const out = verifyAdvanceBase(
      "The advance is Rs 4950 at 50% = Rs 2475, rest after the work.",
      "How much advance do I need to pay?",
      hist("Items total Rs 5500, discounted total Rs 4950, discount to be confirmed."),
    );
    expect(out).toContain("Rs 2750");
    expect(out).not.toContain("2475");
    expect(out).toContain("yet to be confirmed");
  });

  it("advance near variants 490.55/539.50 both corrected to 490", () => {
    const out = verifyAdvanceBase(
      "Aapka pichhla total Rs 1079 tha (discount ke baad Rs 971.10). Uska 50% advance Rs 490.55 dena hoga (ya bina discount ke Rs 1079 ka 50% Rs 539.50), aur baaki kaam ke baad dena hoga.",
      "Advance aadha abhi du to kitna dena hoga, baaki kab?",
      [{ role: "assistant", content: "Items total Rs 980 hai, delivery Rs 99, total Rs 1079. 10% discount ke baad Rs 971.10, team confirm karegi." }],
    );
    expect(out).not.toContain("490.55");
    expect(out).not.toContain("539");
    expect(out).toContain("Rs 490");
  });
});
