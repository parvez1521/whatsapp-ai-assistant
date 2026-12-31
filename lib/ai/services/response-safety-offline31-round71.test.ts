import { describe, expect, it } from "vitest";
import { stripInventedGroupBooking } from "./ai-orchestrator";

const facts = ["Adult haircut Rs 299, kids haircut Rs 199 hai. Payment UPI, card aur cash se hota hai."];
const askG = "Hum 8 dost hain, group booking ho jayegi?";
const askP = "Haircut kitne ka hai?";

describe("stripInventedGroupBooking round71", () => {
  it("strips invented group rate, keeps price", () => {
    const o = stripInventedGroupBooking("Haircut Rs 299 hai, group booking par special rate milega.", askP, facts);
    expect(o).not.toMatch(/group booking/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented corporate tie-up", () => {
    const o = stripInventedGroupBooking("Corporate tie-up available hai, haircut Rs 299 hai.", askP, facts);
    expect(o).not.toMatch(/corporate/i);
    expect(o).toContain("Rs 299");
  });
  it("strips wedding package, honest line when asked", () => {
    const o = stripInventedGroupBooking("Shaadi ke liye wedding package milega.", askG, facts);
    expect(o).not.toMatch(/wedding package/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("corporate fact does not ground group claim", () => {
    const o = stripInventedGroupBooking("Group booking ho jayegi, haircut Rs 299 hai.", askG, ["Corporate booking available hai."]);
    expect(o).not.toMatch(/group booking/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded group booking", () => {
    const ok = "Group booking available hai, haircut Rs 299 hai.";
    expect(stripInventedGroupBooking(ok, askG, ["Group booking 5 ya zyada logo ke liye available hai."])).toBe(ok);
  });
  it("keeps plain bridal service price", () => {
    const ok = "Bridal makeup Rs 4999 hai, haircut Rs 299 hai.";
    expect(stripInventedGroupBooking(ok, askP, facts)).toBe(ok);
  });
  it("keeps plain coming-with-friends line", () => {
    const ok = "Aap doston ke saath aa sakte hain, haircut Rs 299 hai.";
    expect(stripInventedGroupBooking(ok, askG, facts)).toBe(ok);
  });
  it("keeps negated group booking", () => {
    const ok = "Group booking nahi hoti, sirf individual appointment hota hai.";
    expect(stripInventedGroupBooking(ok, askG, facts)).toBe(ok);
  });
  it("keeps hedged group line", () => {
    const ok = "Group booking ki jaankari ke liye team check karke confirm karegi.";
    expect(stripInventedGroupBooking(ok, askG, facts)).toBe(ok);
  });
  it("english invented group booking gets honest line", () => {
    const o = stripInventedGroupBooking("Group booking is available with a special rate.", "Do you take group bookings?", facts);
    expect(o).not.toMatch(/group booking/i);
    expect(o).toContain("team will check and confirm");
  });
});
