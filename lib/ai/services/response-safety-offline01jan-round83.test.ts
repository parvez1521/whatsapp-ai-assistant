import { describe, expect, it } from "vitest";
import { stripInventedHouseRules } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askRule = "Smoking allowed hai kya, bahar ka khana la sakta hu?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedHouseRules round83", () => {
  it("strips invented smoking allowed, keeps price", () => {
    const o = stripInventedHouseRules("Smoking allowed hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/smoking/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-smoking, honest line when asked", () => {
    const o = stripInventedHouseRules("Smoking allowed nahi hai.", askRule, facts);
    expect(o).not.toMatch(/smoking allowed nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented outside food both directions", () => {
    expect(stripInventedHouseRules("Bahar ka khana allowed hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/bahar ka khana/i);
    expect(stripInventedHouseRules("Bahar ka khana nahi la sakte, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/bahar ka khana/i);
  });
  it("strips invented alcohol both directions", () => {
    expect(stripInventedHouseRules("Alcohol allowed hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/alcohol/i);
    expect(stripInventedHouseRules("Alcohol allowed nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/alcohol/i);
  });
  it("keeps grounded no-smoking", () => {
    const ok = "Smoking allowed nahi hai, haircut Rs 299 hai.";
    expect(stripInventedHouseRules(ok, askRule, ["Salon me smoking allowed nahi hai."])).toBe(ok);
  });
  it("direction: no-smoking fact does not ground smoking allowed", () => {
    const o = stripInventedHouseRules("Smoking allowed hai, haircut Rs 299 hai.", askPrice, ["Salon me smoking allowed nahi hai."]);
    expect(o).not.toMatch(/smoking allowed hai/i);
    expect(o).toContain("Rs 299");
  });
  it("kind-wise: smoking fact does not ground outside food", () => {
    const o = stripInventedHouseRules("Bahar ka khana allowed hai, haircut Rs 299 hai.", askPrice, ["Salon me smoking allowed hai."]);
    expect(o).not.toMatch(/bahar ka khana/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Smoking allowed hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedHouseRules(ok, askRule, facts)).toBe(ok);
  });
  it("near-miss plain khana/paani untouched", () => {
    const ok = "Khana kha ke aaiye, haircut Rs 299 hai.";
    expect(stripInventedHouseRules(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const o = stripInventedHouseRules("Smoking is allowed here.", "Is smoking allowed?", facts);
    expect(o).not.toMatch(/smoking is allowed/i);
    expect(o).toContain("team will check and confirm");
  });
});
