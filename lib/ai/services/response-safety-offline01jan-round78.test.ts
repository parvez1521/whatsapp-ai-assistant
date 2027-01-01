import { describe, expect, it } from "vitest";
import { stripInventedBookingWindow } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Walk-in chalega, bina appointment bhi aa sakte hain."];
const askWindow = "Kitne din pehle tak booking kar sakta hu?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedBookingWindow round78", () => {
  it("strips invented 30-day advance window, keeps price", () => {
    const o = stripInventedBookingWindow("Haircut Rs 299 hai, 30 din pehle tak booking kar sakte hain.", askPrice, facts);
    expect(o).not.toMatch(/30 din/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented advance-booking-available, keeps price", () => {
    const o = stripInventedBookingWindow("Advance booking available hai, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/advance booking/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented same-day-only, honest line when asked", () => {
    const o = stripInventedBookingWindow("Sirf same day booking hoti hai.", askWindow, facts);
    expect(o).not.toMatch(/same day/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented no-advance-booking, keeps price", () => {
    const o = stripInventedBookingWindow("Advance booking nahi hoti, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/advance booking/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded advance window", () => {
    const ok = "30 din pehle tak booking kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedBookingWindow(ok, askWindow, ["Booking 30 din pehle tak kar sakte hain."])).toBe(ok);
  });
  it("advance fact does not ground same-day-only claim", () => {
    const o = stripInventedBookingWindow("Sirf same day booking hoti hai, haircut Rs 299 hai.", askPrice,
      ["Booking 30 din pehle tak kar sakte hain."]);
    expect(o).not.toMatch(/same day/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded same-day-only", () => {
    const ok = "Sirf same day booking hoti hai, haircut Rs 299 hai.";
    expect(stripInventedBookingWindow(ok, askWindow, ["Sirf same day booking hoti hai."])).toBe(ok);
  });
  it("same-day fact does not ground advance claim", () => {
    const o = stripInventedBookingWindow("Advance booking available hai, haircut Rs 299 hai.", askPrice,
      ["Sirf same day booking hoti hai."]);
    expect(o).not.toMatch(/advance booking/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps hedged booking-window line", () => {
    const ok = "Kitne din pehle booking hogi, team check karke confirm karegi.";
    expect(stripInventedBookingWindow(ok, askWindow, facts)).toBe(ok);
  });
  it("keeps plain booking request note and price", () => {
    const ok = "Kal 6 baje booking request note kar li hai, team confirm karegi. Haircut Rs 299 hai.";
    expect(stripInventedBookingWindow(ok, askPrice, facts)).toBe(ok);
  });
});
