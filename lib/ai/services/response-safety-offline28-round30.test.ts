import { describe, expect, it } from "vitest";
import { appendAgeLimitLine, verifyAdvanceBase } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 30: PC retest (19/19) ke semantic issues —
// (1) advance reply me galat amount + sahi note = do conflicting amounts,
// (2) minimum-order ask par spurious age line.
const hist = (content: string) => [{ role: "assistant" as const, content }];

describe("advance base: wrong amount replaced in place", () => {
  it("T012-like: discounted-base advance becomes items-total advance, no wrong amount left", () => {
    const out = verifyAdvanceBase(
      "Discounted total Rs 1079 hai. 50 percent advance = Rs 539.50 dena hoga.",
      "Advance aadha kitna dena hoga?",
      hist("Items total Rs 980 hai, discount team confirm karegi."),
    );
    expect(out).toContain("Rs 490");
    expect(out).not.toContain("539.50");
  });
  it("T036-like: Rs 2477.50 replaced by Rs 2750", () => {
    const out = verifyAdvanceBase(
      "Aapka discounted items total Rs 4955 tha, jiska 50 percent advance Rs 2477.50 hoga jo aapko abhi dena hoga.",
      "Advance aadha abhi du to kitna dena hoga, baaki kab?",
      hist("Items total Rs 5500 hai, discount team confirm karegi."),
    );
    expect(out).toContain("Rs 2750");
    expect(out).not.toContain("2477.50");
  });
  it("English reply gets English note and replaced amount", () => {
    const out = verifyAdvanceBase(
      "The discounted total is Rs 1079. The 50 percent advance = Rs 539.50.",
      "How much advance do I need to pay?",
      hist("Items total Rs 980, discount to be confirmed."),
    );
    expect(out).toContain("Rs 490");
    expect(out).not.toContain("539.50");
    expect(out).toContain("yet to be confirmed");
  });
  it("correct advance is untouched", () => {
    const reply = "50 percent advance = Rs 490 dena hoga.";
    expect(verifyAdvanceBase(reply, "Advance aadha kitna dena hoga?", hist("Items total Rs 980 hai."))).toBe(reply);
  });
  it("confirmed discount is untouched", () => {
    const reply = "50 percent advance = Rs 539.50 dena hoga.";
    expect(verifyAdvanceBase(reply, "Advance aadha kitna dena hoga?", hist("Items total Rs 980 hai, discount confirm ho gaya, discounted total Rs 1079 hai."))).toBe(reply);
  });
  it("unprovable amount (no smaller base) is untouched", () => {
    const reply = "50 percent advance = Rs 400 dena hoga.";
    expect(verifyAdvanceBase(reply, "Advance aadha kitna dena hoga?", hist("Items total Rs 980 hai."))).toBe(reply);
  });
});

describe("age limit: minimum-order ask is not an age ask", () => {
  const facts = [
    "Minimum order Rs 500 hai.",
    "12 saal se kam umr ke bacche allowed nahi hain, kam se kam age 12 saal hai.",
  ];
  it("minimum order ask gets no age line", () => {
    const reply = "Minimum order Rs 500 hai.";
    expect(appendAgeLimitLine(reply, "Minimum order kitna hai?", facts)).toBe(reply);
  });
  it("kam se kam order ask gets no age line", () => {
    const reply = "Team bata degi.";
    expect(appendAgeLimitLine(reply, "Kam se kam kitne ka order karna padega?", facts)).toBe(reply);
  });
  it("minimum age ask still fires", () => {
    const out = appendAgeLimitLine("Team bata degi.", "Minimum age kya hai admission ke liye?", facts);
    expect(out).toContain("12 saal");
  });
  it("kam se kam umr ask still fires", () => {
    const out = appendAgeLimitLine("Team bata degi.", "Kam se kam umr kitni honi chahiye?", facts);
    expect(out).toContain("12 saal");
  });
  it("kids admission ask still fires", () => {
    const out = appendAgeLimitLine("Team bata degi.", "Beta 10 saal ka hai, admission hoga kya?", facts);
    expect(out).toContain("12 saal");
  });
  it("plain price ask untouched", () => {
    const reply = "Rs 299 hai.";
    expect(appendAgeLimitLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });
});
