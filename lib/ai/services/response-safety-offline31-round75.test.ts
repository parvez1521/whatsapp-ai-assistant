import { describe, expect, it } from "vitest";
import { stripInventedLatePolicy } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Cancel policy 24 ghante pehle cancel ho jata hai. Reschedule kam se kam 2 ghante pehle batane par hota hai."];
const askLate = "Agar 15 minute late ho jau to chalega kya? Late fee lagegi?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedLatePolicy round75", () => {
  it("strips invented grace, cancel/reschedule facts do not ground it", () => {
    const o = stripInventedLatePolicy("Haircut Rs 299 hai, 15 minute late chalega.", askPrice, facts);
    expect(o).not.toMatch(/15 minute/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented late fee, keeps price", () => {
    const o = stripInventedLatePolicy("Late aane par Rs 100 late fee lagega, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/late fee/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-show forfeit, honest line when asked", () => {
    const o = stripInventedLatePolicy("No-show par advance jabt ho jayega.", askLate, facts);
    expect(o).not.toMatch(/jabt/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented no-fee claim", () => {
    const o = stripInventedLatePolicy("Koi late fee nahi hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/late fee/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded grace with exact minutes", () => {
    const ok = "15 minute late chalega, haircut Rs 299 hai.";
    expect(stripInventedLatePolicy(ok, askLate, ["15 minute tak late chalega, grace period hai."])).toBe(ok);
  });
  it("10-minute grace fact does not ground 15-minute claim", () => {
    const o = stripInventedLatePolicy("15 minute late chalega, haircut Rs 299 hai.", askPrice,
      ["10 minute tak late chalega."]);
    expect(o).not.toMatch(/15 minute/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded late fee", () => {
    const ok = "Late aane par Rs 100 late fee lagega, haircut Rs 299 hai.";
    expect(stripInventedLatePolicy(ok, askLate, ["Late aane par Rs 100 late fee lagta hai."])).toBe(ok);
  });
  it("positive fee fact does not ground no-fee claim", () => {
    const o = stripInventedLatePolicy("Koi late fee nahi hai, haircut Rs 299 hai.", askPrice,
      ["Late aane par Rs 100 late fee lagta hai."]);
    expect(o).not.toMatch(/late fee/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged late-fee line", () => {
    const ok = "Late fee hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedLatePolicy(ok, askLate, facts)).toBe(ok);
  });
  it("keeps cancel no-charge line, not a late-fee claim", () => {
    const ok = "Cancel karne par koi charge nahi hai, 2 ghante pehle bata dein.";
    expect(stripInventedLatePolicy(ok, "Appointment cancel karna hai, charge lagega kya?", facts)).toBe(ok);
  });
  it("keeps plain duration and cancel policy lines", () => {
    const ok = "Haircut me lagbhag 30 minute lagte hain, price Rs 299 hai.";
    expect(stripInventedLatePolicy(ok, askPrice, facts)).toBe(ok);
    const ok2 = "Cancel policy 24 ghante pehle cancel ho jata hai, haircut Rs 299 hai.";
    expect(stripInventedLatePolicy(ok2, askPrice, facts)).toBe(ok2);
  });
});
