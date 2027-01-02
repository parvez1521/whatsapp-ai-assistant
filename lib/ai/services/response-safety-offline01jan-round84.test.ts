import { describe, expect, it } from "vitest";
import { stripInventedAccessibility } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askAccess = "Wheelchair accessible hai kya, ramp hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedAccessibility round84", () => {
  it("strips invented wheelchair accessible, keeps price", () => {
    const o = stripInventedAccessibility("Wheelchair accessible hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/wheelchair/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented not-accessible, honest line when asked", () => {
    const o = stripInventedAccessibility("Wheelchair accessible nahi hai.", askAccess, facts);
    expect(o).not.toMatch(/accessible nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented ramp both directions", () => {
    expect(stripInventedAccessibility("Ramp hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/ramp/i);
    expect(stripInventedAccessibility("Ramp nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/ramp/i);
  });
  it("strips invented disabled friendly", () => {
    const o = stripInventedAccessibility("Disabled friendly hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/disabled/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded wheelchair accessible", () => {
    const ok = "Wheelchair accessible hai, haircut Rs 299 hai.";
    expect(stripInventedAccessibility(ok, askAccess, ["Salon wheelchair accessible hai."])).toBe(ok);
  });
  it("direction: not-accessible fact does not ground accessible", () => {
    const o = stripInventedAccessibility("Wheelchair accessible hai, haircut Rs 299 hai.", askPrice, ["Salon wheelchair accessible nahi hai."]);
    expect(o).not.toMatch(/wheelchair accessible hai/i);
    expect(o).toContain("Rs 299");
  });
  it("kind-wise: ramp fact does not ground wheelchair", () => {
    const o = stripInventedAccessibility("Wheelchair accessible hai, haircut Rs 299 hai.", askPrice, ["Entry par ramp hai."]);
    expect(o).not.toMatch(/wheelchair/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Wheelchair accessible hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedAccessibility(ok, askAccess, facts)).toBe(ok);
  });
  it("near-miss plain welcome untouched", () => {
    const ok = "Aaram se aa jaiye, haircut Rs 299 hai.";
    expect(stripInventedAccessibility(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const o = stripInventedAccessibility("It is wheelchair accessible.", "Is it wheelchair accessible?", facts);
    expect(o).not.toMatch(/is wheelchair accessible/i);
    expect(o).toContain("team will check and confirm");
  });
});
