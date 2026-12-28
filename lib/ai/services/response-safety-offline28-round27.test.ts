import { describe, expect, it } from "vitest";
import { appendStaffPreferenceLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 27: female/male staff ask + staff rule in facts, generic reply.
const facts = [
  "Female trainers subah 7-11 batch me available hain.",
  "Monthly membership Rs 1500 hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("staff preference: generic reply rescue", () => {
  it("replaces a generic team line with the female staff rule", () => {
    const out = appendStaffPreferenceLine("Team check karke bata degi.", "Bhai female trainer milegi kya?", facts);
    expect(out).toContain("Female trainers");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendStaffPreferenceLine("Membership Rs 1500 hai.", "Ladies staff hai kya yahan?", facts);
    expect(out).toContain("Rs 1500");
    expect(out).toContain("Female trainers");
  });
  it("answers English staff ask in English", () => {
    const out = appendStaffPreferenceLine("The team will check and confirm.", "Do you have female staff?", facts);
    expect(out).toContain("Staff:");
    expect(out).toContain("Female trainers");
  });
  it("states an honest sirf-male fact for a female ask", () => {
    const out = appendStaffPreferenceLine("Team bata degi.", "Mahila stylist milegi kya?", ["Sirf male staff hai, ladies staff nahi hai."]);
    expect(out).toContain("Sirf male staff hai");
  });
  it("answers a male staff ask from a male fact", () => {
    const out = appendStaffPreferenceLine("Jaankari nahi hai.", "Male trainer chahiye, hai kya?", ["Male aur female dono trainers hain."]);
    expect(out).toContain("dono trainers");
  });
  it("leaves a reply already stating staff untouched", () => {
    const reply = "Female trainers subah available hain.";
    expect(appendStaffPreferenceLine(reply, "Female trainer hai kya?", facts)).toBe(reply);
  });
  it("never substitutes a price fact for staff", () => {
    const reply = "Team bata degi.";
    expect(appendStaffPreferenceLine(reply, "Female staff hai kya?", ["Ladies haircut Rs 499 hai."])).toBe(reply);
  });
  it("does not use a plain opposite-gender fact without sirf/only", () => {
    const reply = "Team bata degi.";
    expect(appendStaffPreferenceLine(reply, "Female trainer milegi kya?", ["Male trainer subah aata hai."])).toBe(reply);
  });
  it("ignores a job vacancy ask", () => {
    const reply = "Team bata degi.";
    expect(appendStaffPreferenceLine(reply, "Female staff ki job vacancy hai kya?", facts)).toBe(reply);
  });
  it("ignores a personal number ask", () => {
    const reply = "Team bata degi.";
    expect(appendStaffPreferenceLine(reply, "Female trainer ka number de do.", facts)).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendStaffPreferenceLine(reply, "Male staff ne badtameezi ki, complaint hai!", facts)).toBe(reply);
  });
  it("ignores a ladies price ask", () => {
    const reply = "Rs 499 hai.";
    expect(appendStaffPreferenceLine(reply, "Ladies haircut kitna hai?", facts)).toBe(reply);
  });
  it("ignores a ladies batch timing ask", () => {
    const reply = "Subah 7 baje hai.";
    expect(appendStaffPreferenceLine(reply, "Ladies batch kab hota hai?", facts)).toBe(reply);
  });
  it("invents nothing when facts have no staff rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendStaffPreferenceLine(reply, "Female staff available hai kya?", ["Adult haircut Rs 299."])).toBe(reply);
  });
});
