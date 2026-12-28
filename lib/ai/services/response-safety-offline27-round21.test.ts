import { describe, expect, it } from "vitest";
import { appendRefundExchangeLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 21: refund/exchange policy ask + rule in facts, generic reply.
const facts = [
  "Refund 7 din ke andar hota hai, bill zaroori hai.",
  "Exchange 15 din ke andar ho jata hai, tag laga hona chahiye.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("refund/exchange: generic reply rescue", () => {
  it("replaces a generic team line with the refund rule", () => {
    const out = appendRefundExchangeLine(
      "Team check karke bata degi.",
      "Bhai refund policy kya hai?",
      facts,
    );
    expect(out).toContain("Refund 7 din ke andar");
    expect(out).not.toContain("Team check");
  });

  it("exchange ask gets the exchange rule, not refund", () => {
    const out = appendRefundExchangeLine(
      "Is baare me jaankari nahi hai.",
      "Pasand nahi aaya to exchange hoga kya?",
      facts,
    );
    expect(out).toContain("Exchange 15 din");
    expect(out).not.toContain("Refund 7 din");
  });

  it("paisa wapas ask gets the refund rule", () => {
    const out = appendRefundExchangeLine(
      "Team jald bata degi.",
      "Size galat nikla to paisa wapas milega kya?",
      facts,
    );
    expect(out).toContain("Refund 7 din");
  });

  it("English return ask gets the rule in English label", () => {
    const out = appendRefundExchangeLine(
      "The team will confirm shortly.",
      "Can I return this if the size is wrong?",
      facts,
    );
    expect(out).toContain("Refund/exchange policy:");
    expect(out).toContain("Refund 7 din");
  });

  it("honest negative fact is stated, not hidden", () => {
    const out = appendRefundExchangeLine(
      "Team check karke bata degi.",
      "Refund milega kya?",
      ["Refund nahi hota hai, sirf exchange 7 din ke andar hota hai."],
    );
    expect(out).toContain("Refund nahi hota");
  });

  it("non-generic reply keeps its text and gains the rule", () => {
    const out = appendRefundExchangeLine(
      "Haan ji, bilkul ho jayega.",
      "Exchange ho jayega kya?",
      facts,
    );
    expect(out).toContain("bilkul ho jayega");
    expect(out).toContain("Exchange 15 din");
  });
});

describe("refund/exchange: untouched cases", () => {
  it("reply already stating the rule", () => {
    const reply = "Refund 7 din ke andar ho jata hai, bill le aana.";
    expect(appendRefundExchangeLine(reply, "Refund policy kya hai?", facts)).toBe(reply);
  });

  it("cancellation refund ask is left to the cancel guards", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendRefundExchangeLine(reply, "Booking cancel karu to refund milega kya?", facts),
    ).toBe(reply);
  });

  it("angry complaint is left to the handover path", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendRefundExchangeLine(reply, "Product kharab nikla, paisa wapas karo, complaint karunga!", facts),
    ).toBe(reply);
  });

  it("no refund/exchange rule in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendRefundExchangeLine(reply, "Refund policy kya hai?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });

  it("exchange ask is not answered with a refund-only fact", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendRefundExchangeLine(reply, "Exchange hoga kya?", [
        "Refund 7 din ke andar hota hai.",
      ]),
    ).toBe(reply);
  });

  it("cancel-policy fact is not used as a product refund rule", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendRefundExchangeLine(reply, "Refund policy kya hai?", [
        "Cancel karne par advance refund 24 ghante pehle tak full hota hai.",
      ]),
    ).toBe(reply);
  });

  it("plain price ask is untouched", () => {
    const reply = "Shampoo Rs 499 hai.";
    expect(
      appendRefundExchangeLine(reply, "Shampoo kitne ka hai?", facts),
    ).toBe(reply);
  });
});
