import { describe, expect, it } from "vitest";
import { appendTrialLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 25: trial/demo ask + rule in facts, generic reply.
const facts = [
  "Ek free trial class milti hai, pehle din bina fees try kar sakte hain.",
  "Monthly membership Rs 1500 hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("trial/demo: generic reply rescue", () => {
  it("replaces a generic team line with the trial rule", () => {
    const out = appendTrialLine("Team check karke bata degi.", "Bhai trial class milegi kya?", facts);
    expect(out).toContain("free trial class");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendTrialLine("Membership Rs 1500 hai.", "Pehle demo le sakta hu kya?", facts);
    expect(out).toContain("Rs 1500");
    expect(out).toContain("free trial class");
  });
  it("answers English free-trial ask in English", () => {
    const out = appendTrialLine("The team will check and confirm.", "Do you offer a free trial?", facts);
    expect(out).toContain("Trial/demo:");
    expect(out).toContain("free trial class");
  });
  it("states an honest no-trial fact", () => {
    const out = appendTrialLine("Team bata degi.", "Demo class hai kya?", ["Demo class nahi hoti, seedha admission hota hai."]);
    expect(out).toContain("Demo class nahi hoti");
  });
  it("handles sample class phrasing", () => {
    const out = appendTrialLine("Jaankari nahi hai.", "Sample class milegi kya pehle?", facts);
    expect(out).toContain("free trial class");
  });
  it("leaves a reply already stating trial untouched", () => {
    const reply = "Haan, ek free trial class milti hai.";
    expect(appendTrialLine(reply, "Trial class milegi kya?", facts)).toBe(reply);
  });
  it("never substitutes a price fact for trial", () => {
    const reply = "Team bata degi.";
    expect(appendTrialLine(reply, "Trial class hai kya?", ["Monthly membership Rs 1500 hai."])).toBe(reply);
  });
  it("ignores a court/legal trial ask", () => {
    const reply = "Team bata degi.";
    expect(appendTrialLine(reply, "Court trial ki date kab hai?", facts)).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendTrialLine(reply, "Trial ke naam par fraud hai, complaint hai!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no trial rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendTrialLine(reply, "Free trial milega kya?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores a plain price ask", () => {
    const reply = "Rs 299 hai.";
    expect(appendTrialLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });
  it("ignores a plain membership ask", () => {
    const reply = "Rs 1500 hai.";
    expect(appendTrialLine(reply, "Membership kitne ki hai?", facts)).toBe(reply);
  });
});
