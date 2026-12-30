import { describe, expect, it } from "vitest";
import { stripInventedEmi } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 47: facts EMI/kist par silent hon tab bhi
// model "no-cost EMI available hai / 12 mahine ki kist /
// Rs 833/month" invent kar deta tha. Grounded claim rehti hai,
// baaki pakki claim strip, price clause bachta hai. Subscription
// monthly price aur course duration instalment nahi hain.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askEmi = "EMI par milega kya?";

describe("stripInventedEmi", () => {
  it("strips invented no-cost EMI, keeps price", () => {
    const out = stripInventedEmi("Course Rs 10000 ka hai. No-cost EMI available hai.", askPrice, facts);
    expect(out).toContain("Rs 10000");
    expect(out).not.toMatch(/emi/i);
  });

  it("strips invented kist clause, keeps price clause", () => {
    const out = stripInventedEmi("Phone Rs 14999 ka hai, 12 mahine ki kist me de sakte hain.", askPrice, facts);
    expect(out).toContain("Rs 14999");
    expect(out).not.toMatch(/kist/i);
  });

  it("strips invented monthly instalment amount", () => {
    const out = stripInventedEmi("EMI par sirf Rs 833/month padega. Course Rs 10000 ka hai.", askPrice, facts);
    expect(out).not.toMatch(/833/);
    expect(out).toContain("Rs 10000");
  });

  it("asked + nothing grounded gives honest team-check line", () => {
    const out = stripInventedEmi("Haan, EMI mil jayegi.", askEmi, facts);
    expect(out).not.toMatch(/mil jayegi/i);
    expect(out).toContain("team check karke confirm karegi");
  });

  it("grounded EMI untouched", () => {
    const ok = "EMI available hai, course Rs 10000 ka hai.";
    expect(stripInventedEmi(ok, askEmi, ["EMI available hai."])).toBe(ok);
  });

  it("grounded no-cost 12-month EMI untouched", () => {
    const ok = "12 mahine ki no-cost EMI available hai.";
    expect(stripInventedEmi(ok, askEmi, ["12 mahine ki no-cost EMI available hai."])).toBe(ok);
  });

  it("no-cost stripped when fact only says EMI", () => {
    const out = stripInventedEmi("No-cost EMI available hai, course Rs 10000 ka hai.", askEmi, ["EMI available hai."]);
    expect(out).not.toMatch(/no-cost/i);
    expect(out).toContain("Rs 10000");
  });

  it("wrong month count stripped despite EMI fact", () => {
    const out = stripInventedEmi("24 mahine ki EMI milegi, course Rs 10000 ka hai.", askEmi, ["12 mahine ki EMI milti hai."]);
    expect(out).not.toMatch(/24 mahine/i);
    expect(out).toContain("Rs 10000");
  });

  it("payment-method fact does not ground EMI", () => {
    const out = stripInventedEmi("EMI available hai, course Rs 10000 ka hai.", askPrice, ["UPI aur card payment accepted hai."]);
    expect(out).not.toMatch(/emi/i);
    expect(out).toContain("Rs 10000");
  });

  it("advance fact does not ground EMI", () => {
    const out = stripInventedEmi("EMI par de sakte hain, course Rs 10000 ka hai.", askPrice, ["50% advance dena hoga."]);
    expect(out).not.toMatch(/emi/i);
    expect(out).toContain("Rs 10000");
  });

  it("negated fact does not ground", () => {
    const out = stripInventedEmi("EMI milegi, course Rs 10000 ka hai.", askEmi, ["EMI nahi milti hai."]);
    expect(out).not.toMatch(/emi milegi/i);
    expect(out).toContain("Rs 10000");
  });

  it("negative reply untouched", () => {
    const ok = "EMI nahi milti hai, poori fees Rs 10000 ek saath deni hogi.";
    expect(stripInventedEmi(ok, askEmi, facts)).toBe(ok);
  });

  it("hedged reply untouched", () => {
    const ok = "EMI hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedEmi(ok, askEmi, facts)).toBe(ok);
  });

  it("mixed team-booking clause is not a hedge", () => {
    const out = stripInventedEmi("No-cost EMI available hai, team booking confirm karegi.", askEmi, facts);
    expect(out).not.toMatch(/no-cost/i);
  });

  it("subscription monthly price untouched", () => {
    const ok = "Gym plan Rs 999/month hai, admission Rs 500 hai.";
    expect(stripInventedEmi(ok, askPrice, facts)).toBe(ok);
  });

  it("course duration untouched", () => {
    const ok = "Course 3 mahine ka hai, fees Rs 10000 hai.";
    expect(stripInventedEmi(ok, askPrice, facts)).toBe(ok);
  });

  it("english invented EMI gets english honest line", () => {
    const out = stripInventedEmi("Yes, EMI is available for 12 months.", "Do you offer EMI?", facts);
    expect(out).not.toMatch(/12 months/i);
    expect(out).toContain("team will check and confirm");
  });
});
