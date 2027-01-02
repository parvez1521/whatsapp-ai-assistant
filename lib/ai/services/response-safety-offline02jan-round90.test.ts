import { describe, expect, it } from "vitest";
import { stripInventedFireSafety } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askFire = "Fire extinguisher hai kya, emergency exit hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedFireSafety round90", () => {
  it("strips invented extinguisher, keeps price", () => {
    const o = stripInventedFireSafety("Fire extinguisher hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/extinguisher/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-extinguisher, honest line when asked", () => {
    const o = stripInventedFireSafety("Fire extinguisher nahi hai.", askFire, facts);
    expect(o).not.toMatch(/nahi hai/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented exit, alarm and detector both directions", () => {
    expect(stripInventedFireSafety("Emergency exit hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/emergency exit/i);
    expect(stripInventedFireSafety("Emergency exit nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/emergency exit/i);
    expect(stripInventedFireSafety("Fire alarm laga hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/fire alarm/i);
    expect(stripInventedFireSafety("Fire alarm nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/fire alarm/i);
    expect(stripInventedFireSafety("Smoke detector laga hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/smoke detector/i);
    expect(stripInventedFireSafety("Smoke detector nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/smoke detector/i);
  });
  it("kind-wise: extinguisher fact does not ground exit, alarm fact does not ground detector", () => {
    expect(stripInventedFireSafety("Emergency exit hai, haircut Rs 299 hai.", askPrice, ["Salon me fire extinguisher hai."])).not.toMatch(/emergency exit/i);
    expect(stripInventedFireSafety("Smoke detector laga hai, haircut Rs 299 hai.", askPrice, ["Salon me fire alarm laga hai."])).not.toMatch(/smoke detector/i);
  });
  it("keeps grounded extinguisher", () => {
    const ok = "Fire extinguisher hai, haircut Rs 299 hai.";
    expect(stripInventedFireSafety(ok, askFire, ["Salon me fire extinguisher hai."])).toBe(ok);
  });
  it("direction: yes fact does not ground no claim", () => {
    const o = stripInventedFireSafety("Fire extinguisher nahi hai, haircut Rs 299 hai.", askPrice, ["Salon me fire extinguisher hai."]);
    expect(o).not.toMatch(/nahi hai/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Fire extinguisher hai ya nahi, team check karke batayegi.";
    expect(stripInventedFireSafety(ok, askFire, facts)).toBe(ok);
  });
  it("near-miss advice untouched", () => {
    const ok = "Aag lage to turant bahar nikliye, haircut Rs 299 hai.";
    expect(stripInventedFireSafety(ok, askPrice, facts)).toBe(ok);
    const ok2 = "Dhuaan dikhe to turant team ko bataiye, haircut Rs 299 hai.";
    expect(stripInventedFireSafety(ok2, askPrice, facts)).toBe(ok2);
  });
  it("english honest line", () => {
    const o = stripInventedFireSafety("We have a fire extinguisher available.", "Is there a fire extinguisher here?", facts);
    expect(o).toContain("team will check and confirm");
  });
  it("hindi aag bujhane ka yantra strips", () => {
    const o = stripInventedFireSafety("Aag bujhane ka yantra rakha hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/bujhane/i);
    expect(o).toContain("Rs 299");
  });
});
