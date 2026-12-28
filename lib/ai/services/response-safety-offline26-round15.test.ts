import { describe, expect, it } from "vitest";
import { appendOpeningHoursLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 15: timing ask + hours in facts, generic reply.
const facts = [
  "Opening hours: Mon-Sat 10 AM - 8 PM. Sunday band rehta hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("opening hours: generic reply rescue", () => {
  it("appends hours when reply is a generic team line", () => {
    const out = appendOpeningHoursLine(
      "Team check karke bata degi.",
      "Bhai aap kab khulte ho?",
      facts,
    );
    expect(out).toContain("10 AM - 8 PM");
    expect(out).not.toContain("Team check");
  });

  it("Sunday ask prefers the Sunday sentence", () => {
    const out = appendOpeningHoursLine(
      "Is baare me jaankari nahi hai.",
      "Sunday open hai kya?",
      facts,
    );
    expect(out).toContain("Sunday band");
  });

  it("English timing line for English ask", () => {
    const out = appendOpeningHoursLine(
      "The team will confirm shortly.",
      "What time do you close?",
      facts,
    );
    expect(out).toContain("Our timings:");
    expect(out).toContain("8 PM");
  });

  it("non-generic reply keeps its text and gains hours", () => {
    const out = appendOpeningHoursLine(
      "Haan ji, aaiye zaroor.",
      "Shop kitne baje band hota hai?",
      facts,
    );
    expect(out).toContain("aaiye zaroor");
    expect(out).toContain("10 AM");
  });
});

describe("opening hours: untouched cases", () => {
  it("reply already naming a time", () => {
    const reply = "Hum subah 10 baje khulte hain.";
    expect(appendOpeningHoursLine(reply, "Kab khulte ho?", facts)).toBe(reply);
  });

  it("reply already saying Sunday closed", () => {
    const reply = "Sunday band rehta hai, Mon-Sat aaiye.";
    expect(appendOpeningHoursLine(reply, "Sunday open hai kya?", facts)).toBe(reply);
  });

  it("service-duration ask is not opening hours", () => {
    const reply = "Team bata degi.";
    expect(
      appendOpeningHoursLine(reply, "Haircut me kitne ghante lagega?", facts),
    ).toBe(reply);
  });

  it("non-timing ask untouched", () => {
    const reply = "Haircut Rs 299 hai.";
    expect(appendOpeningHoursLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });

  it("no hours in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendOpeningHoursLine(reply, "Kab khulte ho?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });
});
