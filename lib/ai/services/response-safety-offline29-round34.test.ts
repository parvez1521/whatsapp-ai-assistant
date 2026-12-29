import { describe, expect, it } from "vitest";
import { stripInventedFreebie } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 34: facts me free na ho to model ki invented
// "consultation/delivery bilkul free" line strip hoti hai, price
// rehta hai; facts me free ho, negative sahi jawab ho ya toll-free
// wording ho to untouched.
const clinicFacts = ["Hair PRP session Rs 3999 hai, consultation pehle hota hai."];
const shopFacts = ["Order par delivery charge Rs 49 hai, total bill par lagta hai."];

describe("invented freebie strip round34", () => {
  it("free consultation clause removed, price kept", () => {
    const out = stripInventedFreebie(
      "Consultation bilkul free hai, session Rs 3999 hai.",
      "Session ka price kya hai?",
      clinicFacts,
    );
    expect(out).toContain("Rs 3999");
    expect(out).not.toContain("free");
  });
  it("free delivery sentence removed, order kept", () => {
    const out = stripInventedFreebie(
      "Delivery free hai aur order Rs 600 ka hai.",
      "Order kitne ka hoga?",
      ["Product Rs 600 ka hai."],
    );
    expect(out).toContain("Rs 600");
    expect(out).not.toContain("free");
  });
  it("muft first session removed (gym)", () => {
    const out = stripInventedFreebie(
      "Pehla session muft hai. Monthly plan Rs 999 hai.",
      "Plan kitne ka hai?",
      ["Monthly plan Rs 999 hai, trainer diet plan deta hai."],
    );
    expect(out).toContain("Rs 999");
    expect(out).not.toContain("muft");
  });
  it("english free consultation removed, honest line added", () => {
    const out = stripInventedFreebie(
      "Consultation is free. The session is Rs 3999.",
      "Is consultation free?",
      clinicFacts,
    );
    expect(out).toContain("Rs 3999");
    expect(out).toContain("team will check");
    expect(out).not.toContain("Consultation is free");
  });
  it("facts state free delivery: reply untouched", () => {
    const reply = "Rs 500 se upar delivery free hai, order Rs 600 ka hai.";
    expect(stripInventedFreebie(reply, "Delivery free hai kya?", [
      "Rs 500 se upar ke order par delivery free hai.",
    ])).toBe(reply);
  });
  it("negative honest answer untouched", () => {
    const reply = "Consultation free nahi hai, Rs 500 charge lagega.";
    expect(stripInventedFreebie(reply, "Consultation free hai kya?", clinicFacts)).toBe(reply);
  });
  it("normal price reply untouched", () => {
    const reply = "Hair PRP session Rs 3999 hai, consultation pehle hota hai.";
    expect(stripInventedFreebie(reply, "Price kya hai?", clinicFacts)).toBe(reply);
  });
  it("customer asks free, facts silent: honest line, no invented yes", () => {
    const out = stripInventedFreebie(
      "Delivery bilkul free milegi, total Rs 600 hoga.",
      "Delivery free hai kya?",
      shopFacts,
    );
    expect(out).toContain("Rs 600");
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("bilkul free");
  });
  it("only invented sentence: honest fallback", () => {
    const out = stripInventedFreebie("Free trial milega.", "Trial hai kya?", [
      "Monthly plan Rs 999 hai.",
    ]);
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("Free trial milega");
  });
  it("toll-free wording untouched", () => {
    const reply = "Aap toll-free number par call kar sakte hain, session Rs 3999 hai.";
    expect(stripInventedFreebie(reply, "Number kya hai?", clinicFacts)).toBe(reply);
  });
  it("salon price reply untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedFreebie(reply, "Haircut kitne ka hai?", [
      "Adult haircut Rs 299, kids haircut Rs 199.",
    ])).toBe(reply);
  });
  it("invented free parking stripped, price kept", () => {
    const out = stripInventedFreebie(
      "Free parking available hai, haircut Rs 299 hai.",
      "Haircut kitne ka hai?",
      ["Adult haircut Rs 299 hai."],
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("parking");
  });
});
