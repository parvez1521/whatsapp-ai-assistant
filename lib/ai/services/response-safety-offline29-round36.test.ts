import { describe, expect, it } from "vitest";
import { stripInventedCredentials } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 36: facts me experience/degree/certification
// na ho to model ki invented "15 saal experience / MBBS doctor /
// certified expert / 2005 se" line strip hoti hai, price rehta hai;
// facts me credential ho, hedged sahi jawab ho ya normal duration
// wording ho to untouched.
const salonFacts = ["Adult haircut Rs 299 hai, kids haircut Rs 199 hai."];

describe("invented credentials strip round36", () => {
  it("invented years experience removed, price kept", () => {
    const out = stripInventedCredentials(
      "Haircut Rs 299 hai. Humare stylist ko 15 saal ka experience hai.",
      "Haircut kitne ka hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("15 saal");
  });
  it("invented certified expert clause removed", () => {
    const out = stripInventedCredentials(
      "Humare certified trainer ke saath monthly plan Rs 999 hai.",
      "Plan kitne ka hai?",
      ["Monthly plan Rs 999 hai, trainer diet plan deta hai."],
    );
    expect(out).toContain("Rs 999");
    expect(out).not.toContain("certified");
  });
  it("invented MBBS doctor removed (clinic)", () => {
    const out = stripInventedCredentials(
      "Doctor MBBS, MD hain. Consultation Rs 500 hai.",
      "Consultation kitne ka hai?",
      ["Consultation Rs 500 hai, appointment pehle book hota hai."],
    );
    expect(out).toContain("Rs 500");
    expect(out).not.toContain("MBBS");
  });
  it("english years experience removed, honest line added when asked", () => {
    const out = stripInventedCredentials(
      "Our doctor has 12 years of experience. The session is Rs 3999.",
      "What is the doctor's experience?",
      ["Hair PRP session Rs 3999 hai, consultation pehle hota hai."],
    );
    expect(out).toContain("Rs 3999");
    expect(out).toContain("team will check");
    expect(out).not.toContain("12 years");
  });
  it("facts state experience: reply untouched", () => {
    const reply = "Stylist ko 10 saal ka experience hai, haircut Rs 299 hai.";
    expect(stripInventedCredentials(reply, "Experience kitna hai?", [
      "Senior stylist 10 saal experience. Adult haircut Rs 299 hai.",
    ])).toBe(reply);
  });
  it("hedged honest answer untouched", () => {
    const reply = "Experience ki pakki jaankari nahi hai, haircut Rs 299 hai.";
    expect(stripInventedCredentials(reply, "Experience kitna hai?", salonFacts)).toBe(reply);
  });
  it("normal course duration untouched", () => {
    const reply = "Ye 3 saal ka course hai, fee Rs 15000 hai.";
    expect(stripInventedCredentials(reply, "Course kitne saal ka hai?", [
      "Course fee Rs 15000 hai, 3 saal ka course hai.",
    ])).toBe(reply);
  });
  it("customer asks experience, facts silent: honest line, no invented number", () => {
    const out = stripInventedCredentials(
      "Humko 20 saal ka tajurba hai, haircut Rs 299 hai.",
      "Aapka experience kitna hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("20 saal");
  });
  it("only invented sentence: honest fallback", () => {
    const out = stripInventedCredentials("Hum 2005 se chal rahe hain since 2005.", "Aap kaise ho?", salonFacts);
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("2005");
  });
  it("trained abroad claim removed, price kept", () => {
    const out = stripInventedCredentials(
      "Humare stylist Dubai se trained hain, haircut Rs 299 hai.",
      "Haircut kitne ka hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("Dubai");
  });
  it("plain price reply untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedCredentials(reply, "Haircut kitne ka hai?", salonFacts)).toBe(reply);
  });
  it("warranty duration untouched", () => {
    const reply = "Is par 2 saal ki warranty hai, price Rs 4999 hai.";
    expect(stripInventedCredentials(reply, "Warranty kitni hai?", [
      "Price Rs 4999 hai, 2 saal warranty.",
    ])).toBe(reply);
  });
});
