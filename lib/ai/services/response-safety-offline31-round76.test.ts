import { describe, expect, it } from "vitest";
import { stripInventedAppointmentRule } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Cancel policy 24 ghante pehle cancel ho jata hai."];
const askRule = "Appointment zaroori hai kya, ya bina appointment aa sakta hu?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedAppointmentRule round76", () => {
  it("strips invented appointment-required, keeps price", () => {
    const o = stripInventedAppointmentRule("Haircut Rs 299 hai, appointment zaroori hai.", askPrice, facts);
    expect(o).not.toMatch(/zaroori/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented walk-in allowed, keeps price", () => {
    const o = stripInventedAppointmentRule("Walk-in chalega, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/walk-in/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-walk-in, honest line when asked", () => {
    const o = stripInventedAppointmentRule("Bina appointment nahi hoga.", askRule, facts);
    expect(o).not.toMatch(/nahi hoga/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented appointment-not-needed", () => {
    const o = stripInventedAppointmentRule("Appointment ki zaroorat nahi hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/zaroorat/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded walk-in", () => {
    const ok = "Walk-in chalega, haircut Rs 299 hai.";
    expect(stripInventedAppointmentRule(ok, askRule, ["Walk-in chalega, bina appointment bhi aa sakte hain."])).toBe(ok);
  });
  it("walk-in fact does not ground required claim", () => {
    const o = stripInventedAppointmentRule("Appointment zaroori hai, haircut Rs 299 hai.", askPrice,
      ["Walk-in chalega, bina appointment bhi aa sakte hain."]);
    expect(o).not.toMatch(/zaroori/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded required", () => {
    const ok = "Appointment zaroori hai, haircut Rs 299 hai.";
    expect(stripInventedAppointmentRule(ok, askRule, ["Appointment zaroori hai, bina appointment service nahi milti."])).toBe(ok);
  });
  it("required fact does not ground walk-in claim", () => {
    const o = stripInventedAppointmentRule("Walk-in chalega, haircut Rs 299 hai.", askPrice,
      ["Appointment zaroori hai."]);
    expect(o).not.toMatch(/walk-in/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged appointment line", () => {
    const ok = "Appointment zaroori hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedAppointmentRule(ok, askRule, facts)).toBe(ok);
  });
  it("keeps booking-request note and plain price", () => {
    const ok = "Aapki appointment request note kar li hai, team availability check karke confirm karegi. Haircut Rs 299 hai.";
    expect(stripInventedAppointmentRule(ok, askPrice, facts)).toBe(ok);
  });
});
