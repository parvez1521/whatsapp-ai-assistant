import { describe, expect, it } from "vitest";
import { appendEmiLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 27 Dec round 24: EMI/installment ask + rule in facts, generic reply.
const facts = [
  "EMI available hai, fees 3 kist me bina extra charge de sakte hain.",
  "UPI, card aur cash se payment ho jata hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("emi/installment: generic reply rescue", () => {
  it("replaces a generic team line with the EMI rule", () => {
    const out = appendEmiLine("Team check karke bata degi.", "Bhai EMI par milega kya?", facts);
    expect(out).toContain("3 kist");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendEmiLine("Course fees Rs 12000 hai.", "Kist me payment kar sakta hu?", facts);
    expect(out).toContain("Rs 12000");
    expect(out).toContain("3 kist");
  });
  it("answers English installment ask in English", () => {
    const out = appendEmiLine("The team will check and confirm.", "Do you offer installments?", facts);
    expect(out).toContain("EMI/installments:");
    expect(out).toContain("3 kist");
  });
  it("states an honest no-EMI fact", () => {
    const out = appendEmiLine("Team bata degi.", "EMI hai kya?", ["EMI nahi milti, poori fees ek saath deni hoti hai."]);
    expect(out).toContain("EMI nahi milti");
  });
  it("handles instalment spelling and monthly phrasing", () => {
    const out = appendEmiLine("Jaankari nahi hai.", "Monthly instalment me de sakte hain kya?", facts);
    expect(out).toContain("3 kist");
  });
  it("leaves a reply already stating EMI untouched", () => {
    const reply = "EMI available hai, 3 kist me de sakte hain.";
    expect(appendEmiLine(reply, "EMI par milega kya?", facts)).toBe(reply);
  });
  it("never substitutes a payment-method fact for EMI", () => {
    const reply = "Team bata degi.";
    expect(appendEmiLine(reply, "EMI par milega kya?", ["UPI, card aur cash se payment ho jata hai."])).toBe(reply);
  });
  it("never substitutes an advance fact for EMI", () => {
    const reply = "Team bata degi.";
    expect(appendEmiLine(reply, "Kist me payment hoga kya?", ["Booking ke liye 50% advance dena hota hai."])).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendEmiLine(reply, "EMI ke naam par fraud hai, complaint hai!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no EMI rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendEmiLine(reply, "EMI hai kya?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores a plain payment-method ask", () => {
    const reply = "UPI se ho jata hai.";
    expect(appendEmiLine(reply, "UPI chalega kya?", facts)).toBe(reply);
  });
  it("ignores a plain price ask", () => {
    const reply = "Rs 299 hai.";
    expect(appendEmiLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });
});
