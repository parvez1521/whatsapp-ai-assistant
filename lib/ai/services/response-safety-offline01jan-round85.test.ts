import { describe, expect, it } from "vitest";
import { stripInventedDressCode } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askDress = "Dress code hai kya, shorts pehen sakta hu?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedDressCode round85", () => {
  it("strips invented dress code, keeps price", () => {
    const o = stripInventedDressCode("Dress code hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/dress code/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-dress-code, honest line when asked", () => {
    const o = stripInventedDressCode("Koi dress code nahi hai.", askDress, facts);
    expect(o).not.toMatch(/dress code nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented shorts rule both directions", () => {
    expect(stripInventedDressCode("Shorts allowed nahi hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/shorts/i);
    expect(stripInventedDressCode("Shorts allowed hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/shorts/i);
  });
  it("strips invented formal and shoes rules", () => {
    expect(stripInventedDressCode("Formal pehen kar aana hoga, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/formal/i);
    expect(stripInventedDressCode("Shoes zaroori hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/shoes/i);
  });
  it("keeps grounded dress code", () => {
    const ok = "Dress code hai, haircut Rs 299 hai.";
    expect(stripInventedDressCode(ok, askDress, ["Salon me dress code hai, formal pehen kar aayein."])).toBe(ok);
  });
  it("direction: no-dress-code fact does not ground dress code", () => {
    const o = stripInventedDressCode("Dress code hai, haircut Rs 299 hai.", askPrice, ["Koi dress code nahi hai."]);
    expect(o).not.toMatch(/dress code hai/i);
    expect(o).toContain("Rs 299");
  });
  it("kind-wise: shorts-allowed fact does not ground shoes rule", () => {
    const o = stripInventedDressCode("Shoes zaroori hain, haircut Rs 299 hai.", askPrice, ["Shorts allowed hain."]);
    expect(o).not.toMatch(/shoes/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Dress code hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedDressCode(ok, askDress, facts)).toBe(ok);
  });
  it("near-miss plain clothing advice untouched", () => {
    const ok = "Aaramdayak kapde pehen kar aaiye, haircut Rs 299 hai.";
    expect(stripInventedDressCode(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const o = stripInventedDressCode("There is a dress code here.", "Is there a dress code?", facts);
    expect(o).not.toMatch(/there is a dress code/i);
    expect(o).toContain("team will check and confirm");
  });
});
