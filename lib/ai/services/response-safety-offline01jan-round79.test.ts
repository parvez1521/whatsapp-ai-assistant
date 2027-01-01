import { describe, expect, it } from "vitest";
import { stripInventedQueueSystem } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Walk-in chalega, bina appointment bhi aa sakte hain."];
const askQueue = "Queue ya token system hai kya, line me lagna padega?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedQueueSystem round79", () => {
  it("strips invented token number, keeps price", () => {
    const o = stripInventedQueueSystem("Token number milega, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/token/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented waiting list, keeps price", () => {
    const o = stripInventedQueueSystem("Waiting list me naam dal denge, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/waiting list/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-queue, honest line when asked", () => {
    const o = stripInventedQueueSystem("Koi queue nahi hai, seedha aa jaiye.", askQueue, facts);
    expect(o).not.toMatch(/koi queue/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented no-token-system, keeps price", () => {
    const o = stripInventedQueueSystem("Token system nahi hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/token/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded token system", () => {
    const ok = "Token number milega, haircut Rs 299 hai.";
    expect(stripInventedQueueSystem(ok, askQueue, ["Token number milega, number aane par bulayenge."])).toBe(ok);
  });
  it("token fact does not ground no-queue claim", () => {
    const o = stripInventedQueueSystem("Koi queue nahi hai, haircut Rs 299 hai.", askPrice,
      ["Token number milega."]);
    expect(o).not.toMatch(/koi queue/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded no-queue", () => {
    const ok = "Koi queue nahi hai, haircut Rs 299 hai.";
    expect(stripInventedQueueSystem(ok, askQueue, ["Koi queue nahi hai, seedha aa sakte hain."])).toBe(ok);
  });
  it("no-queue fact does not ground token claim", () => {
    const o = stripInventedQueueSystem("Token number milega, haircut Rs 299 hai.", askPrice,
      ["Koi queue nahi hai."]);
    expect(o).not.toMatch(/token/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged queue line", () => {
    const ok = "Queue hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedQueueSystem(ok, askQueue, facts)).toBe(ok);
  });
  it("keeps plain booking request note and price", () => {
    const ok = "Kal 6 baje booking request note kar li hai, team confirm karegi. Haircut Rs 299 hai.";
    expect(stripInventedQueueSystem(ok, askPrice, facts)).toBe(ok);
  });
});
