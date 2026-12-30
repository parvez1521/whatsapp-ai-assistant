import { describe, expect, it } from "vitest";
import { stripInventedSupportHours } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 64: facts support timing par silent hon
// tab bhi model "24x7 support hai, kabhi bhi call kar sakte hain,
// helpline number hai, raat ko bhi team available hai" invent kar
// deta tha. Per-kind grounding hai, opening-hours fact support ko
// ground nahi karti, aur "team jald jawab degi" untouched hai.
const facts = ["Haircut Rs 299 hai. Salon subah 9 se raat 9 baje tak khula hai."];
const askPrice = "Haircut kitne ka hai?";
const askSupport = "Kya aapki 24x7 support hai? Helpline number hai kya?";

describe("stripInventedSupportHours", () => {
  it("strips invented 24x7 support, keeps price", () => {
    const out = stripInventedSupportHours("Haircut Rs 299 hai. Hamari 24x7 support hai.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/24x7/i);
  });
  it("strips invented kabhi bhi call, salvages price clause", () => {
    const out = stripInventedSupportHours("Aap kabhi bhi call kar sakte hain, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/kabhi bhi/i); expect(out).toContain("Rs 299");
  });
  it("strips invented helpline number", () => {
    const out = stripInventedSupportHours("Hamara helpline number hai, haircut Rs 299 hai.", askSupport, facts);
    expect(out).not.toMatch(/helpline/i); expect(out).toContain("Rs 299");
  });
  it("strips invented raat ko bhi team available", () => {
    const out = stripInventedSupportHours("Raat ko bhi team available hai, haircut Rs 299 hai.",
      "Raat ko team milegi kya?", facts);
    expect(out).not.toMatch(/raat ko bhi/i); expect(out).toContain("Rs 299");
  });
  it("keeps price and opening-hours clauses while stripping support claim", () => {
    const out = stripInventedSupportHours(
      "Haircut Rs 299 hai, salon subah 9 se raat 9 baje tak khula hai, 24x7 support bhi hai.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).toContain("raat 9 baje tak khula");
    expect(out).not.toMatch(/24x7/i);
  });
  it("asked support gives honest team-check line", () => {
    const out = stripInventedSupportHours("Haan, 24x7 support hai.", askSupport, facts);
    expect(out).not.toMatch(/24x7 support hai/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("24x7 fact does not ground helpline number, 24x7 clause salvaged", () => {
    const out = stripInventedSupportHours("24x7 support hai, aur helpline number bhi hai, haircut Rs 299 hai.",
      askSupport, ["24x7 support available hai."]);
    expect(out).not.toMatch(/helpline/i);
    expect(out).toContain("24x7 support hai"); expect(out).toContain("Rs 299");
  });
  it("helpline fact does not ground 24x7", () => {
    const out = stripInventedSupportHours("24x7 helpline hai, haircut Rs 299 hai.", askSupport,
      ["Helpline number hai, subah 9 se raat 9 tak."]);
    expect(out).not.toMatch(/24x7/i); expect(out).toContain("Rs 299");
  });
  it("opening-hours fact does not ground 24x7 support", () => {
    const out = stripInventedSupportHours("24x7 support hai, haircut Rs 299 hai.", askSupport,
      ["Salon subah 9 se raat 9 baje tak khula hai."]);
    expect(out).not.toMatch(/24x7/i); expect(out).toContain("Rs 299");
  });
  it("24x7 khula fact does not ground 24x7 support", () => {
    const out = stripInventedSupportHours("24x7 support hai, haircut Rs 299 hai.", askSupport,
      ["Salon 24x7 khula hai."]);
    expect(out).not.toMatch(/support hai/i); expect(out).toContain("Rs 299");
  });
  it("opening-hours fact does not ground raat team", () => {
    const out = stripInventedSupportHours("Raat ko bhi team available hai, haircut Rs 299 hai.",
      "Raat ko team milegi kya?", ["Salon raat 9 baje tak khula hai."]);
    expect(out).not.toMatch(/raat ko bhi/i); expect(out).toContain("Rs 299");
  });
  it("kabhi bhi call fact does not ground helpline", () => {
    const out = stripInventedSupportHours("Helpline number hai, haircut Rs 299 hai.", askSupport,
      ["Aap kabhi bhi call kar sakte hain."]);
    expect(out).not.toMatch(/helpline/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedSupportHours("24x7 support hai, haircut Rs 299 hai.", askSupport,
      ["24x7 support nahi hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/24x7 support hai/i); expect(out).toContain("Rs 299");
  });
  it("grounded 24x7 support untouched", () => {
    const ok = "24x7 support hai, haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, askSupport, ["24x7 support available hai."])).toBe(ok);
  });
  it("grounded helpline untouched", () => {
    const ok = "Helpline number hai, haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, askSupport, ["Hamara helpline number hai."])).toBe(ok);
  });
  it("grounded kabhi bhi call untouched", () => {
    const ok = "Aap kabhi bhi call kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, "Kabhi bhi call kar sakta hoon kya?",
      ["Customer kabhi bhi call kar sakte hain."])).toBe(ok);
  });
  it("grounded raat team untouched", () => {
    const ok = "Raat ko bhi team available hai, haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, "Raat ko team milegi kya?",
      ["Raat ko bhi team available rehti hai."])).toBe(ok);
  });
  it("team jald jawab degi untouched", () => {
    const ok = "Message kar dijiye, team jald jawab degi. Haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, askPrice, facts)).toBe(ok);
  });
  it("opening-hours reply untouched", () => {
    const ok = "Salon subah 9 se raat 9 baje tak khula hai, haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, "Salon kab tak khula hai?", facts)).toBe(ok);
  });
  it("negative reply untouched", () => {
    const ok = "24x7 support nahi hai, lekin haircut Rs 299 hai.";
    expect(stripInventedSupportHours(ok, askSupport, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We do not have a helpline number, haircut is Rs 299.";
    expect(stripInventedSupportHours(ok, "Do you have a helpline?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "24x7 support hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedSupportHours(ok, askSupport, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedSupportHours("24x7 support hai, team booking confirm karegi.", askSupport, facts);
    expect(out).not.toMatch(/24x7/i);
  });
  it("negated 24x7 clause salvaged while invented helpline stripped", () => {
    const out = stripInventedSupportHours("Helpline number hai, 24x7 support nahi hai, haircut Rs 299 hai.",
      askPrice, facts);
    expect(out).not.toMatch(/helpline/i);
    expect(out).toContain("24x7 support nahi hai"); expect(out).toContain("Rs 299");
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedSupportHours("Yes, we offer 24/7 support and you can call us anytime.",
      "Do you offer 24/7 support?", facts);
    expect(out).not.toMatch(/24\/7|anytime/i);
    expect(out).toContain("team will check and confirm");
  });
});
