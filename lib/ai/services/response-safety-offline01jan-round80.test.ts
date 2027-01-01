import { describe, expect, it } from "vitest";
import { stripInventedParking } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Walk-in chalega, bina appointment bhi aa sakte hain."];
const askParking = "Parking hai kya, car kahan park karu?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedParking round80", () => {
  it("strips invented parking available, keeps price", () => {
    const o = stripInventedParking("Parking available hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/parking/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented park kar sakte, keeps price", () => {
    const o = stripInventedParking("Saamne park kar sakte hain, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/park kar sakte/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-parking, honest line when asked", () => {
    const o = stripInventedParking("Parking nahi hai, road par park karna padega.", askParking, facts);
    expect(o).not.toMatch(/parking nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented free parking, keeps price", () => {
    const o = stripInventedParking("Free parking milegi, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/free parking/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded parking", () => {
    const ok = "Parking available hai, haircut Rs 299 hai.";
    expect(stripInventedParking(ok, askParking, ["Parking available hai, salon ke saamne bike aur car parking milti hai."])).toBe(ok);
  });
  it("parking fact does not ground no-parking claim", () => {
    const o = stripInventedParking("Parking nahi hai, haircut Rs 299 hai.", askPrice,
      ["Parking available hai."]);
    expect(o).not.toMatch(/parking nahi/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded no-parking", () => {
    const ok = "Parking nahi hai, haircut Rs 299 hai.";
    expect(stripInventedParking(ok, askParking, ["Parking nahi hai, road par park karna padega."])).toBe(ok);
  });
  it("no-parking fact does not ground parking claim", () => {
    const o = stripInventedParking("Parking available hai, haircut Rs 299 hai.", askPrice,
      ["Parking nahi hai."]);
    expect(o).not.toMatch(/parking/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged parking line", () => {
    const ok = "Parking hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedParking(ok, askParking, facts)).toBe(ok);
  });
  it("keeps plain booking request note and price", () => {
    const ok = "Kal 6 baje booking request note kar li hai, team confirm karegi. Haircut Rs 299 hai.";
    expect(stripInventedParking(ok, askPrice, facts)).toBe(ok);
  });
});
