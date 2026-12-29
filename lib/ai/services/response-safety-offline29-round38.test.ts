import { describe, expect, it } from "vitest";
import { correctServicePrices } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 38: T012 retest me model ne services list me
// "kids haircut Rs 490" likh diya tha — advance amount service price
// me ghus gaya. Facts wale priced item ke naam ke turant baad galat
// Rs amount aaye to sahi price se in-place replace; total/advance/
// discount/quantity wale amount untouched.
const salonFacts = [
  "Adult haircut Rs 299, kids haircut Rs 199 (12 saal se kam), beard trim Rs 149, hair spa Rs 799.",
];

describe("service price mismatch correction round38", () => {
  it("advance amount in service list corrected, advance kept", () => {
    const out = correctServicePrices(
      "Services: adult haircut Rs 299, kids haircut Rs 490. Advance Rs 490 dena hoga.",
      salonFacts,
    );
    expect(out).toContain("kids haircut Rs 199");
    expect(out).toContain("Advance Rs 490");
  });
  it("hinglish kids alias corrected", () => {
    const out = correctServicePrices("Baccho ka haircut Rs 490 hai.", salonFacts);
    expect(out).toContain("Rs 199");
    expect(out).not.toContain("490");
  });
  it("wrong spa price corrected, correct beard untouched", () => {
    const out = correctServicePrices("Hair spa Rs 999 hai, beard trim Rs 149 hai.", salonFacts);
    expect(out).toContain("Hair spa Rs 799");
    expect(out).toContain("beard trim Rs 149");
  });
  it("correct prices untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(correctServicePrices(reply, salonFacts)).toBe(reply);
  });
  it("quantity total untouched", () => {
    const reply = "2 kids haircut ka total Rs 398 hoga.";
    expect(correctServicePrices(reply, salonFacts)).toBe(reply);
  });
  it("quantity amount untouched", () => {
    const reply = "2 kids haircut Rs 398 me ho jayega.";
    expect(correctServicePrices(reply, salonFacts)).toBe(reply);
  });
  it("advance sentence untouched", () => {
    const reply = "Kids haircut ke liye advance Rs 100 dena hoga, baaki baad me.";
    expect(correctServicePrices(reply, salonFacts)).toBe(reply);
  });
  it("unknown service untouched", () => {
    const reply = "Facial Rs 599 hai.";
    expect(correctServicePrices(reply, salonFacts)).toBe(reply);
  });
  it("list style both corrected", () => {
    const out = correctServicePrices("Kids haircut: Rs 490, adult haircut: Rs 350.", salonFacts);
    expect(out).toContain("Kids haircut: Rs 199");
    expect(out).toContain("adult haircut: Rs 299");
  });
  it("discount amount untouched", () => {
    const reply = "Kids haircut par 10 percent discount ke baad Rs 179.10 hoga, team confirm karegi.";
    expect(correctServicePrices(reply, salonFacts)).toBe(reply);
  });
  it("no facts untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(correctServicePrices(reply, [])).toBe(reply);
  });
  it("every wrong occurrence corrected", () => {
    const out = correctServicePrices(
      "Kids haircut Rs 490 hai aur kids haircut Rs 199 bhi likha hai.",
      salonFacts,
    );
    expect(out).not.toContain("490");
    expect(out.match(/Rs 199/g)).toHaveLength(2);
  });
});
