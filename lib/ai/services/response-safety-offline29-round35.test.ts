import { describe, expect, it } from "vitest";
import { stripInventedSocialProof } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 35: facts me rating/review/customer-count na
// ho to model ki invented "4.9 rating / 5000+ happy customers / area
// ka best" line strip hoti hai, price rehta hai; facts me proof ho,
// hedged sahi jawab ho ya subjective best-option wording ho to
// untouched.
const salonFacts = ["Adult haircut Rs 299 hai, kids haircut Rs 199 hai."];

describe("invented social proof strip round35", () => {
  it("invented rating sentence removed, price kept", () => {
    const out = stripInventedSocialProof(
      "Haircut Rs 299 hai. Google par humari 4.9 rating hai.",
      "Haircut kitne ka hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("4.9");
  });
  it("invented happy customers clause removed", () => {
    const out = stripInventedSocialProof(
      "5000+ happy customers humse jud chuke hain, monthly plan Rs 999 hai.",
      "Plan kitne ka hai?",
      ["Monthly plan Rs 999 hai, trainer diet plan deta hai."],
    );
    expect(out).toContain("Rs 999");
    expect(out).not.toContain("5000");
  });
  it("hazaaron students removed (coaching)", () => {
    const out = stripInventedSocialProof(
      "Hazaaron students yahan se padh chuke hain. Course fee Rs 15000 hai.",
      "Course fee kitni hai?",
      ["Course fee Rs 15000 hai, 3 month ka course hai."],
    );
    expect(out).toContain("Rs 15000");
    expect(out).not.toContain("Hazaaron");
  });
  it("english top-rated removed, honest line added when asked", () => {
    const out = stripInventedSocialProof(
      "We are top-rated with a 4.8 rating. The session is Rs 3999.",
      "What is your rating?",
      ["Hair PRP session Rs 3999 hai, consultation pehle hota hai."],
    );
    expect(out).toContain("Rs 3999");
    expect(out).toContain("team will check");
    expect(out).not.toContain("4.8");
  });
  it("facts state rating: reply untouched", () => {
    const reply = "Google par 4.9 rating hai, haircut Rs 299 hai.";
    expect(stripInventedSocialProof(reply, "Rating kya hai?", [
      "Google rating 4.9 hai. Adult haircut Rs 299 hai.",
    ])).toBe(reply);
  });
  it("hedged honest answer untouched", () => {
    const reply = "Rating ki pakki jaankari nahi hai, haircut Rs 299 hai.";
    expect(stripInventedSocialProof(reply, "Rating kya hai?", salonFacts)).toBe(reply);
  });
  it("subjective best-option wording untouched", () => {
    const reply = "Ye option aapke liye best rahega, haircut Rs 299 hai.";
    expect(stripInventedSocialProof(reply, "Kaunsa option lu?", salonFacts)).toBe(reply);
  });
  it("customer asks rating, facts silent: honest line, no invented number", () => {
    const out = stripInventedSocialProof(
      "Humari rating 4.9 hai, haircut Rs 299 hai.",
      "Aapki rating kya hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("4.9");
  });
  it("only invented sentence: honest fallback", () => {
    const out = stripInventedSocialProof("Hum area ke sabse best salon hain in city.", "Aap kaise ho?", salonFacts);
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("sabse best");
  });
  it("invented review count removed, price kept", () => {
    const out = stripInventedSocialProof(
      "2000+ positive reviews mile hain, session Rs 3999 hai.",
      "Session ka price?",
      ["Hair PRP session Rs 3999 hai."],
    );
    expect(out).toContain("Rs 3999");
    expect(out).not.toContain("reviews");
  });
  it("salon price reply untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedSocialProof(reply, "Haircut kitne ka hai?", salonFacts)).toBe(reply);
  });
  it("batch size number is not social proof: untouched", () => {
    const reply = "Ek batch me 30 students hote hain, fee Rs 15000 hai.";
    expect(stripInventedSocialProof(reply, "Batch me kitne students hain?", [
      "Batch size 30 students, fee Rs 15000 hai.",
    ])).toBe(reply);
  });

  it("customer ki party size summary untouched (20 logo)", () => {
    const reply = "20 logo ki office party shaam 7 baje note hua hai.";
    expect(stripInventedSocialProof(reply, "Restaurant me 20 logo ki party booking hoti hai, shaam 7 baje", [])).toBe(reply);
  });
});
