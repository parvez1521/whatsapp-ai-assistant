import { describe, expect, it } from "vitest";
import { appendWalkInLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 18: walk-in/appointment-needed ask + rule in facts,
// generic reply.
const facts = [
  "Walk-in: bina appointment bhi aa sakte hai, lekin weekend par appointment lena behtar hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("walk-in: generic reply rescue", () => {
  it("replaces a generic team line with the walk-in fact", () => {
    const out = appendWalkInLine(
      "Team check karke bata degi.",
      "Bhai bina appointment aa sakta hu kya?",
      facts,
    );
    expect(out).toContain("bina appointment bhi aa sakte hai");
    expect(out).not.toContain("Team check");
  });

  it("walk-in ask gets the rule", () => {
    const out = appendWalkInLine(
      "Is baare me jaankari nahi hai.",
      "Walk-in chalega kya?",
      facts,
    );
    expect(out).toContain("weekend par appointment");
  });

  it("appointment zaroori hai kya ask gets the rule", () => {
    const out = appendWalkInLine(
      "Team jald bata degi.",
      "Appointment zaroori hai kya?",
      facts,
    );
    expect(out).toContain("bina appointment");
  });

  it("English walk-in line for English ask", () => {
    const out = appendWalkInLine(
      "The team will confirm shortly.",
      "Do I need an appointment or can I walk in?",
      facts,
    );
    expect(out).toContain("Walk-in:");
    expect(out).toContain("bina appointment");
  });

  it("non-generic reply keeps its text and gains the rule", () => {
    const out = appendWalkInLine(
      "Haan ji, aaiye zaroor.",
      "Direct aa sakta hu kya?",
      facts,
    );
    expect(out).toContain("aaiye zaroor");
    expect(out).toContain("bina appointment");
  });

  it("appointment-only fact is still the honest answer", () => {
    const out = appendWalkInLine(
      "Team check karke bata degi.",
      "Bina appointment aa sakta hu?",
      ["Appointment zaroori hai, bina appointment entry nahi milti."],
    );
    expect(out).toContain("Appointment zaroori hai");
  });
});

describe("walk-in: untouched cases", () => {
  it("reply already stating the rule", () => {
    const reply = "Haan, bina appointment aa sakte hai.";
    expect(appendWalkInLine(reply, "Walk-in chalega?", facts)).toBe(reply);
  });

  it("plain booking request is not a walk-in question", () => {
    const reply = "Kal 5 baje ka slot note kar liya hai.";
    expect(appendWalkInLine(reply, "Mujhe appointment chahiye kal ke liye.", facts)).toBe(reply);
  });

  it("cancel ask untouched", () => {
    const reply = "Team check karke bata degi.";
    expect(appendWalkInLine(reply, "Bina appointment wala plan cancel kar do.", facts)).toBe(reply);
  });

  it("no walk-in rule in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendWalkInLine(reply, "Walk-in chalega kya?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });
});
