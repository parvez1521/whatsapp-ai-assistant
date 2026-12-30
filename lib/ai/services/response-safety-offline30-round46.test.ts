import { describe, expect, it } from "vitest";
import { stripInventedRefundExchange } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 46: facts refund/exchange/return policy par
// silent hon tab bhi model "7 din me full refund milega / paisa
// wapas mil jayega / exchange ho jayega" invent kar deta tha.
// Per-type grounding: grounded claim rehti hai, baaki pakki claim
// strip, price clause bachta hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askRefund = "Refund milega kya agar pasand na aaye?";

describe("stripInventedRefundExchange", () => {
  it("strips invented full-refund window, keeps price", () => {
    const out = stripInventedRefundExchange("Haircut Rs 299 hai. 7 din me full refund milega.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toMatch(/refund/i);
  });

  it("strips invented paisa-wapas clause, keeps price clause", () => {
    const out = stripInventedRefundExchange("Course Rs 5000 ka hai, pasand na aaye to paisa wapas mil jayega.", askPrice, facts);
    expect(out).toContain("Rs 5000");
    expect(out).not.toMatch(/paisa wapas/i);
  });

  it("strips invented exchange promise", () => {
    const out = stripInventedRefundExchange("Size exchange ho jayega. Shirt Rs 999 ki hai.", askPrice, facts);
    expect(out).not.toMatch(/exchange/i);
    expect(out).toContain("Rs 999");
  });

  it("strips invented no-questions return", () => {
    const out = stripInventedRefundExchange("Bina koi sawal return kar sakte hain, product Rs 1499 ka hai.", askPrice, facts);
    expect(out).not.toMatch(/return/i);
    expect(out).toContain("Rs 1499");
  });

  it("asked + nothing grounded gives honest team-check line", () => {
    const out = stripInventedRefundExchange("7 din me full refund milega.", askRefund, facts);
    expect(out).not.toMatch(/7 din/i);
    expect(out).toContain("team check karke confirm karegi");
  });

  it("grounded 7-day refund untouched", () => {
    const ok = "7 din ke andar refund milta hai, course Rs 5000 ka hai.";
    expect(stripInventedRefundExchange(ok, askRefund, ["7 din ke andar refund milta hai."])).toBe(ok);
  });

  it("wrong duration stripped despite refund fact", () => {
    const out = stripInventedRefundExchange("30 din me refund milega, course Rs 5000 ka hai.", askRefund, ["7 din ke andar refund milta hai."]);
    expect(out).not.toMatch(/30 din/i);
    expect(out).toContain("Rs 5000");
  });

  it("full claim stripped when fact only says refund", () => {
    const out = stripInventedRefundExchange("Full refund milega, course Rs 5000 ka hai.", askRefund, ["Refund milta hai."]);
    expect(out).not.toMatch(/full refund/i);
    expect(out).toContain("Rs 5000");
  });

  it("refund fact does not ground exchange", () => {
    const out = stripInventedRefundExchange("Exchange ho jayega, shirt Rs 999 ki hai.", askPrice, ["Refund milta hai."]);
    expect(out).not.toMatch(/exchange/i);
    expect(out).toContain("Rs 999");
  });

  it("negated fact does not ground", () => {
    const out = stripInventedRefundExchange("Refund milega, course Rs 5000 ka hai.", askRefund, ["Refund nahi milta hai."]);
    expect(out).not.toMatch(/refund milega/i);
    expect(out).toContain("Rs 5000");
  });

  it("cancel-only fact does not ground non-cancel refund", () => {
    const out = stripInventedRefundExchange("Refund milega, course Rs 5000 ka hai.", askRefund, ["Cancel karne par refund milta hai."]);
    expect(out).not.toMatch(/refund milega/i);
    expect(out).toContain("Rs 5000");
  });

  it("cancel sentence untouched (cancel guards own it)", () => {
    const ok = "Booking cancel karne par refund milega.";
    expect(stripInventedRefundExchange(ok, "Cancel karu to refund milega?", facts)).toBe(ok);
  });

  it("negative reply untouched", () => {
    const ok = "Refund nahi milta hai, course Rs 5000 ka hai.";
    expect(stripInventedRefundExchange(ok, askRefund, facts)).toBe(ok);
  });

  it("hedged reply untouched", () => {
    const ok = "Refund hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedRefundExchange(ok, askRefund, facts)).toBe(ok);
  });

  it("mixed team-booking clause is not a hedge", () => {
    const out = stripInventedRefundExchange("7 din me full refund milega, team booking confirm karegi.", askRefund, facts);
    expect(out).not.toMatch(/full refund/i);
  });

  it("english invented refund gets english honest line", () => {
    const out = stripInventedRefundExchange("You will get a full refund within 7 days.", "Will I get a refund?", facts);
    expect(out).not.toMatch(/full refund/i);
    expect(out).toContain("team will check and confirm");
  });
});
