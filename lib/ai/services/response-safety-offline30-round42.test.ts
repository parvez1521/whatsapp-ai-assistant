import { describe, expect, it } from "vitest";
import { stripInventedDiscount } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 42: facts me discount na ho tab bhi model pakka
// "20% discount milega / cashback / BOGO" bol deta tha; sirf ulta
// "koi discount nahi" guard tha. Hedged team-confirm jawab safe hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askDiscount = "Koi discount milega kya?";

describe("strip invented discount round42", () => {
  it("percent discount stripped, price kept", () => {
    const out = stripInventedDiscount("Haircut Rs 299 hai. Aapko 20% discount milega.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("20%");
  });
  it("first-visit off stripped, honest line when asked", () => {
    const out = stripInventedDiscount("First visit par 15% off milega.", askDiscount, facts);
    expect(out).not.toContain("15%");
    expect(out).toContain("team check karke confirm karegi");
  });
  it("rs cashback stripped", () => {
    const out = stripInventedDiscount("Booking par Rs 500 cashback milega. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toContain("cashback");
    expect(out).toContain("Rs 299");
  });
  it("bogo stripped", () => {
    const out = stripInventedDiscount("Abhi buy one get one free chal raha hai.", askDiscount, facts);
    expect(out).not.toContain("buy one");
    expect(out).toContain("confirm karegi");
  });
  it("coupon code stripped, price clause kept", () => {
    const out = stripInventedDiscount("Haircut Rs 299 hai, coupon code use karne par extra off milega.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("coupon");
  });
  it("festive offer stripped", () => {
    const out = stripInventedDiscount("Festive offer chal raha hai, jaldi booking kar dijiye.", askPrice, facts);
    expect(out).not.toContain("Festive offer");
  });
  it("hedged team-confirm discount untouched", () => {
    const ok = "10% discount team confirm karegi, advance Rs 490 dena hoga.";
    expect(stripInventedDiscount(ok, askDiscount, facts)).toBe(ok);
  });
  it("hedged mil sakta untouched", () => {
    const ok = "Discount mil sakta hai, team check karke batayegi.";
    expect(stripInventedDiscount(ok, askDiscount, facts)).toBe(ok);
  });
  it("negative untouched", () => {
    const ok = "Discount nahi milega, haircut Rs 299 hai.";
    expect(stripInventedDiscount(ok, askDiscount, facts)).toBe(ok);
  });
  it("grounded discount in facts untouched", () => {
    const ok = "Aapko 10% discount milega, haircut Rs 299 hai.";
    expect(stripInventedDiscount(ok, askDiscount, ["Weekday par 10% discount milta hai."])).toBe(ok);
  });
  it("no-discount facts do not ground an invented discount", () => {
    const out = stripInventedDiscount("Aapko 20% discount milega.", askDiscount, ["Koi discount nahi hai."]);
    expect(out).not.toContain("20%");
  });
  it("discount-cap facts untouched (appendDiscountCapLine flow)", () => {
    const ok = "Discount max 10 percent tak team confirm karegi.";
    expect(stripInventedDiscount(ok, askDiscount, ["Discount max 10 percent tak team confirm karegi."])).toBe(ok);
  });
  it("plain price reply untouched", () => {
    const ok = "Haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedDiscount(ok, askPrice, facts)).toBe(ok);
  });
  it("team booking confirm is not a discount hedge", () => {
    const out = stripInventedDiscount("20% discount milega, team booking confirm karegi.", askDiscount, facts);
    expect(out).not.toContain("20%");
  });
  it("english invented discount gets english honest line", () => {
    const out = stripInventedDiscount("You will get 20% discount today.", "Any discount available?", facts);
    expect(out).not.toContain("20%");
    expect(out).toContain("team will check and confirm");
  });
});
