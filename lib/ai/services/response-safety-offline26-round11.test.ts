import { describe, expect, it } from "vitest";
import { appendBudgetOptionLine, appendClarifyOptionsLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 11: clarify-options + budget-option rescues.
// Transcript patterns: "Wo wala karwana hai, kitna lagega?" got a generic
// team line with no clarifying question/options (5 FAILs); "Mera budget
// Rs 500 hai. Is budget me kaunsi best rahegi?" named no fitting option
// (expect:vanilla/500).
const salonFacts = [
  "Prices: Adult haircut Rs 299, Beard trim Rs 149, Facial Rs 999. Extra charge Rs 99 hai, Rs 1000 ya usse zyada par free hai.",
];
const bakeryFacts = [
  "Chocolate cake per kg Rs 800 hai. Vanilla cake per kg Rs 500 hai. Pastries box Rs 350 hai.",
];

describe("append clarify options line", () => {
  it("lists priced options and asks which for a vague ask", () => {
    const out = appendClarifyOptionsLine(
      "Is jaankari ke liye hamari team aapki madad karegi. Aap chahen to apna sawaal thoda aur detail mein bhej sakte hain.",
      "Wo wala karwana hai, kitna lagega?",
      salonFacts,
    );
    expect(out).toContain("kaunsi service chahiye");
    expect(out).toContain("Adult haircut Rs 299");
    expect(out).toContain("Beard trim Rs 149");
    expect(out).not.toContain("Extra charge Rs 99");
  });
  it("leaves a reply already asking which untouched", () => {
    const ok = "Aapko kaunsi service chahiye? Adult haircut, Beard trim ya Facial?";
    expect(appendClarifyOptionsLine(ok, "Wo wala karwana hai, kitna lagega?", salonFacts)).toBe(ok);
  });
  it("leaves a reply already listing options untouched", () => {
    const ok = "Adult haircut Rs 299, Beard trim Rs 149 aur Facial Rs 999 hai. Bataiye konsa karwana hai.";
    expect(appendClarifyOptionsLine(ok, "Wahi wala karwana hai", salonFacts)).toBe(ok);
  });
  it("does nothing when the customer already names the service", () => {
    const ok = "Adult haircut Rs 299 hai.";
    expect(appendClarifyOptionsLine(ok, "Adult haircut wala karwana hai, kitna lagega?", salonFacts)).toBe(ok);
  });
  it("does nothing for a specific (non-vague) ask", () => {
    const ok = "Team bata degi.";
    expect(appendClarifyOptionsLine(ok, "Haircut ka price kitna hai?", salonFacts)).toBe(ok);
  });
  it("does nothing without at least two priced items in facts", () => {
    const ok = "Team bata degi.";
    expect(appendClarifyOptionsLine(ok, "Wo wala karwana hai, kitna lagega?", ["Haircut Rs 299 hai."])).toBe(ok);
  });
  it("answers in English for an English vague ask", () => {
    const out = appendClarifyOptionsLine("The team will help you.", "I want that one, how much will it cost?", salonFacts);
    expect(out).toContain("Which service would you like");
    expect(out).toContain("Adult haircut Rs 299");
  });
});

describe("append budget option line", () => {
  it("names the best fitting option within budget", () => {
    const out = appendBudgetOptionLine(
      "Is jaankari ke liye hamari team aapki madad karegi.",
      "Mera budget Rs 500 hai. Is budget me kaunsi best rahegi?",
      bakeryFacts,
    );
    expect(out).toContain("Vanilla cake per kg Rs 500 best rahegi");
  });
  it("picks the highest-priced item still within budget", () => {
    const out = appendBudgetOptionLine("Team bata degi.", "Budget Rs 900 hai, kaunsi best rahegi?", bakeryFacts);
    expect(out).toContain("Chocolate cake per kg Rs 800");
  });
  it("says plainly when nothing fits and names the cheapest", () => {
    const out = appendBudgetOptionLine("Team bata degi.", "Mera budget Rs 300 hai, isme kaunsi best rahegi?", bakeryFacts);
    expect(out).toContain("koi service nahi aati");
    expect(out).toContain("Pastries box Rs 350");
  });
  it("leaves a reply already naming a fitting option untouched", () => {
    const ok = "Rs 500 budget me Vanilla cake per kg Rs 500 best rahegi.";
    expect(appendBudgetOptionLine(ok, "Mera budget Rs 500 hai. Is budget me kaunsi best rahegi?", bakeryFacts)).toBe(ok);
  });
  it("does nothing for a memory-recall budget ask", () => {
    const ok = "Haan, aapka budget Rs 500 hai.";
    expect(appendBudgetOptionLine(ok, "Mera naam aur budget yaad hai? Aur final option kaunsi thi?", bakeryFacts)).toBe(ok);
  });
  it("does nothing without a budget amount", () => {
    const ok = "Request note kar li hai.";
    expect(appendBudgetOptionLine(ok, "Budget wala option hi final karo, request note kar do.", bakeryFacts)).toBe(ok);
  });
  it("answers in English for an English budget ask", () => {
    const out = appendBudgetOptionLine("The team will help.", "My budget is Rs 500, which is the best option?", bakeryFacts);
    expect(out).toContain("Within your Rs 500 budget");
    expect(out).toContain("Vanilla cake per kg at Rs 500");
  });
});
