import { describe, expect, it } from "vitest";
import { stripInventedPriceValidity } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 68: facts validity par silent hon tab
// bhi model "ye price 30 din tak valid hai, rate lock ho
// jayega" invent kar sakta tha. Duration mismatch wali fact
// ground nahi karti.
const facts = ["Adult haircut Rs 299, kids haircut Rs 199 hai. Payment UPI, card aur cash se hota hai."];
const askValid = "Ye price agle mahine tak valid rahega kya? Rate lock ho jayega?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedPriceValidity", () => {
  it("strips 30-din valid claim, keeps price", () => {
    const out = stripInventedPriceValidity("Ye price 30 din tak valid hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/valid/i); expect(out).toContain("Rs 299");
  });
  it("strips rate-lock claim", () => {
    const out = stripInventedPriceValidity("Rate lock ho jayega, haircut Rs 299 hai.", askValid, facts);
    expect(out).not.toMatch(/lock/i); expect(out).toContain("Rs 299");
  });
  it("strips duration-tak yehi price claim", () => {
    const out = stripInventedPriceValidity("30 din tak yehi price milega, haircut Rs 299 hai.", askValid, facts);
    expect(out).not.toMatch(/30 din tak/i); expect(out).toContain("Rs 299");
  });
  it("strips agle-mahine tak same rate claim", () => {
    const out = stripInventedPriceValidity("Agle mahine tak same rate rahega, haircut Rs 299 hai.", askValid, facts);
    expect(out).not.toMatch(/agle mahine/i); expect(out).toContain("Rs 299");
  });
  it("asked validity gives honest team-check line", () => {
    const out = stripInventedPriceValidity("Haan, ye price 30 din tak valid hai.", askValid, facts);
    expect(out).not.toMatch(/valid hai/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("duration mismatch fact does not ground", () => {
    const out = stripInventedPriceValidity("Ye price 30 din tak valid hai, haircut Rs 299 hai.", askValid,
      ["Ye price 7 din tak valid hai."]);
    expect(out).not.toMatch(/30 din/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedPriceValidity("Ye price 30 din tak valid hai, haircut Rs 299 hai.", askValid,
      ["Price 30 din tak valid nahi rahega."]);
    expect(out).not.toMatch(/30 din tak valid hai/i); expect(out).toContain("Rs 299");
  });
  it("grounded same-duration claim untouched", () => {
    const ok = "Ye price 30 din tak valid hai, haircut Rs 299 hai.";
    expect(stripInventedPriceValidity(ok, askValid, ["Ye price 30 din tak valid hai."])).toBe(ok);
  });
  it("grounded no-duration claim untouched", () => {
    const ok = "Rate lock ho jayega, haircut Rs 299 hai.";
    expect(stripInventedPriceValidity(ok, askValid, ["Rate 15 din tak lock rahega."])).toBe(ok);
  });
  it("plain price untouched", () => {
    const ok = "Haircut Rs 299 hai, payment UPI aur card se hota hai.";
    expect(stripInventedPriceValidity(ok, askPrice, facts)).toBe(ok);
  });
  it("card chalega after price untouched", () => {
    const ok = "Price Rs 299 hai, card chalega.";
    expect(stripInventedPriceValidity(ok, askPrice, facts)).toBe(ok);
  });
  it("negative reply untouched", () => {
    const ok = "Price 30 din tak valid nahi rahega, team confirm karegi.";
    expect(stripInventedPriceValidity(ok, askValid, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Price valid hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedPriceValidity(ok, askValid, facts)).toBe(ok);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedPriceValidity("Yes, this price is valid for 30 days.", "Is the price valid next month?", facts);
    expect(out).not.toMatch(/valid for/i);
    expect(out).toContain("team will check and confirm");
  });
});
