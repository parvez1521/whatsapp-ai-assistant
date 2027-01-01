import { describe, expect, it } from "vitest";
import { stripInventedOpenDays } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai."];
const askDay = "Monday ko salon khula hai kya?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedOpenDays round74", () => {
  it("strips invented Monday open, keeps price", () => {
    const o = stripInventedOpenDays("Haircut Rs 299 hai, Monday bhi salon khula hai.", askPrice, facts);
    expect(o).not.toMatch(/monday/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented 7-din claim, range does not ground it", () => {
    const o = stripInventedOpenDays("Salon 7 din khula hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/7 din/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented holiday open, honest line when asked", () => {
    const o = stripInventedOpenDays("Holiday par bhi salon khula hai.", askDay, facts);
    expect(o).not.toMatch(/holiday par bhi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("keeps Sunday open grounded by Tuesday-Sunday range", () => {
    const ok = "Sunday ko salon khula hai, haircut Rs 299 hai.";
    expect(stripInventedOpenDays(ok, askDay, facts)).toBe(ok);
  });
  it("keeps Monday band line", () => {
    const ok = "Monday salon band hai, haircut Rs 299 hai.";
    expect(stripInventedOpenDays(ok, askDay, facts)).toBe(ok);
  });
  it("keeps negated open line", () => {
    const ok = "Monday ko salon khula nahi hai, haircut Rs 299 hai.";
    expect(stripInventedOpenDays(ok, askDay, facts)).toBe(ok);
  });
  it("keeps plain timing without day claim", () => {
    const ok = "Salon subah 10 se raat 9 tak khula hai, haircut Rs 299 hai.";
    expect(stripInventedOpenDays(ok, askPrice, facts)).toBe(ok);
  });
  it("keeps hedged open-days line", () => {
    const ok = "Monday khula hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedOpenDays(ok, askDay, facts)).toBe(ok);
  });
  it("keeps grounded all-days claim", () => {
    const ok = "Salon har din khula hai, haircut Rs 299 hai.";
    expect(stripInventedOpenDays(ok, askDay, ["Salon har din khula hai."])).toBe(ok);
  });
  it("Monday-band fact does not ground Monday open via other clause", () => {
    const o = stripInventedOpenDays("Monday bhi khula hai, haircut Rs 299 hai.", askPrice,
      ["Monday band hai, baaki din salon khula hai."]);
    expect(o).not.toMatch(/monday/i);
    expect(o).toContain("Rs 299");
  });
});
