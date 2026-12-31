import { describe, expect, it } from "vitest";
import { stripInventedOccasionOffer } from "./ai-orchestrator";

const facts = ["Adult haircut Rs 299, kids haircut Rs 199 hai. Payment UPI, card aur cash se hota hai."];
const askB = "Birthday par koi offer hai kya?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedOccasionOffer round73", () => {
  it("strips invented birthday discount, keeps price", () => {
    const o = stripInventedOccasionOffer("Haircut Rs 299 hai, birthday par 20% off milega.", askPrice, facts);
    expect(o).not.toMatch(/birthday/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented anniversary offer", () => {
    const o = stripInventedOccasionOffer("Anniversary offer available hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/anniversary/i);
    expect(o).toContain("Rs 299");
  });
  it("strips festival discount, honest line when asked", () => {
    const o = stripInventedOccasionOffer("Diwali festival discount chal raha hai.", askB, facts);
    expect(o).not.toMatch(/diwali|discount/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("birthday fact does not ground festival claim", () => {
    const o = stripInventedOccasionOffer("Diwali discount available hai, haircut Rs 299 hai.", askPrice, ["Birthday par 10% off available hai."]);
    expect(o).not.toMatch(/diwali/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded birthday offer", () => {
    const ok = "Birthday par 10% off available hai, haircut Rs 299 hai.";
    expect(stripInventedOccasionOffer(ok, askB, ["Birthday par 10% off milta hai."])).toBe(ok);
  });
  it("keeps plain birthday greeting", () => {
    const ok = "Happy birthday! Haircut Rs 299 hai.";
    expect(stripInventedOccasionOffer(ok, askPrice, facts)).toBe(ok);
  });
  it("keeps negated occasion offer", () => {
    const ok = "Birthday offer nahi hai, haircut Rs 299 hai.";
    expect(stripInventedOccasionOffer(ok, askB, facts)).toBe(ok);
  });
  it("keeps hedged occasion offer", () => {
    const ok = "Birthday offer ki jaankari ke liye team check karke confirm karegi.";
    expect(stripInventedOccasionOffer(ok, askB, facts)).toBe(ok);
  });
  it("keeps festival-open line without offer claim", () => {
    const ok = "Festival par salon khula hai, haircut Rs 299 hai.";
    expect(stripInventedOccasionOffer(ok, askPrice, facts)).toBe(ok);
  });
  it("strips invented Eid offer, keeps price", () => {
    const o = stripInventedOccasionOffer("Eid par special offer milega, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/eid/i);
    expect(o).toContain("Rs 299");
  });
});
