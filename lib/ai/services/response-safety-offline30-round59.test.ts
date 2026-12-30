import { describe, expect, it } from "vitest";
import { stripInventedGiftCard } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 59: facts gift card par silent hon tab bhi
// model "gift card milta hai, gift voucher Rs 500 ka hai, prepaid
// card chalega" invent kar deta tha. Coupon/discount fact gift
// card ko ground nahi karti; amount bhi grounded hona chahiye.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askGift = "Gift card milta hai kya?";
const askPrepaid = "Prepaid card chalega kya?";

describe("stripInventedGiftCard", () => {
  it("strips invented gift card, keeps price", () => {
    const out = stripInventedGiftCard("Haircut Rs 299 hai. Gift card bhi milta hai.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/gift card/i);
  });
  it("strips invented gift voucher amount, salvages price clause", () => {
    const out = stripInventedGiftCard("Gift voucher Rs 500 ka hai, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/voucher|Rs 500/i); expect(out).toContain("Rs 299");
  });
  it("strips invented prepaid card acceptance", () => {
    const out = stripInventedGiftCard("Prepaid card chalega, haircut Rs 299 hai.", askPrepaid, facts);
    expect(out).not.toMatch(/prepaid/i); expect(out).toContain("Rs 299");
  });
  it("asked gift card gives honest team-check line", () => {
    const out = stripInventedGiftCard("Haan gift card milta hai.", askGift, facts);
    expect(out).not.toMatch(/gift card milta/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("coupon fact does not ground gift card", () => {
    const out = stripInventedGiftCard("Gift card milta hai, haircut Rs 299 hai.", askGift,
      ["10% discount coupon hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/gift card milta/i); expect(out).toContain("Rs 299");
  });
  it("discount voucher fact does not ground gift card", () => {
    const out = stripInventedGiftCard("Gift card milta hai, haircut Rs 299 hai.", askGift,
      ["Discount voucher available hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/gift card milta/i); expect(out).toContain("Rs 299");
  });
  it("discount voucher reply untouched by this guard", () => {
    const ok = "Discount voucher chalega, haircut Rs 299 hai.";
    expect(stripInventedGiftCard(ok, "Voucher chalega kya?", facts)).toBe(ok);
  });
  it("coupon reply untouched by this guard", () => {
    const ok = "Coupon chalega, 10% discount milega.";
    expect(stripInventedGiftCard(ok, "Coupon hai kya?", facts)).toBe(ok);
  });
  it("grounded gift card untouched", () => {
    const ok = "Gift card milta hai, haircut Rs 299 hai.";
    expect(stripInventedGiftCard(ok, askGift, ["Gift card available hai. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("grounded gift voucher amount untouched", () => {
    const ok = "Gift voucher Rs 500 ka hai, haircut Rs 299 hai.";
    expect(stripInventedGiftCard(ok, askGift, ["Gift voucher Rs 500 ka hai."])).toBe(ok);
  });
  it("plain gift fact does not ground invented amount", () => {
    const out = stripInventedGiftCard("Gift card Rs 500 ka milta hai, haircut Rs 299 hai.", askGift,
      ["Gift card available hai."]);
    expect(out).not.toMatch(/Rs 500/); expect(out).toContain("Rs 299");
  });
  it("wrong amount stripped even when gift voucher grounded", () => {
    const out = stripInventedGiftCard("Gift voucher Rs 1000 ka hai, haircut Rs 299 hai.", askGift,
      ["Gift voucher Rs 500 ka hai."]);
    expect(out).not.toMatch(/Rs 1000/); expect(out).toContain("Rs 299");
  });
  it("gift fact does not ground prepaid, grounded gift clause salvaged", () => {
    const out = stripInventedGiftCard("Gift card milta hai, aur prepaid card bhi chalega, haircut Rs 299 hai.",
      askPrepaid, ["Gift card available hai."]);
    expect(out).not.toMatch(/prepaid/i);
    expect(out).toContain("Gift card milta hai"); expect(out).toContain("Rs 299");
  });
  it("prepaid fact does not ground gift voucher", () => {
    const out = stripInventedGiftCard("Gift voucher milta hai, haircut Rs 299 hai.", askGift,
      ["Prepaid card chalega. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/voucher/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedGiftCard("Gift card milta hai, haircut Rs 299 hai.", askGift,
      ["Gift card nahi milta hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/gift card milta/i); expect(out).toContain("Rs 299");
  });
  it("negative reply untouched", () => {
    const ok = "Gift card nahi milta hai, lekin haircut Rs 299 hai.";
    expect(stripInventedGiftCard(ok, askGift, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We don't accept gift cards, haircut is Rs 299.";
    expect(stripInventedGiftCard(ok, "Do you accept gift cards?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Gift card hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedGiftCard(ok, askGift, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedGiftCard("Gift card milta hai, team booking confirm karegi.", askGift, facts);
    expect(out).not.toMatch(/gift card milta/i);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedGiftCard("Yes, we have gift cards and prepaid cards are accepted.",
      "Do you sell gift cards?", facts);
    expect(out).not.toMatch(/we have gift|prepaid/i);
    expect(out).toContain("team will check and confirm");
  });
});
