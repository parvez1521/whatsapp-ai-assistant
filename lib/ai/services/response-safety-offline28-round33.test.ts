import { describe, expect, it } from "vitest";
import { stripInventedResultGuarantee } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 33 (DRAFT, untested this run): facts me result
// guarantee na ho to model ki invented "100% result / pakka theek /
// guaranteed weight loss" line strip hoti hai, price/process rehta
// hai; facts me promise ho ya hedged sahi jawab ho to untouched.
const clinicFacts = [
  "Hair PRP session Rs 3999 hai, aam taur par 4-6 session lagte hain. Consultation pehle hota hai.",
];
const gymFacts = ["Monthly plan Rs 999 hai, trainer diet plan deta hai."];

describe("invented result guarantee strip round33", () => {
  it("100% result sentence removed, price kept", () => {
    const out = stripInventedResultGuarantee(
      "Hair PRP session Rs 3999 hai. 100% result milega.",
      "PRP ka price kya hai?",
      clinicFacts,
    );
    expect(out).toContain("Rs 3999");
    expect(out).not.toContain("100%");
  });
  it("pakka theek clause dropped, process kept", () => {
    const out = stripInventedResultGuarantee(
      "Pehle consultation hota hai, aur pakka theek ho jayega.",
      "Treatment kaise hota hai?",
      clinicFacts,
    );
    expect(out).toContain("consultation");
    expect(out).not.toContain("pakka");
  });
  it("guaranteed weight loss removed (gym)", () => {
    const out = stripInventedResultGuarantee(
      "Monthly plan Rs 999 hai. Guaranteed weight loss hoga.",
      "Plan kitne ka hai?",
      gymFacts,
    );
    expect(out).toContain("Rs 999");
    expect(out).not.toContain("Guaranteed");
  });
  it("english guaranteed results removed", () => {
    const out = stripInventedResultGuarantee(
      "The course fee is Rs 15000. We offer guaranteed results.",
      "What is the course fee?",
      ["Course fee Rs 15000 hai, 3 month ka course hai."],
    );
    expect(out).toContain("Rs 15000");
    expect(out).not.toContain("guaranteed");
  });
  it("facts state the promise: reply untouched", () => {
    const reply = "Selection ki guarantee ke saath batch Rs 20000 hai.";
    const out = stripInventedResultGuarantee(reply, "Batch ka price?", [
      "Selection guarantee batch Rs 20000 hai, guarantee terms admission par milte hain.",
    ]);
    expect(out).toBe(reply);
  });
  it("hedged honest answer untouched", () => {
    const reply = "Result har kisi ke liye alag hota hai, guarantee nahi de sakte. Session Rs 3999 hai.";
    expect(stripInventedResultGuarantee(reply, "Result ki guarantee hai kya?", clinicFacts)).toBe(reply);
  });
  it("normal price reply untouched", () => {
    const reply = "Hair PRP session Rs 3999 hai, 4-6 session lagte hain.";
    expect(stripInventedResultGuarantee(reply, "Price kya hai?", clinicFacts)).toBe(reply);
  });
  it("customer asks guarantee, facts silent: honest line added", () => {
    const out = stripInventedResultGuarantee(
      "Session Rs 3999 hai. 100% result ki guarantee hai.",
      "Result ki guarantee hai kya?",
      clinicFacts,
    );
    expect(out).toContain("Rs 3999");
    expect(out).toContain("alag ho sakta hai");
    expect(out).not.toContain("100%");
  });
  it("only invented sentence: hedged fallback, no invented yes", () => {
    const out = stripInventedResultGuarantee(
      "Pakka theek ho jayega.",
      "Kya pakka theek ho jayega?",
      clinicFacts,
    );
    expect(out).toContain("alag ho sakta hai");
    expect(out).not.toContain("Pakka theek");
  });
  it("warranty wording not touched by this guard", () => {
    const reply = "Machine par 1 saal ki warranty hai, price Rs 25000 hai.";
    expect(stripInventedResultGuarantee(reply, "Warranty hai kya?", ["Machine Rs 25000, 1 saal warranty."])).toBe(reply);
  });
  it("salon price reply untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedResultGuarantee(reply, "Haircut kitne ka hai?", ["Adult haircut Rs 299, kids haircut Rs 199."])).toBe(reply);
  });
  it("cure ki guarantee variant stripped", () => {
    const out = stripInventedResultGuarantee(
      "Consultation Rs 500 hai, theek hone ki guarantee hai.",
      "Consultation kitne ka hai?",
      ["Consultation Rs 500 hai."],
    );
    expect(out).toContain("Rs 500");
    expect(out).not.toContain("guarantee");
  });
});
