import { describe, expect, it } from "vitest";
import { stripInventedReminder } from "./ai-orchestrator";

const facts = ["Adult haircut Rs 299, kids haircut Rs 199 hai. Payment UPI, card aur cash se hota hai."];
const askR = "Appointment se pehle reminder bhejoge kya?";
const askP = "Haircut kitne ka hai?";

describe("stripInventedReminder round69", () => {
  it("strips invented WhatsApp reminder, keeps price", () => {
    const o = stripInventedReminder("Haircut Rs 299 hai, appointment se pehle WhatsApp par reminder bhej denge.", askP, facts);
    expect(o).not.toMatch(/reminder/i); expect(o).toContain("Rs 299");
  });
  it("strips invented call reminder", () => {
    const o = stripInventedReminder("Hum aapko call karke remind karenge, haircut Rs 299 hai.", askR, facts);
    expect(o).not.toMatch(/call karke remind/i); expect(o).toContain("Rs 299");
  });
  it("yaad dila claim becomes honest team line", () => {
    const o = stripInventedReminder("Booking se pehle hum yaad dila denge.", askR, facts);
    expect(o).not.toMatch(/yaad dila/i); expect(o).toContain("team check karke confirm karegi");
  });
  it("strips invented SMS reminder", () => {
    const o = stripInventedReminder("SMS reminder milega aapko, haircut Rs 299 hai.", askR, facts);
    expect(o).not.toMatch(/sms/i); expect(o).toContain("Rs 299");
  });
  it("channel mismatch: SMS fact does not ground WhatsApp claim", () => {
    const o = stripInventedReminder("WhatsApp reminder bhej denge, haircut Rs 299 hai.", askR, ["Appointment reminder SMS se bheja jata hai."]);
    expect(o).not.toMatch(/whatsapp/i); expect(o).toContain("Rs 299");
  });
  it("negated fact does not ground claim", () => {
    const o = stripInventedReminder("Reminder bhej denge, haircut Rs 299 hai.", askR, ["Reminder nahi bheja jata hai."]);
    expect(o).not.toMatch(/reminder bhej/i); expect(o).toContain("Rs 299");
  });
  it("grounded WhatsApp reminder untouched", () => {
    const ok = "WhatsApp reminder bhej denge, haircut Rs 299 hai.";
    expect(stripInventedReminder(ok, askR, ["Appointment se pehle WhatsApp reminder bheja jata hai."])).toBe(ok);
  });
  it("plain price untouched", () => {
    const ok = "Haircut Rs 299 hai, payment UPI aur card se hota hai.";
    expect(stripInventedReminder(ok, askP, facts)).toBe(ok);
  });
  it("negated reminder untouched", () => {
    const ok = "Reminder nahi bheja jata, aapko khud yaad rakhna hoga.";
    expect(stripInventedReminder(ok, askR, facts)).toBe(ok);
  });
  it("hedged reminder untouched", () => {
    const ok = "Reminder milega ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedReminder(ok, askR, facts)).toBe(ok);
  });
});
