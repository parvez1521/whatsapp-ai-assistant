import { describe, expect, it } from "vitest";
import { appendDurationLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 19: duration ask + duration in facts, generic reply.
const facts = [
  "Haircut me 30 minute lagta hai.",
  "Facial session 60 minute ka hota hai, time lagega pura.",
  "Waiting time aam taur par 10 minute hai.",
  "Delivery 45 minute me hoti hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("duration: generic reply rescue", () => {
  it("replaces a generic team line with the service duration", () => {
    const out = appendDurationLine(
      "Team check karke bata degi.",
      "Bhai haircut me kitna time lagega?",
      facts,
    );
    expect(out).toContain("30 minute");
    expect(out).not.toContain("Team check");
  });

  it("named service prefers its own duration sentence", () => {
    const out = appendDurationLine(
      "Is baare me jaankari nahi hai.",
      "Facial me kitni der lagegi?",
      facts,
    );
    expect(out).toContain("60 minute");
  });

  it("waiting ask gets waiting time, not service duration", () => {
    const out = appendDurationLine(
      "Team jald bata degi.",
      "Waiting kitni hai aaj?",
      facts,
    );
    expect(out).toContain("10 minute");
  });

  it("delivery-time ask gets delivery duration", () => {
    const out = appendDurationLine(
      "Team check karke bata degi.",
      "Delivery me kitna time lagega?",
      facts,
    );
    expect(out).toContain("45 minute");
  });

  it("English duration line for English ask", () => {
    const out = appendDurationLine(
      "The team will confirm shortly.",
      "How long does a haircut take?",
      facts,
    );
    expect(out).toContain("Time:");
    expect(out).toContain("30 minute");
  });

  it("non-generic reply keeps its text and gains duration", () => {
    const out = appendDurationLine(
      "Haan ji, aaiye zaroor.",
      "Haircut me kitna time lagega?",
      facts,
    );
    expect(out).toContain("aaiye zaroor");
    expect(out).toContain("30 minute");
  });
});

describe("duration: untouched cases", () => {
  it("reply already stating a time", () => {
    const reply = "Haircut me 30 minute lagta hai.";
    expect(appendDurationLine(reply, "Kitna time lagega?", facts)).toBe(reply);
  });

  it("price ask without a time word is not a duration ask", () => {
    const reply = "Haircut Rs 299 hai.";
    expect(appendDurationLine(reply, "Haircut ka kitna lagega?", facts)).toBe(reply);
  });

  it("no duration in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendDurationLine(reply, "Kitna time lagega?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });

  it("waiting ask is not answered with service duration", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendDurationLine(reply, "Waiting kitni hai?", ["Haircut me 30 minute lagta hai."]),
    ).toBe(reply);
  });

  it("opening-hours fact is not passed off as duration", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendDurationLine(reply, "Kitna time lagega?", ["Hum subah 10 baje khulte hai aur raat 9 baje band hote hai."]),
    ).toBe(reply);
  });
});
