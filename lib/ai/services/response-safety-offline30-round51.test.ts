import { describe, expect, it } from "vitest";
import { stripInventedBranch } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 51: facts branch par silent hon tab bhi
// model "hamari 5 branches hain / dusri branch Bandra me hai /
// nearby branch / dusra outlet/center" invent kar deta tha.
// Per-kind grounding: branch fact outlet ko ground nahi karti,
// single address fact branch claim ko ground nahi karti. Count
// fact se match na kare to strip. "Branch" shabd bina claim ke
// (customer echo) untouched.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askBranch = "Aapki dusri branch kahan hai?";

describe("stripInventedBranch", () => {
  it("strips invented branch count, keeps price", () => {
    const out = stripInventedBranch("Hamari 5 branches hain, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/branches/i); expect(out).toContain("Rs 299");
  });
  it("strips invented dusri branch, keeps address clause", () => {
    const out = stripInventedBranch("Dusri branch Bandra me hai, yahan ka address MG Road hai.", askPrice, facts);
    expect(out).not.toMatch(/Bandra/i); expect(out).toContain("MG Road");
  });
  it("strips invented nearby branch", () => {
    const out = stripInventedBranch("Nearby branch bhi hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/branch/i); expect(out).toContain("Rs 299");
  });
  it("strips invented dusra outlet", () => {
    const out = stripInventedBranch("Dusra outlet Andheri me hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/outlet/i); expect(out).toContain("Rs 299");
  });
  it("strips invented another center", () => {
    const out = stripInventedBranch("Another center is nearby, haircut is Rs 299.", "What is the haircut price?", facts);
    expect(out).not.toMatch(/center/i); expect(out).toContain("Rs 299");
  });
  it("asked branch gives honest team-check line", () => {
    const out = stripInventedBranch("Haan, dusri branch Bandra me hai.", askBranch, facts);
    expect(out).not.toMatch(/Bandra/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("grounded count match untouched", () => {
    const ok = "Hamari 3 branches hain, haircut Rs 299 hai.";
    expect(stripInventedBranch(ok, askBranch, ["Hamari 3 branches hain."])).toBe(ok);
  });
  it("count mismatch stripped even when branch grounded", () => {
    const out = stripInventedBranch("Hamari 5 branches hain, haircut Rs 299 hai.", askPrice, ["Hamari 3 branches hain."]);
    expect(out).not.toMatch(/branches/i); expect(out).toContain("Rs 299");
  });
  it("single address fact does not ground dusri branch", () => {
    const out = stripInventedBranch("Dusri branch Bandra me hai, haircut Rs 299 hai.", askPrice,
      ["Address MG Road, Andheri hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/Bandra/i); expect(out).toContain("Rs 299");
  });
  it("branch fact does not ground outlet", () => {
    const out = stripInventedBranch("Dusra outlet Andheri me hai, haircut Rs 299 hai.", askPrice,
      ["Hamari 3 branches hain."]);
    expect(out).not.toMatch(/outlet/i); expect(out).toContain("Rs 299");
  });
  it("grounded dusri branch location untouched", () => {
    const ok = "Dusri branch Bandra me hai, haircut Rs 299 hai.";
    expect(stripInventedBranch(ok, askBranch, ["Branches Bandra aur Andheri me hain."])).toBe(ok);
  });
  it("invented location stripped despite branch fact", () => {
    const out = stripInventedBranch("Dusri branch Bandra me hai, haircut Rs 299 hai.", askPrice,
      ["Andheri branch hai, haircut Rs 299 hai."]);
    expect(out).not.toMatch(/Bandra/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground dusri branch", () => {
    const out = stripInventedBranch("Dusri branch Bandra me hai, haircut Rs 299 hai.", askPrice,
      ["Koi dusri branch nahi hai."]);
    expect(out).not.toMatch(/Bandra/i); expect(out).toContain("Rs 299");
  });
  it("negative reply untouched", () => {
    const ok = "Hamari koi dusri branch nahi hai, haircut Rs 299 hai.";
    expect(stripInventedBranch(ok, askBranch, facts)).toBe(ok);
  });
  it("sirf ek branch untouched", () => {
    const ok = "Hamari sirf ek hi branch hai, haircut Rs 299 hai.";
    expect(stripInventedBranch(ok, askBranch, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Dusri branch hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedBranch(ok, askBranch, facts)).toBe(ok);
  });
  it("branch word echo without claim untouched", () => {
    const ok = "Branch ka address MG Road hai, haircut Rs 299 hai.";
    expect(stripInventedBranch(ok, "Branch kahan hai?", facts)).toBe(ok);
  });
  it("hamari branch reference untouched", () => {
    const ok = "Hamari branch par aa jaiye, address MG Road hai.";
    expect(stripInventedBranch(ok, "Kahan aana hai?", facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedBranch("Dusri branch Bandra me hai, team booking confirm karegi.", askBranch, facts);
    expect(out).not.toMatch(/Bandra/i);
  });
  it("english honest line", () => {
    const out = stripInventedBranch("Yes, we have 5 branches.", "Do you have another branch nearby?", facts);
    expect(out).not.toMatch(/5 branches/i);
    expect(out).toContain("team will check and confirm");
  });
});
