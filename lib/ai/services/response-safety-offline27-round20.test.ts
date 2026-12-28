import { describe, expect, it } from "vitest";
import { appendHomeServiceLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 20: home-service/delivery-area ask + rule in facts, generic reply.
const facts = [
  "Ghar par haircut service available hai, Rs 100 extra charge lagta hai.",
  "Home delivery 5 km ke andar ke area me hoti hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("home service: generic reply rescue", () => {
  it("replaces a generic team line with the home-service rule", () => {
    const out = appendHomeServiceLine(
      "Team check karke bata degi.",
      "Bhai ghar pe service milegi kya?",
      facts,
    );
    expect(out).toContain("Ghar par haircut service");
    expect(out).not.toContain("Team check");
  });

  it("English home-visit ask gets the rule", () => {
    const out = appendHomeServiceLine(
      "The team will confirm shortly.",
      "Do you offer a home visit?",
      facts,
    );
    expect(out).toContain("Home service / delivery:");
    expect(out).toContain("Ghar par haircut service");
  });

  it("delivery-area ask gets the delivery area, not home service", () => {
    const out = appendHomeServiceLine(
      "Is baare me jaankari nahi hai.",
      "Mere area me delivery hogi kya?",
      facts,
    );
    expect(out).toContain("5 km");
    expect(out).not.toContain("haircut service available");
  });

  it("home-delivery ask prefers the delivery fact", () => {
    const out = appendHomeServiceLine(
      "Team jald bata degi.",
      "Ghar pe delivery hogi kya?",
      facts,
    );
    expect(out).toContain("5 km");
  });

  it("honest negative fact is stated, not hidden", () => {
    const out = appendHomeServiceLine(
      "Team check karke bata degi.",
      "Ghar aake haircut kar doge?",
      ["Home service available nahi hai, service sirf salon par hoti hai."],
    );
    expect(out).toContain("sirf salon par");
  });

  it("non-generic reply keeps its text and gains the rule", () => {
    const out = appendHomeServiceLine(
      "Haan ji, bilkul ho jayega.",
      "Home service hai kya aapke yahan?",
      facts,
    );
    expect(out).toContain("bilkul ho jayega");
    expect(out).toContain("Ghar par haircut service");
  });
});

describe("home service: untouched cases", () => {
  it("reply already stating the rule", () => {
    const reply = "Ghar par service available hai, Rs 100 extra lagega.";
    expect(appendHomeServiceLine(reply, "Ghar pe service milegi?", facts)).toBe(reply);
  });

  it("delivery-time ask is not a delivery-area ask", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendHomeServiceLine(reply, "Ghar tak delivery me kitna time lagega?", facts),
    ).toBe(reply);
  });

  it("order-status ask is not a home-service ask", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendHomeServiceLine(reply, "Mera order ghar kab pahunchega?", facts),
    ).toBe(reply);
  });

  it("no home/delivery rule in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendHomeServiceLine(reply, "Ghar pe service milegi?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });

  it("delivery-area ask is not answered with a home-service fact", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendHomeServiceLine(reply, "Mere area me delivery hogi?", [
        "Ghar par haircut service available hai.",
      ]),
    ).toBe(reply);
  });

  it("plain price ask mentioning home use is untouched", () => {
    const reply = "Shampoo Rs 499 hai.";
    expect(
      appendHomeServiceLine(reply, "Ghar ke liye shampoo kitne ka hai?", facts),
    ).toBe(reply);
  });
});
