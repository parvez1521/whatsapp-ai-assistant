import { describe, expect, it } from "vitest";
import { stripInventedFacility } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askFac = "Washroom hai kya, waiting area bhi hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedFacility round82", () => {
  it("strips invented washroom, keeps price", () => {
    const o = stripInventedFacility("Washroom hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/washroom/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented waiting area, keeps price", () => {
    const o = stripInventedFacility("Waiting area hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/waiting area/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-washroom, honest line when asked", () => {
    const o = stripInventedFacility("Washroom nahi hai.", askFac, facts);
    expect(o).not.toMatch(/washroom nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented generator and charging point", () => {
    const o = stripInventedFacility("Generator hai, charging point bhi hai. Haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/generator|charging point/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded washroom", () => {
    const ok = "Washroom hai, haircut Rs 299 hai.";
    expect(stripInventedFacility(ok, askFac, ["Salon me washroom hai."])).toBe(ok);
  });
  it("washroom fact does not ground no-washroom claim", () => {
    const o = stripInventedFacility("Washroom nahi hai, haircut Rs 299 hai.", askPrice, ["Salon me washroom hai."]);
    expect(o).not.toMatch(/washroom nahi/i);
    expect(o).toContain("Rs 299");
  });
  it("washroom fact does not ground waiting area claim", () => {
    const o = stripInventedFacility("Waiting area hai, haircut Rs 299 hai.", askPrice, ["Salon me washroom hai."]);
    expect(o).not.toMatch(/waiting area/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged facility line", () => {
    const ok = "Washroom hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedFacility(ok, askFac, facts)).toBe(ok);
  });
  it("near misses untouched: wait, change, charge", () => {
    const ok = "Thoda wait karna padega, booking change karna hai to bata dijiye. Extra charge nahi lagega, haircut Rs 299 hai.";
    expect(stripInventedFacility(ok, askPrice, facts)).toBe(ok);
  });
  it("keeps plain reply untouched", () => {
    const ok = "Walk-in chalega, haircut Rs 299 hai.";
    expect(stripInventedFacility(ok, askPrice, facts)).toBe(ok);
  });
});
