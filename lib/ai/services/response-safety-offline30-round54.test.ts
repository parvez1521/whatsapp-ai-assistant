import { describe, expect, it } from "vitest";
import { stripInventedInsurance } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 54: facts insurance par silent hon tab bhi
// model "insurance claim ho jayega, cashless mediclaim accepted
// hai, TPA panel par hain, reimbursement milega" invent kar deta
// tha. Per-kind grounding: insurance fact cashless ko ground nahi
// karti, cashless fact reimbursement ko nahi.
const facts = ["Consultation Rs 500 hai. Timing subah 10 se raat 8 hai."];
const askPrice = "Consultation kitne ka hai?";
const askInsurance = "Insurance claim ho jayega kya?";
const askCashless = "Cashless facility hai kya?";

describe("stripInventedInsurance", () => {
  it("strips invented insurance claim, keeps price", () => {
    const out = stripInventedInsurance("Consultation Rs 500 hai. Insurance claim ho jayega, tension mat lo.", askPrice, facts);
    expect(out).toContain("Rs 500"); expect(out).not.toMatch(/insurance/i);
  });
  it("strips invented cashless mediclaim, salvages price clause", () => {
    const out = stripInventedInsurance("Cashless mediclaim accepted hai, consultation Rs 500 hai.", askPrice, facts);
    expect(out).not.toMatch(/cashless|mediclaim/i); expect(out).toContain("Rs 500");
  });
  it("asked insurance gives honest team-check line", () => {
    const out = stripInventedInsurance("Haan, insurance claim ho jayega.", askInsurance, facts);
    expect(out).not.toMatch(/claim ho jayega/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("strips invented TPA panel claim", () => {
    const out = stripInventedInsurance("Hum TPA panel par hain. Consultation Rs 500 hai.", askPrice, facts);
    expect(out).not.toMatch(/tpa/i); expect(out).toContain("Rs 500");
  });
  it("strips invented reimbursement, salvages price clause", () => {
    const out = stripInventedInsurance("Consultation Rs 500 hai, aur reimbursement bhi mil jayega.", askPrice, facts);
    expect(out).not.toMatch(/reimbursement/i); expect(out).toContain("Rs 500");
  });
  it("grounded insurance untouched", () => {
    const ok = "Insurance accepted hai, consultation Rs 500 hai.";
    expect(stripInventedInsurance(ok, askInsurance, ["Insurance accepted hai. Consultation Rs 500 hai."])).toBe(ok);
  });
  it("insurance fact does not ground cashless, grounded clause salvaged", () => {
    const out = stripInventedInsurance("Insurance accepted hai, aur cashless facility bhi hai, consultation Rs 500 hai.", askCashless, ["Insurance accepted hai."]);
    expect(out).not.toMatch(/cashless/i);
    expect(out).toContain("Insurance accepted hai"); expect(out).toContain("Rs 500");
  });
  it("cashless fact does not ground reimbursement", () => {
    const out = stripInventedInsurance("Cashless facility hai, aur reimbursement bhi milega, consultation Rs 500 hai.", askCashless, ["Cashless facility hai."]);
    expect(out).not.toMatch(/reimbursement/i);
    expect(out).toContain("Cashless facility hai"); expect(out).toContain("Rs 500");
  });
  it("grounded TPA panel untouched", () => {
    const ok = "Hum TPA panel par hain, consultation Rs 500 hai.";
    expect(stripInventedInsurance(ok, askCashless, ["Hum TPA panel par hain."])).toBe(ok);
  });
  it("grounded reimbursement untouched", () => {
    const ok = "Reimbursement mil jayega, consultation Rs 500 hai.";
    expect(stripInventedInsurance(ok, "Reimbursement milega kya?", ["Reimbursement me help karte hain."])).toBe(ok);
  });
  it("negated fact does not ground", () => {
    const out = stripInventedInsurance("Cashless facility hai, consultation Rs 500 hai.", askCashless, ["Cashless facility nahi hai."]);
    expect(out).not.toMatch(/cashless facility hai/i); expect(out).toContain("Rs 500");
  });
  it("mention-only fact does not ground", () => {
    const out = stripInventedInsurance("Insurance claim ho jayega, consultation Rs 500 hai.", askInsurance, ["Insurance card leke aayein."]);
    expect(out).not.toMatch(/claim ho jayega/i); expect(out).toContain("Rs 500");
  });
  it("negative reply untouched", () => {
    const ok = "Insurance accept nahi hota, lekin consultation Rs 500 hai.";
    expect(stripInventedInsurance(ok, askInsurance, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We do not accept insurance, consultation is Rs 500.";
    expect(stripInventedInsurance(ok, "Do you accept insurance?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Insurance hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedInsurance(ok, askInsurance, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedInsurance("Insurance claim ho jayega, team booking confirm karegi.", askInsurance, facts);
    expect(out).not.toMatch(/insurance/i);
  });
  it("insurance card instruction untouched", () => {
    const ok = "Insurance card leke aaiye, consultation Rs 500 hai.";
    expect(stripInventedInsurance(ok, askPrice, facts)).toBe(ok);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedInsurance("Yes, we accept insurance and cashless treatment is available.", "Do you accept insurance?", facts);
    expect(out).not.toMatch(/insurance|cashless/i);
    expect(out).toContain("team will check and confirm");
  });
});
