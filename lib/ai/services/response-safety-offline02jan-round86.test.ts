import { describe, expect, it } from "vitest";
import { stripInventedLostFound } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askLost = "Samaan bhool jau to lost and found hai kya, zimmedari kiski hogi?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedLostFound round86", () => {
  it("strips invented lost and found, keeps price", () => {
    const o = stripInventedLostFound("Lost and found hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/lost and found/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-lost-and-found, honest line when asked", () => {
    const o = stripInventedLostFound("Lost and found nahi hai.", askLost, facts);
    expect(o).not.toMatch(/lost and found nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented keep-safe and muawza claims", () => {
    expect(stripInventedLostFound("Bhoola samaan sambhal kar rakhenge, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/sambhal/i);
    expect(stripInventedLostFound("Pura muawza milega, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/muawza/i);
  });
  it("strips invented responsibility both directions", () => {
    expect(stripInventedLostFound("Keemti samaan ki zimmedari humari nahi hogi, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/zimmedari/i);
    expect(stripInventedLostFound("Hum zimmedar honge, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/zimmedar/i);
  });
  it("keeps grounded lost and found", () => {
    const ok = "Lost and found hai, haircut Rs 299 hai.";
    expect(stripInventedLostFound(ok, askLost, ["Salon me lost and found hai."])).toBe(ok);
  });
  it("direction: no-responsibility fact does not ground responsibility", () => {
    const o = stripInventedLostFound("Hum zimmedar honge, haircut Rs 299 hai.", askPrice, ["Keemti samaan ki zimmedari humari nahi hogi."]);
    expect(o).not.toMatch(/zimmedar honge/i);
    expect(o).toContain("Rs 299");
  });
  it("kind-wise: lost-and-found fact does not ground no-responsibility", () => {
    const o = stripInventedLostFound("Keemti samaan ki zimmedari humari nahi hogi, haircut Rs 299 hai.", askPrice, ["Salon me lost and found hai."]);
    expect(o).not.toMatch(/zimmedari/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Samaan bhool gaye to team check karke batayegi.";
    expect(stripInventedLostFound(ok, askLost, facts)).toBe(ok);
  });
  it("near-miss plain advice untouched", () => {
    const ok = "Apna phone saath le aaiye, haircut Rs 299 hai.";
    expect(stripInventedLostFound(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const o = stripInventedLostFound("We have a lost and found here.", "Is there a lost and found?", facts);
    expect(o).not.toMatch(/lost and found here/i);
    expect(o).toContain("team will check and confirm");
  });
});
