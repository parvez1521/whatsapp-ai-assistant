import { describe, expect, it } from "vitest";
import { stripInventedReferral } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 63: facts referral par silent hon tab bhi
// model "dost ko refer karo Rs 200 milega, referral bonus hai,
// dono ko discount milega refer karne par" invent kar deta tha.
// Per-kind grounding hai (bonus fact discount ko nahi, ulta bhi
// nahi), amount bhi fact se milna chahiye, aur normal sharing
// ("dost ko number bhej dijiye") untouched hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askReferral = "Referral bonus hai kya? Dost ko refer karne par kuch milega?";

describe("stripInventedReferral", () => {
  it("strips invented refer-and-earn amount, keeps price", () => {
    const out = stripInventedReferral("Haircut Rs 299 hai. Dost ko refer karo, Rs 200 milega.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/refer|200/i);
  });
  it("strips invented referral bonus, salvages price clause", () => {
    const out = stripInventedReferral("Referral bonus hai, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/bonus/i); expect(out).toContain("Rs 299");
  });
  it("strips invented both-get-discount on referral", () => {
    const out = stripInventedReferral("Refer karne par dono ko discount milega, haircut Rs 299 hai.", askReferral, facts);
    expect(out).not.toMatch(/discount/i); expect(out).toContain("Rs 299");
  });
  it("strips invented referral percent off", () => {
    const out = stripInventedReferral("Dost ko refer karo, dono ko 20% off milega, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/20%|off milega/i); expect(out).toContain("Rs 299");
  });
  it("strips invented free service on referral", () => {
    const out = stripInventedReferral("Refer karne par free haircut milega, haircut Rs 299 hai.", askReferral, facts);
    expect(out).not.toMatch(/free/i); expect(out).toContain("Rs 299");
  });
  it("strips invented referral program", () => {
    const out = stripInventedReferral("Hamara referral program hai, haircut Rs 299 hai.", askReferral, facts);
    expect(out).not.toMatch(/referral program/i); expect(out).toContain("Rs 299");
  });
  it("asked referral gives honest team-check line", () => {
    const out = stripInventedReferral("Haan, referral bonus Rs 200 hai.", askReferral, facts);
    expect(out).not.toMatch(/bonus|200/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("bonus fact does not ground refer-discount, bonus clause salvaged", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, aur refer karne par 20% discount bhi milega, haircut Rs 299 hai.",
      askReferral, ["Dost ko refer karne par Rs 200 bonus milta hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/discount/i);
    expect(out).toContain("Referral bonus Rs 200 hai"); expect(out).toContain("Rs 299");
  });
  it("discount fact does not ground referral bonus", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, haircut Rs 299 hai.", askReferral,
      ["Refer karne par dono ko 20% discount milta hai."]);
    expect(out).not.toMatch(/bonus/i); expect(out).toContain("Rs 299");
  });
  it("program-only fact does not ground bonus amount", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, haircut Rs 299 hai.", askReferral,
      ["Referral program hai."]);
    expect(out).not.toMatch(/bonus/i); expect(out).toContain("Rs 299");
  });
  it("generic discount fact does not ground referral discount", () => {
    const out = stripInventedReferral("Refer karne par dono ko 20% discount milega, haircut Rs 299 hai.", askReferral,
      ["Sabko 20% discount hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/discount/i); expect(out).toContain("Rs 299");
  });
  it("loyalty fact does not ground referral bonus", () => {
    const out = stripInventedReferral("Refer karne par bonus points milenge, haircut Rs 299 hai.", askReferral,
      ["Loyalty points milte hain, regular customers ko discount hai."]);
    expect(out).not.toMatch(/bonus/i); expect(out).toContain("Rs 299");
  });
  it("wrong bonus amount stripped even when bonus fact exists", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, haircut Rs 299 hai.", askReferral,
      ["Refer karne par Rs 100 bonus milta hai."]);
    expect(out).not.toMatch(/bonus|200/i); expect(out).toContain("Rs 299");
  });
  it("wrong discount percent stripped even when discount fact exists", () => {
    const out = stripInventedReferral("Refer karne par dono ko 50% discount milega, haircut Rs 299 hai.", askReferral,
      ["Refer karne par dono ko 20% discount milta hai."]);
    expect(out).not.toMatch(/50%|discount/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, haircut Rs 299 hai.", askReferral,
      ["Referral bonus nahi hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/bonus/i); expect(out).toContain("Rs 299");
  });
  it("grounded bonus with amount untouched", () => {
    const ok = "Dost ko refer karo, Rs 200 bonus milega, haircut Rs 299 hai.";
    expect(stripInventedReferral(ok, askReferral, ["Dost ko refer karne par Rs 200 bonus milta hai."])).toBe(ok);
  });
  it("grounded refer-discount untouched", () => {
    const ok = "Refer karne par dono ko 20% discount milega, haircut Rs 299 hai.";
    expect(stripInventedReferral(ok, askReferral, ["Dost ko refer karo, dono ko 20% discount milega."])).toBe(ok);
  });
  it("grounded program untouched", () => {
    const ok = "Hamara referral program hai, haircut Rs 299 hai.";
    expect(stripInventedReferral(ok, askReferral, ["Referral program hai."])).toBe(ok);
  });
  it("normal sharing untouched", () => {
    const ok = "Dost ko number bhej dijiye, haircut Rs 299 hai.";
    expect(stripInventedReferral(ok, askPrice, facts)).toBe(ok);
  });
  it("sharing with price untouched", () => {
    const ok = "Apne dost ko bhi bata dijiye, haircut Rs 299 hai.";
    expect(stripInventedReferral(ok, askPrice, facts)).toBe(ok);
  });
  it("negative reply untouched", () => {
    const ok = "Referral bonus nahi hai, lekin haircut Rs 299 hai.";
    expect(stripInventedReferral(ok, askReferral, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We don't have a referral program, haircut is Rs 299.";
    expect(stripInventedReferral(ok, "Do you have a referral program?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Referral bonus hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedReferral(ok, askReferral, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, team booking confirm karegi.", askReferral, facts);
    expect(out).not.toMatch(/bonus/i);
  });
  it("negated discount clause salvaged while invented bonus stripped", () => {
    const out = stripInventedReferral("Referral bonus Rs 200 hai, refer par discount nahi hai, haircut Rs 299 hai.",
      askPrice, facts);
    expect(out).not.toMatch(/bonus/i);
    expect(out).toContain("discount nahi hai"); expect(out).toContain("Rs 299");
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedReferral("Yes, refer a friend and both of you get a Rs 200 bonus.",
      "Do you have a referral bonus?", facts);
    expect(out).not.toMatch(/bonus|200/i);
    expect(out).toContain("team will check and confirm");
  });
});
