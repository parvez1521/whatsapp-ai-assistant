import { describe, expect, it } from "vitest";
import { stripInventedSecurity } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askSecurity = "CCTV camera hai kya, security guard hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedSecurity round91", () => {
  it("strips invented cctv, keeps price", () => {
    const o = stripInventedSecurity("CCTV camera laga hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/cctv/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-cctv, honest line when asked", () => {
    const o = stripInventedSecurity("CCTV nahi hai.", askSecurity, facts);
    expect(o).not.toMatch(/nahi hai/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented guard both directions", () => {
    expect(stripInventedSecurity("Security guard hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/security guard/i);
    expect(stripInventedSecurity("Security guard nahi hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/security guard/i);
    expect(stripInventedSecurity("Chowkidar rehta hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/chowkidar/i);
  });
  it("kind-wise: cctv fact does not ground guard", () => {
    expect(stripInventedSecurity("Security guard hai, haircut Rs 299 hai.", askPrice, ["Salon me CCTV camera laga hai."])).not.toMatch(/security guard/i);
  });
  it("keeps grounded cctv", () => {
    const ok = "CCTV camera laga hai, haircut Rs 299 hai.";
    expect(stripInventedSecurity(ok, askSecurity, ["Salon me CCTV camera laga hai."])).toBe(ok);
  });
  it("direction: yes fact does not ground no claim", () => {
    const o = stripInventedSecurity("CCTV nahi hai, haircut Rs 299 hai.", askPrice, ["Salon me CCTV camera laga hai."]);
    expect(o).not.toMatch(/nahi hai/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "CCTV hai ya nahi, team check karke batayegi.";
    expect(stripInventedSecurity(ok, askSecurity, facts)).toBe(ok);
  });
  it("near-miss advice untouched", () => {
    const ok = "Keemti samaan apne paas rakhiye, haircut Rs 299 hai.";
    expect(stripInventedSecurity(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const o = stripInventedSecurity("We have a CCTV camera available.", "Is there CCTV here?", facts);
    expect(o).toContain("team will check and confirm");
  });
});
