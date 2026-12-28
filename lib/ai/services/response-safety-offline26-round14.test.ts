import { describe, expect, it } from "vitest";
import { appendVariantPricesLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 14: plain price ask + priced variants in facts,
// reply quotes only the cheaper variant as the plain answer.
const salonFacts = [
  "Haircut prices: Adult haircut Rs 299, Kids haircut Rs 199. Beard trim Rs 149.",
];

describe("variant prices: ambiguous plain price ask", () => {
  it("appends both variant prices when only kids price quoted", () => {
    const out = appendVariantPricesLine(
      "Haircut ka price Rs 199 hai.",
      "Bhai haircut kitna hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).toContain("Rs 199");
    expect(out).toContain("kaunsi chahiye");
  });

  it("appends both when only adult price quoted", () => {
    const out = appendVariantPricesLine(
      "Haircut Rs 299 lagega.",
      "Haircut ka rate kya hai?",
      salonFacts,
    );
    expect(out).toContain("variant ke hisaab se alag hai");
    expect(out).toContain("Rs 199");
  });

  it("English variant line for English ask", () => {
    const out = appendVariantPricesLine(
      "A haircut is Rs 199.",
      "How much is a haircut?",
      salonFacts,
    );
    expect(out).toContain("prices differ by variant");
    expect(out).toContain("Rs 299");
  });
});

describe("variant prices: untouched cases", () => {
  it("customer already named the variant", () => {
    const reply = "Kids haircut Rs 199 hai.";
    expect(
      appendVariantPricesLine(reply, "Kids haircut kitna hai?", salonFacts),
    ).toBe(reply);
  });

  it("reply already names both variant prices", () => {
    const reply = "Adult haircut Rs 299 aur kids haircut Rs 199 hai.";
    expect(
      appendVariantPricesLine(reply, "Haircut kitna hai?", salonFacts),
    ).toBe(reply);
  });

  it("non-price ask untouched", () => {
    const reply = "Hum subah 10 baje khulte hain, kids haircut Rs 199 hai.";
    expect(
      appendVariantPricesLine(reply, "Aap kab khulte ho?", salonFacts),
    ).toBe(reply);
  });

  it("no variant prices in facts, nothing invented", () => {
    const reply = "Haircut Rs 199 hai.";
    expect(
      appendVariantPricesLine(reply, "Haircut kitna hai?", [
        "Haircut Rs 199 hai, beard Rs 149.",
      ]),
    ).toBe(reply);
  });

  it("reply quoting no variant price is another guard's case", () => {
    const reply = "Team check karke price bata degi.";
    expect(
      appendVariantPricesLine(reply, "Haircut kitna hai?", salonFacts),
    ).toBe(reply);
  });
});
