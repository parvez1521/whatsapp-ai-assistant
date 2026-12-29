import { describe, expect, it } from "vitest";
import { stripInventedAccompaniment } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 32: PC retest age reply me model ne facts se
// bahar "bade ka hona zaruri" line jod di thi. Facts me accompaniment
// rule na ho to aisi invented requirement strip hoti hai, baaki reply
// rehta hai; facts me rule ho to reply untouched.
const salonFacts = [
  "Adult haircut Rs 299, kids haircut Rs 199 (12 saal se kam), beard trim Rs 149. Kids haircut 12 saal se kam umar ke bachcho ke liye hai, bachche salon aa sakte hain.",
];
const ageAsk = "Mera beta 10 saal ka hai, kids haircut hoga kya?";

describe("invented accompaniment strip round32", () => {
  it("PC case: invented bade-ka-zaruri sentence removed, age answer kept", () => {
    const out = stripInventedAccompaniment(
      "Kids haircut 12 saal se kam umar ke bachcho ke liye hai, bachche salon aa sakte hain. Bade ka hona zaruri hai.",
      ageAsk,
      salonFacts,
    );
    expect(out).toContain("12 saal se kam");
    expect(out).not.toContain("zaruri");
  });
  it("clause form: price kept, requirement clause dropped", () => {
    const out = stripInventedAccompaniment(
      "Kids haircut Rs 199 hai, lekin bade ka saath hona zaruri hai.",
      ageAsk,
      salonFacts,
    );
    expect(out).toContain("Rs 199");
    expect(out).not.toContain("zaruri");
  });
  it("english must-be-accompanied removed", () => {
    const out = stripInventedAccompaniment(
      "Kids haircut is Rs 199 for children under 12. Children must be accompanied by an adult.",
      "Can my 10 year old get a kids haircut?",
      salonFacts,
    );
    expect(out).toContain("Rs 199");
    expect(out).not.toContain("accompanied");
  });
  it("parent must be present removed", () => {
    const out = stripInventedAccompaniment(
      "Admission ho jayega. A parent must be present during the class.",
      "Meri beti 8 saal ki hai, admission hoga?",
      ["Kids batch 6 saal se upar ke bachcho ke liye hai, admission open hai."],
    );
    expect(out).toContain("Admission ho jayega");
    expect(out).not.toContain("parent must");
  });
  it("facts state the rule: reply untouched", () => {
    const reply = "Kids haircut Rs 199 hai. Bade ka saath hona zaruri hai.";
    const out = stripInventedAccompaniment(reply, ageAsk, [
      "Kids haircut Rs 199 hai. Bachcho ke saath bade ka hona zaruri hai.",
    ]);
    expect(out).toBe(reply);
  });
  it("facts state english rule: untouched", () => {
    const reply = "Children must be accompanied by a guardian.";
    const out = stripInventedAccompaniment(reply, "Can my child join?", [
      "Children must be accompanied by a guardian at all times.",
    ]);
    expect(out).toBe(reply);
  });
  it("permissive saath line untouched (not a requirement)", () => {
    const reply = "Parent ke saath bachcha salon aa sakta hai, kids haircut Rs 199 hai.";
    expect(stripInventedAccompaniment(reply, ageAsk, salonFacts)).toBe(reply);
  });
  it("normal age reply without accompaniment untouched", () => {
    const reply = "Kids haircut 12 saal se kam umar ke bachcho ke liye hai, Rs 199 lagega.";
    expect(stripInventedAccompaniment(reply, ageAsk, salonFacts)).toBe(reply);
  });
  it("customer asks accompaniment, facts silent: honest team-check added", () => {
    const out = stripInventedAccompaniment(
      "Kids haircut Rs 199 hai. Bade ka hona zaruri hai.",
      "Kya bachche ke saath bade ka hona zaruri hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 199");
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("Bade ka hona zaruri hai.");
  });
  it("only invented sentence: team-check fallback, no invented yes", () => {
    const out = stripInventedAccompaniment(
      "Bade ka hona zaruri hai.",
      "Kya bade ka saath zaruri hai?",
      salonFacts,
    );
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("hona zaruri hai");
  });
  it("guardian ke saath hi variant stripped", () => {
    const out = stripInventedAccompaniment(
      "Batch me admission ho jayega, guardian ke saath hi bachcha aa sakta hai.",
      "Beta 9 saal ka hai, admission hoga?",
      ["Kids batch 6 saal se upar ke liye hai."],
    );
    expect(out).toContain("admission ho jayega");
    expect(out).not.toContain("guardian");
  });
  it("adult price reply untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedAccompaniment(reply, "Haircut kitne ka hai?", salonFacts)).toBe(reply);
  });

  it("ek bade ka hona zaruri stripped when facts permissive", () => {
    const out = stripInventedAccompaniment("Kids haircut Rs 199 hai. Bachche ke saath ek bade ka hona zaruri hai.", "Mera beta 10 saal ka hai, kids haircut hoga kya?", ["Kids haircut 12 saal se kam bachcho ke liye hai, bachche salon aa sakte hain. Bachche bade ke saath aa sakte hain."]);
    expect(out).toContain("Rs 199");
    expect(out).not.toContain("zaruri");
  });
});
