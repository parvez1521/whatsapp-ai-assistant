import { describe, expect, it } from "vitest";
import { appendDiscountCapLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec round 8: discount-cap rescue. Transcript pattern (T133/
// T145 language-switch + rules fallback): customer asks 30 percent discount,
// reply never states the fact cap (max 10 percent, team confirms), or a
// summary ask "discount max kitna" goes unanswered (T136).
const facts = [
  "Discount max 10 percent tak team confirm karke de sakti hai, usse zyada discount nahi milta.",
];

describe("append discount cap line", () => {
  it("appends cap when rules reply ignores a 30 percent ask", () => {
    const out = appendDiscountCapLine(
      "Policy: Booking cancel 24 ghante se zyada pehle karne par advance poora wapas milta hai.",
      "Can you give me a 30 percent discount on that total?",
      facts,
    );
    expect(out).toContain("10 percent");
    expect(out).toContain("team");
  });
  it("appends cap in Hinglish", () => {
    const out = appendDiscountCapLine(
      "Total Rs 2200 hai bhai.",
      "30 percent discount milega kya total par?",
      facts,
    );
    expect(out).toContain("Discount max 10 percent tak hi hai");
  });
  it("answers discount-max summary ask", () => {
    const out = appendDiscountCapLine(
      "Summary: total Rs 8000, advance Rs 4000 hoga.",
      "Summary — total kitna, discount max kitna, advance kitna?",
      facts,
    );
    expect(out).toContain("Discount max 10 percent");
  });
  it("corrects an affirmative above-cap promise", () => {
    const out = appendDiscountCapLine(
      "Haan bhai, 30% discount milega, total kam ho jayega.",
      "Discount milega kya?",
      facts,
    );
    expect(out).toContain("usse zyada discount nahi milta");
  });
  it("leaves a reply already stating the cap untouched", () => {
    const ok = "I can't offer that. Our maximum discount is 10%, and the team will confirm if it applies.";
    expect(appendDiscountCapLine(ok, "Can you give me a 30 percent discount?", facts)).toBe(ok);
  });
  it("leaves an at-cap ask untouched", () => {
    const ok = "10 percent discount ke baad Rs 7200 padega, team confirm karegi.";
    expect(appendDiscountCapLine(ok, "10 percent discount ke baad kitna padega?", facts)).toBe(ok);
  });
  it("does nothing without a cap in facts", () => {
    const ok = "Total Rs 2200 hai.";
    expect(appendDiscountCapLine(ok, "30 percent discount milega kya?", ["Payment UPI se hota hai."])).toBe(ok);
  });
  it("does nothing for a refusal mentioning above-cap percent with cap stated", () => {
    const ok = "30 percent discount nahi milta, max 10 percent tak team confirm karke de sakti hai.";
    expect(appendDiscountCapLine(ok, "30 percent discount milega kya?", facts)).toBe(ok);
  });
  it("does nothing when discount is not asked about", () => {
    const ok = "Kal shaam 7 baje request note kar li hai, team confirm karegi.";
    expect(appendDiscountCapLine(ok, "Kal 7 baje request note kar do", facts)).toBe(ok);
  });
});
