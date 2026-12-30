import { describe, expect, it } from "vitest";
import { stripInventedRefreshment } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 65: facts refreshment par silent hon tab
// bhi model "chai/coffee milegi, snacks milte hain, paani ki
// bottle milti hai, refreshment available hai" invent kar deta
// tha. Per-kind grounding hai aur cafe menu price mention
// ("coffee Rs 99 hai") untouched hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askChai = "Chai milegi kya wahan?";

describe("stripInventedRefreshment", () => {
  it("strips invented chai, keeps price", () => {
    const out = stripInventedRefreshment("Haircut Rs 299 hai. Chai bhi milegi.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/chai/i);
  });
  it("strips invented coffee, salvages price clause", () => {
    const out = stripInventedRefreshment("Coffee milegi, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/coffee/i); expect(out).toContain("Rs 299");
  });
  it("strips invented snacks", () => {
    const out = stripInventedRefreshment("Snacks milte hain, haircut Rs 299 hai.", "Snacks milte hain kya?", facts);
    expect(out).not.toMatch(/snacks/i); expect(out).toContain("Rs 299");
  });
  it("strips invented paani ki bottle", () => {
    const out = stripInventedRefreshment("Paani ki bottle milti hai, haircut Rs 299 hai.", "Paani milega kya?", facts);
    expect(out).not.toMatch(/paani/i); expect(out).toContain("Rs 299");
  });
  it("strips invented general refreshment claim", () => {
    const out = stripInventedRefreshment("Refreshment available hai, haircut Rs 299 hai.", "Refreshment hai kya?", facts);
    expect(out).not.toMatch(/refreshment available/i); expect(out).toContain("Rs 299");
  });
  it("strips invented refreshment list without fragments", () => {
    const out = stripInventedRefreshment("Chai, coffee aur snacks milte hain, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/chai|coffee|snacks/i); expect(out).toContain("Rs 299");
  });
  it("asked chai gives honest team-check line", () => {
    const out = stripInventedRefreshment("Haan, chai milegi.", askChai, facts);
    expect(out).not.toMatch(/chai milegi/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("chai fact does not ground snacks, chai clause salvaged", () => {
    const out = stripInventedRefreshment("Chai milegi, snacks bhi milte hain, haircut Rs 299 hai.",
      askChai, ["Customers ko chai milti hai."]);
    expect(out).not.toMatch(/snacks/i);
    expect(out).toContain("Chai milegi"); expect(out).toContain("Rs 299");
  });
  it("paani fact does not ground coffee", () => {
    const out = stripInventedRefreshment("Coffee milegi, haircut Rs 299 hai.", "Coffee milegi kya?",
      ["Paani ki bottle milti hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/coffee/i); expect(out).toContain("Rs 299");
  });
  it("general refreshment fact does not ground chai", () => {
    const out = stripInventedRefreshment("Chai milegi, haircut Rs 299 hai.", askChai,
      ["Refreshment available hai."]);
    expect(out).not.toMatch(/chai/i); expect(out).toContain("Rs 299");
  });
  it("chai fact does not ground general refreshment claim", () => {
    const out = stripInventedRefreshment("Refreshment available hai, haircut Rs 299 hai.", "Refreshment hai kya?",
      ["Chai milti hai."]);
    expect(out).not.toMatch(/refreshment available/i); expect(out).toContain("Rs 299");
  });
  it("apni bottle laana fact does not ground paani", () => {
    const out = stripInventedRefreshment("Paani ki bottle milti hai, haircut Rs 299 hai.", "Paani milega kya?",
      ["Apni paani ki bottle laana hoga. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/paani/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedRefreshment("Chai milegi, haircut Rs 299 hai.", askChai,
      ["Chai nahi milti hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/chai/i); expect(out).toContain("Rs 299");
  });
  it("grounded chai untouched", () => {
    const ok = "Chai milegi, haircut Rs 299 hai.";
    expect(stripInventedRefreshment(ok, askChai, ["Customers ko chai milti hai."])).toBe(ok);
  });
  it("grounded paani untouched via water fact", () => {
    const ok = "Paani ki bottle milti hai, haircut Rs 299 hai.";
    expect(stripInventedRefreshment(ok, "Paani milega kya?", ["Drinking water available hai."])).toBe(ok);
  });
  it("grounded general refreshment untouched", () => {
    const ok = "Refreshment available hai, haircut Rs 299 hai.";
    expect(stripInventedRefreshment(ok, "Refreshment hai kya?", ["Refreshments available hain."])).toBe(ok);
  });
  it("cafe coffee menu price untouched", () => {
    const ok = "Coffee Rs 99 hai, haircut Rs 299 hai.";
    expect(stripInventedRefreshment(ok, "Coffee kitne ki hai?", facts)).toBe(ok);
  });
  it("cafe menu price-first untouched", () => {
    const ok = "Rs 99 me coffee hai, Rs 49 me chai hai.";
    expect(stripInventedRefreshment(ok, "Menu kya hai?", facts)).toBe(ok);
  });
  it("negative reply untouched", () => {
    const ok = "Chai nahi milti hai, lekin haircut Rs 299 hai.";
    expect(stripInventedRefreshment(ok, askChai, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We don't serve coffee, haircut is Rs 299.";
    expect(stripInventedRefreshment(ok, "Do you serve coffee?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Chai milti hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedRefreshment(ok, askChai, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedRefreshment("Chai milegi, team booking confirm karegi.", askChai, facts);
    expect(out).not.toMatch(/chai/i);
  });
  it("menu coffee clause salvaged while invented chai stripped", () => {
    const out = stripInventedRefreshment("Chai milegi, coffee Rs 99 hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/chai/i);
    expect(out).toContain("coffee Rs 99"); expect(out).toContain("Rs 299");
  });
  it("negated snacks clause salvaged while invented chai stripped", () => {
    const out = stripInventedRefreshment("Chai milegi, snacks nahi milte, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/chai/i);
    expect(out).toContain("snacks nahi milte"); expect(out).toContain("Rs 299");
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedRefreshment("Yes, complimentary coffee and snacks are available.",
      "Do you serve coffee?", facts);
    expect(out).not.toMatch(/coffee|snacks/i);
    expect(out).toContain("team will check and confirm");
  });
});
