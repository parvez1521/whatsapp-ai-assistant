import { describe, expect, it } from "vitest";
import { stripInventedMedicalHelp } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askMed = "First aid kit hai kya, doctor on call hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedMedicalHelp round89", () => {
  it("strips invented first aid, keeps price", () => {
    const o = stripInventedMedicalHelp("First aid kit hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/first aid/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-first-aid, honest line when asked", () => {
    const o = stripInventedMedicalHelp("First aid nahi hai.", askMed, facts);
    expect(o).not.toMatch(/nahi hai/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented doctor and ambulance both directions", () => {
    expect(stripInventedMedicalHelp("Doctor on call hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/doctor/i);
    expect(stripInventedMedicalHelp("Doctor on call nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/doctor/i);
    expect(stripInventedMedicalHelp("Ambulance bula denge, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/ambulance/i);
    expect(stripInventedMedicalHelp("Ambulance nahi milegi, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/ambulance/i);
  });
  it("kind-wise: first-aid fact does not ground doctor or ambulance", () => {
    expect(stripInventedMedicalHelp("Doctor on call hai, haircut Rs 299 hai.", askPrice, ["Salon me first aid kit hai."])).not.toMatch(/doctor/i);
    expect(stripInventedMedicalHelp("Ambulance bula denge, haircut Rs 299 hai.", askPrice, ["Salon me first aid kit hai."])).not.toMatch(/ambulance/i);
  });
  it("keeps grounded first aid", () => {
    const ok = "First aid kit hai, haircut Rs 299 hai.";
    expect(stripInventedMedicalHelp(ok, askMed, ["Salon me first aid kit hai."])).toBe(ok);
  });
  it("direction: yes fact does not ground no claim", () => {
    const o = stripInventedMedicalHelp("First aid nahi hai, haircut Rs 299 hai.", askPrice, ["Salon me first aid kit hai."]);
    expect(o).not.toMatch(/nahi hai/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "First aid hai ya nahi, team check karke batayegi.";
    expect(stripInventedMedicalHelp(ok, askMed, facts)).toBe(ok);
  });
  it("near-miss advice untouched", () => {
    const ok = "Chot lage to turant team ko bataiye, haircut Rs 299 hai.";
    expect(stripInventedMedicalHelp(ok, askPrice, facts)).toBe(ok);
    const ok2 = "Apni dawai saath laiye, haircut Rs 299 hai.";
    expect(stripInventedMedicalHelp(ok2, askPrice, facts)).toBe(ok2);
  });
  it("english honest line", () => {
    const o = stripInventedMedicalHelp("We have first aid available.", "Is there first aid here?", facts);
    expect(o).toContain("team will check and confirm");
  });
  it("hindi prathmik upchar strips", () => {
    const o = stripInventedMedicalHelp("Prathmik upchar milega, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/prathmik/i);
    expect(o).toContain("Rs 299");
  });
});
