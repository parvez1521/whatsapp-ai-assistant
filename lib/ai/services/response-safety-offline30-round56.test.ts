import { describe, expect, it } from "vitest";
import { stripInventedStaffClaim } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 56: facts staff par silent hon tab bhi
// model "female staff/barber available hai, lady doctor hai,
// English speaking staff hai, Marathi/Gujarati bolne wala staff
// hai" invent kar deta tha. Per-kind grounding: female fact
// language ko, English fact Marathi ko ground nahi karti;
// "pasandeeda barber chun sakte" preference fact bhi ground nahi
// karti.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askFemale = "Female staff hai kya?";
const askLady = "Lady doctor hai kya?";
const prefFacts = ["Aap apna pasandeeda barber chun sakte hain. Haircut Rs 299 hai."];

describe("stripInventedStaffClaim", () => {
  it("strips invented female staff, keeps price", () => {
    const out = stripInventedStaffClaim("Haircut Rs 299 hai. Female staff available hai, aaram se aaiye.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/female/i);
  });
  it("asked lady doctor gives honest team-check line", () => {
    const out = stripInventedStaffClaim("Haan, lady doctor hai, aap aa sakte hain.", askLady, facts);
    expect(out).not.toMatch(/lady doctor/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("strips invented English speaking staff", () => {
    const out = stripInventedStaffClaim("Haircut Rs 299 hai, English speaking staff bhi hai.", askPrice, facts);
    expect(out).not.toMatch(/english/i); expect(out).toContain("Rs 299");
  });
  it("strips invented Marathi staff, salvages price clause", () => {
    const out = stripInventedStaffClaim("Marathi bolne wala staff hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/marathi/i); expect(out).toContain("Rs 299");
  });
  it("strips invented Gujarati therapist", () => {
    const out = stripInventedStaffClaim("Gujarati bolne wali therapist milegi, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/gujarati/i); expect(out).toContain("Rs 299");
  });
  it("strips invented staff-English-bolta claim", () => {
    const out = stripInventedStaffClaim("Hamara staff English bolta hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/english/i); expect(out).toContain("Rs 299");
  });
  it("grounded female staff untouched", () => {
    const ok = "Female staff available hai, haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askFemale, ["Salon me female staff hai. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("grounded lady doctor untouched", () => {
    const ok = "Lady doctor hai, consultation Rs 500 hai.";
    expect(stripInventedStaffClaim(ok, askLady, ["Clinic me lady doctor hai."])).toBe(ok);
  });
  it("female fact does not ground English, grounded female clause salvaged", () => {
    const out = stripInventedStaffClaim("Female staff hai, aur English speaking staff bhi hai, haircut Rs 299 hai.", askPrice, ["Salon me female staff hai."]);
    expect(out).not.toMatch(/english/i);
    expect(out).toMatch(/female staff hai/i); expect(out).toContain("Rs 299");
  });
  it("English fact does not ground Marathi, grounded English clause salvaged", () => {
    const out = stripInventedStaffClaim("English speaking staff hai, aur Marathi bolne wala staff bhi hai, haircut Rs 299 hai.", askPrice, ["English speaking staff hai."]);
    expect(out).not.toMatch(/marathi/i);
    expect(out).toMatch(/english speaking staff hai/i); expect(out).toContain("Rs 299");
  });
  it("grounded Marathi untouched", () => {
    const ok = "Marathi bolne wala staff hai, haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askPrice, ["Hamari team Marathi bolti hai."])).toBe(ok);
  });
  it("grounded English untouched", () => {
    const ok = "English speaking staff hai, haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askPrice, ["English speaking staff available hai."])).toBe(ok);
  });
  it("preference fact does not ground female staff", () => {
    const out = stripInventedStaffClaim("Female barber available hai, haircut Rs 299 hai.", askFemale, prefFacts);
    expect(out).not.toMatch(/female/i);
    expect(out).toContain("Rs 299");
    expect(out).toContain("team check karke confirm karegi");
  });
  it("preference fact does not ground language staff", () => {
    const out = stripInventedStaffClaim("Marathi bolne wala staff hai, haircut Rs 299 hai.", askPrice, prefFacts);
    expect(out).not.toMatch(/marathi/i); expect(out).toContain("Rs 299");
  });
  it("preference reply untouched by this guard", () => {
    const ok = "Aap apna pasandeeda barber chun sakte hain, haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("ladies haircut fact does not ground female staff", () => {
    const out = stripInventedStaffClaim("Female staff hai, haircut Rs 299 hai.", askPrice, ["Ladies haircut Rs 399 hai."]);
    expect(out).not.toMatch(/female/i); expect(out).toContain("Rs 299");
  });
  it("ladies haircut reply untouched", () => {
    const ok = "Ladies haircut Rs 399 hai, haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("English menu fact does not ground English speaking staff", () => {
    const out = stripInventedStaffClaim("English speaking staff hai, haircut Rs 299 hai.", askPrice, ["Menu English me hai."]);
    expect(out).not.toMatch(/english/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedStaffClaim("Female staff hai, haircut Rs 299 hai.", askPrice, ["Salon me female staff nahi hai."]);
    expect(out).not.toMatch(/female/i); expect(out).toContain("Rs 299");
  });
  it("negative reply untouched", () => {
    const ok = "Female staff nahi hai, lekin haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askFemale, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Lady doctor hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedStaffClaim(ok, askLady, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge, honest line appended", () => {
    const out = stripInventedStaffClaim("Female staff hai, team booking confirm karegi.", askFemale, facts);
    expect(out).not.toMatch(/female/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("customer speaking English untouched", () => {
    const ok = "Aap English me baat kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedStaffClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("preference question untouched", () => {
    const ok = "Kya aapko female staff chahiye?";
    expect(stripInventedStaffClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedStaffClaim("Yes, we have a female barber and English speaking staff.", "Do you have a female barber?", facts);
    expect(out).not.toMatch(/female|english/i);
    expect(out).toContain("team will check and confirm");
  });
});
