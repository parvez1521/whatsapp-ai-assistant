import { describe, expect, it } from "vitest";
import { stripInventedLuggageStorage } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askBag = "Bag ya luggage rakh sakta hu kya, charge lagega kya?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedLuggageStorage round87", () => {
  it("strips invented luggage counter, keeps price", () => {
    const o = stripInventedLuggageStorage("Luggage counter hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/luggage/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented no-storage, honest line when asked", () => {
    const o = stripInventedLuggageStorage("Bag rakhne ki jagah nahi hai.", askBag, facts);
    expect(o).not.toMatch(/jagah nahi/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented free and charge claims both directions", () => {
    expect(stripInventedLuggageStorage("Luggage bilkul free hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/free/i);
    expect(stripInventedLuggageStorage("Bag rakhne ka charge lagega, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/charge lagega/i);
  });
  it("keeps grounded luggage counter", () => {
    const ok = "Luggage counter hai, haircut Rs 299 hai.";
    expect(stripInventedLuggageStorage(ok, askBag, ["Salon me luggage counter hai."])).toBe(ok);
  });
  it("kind-wise: storage fact does not ground free claim", () => {
    const o = stripInventedLuggageStorage("Luggage bilkul free hai, haircut Rs 299 hai.", askPrice, ["Salon me luggage counter hai."]);
    expect(o).not.toMatch(/free/i);
    expect(o).toContain("Rs 299");
  });
  it("direction: free fact does not ground charge claim", () => {
    const o = stripInventedLuggageStorage("Bag rakhne ka charge lagega, haircut Rs 299 hai.", askPrice, ["Luggage bilkul free hai."]);
    expect(o).not.toMatch(/charge lagega/i);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Bag rakhne ke liye team check karke batayegi.";
    expect(stripInventedLuggageStorage(ok, askBag, facts)).toBe(ok);
  });
  it("near-miss plain advice and locker untouched", () => {
    const ok = "Apna bag saath le aaiye, haircut Rs 299 hai.";
    expect(stripInventedLuggageStorage(ok, askPrice, facts)).toBe(ok);
    const ok2 = "Locker available hai, haircut Rs 299 hai.";
    expect(stripInventedLuggageStorage(ok2, askPrice, facts)).toBe(ok2);
  });
  it("english honest line", () => {
    const o = stripInventedLuggageStorage("We have a luggage storage room.", "Can I leave my bag here?", facts);
    expect(o).not.toMatch(/luggage storage/i);
    expect(o).toContain("team will check and confirm");
  });
});
