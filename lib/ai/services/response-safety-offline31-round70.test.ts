import { describe, expect, it } from "vitest";
import { stripInventedWaitTime } from "./ai-orchestrator";

const facts = ["Adult haircut Rs 299, kids haircut Rs 199 hai. Payment UPI, card aur cash se hota hai."];
const askW = "Aane par kitna wait karna padega?";
const askP = "Haircut kitne ka hai?";

describe("stripInventedWaitTime round70", () => {
  it("strips invented no-wait claim, keeps price", () => {
    const o = stripInventedWaitTime("Haircut Rs 299 hai, aapko bilkul wait nahi karna padega.", askP, facts);
    expect(o).not.toMatch(/wait nahi/i); expect(o).toContain("Rs 299");
  });
  it("strips invented 5-minute wait, keeps price", () => {
    const o = stripInventedWaitTime("Sirf 5 minute wait karna hoga, haircut Rs 299 hai.", askW, facts);
    expect(o).not.toMatch(/5 minute wait/i); expect(o).toContain("Rs 299");
  });
  it("turant number claim becomes honest team line", () => {
    const o = stripInventedWaitTime("Aate hi turant number aa jayega.", askW, facts);
    expect(o).not.toMatch(/turant number/i); expect(o).toContain("team check karke confirm karegi");
  });
  it("duration mismatch: 15-minute fact does not ground 5-minute claim", () => {
    const o = stripInventedWaitTime("5 minute wait hoga, haircut Rs 299 hai.", askW, ["Waiting time aam taur par 15 minute hota hai."]);
    expect(o).not.toMatch(/5 minute wait/i); expect(o).toContain("Rs 299");
  });
  it("grounded 15-minute wait untouched", () => {
    const ok = "Waiting time 15 minute hota hai, haircut Rs 299 hai.";
    expect(stripInventedWaitTime(ok, askW, ["Waiting time aam taur par 15 minute hota hai."])).toBe(ok);
  });
  it("grounded no-wait untouched", () => {
    const ok = "Appointment par wait nahi karna padega, haircut Rs 299 hai.";
    expect(stripInventedWaitTime(ok, askW, ["Appointment walo ko wait nahi karna padta."])).toBe(ok);
  });
  it("plain service duration untouched", () => {
    const ok = "Haircut me 30 minute lagte hain, price Rs 299 hai.";
    expect(stripInventedWaitTime(ok, askP, facts)).toBe(ok);
  });
  it("honest wait-may-happen untouched", () => {
    const ok = "Bheed ho to thoda wait karna pad sakta hai.";
    expect(stripInventedWaitTime(ok, askW, facts)).toBe(ok);
  });
  it("hedged wait untouched", () => {
    const ok = "Waiting kitni hogi, ye team check karke confirm karegi.";
    expect(stripInventedWaitTime(ok, askW, facts)).toBe(ok);
  });
  it("english no-waiting becomes honest line", () => {
    const o = stripInventedWaitTime("There is no waiting, you will be seen immediately.", "How long is the wait?", facts);
    expect(o).not.toMatch(/no waiting/i); expect(o).toContain("team will check and confirm");
  });
});
