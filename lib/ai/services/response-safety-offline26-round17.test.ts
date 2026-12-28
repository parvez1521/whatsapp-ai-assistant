import { describe, expect, it } from "vitest";
import { appendParkingLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 17: parking ask + parking in facts, generic reply.
const facts = [
  "Parking: basement me free car parking hai.",
  "Bike parking shop ke saamne hai, Rs 20 charge hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("parking: generic reply rescue", () => {
  it("replaces a generic team line with the parking fact", () => {
    const out = appendParkingLine(
      "Team check karke bata degi.",
      "Bhai parking hai kya?",
      facts,
    );
    expect(out).toContain("basement me free car parking");
    expect(out).not.toContain("Team check");
  });

  it("bike ask prefers the bike parking sentence", () => {
    const out = appendParkingLine(
      "Is baare me jaankari nahi hai.",
      "Bike parking milegi kya?",
      facts,
    );
    expect(out).toContain("Bike parking shop ke saamne");
    expect(out).toContain("Rs 20");
  });

  it("car ask prefers the car parking sentence", () => {
    const out = appendParkingLine(
      "Team jald bata degi.",
      "Car kahan park karu?",
      facts,
    );
    expect(out).toContain("free car parking");
  });

  it("English parking line for English ask", () => {
    const out = appendParkingLine(
      "The team will confirm shortly.",
      "Is there parking available?",
      facts,
    );
    expect(out).toContain("Parking:");
    expect(out).toContain("basement");
  });

  it("non-generic reply keeps its text and gains parking", () => {
    const out = appendParkingLine(
      "Haan ji, aaiye zaroor.",
      "Gaadi kahan lagau?",
      facts,
    );
    expect(out).toContain("aaiye zaroor");
    expect(out).toContain("parking");
  });

  it("no-parking fact is still the honest answer", () => {
    const out = appendParkingLine(
      "Team check karke bata degi.",
      "Parking hai kya?",
      ["Parking nahi hai, road par park karna padega."],
    );
    expect(out).toContain("Parking nahi hai");
  });
});

describe("parking: untouched cases", () => {
  it("reply already mentioning parking", () => {
    const reply = "Haan, basement parking hai.";
    expect(appendParkingLine(reply, "Parking hai kya?", facts)).toBe(reply);
  });

  it("non-parking ask untouched", () => {
    const reply = "Haircut Rs 299 hai.";
    expect(appendParkingLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });

  it("no parking in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendParkingLine(reply, "Parking hai kya?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });

  it("valet-only ask is not answered with plain parking", () => {
    const reply = "Team check karke bata degi.";
    expect(appendParkingLine(reply, "Valet hai kya?", facts)).toBe(reply);
  });
});
