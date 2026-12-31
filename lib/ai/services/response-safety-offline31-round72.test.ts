import { describe, expect, it } from "vitest";
import { stripInventedPriorityBooking } from "./ai-orchestrator";

const facts = ["Adult haircut Rs 299, kids haircut Rs 199 hai. Payment UPI, card aur cash se hota hai."];
const askP = "Priority booking milegi kya, queue skip karna hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedPriorityBooking round72", () => {
  it("strips invented priority booking, keeps price", () => {
    const o = stripInventedPriorityBooking("Haircut Rs 299 hai, priority booking available hai.", askPrice, facts);
    expect(o).not.toMatch(/priority/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented VIP entry", () => {
    const o = stripInventedPriorityBooking("VIP entry milegi, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/vip/i);
    expect(o).toContain("Rs 299");
  });
  it("strips queue skip, honest line when asked", () => {
    const o = stripInventedPriorityBooking("Aap queue skip kar sakte hain.", askP, facts);
    expect(o).not.toMatch(/skip/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("VIP fact does not ground priority claim", () => {
    const o = stripInventedPriorityBooking("Priority booking available hai, haircut Rs 299 hai.", askP, ["VIP entry available hai."]);
    expect(o).not.toMatch(/priority booking available/i);
    expect(o).toContain("Rs 299");
  });
  it("keeps grounded priority booking", () => {
    const ok = "Priority booking available hai, haircut Rs 299 hai.";
    expect(stripInventedPriorityBooking(ok, askP, ["Priority booking members ke liye available hai."])).toBe(ok);
  });
  it("keeps plain VIP service price", () => {
    const ok = "VIP haircut Rs 999 hai, normal haircut Rs 299 hai.";
    expect(stripInventedPriorityBooking(ok, askPrice, facts)).toBe(ok);
  });
  it("keeps plain appointment booking", () => {
    const ok = "Appointment book ho jayega, haircut Rs 299 hai.";
    expect(stripInventedPriorityBooking(ok, askPrice, facts)).toBe(ok);
  });
  it("keeps negated priority booking", () => {
    const ok = "Priority booking nahi hai, sabko line me aana hota hai.";
    expect(stripInventedPriorityBooking(ok, askP, facts)).toBe(ok);
  });
  it("keeps hedged priority line", () => {
    const ok = "Priority booking ki jaankari ke liye team check karke confirm karegi.";
    expect(stripInventedPriorityBooking(ok, askP, facts)).toBe(ok);
  });
  it("english invented priority booking gets honest line", () => {
    const o = stripInventedPriorityBooking("Priority booking is available.", "Can I get priority booking?", facts);
    expect(o).not.toMatch(/priority booking is/i);
    expect(o).toContain("team will check and confirm");
  });
});
