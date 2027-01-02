import { describe, expect, it } from "vitest";
import { stripInventedChargingPoint } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askCharge = "Phone charging point hai kya, charge lagega kya?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedChargingPoint round88", () => {
  it("strips invented charging point, keeps price", () => {
    const o = stripInventedChargingPoint("Charging point hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/charging/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-point, honest line when asked", () => {
    const o = stripInventedChargingPoint("Charging point nahi hai.", askCharge, facts);
    expect(o).not.toMatch(/nahi hai/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented free and fee claims both directions", () => {
    expect(stripInventedChargingPoint("Charging point bilkul free hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/free/i);
    expect(stripInventedChargingPoint("Charging point ka charge lagega, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/charge lagega/i);
  });
  it("strips invented EV charging, phone-point fact does not ground it", () => {
    const o = stripInventedChargingPoint("EV charging hai, haircut Rs 299 hai.", askPrice, ["Salon me charging point hai."]);
    expect(o).not.toMatch(/ev charging/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded charging point", () => {
    const ok = "Charging point hai, haircut Rs 299 hai.";
    expect(stripInventedChargingPoint(ok, askCharge, ["Salon me charging point hai."])).toBe(ok);
  });
  it("kind-wise: point fact does not ground free claim", () => {
    const o = stripInventedChargingPoint("Charging point bilkul free hai, haircut Rs 299 hai.", askPrice, ["Salon me charging point hai."]);
    expect(o).not.toMatch(/free/i);
    expect(o).toContain("Rs 299");
  });
  it("direction: free fact does not ground fee claim", () => {
    const o = stripInventedChargingPoint("Charging point ka charge lagega, haircut Rs 299 hai.", askPrice, ["Charging point bilkul free hai."]);
    expect(o).not.toMatch(/charge lagega/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Charging point hai ya nahi, team check karke batayegi.";
    expect(stripInventedChargingPoint(ok, askCharge, facts)).toBe(ok);
  });
  it("near-miss advice and service charge untouched", () => {
    const ok = "Phone charge karke aaiye, haircut Rs 299 hai.";
    expect(stripInventedChargingPoint(ok, askPrice, facts)).toBe(ok);
    const ok2 = "Service charge alag lagega, haircut Rs 299 hai.";
    expect(stripInventedChargingPoint(ok2, askPrice, facts)).toBe(ok2);
  });
  it("english honest line", () => {
    const o = stripInventedChargingPoint("We have phone charging points.", "Can I charge my phone here?", facts);
    expect(o).toContain("team will check and confirm");
  });
});
