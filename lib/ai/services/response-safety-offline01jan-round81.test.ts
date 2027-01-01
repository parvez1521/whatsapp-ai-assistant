import { describe, expect, it } from "vitest";
import { stripInventedFloorAccess } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askLift = "Lift hai kya, kaun si floor par hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedFloorAccess round81", () => {
  it("strips invented lift, keeps price", () => {
    const o = stripInventedFloorAccess("Lift hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/lift/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented ground floor, keeps price", () => {
    const o = stripInventedFloorAccess("Salon ground floor par hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/ground floor/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-lift, honest line when asked", () => {
    const o = stripInventedFloorAccess("Lift nahi hai, seedhiyan chadhni padegi.", askLift, facts);
    expect(o).not.toMatch(/lift nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented no-stairs claim, keeps price", () => {
    const o = stripInventedFloorAccess("Seedhiyan nahi chadhni padengi, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/seedhiyan/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded lift", () => {
    const ok = "Lift hai, haircut Rs 299 hai.";
    expect(stripInventedFloorAccess(ok, askLift, ["Building me lift hai."])).toBe(ok);
  });
  it("lift fact does not ground no-lift claim", () => {
    const o = stripInventedFloorAccess("Lift nahi hai, haircut Rs 299 hai.", askPrice, ["Building me lift hai."]);
    expect(o).not.toMatch(/lift nahi/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded no-lift", () => {
    const ok = "Lift nahi hai, haircut Rs 299 hai.";
    expect(stripInventedFloorAccess(ok, askLift, ["Lift nahi hai, seedhiyan chadhni padegi."])).toBe(ok);
  });
  it("ground-floor fact does not ground lift claim", () => {
    const o = stripInventedFloorAccess("Lift hai, haircut Rs 299 hai.", askPrice, ["Salon ground floor par hai."]);
    expect(o).not.toMatch(/lift/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged lift line", () => {
    const ok = "Lift hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedFloorAccess(ok, askLift, facts)).toBe(ok);
  });
  it("keeps plain reply untouched", () => {
    const ok = "Walk-in chalega, haircut Rs 299 hai.";
    expect(stripInventedFloorAccess(ok, askPrice, facts)).toBe(ok);
  });
});
