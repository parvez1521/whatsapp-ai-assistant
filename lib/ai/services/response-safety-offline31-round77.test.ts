import { describe, expect, it } from "vitest";
import { stripInventedAdvanceRule } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Cancel policy 24 ghante pehle cancel ho jata hai."];
const askAdvance = "Booking ke liye advance dena padega kya?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedAdvanceRule round77", () => {
  it("strips invented advance-required, keeps price", () => {
    const o = stripInventedAdvanceRule("Haircut Rs 299 hai, booking ke liye advance zaroori hai.", askPrice, facts);
    expect(o).not.toMatch(/zaroori/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-advance, keeps price", () => {
    const o = stripInventedAdvanceRule("Koi advance nahi chahiye, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/advance/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented bina-advance-nahi, honest line when asked", () => {
    const o = stripInventedAdvanceRule("Bina advance booking nahi hogi.", askAdvance, facts);
    expect(o).not.toMatch(/nahi hogi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented advance demand", () => {
    const o = stripInventedAdvanceRule("Advance bhej dijiye, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/bhej dijiye/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded required via advance percent fact", () => {
    const ok = "Advance zaroori hai, haircut Rs 299 hai.";
    expect(stripInventedAdvanceRule(ok, askAdvance, ["Booking par 50 percent advance liya jata hai."])).toBe(ok);
  });
  it("advance percent fact does not ground no-advance claim", () => {
    const o = stripInventedAdvanceRule("Koi advance nahi chahiye, haircut Rs 299 hai.", askPrice,
      ["Booking par 50 percent advance liya jata hai."]);
    expect(o).not.toMatch(/advance/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded no-advance", () => {
    const ok = "Koi advance nahi chahiye, haircut Rs 299 hai.";
    expect(stripInventedAdvanceRule(ok, askAdvance, ["Koi advance nahi chahiye, payment service ke baad hota hai."])).toBe(ok);
  });
  it("no-advance fact does not ground required claim", () => {
    const o = stripInventedAdvanceRule("Advance zaroori hai, haircut Rs 299 hai.", askPrice,
      ["Koi advance nahi chahiye."]);
    expect(o).not.toMatch(/zaroori/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged advance line", () => {
    const ok = "Advance lagega ya nahi, team check karke confirm karegi.";
    expect(stripInventedAdvanceRule(ok, askAdvance, facts)).toBe(ok);
  });
  it("keeps plain advance amount calculation and price", () => {
    const ok = "50 percent advance Rs 150 hoga, baaki baad me. Haircut Rs 299 hai.";
    expect(stripInventedAdvanceRule(ok, askAdvance, facts)).toBe(ok);
  });
});
