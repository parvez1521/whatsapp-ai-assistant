import { describe, expect, it } from "vitest";
import { stripInventedPaymentMethod } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 43: facts me payment method na ho (ya sirf ek
// ho) tab bhi model "UPI chalega, card bhi accept karte hain" invent
// kar deta tha. Per-method grounding: grounded rehta hai, baaki strip.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askPay = "UPI chalega kya?";

describe("strip invented payment method round43", () => {
  it("invented upi+card stripped, price kept", () => {
    const out = stripInventedPaymentMethod("Haircut Rs 299 hai. UPI chalega, card bhi accept karte hain.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toMatch(/upi|card/i);
  });
  it("asked payment gets honest line", () => {
    const out = stripInventedPaymentMethod("UPI chalega.", askPay, facts);
    expect(out).not.toMatch(/upi/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("advance upi instruction stripped", () => {
    const out = stripInventedPaymentMethod("Advance Rs 490 UPI se bhej dijiye.", askPrice, facts);
    expect(out).not.toMatch(/upi/i);
  });
  it("mixed list keeps grounded upi only", () => {
    const out = stripInventedPaymentMethod("UPI, card aur cash accepted hai.", askPay, ["Payment UPI se ho jata hai."]);
    expect(out).toMatch(/upi/i);
    expect(out).not.toMatch(/card|cash/i);
  });
  it("negated fact does not ground card, cash kept", () => {
    const out = stripInventedPaymentMethod("Card chalega. Cash bhi de sakte hain.", askPay, ["Sirf cash chalta hai, card nahi chalta."]);
    expect(out).not.toMatch(/card/i);
    expect(out).toMatch(/cash/i);
  });
  it("hedged team-confirm untouched", () => {
    const ok = "UPI chalega ya nahi team confirm karegi.";
    expect(stripInventedPaymentMethod(ok, askPay, facts)).toBe(ok);
  });
  it("negative untouched", () => {
    const ok = "Card nahi chalta, haircut Rs 299 hai.";
    expect(stripInventedPaymentMethod(ok, askPay, facts)).toBe(ok);
  });
  it("grounded methods untouched", () => {
    const ok = "Payment UPI aur card se ho jata hai.";
    expect(stripInventedPaymentMethod(ok, askPay, ["UPI aur card accepted hai."])).toBe(ok);
  });
  it("plain price untouched", () => {
    const ok = "Haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedPaymentMethod(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const out = stripInventedPaymentMethod("You can pay by card or net banking.", "Can I pay by card?", facts);
    expect(out).not.toMatch(/card|net banking/i);
    expect(out).toContain("team will check and confirm");
  });
  it("membership card does not ground card payment", () => {
    const out = stripInventedPaymentMethod("Membership card par haircut Rs 299 hai. Card se payment ho jayega.", askPay, ["Membership card holders ko haircut Rs 299 hai."]);
    expect(out).not.toMatch(/card se payment/i);
    expect(out).toContain("Rs 299");
  });
  it("cashback is not a cash claim", () => {
    const out = stripInventedPaymentMethod("Cashback Rs 500 milega. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).toContain("Cashback");
    expect(out).toContain("Rs 299");
  });
  it("gpay stripped, price clause kept", () => {
    const out = stripInventedPaymentMethod("GPay se payment kar dijiye, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/gpay/i);
    expect(out).toContain("Rs 299");
  });
});
