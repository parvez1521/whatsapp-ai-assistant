import { describe, expect, it } from "vitest";
import { stripCitationIds, stripInventedUrgency } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 37: facts me slot/seat availability ya
// offer-expiry na ho to model ki invented "sirf 2 slot bache /
// offer sirf aaj / last chance / almost full" pressure line strip
// hoti hai, price rehta hai; facts me scarcity ho, hedged sahi
// jawab ho ya customer ki jaldi ka normal ack ho to untouched.
const salonFacts = ["Adult haircut Rs 299 hai, kids haircut Rs 199 hai."];

describe("invented urgency strip round37", () => {
  it("invented slots-left pressure removed, price kept", () => {
    const out = stripInventedUrgency(
      "Haircut Rs 299 hai, sirf 2 slot bache hain jaldi book karo.",
      "Haircut kitne ka hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("slot bache");
  });
  it("offer-only-today removed, price kept", () => {
    const out = stripInventedUrgency(
      "Offer sirf aaj ke liye hai, haircut Rs 299 me milega.",
      "Haircut kitne ka hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("sirf aaj");
  });
  it("last chance sentence removed", () => {
    const out = stripInventedUrgency(
      "Ye last chance hai. Monthly plan Rs 999 hai.",
      "Plan kitne ka hai?",
      ["Monthly plan Rs 999 hai."],
    );
    expect(out).toContain("Rs 999");
    expect(out).not.toContain("last chance");
  });
  it("english seats-left removed, honest line when asked", () => {
    const out = stripInventedUrgency(
      "Only 3 seats left. The course fee is Rs 15000.",
      "Are seats available?",
      ["Course fee Rs 15000 hai, batch subah 8 baje hai."],
    );
    expect(out).toContain("Rs 15000");
    expect(out).toContain("team will check");
    expect(out).not.toContain("seats left");
  });
  it("almost-full batch claim removed, fee kept", () => {
    const out = stripInventedUrgency(
      "Batch almost full hai, fee Rs 8000 hai.",
      "Fee kitni hai?",
      ["Coaching fee Rs 8000 hai, batch subah 8 baje hai."],
    );
    expect(out).toContain("Rs 8000");
    expect(out).not.toContain("almost full");
  });
  it("price-rise-tomorrow pressure removed", () => {
    const out = stripInventedUrgency(
      "Haircut Rs 299 hai, kal se price badh jayega.",
      "Haircut kitne ka hai?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("badh jayega");
  });
  it("facts state limited seats: reply untouched", () => {
    const reply = "Sirf 5 seat per batch hain, fee Rs 8000 hai.";
    expect(stripInventedUrgency(reply, "Kitni seat hain?", [
      "Sirf 5 seat per batch, fee Rs 8000 hai.",
    ])).toBe(reply);
  });
  it("facts state offer validity: reply untouched", () => {
    const reply = "Offer sirf aaj ke liye hai, haircut Rs 299 hai.";
    expect(stripInventedUrgency(reply, "Offer kab tak hai?", [
      "Offer aaj tak valid hai, haircut Rs 299 hai.",
    ])).toBe(reply);
  });
  it("hedged honest availability answer untouched", () => {
    const reply = "Slot hai ya nahi, team check karke confirm karegi. Haircut Rs 299 hai.";
    expect(stripInventedUrgency(reply, "Kal slot hai kya?", salonFacts)).toBe(reply);
  });
  it("customer hurry acknowledgement untouched (no scarcity claim)", () => {
    const reply = "Samajh gaya bhai, jaldi confirm karke batate hain. Haircut Rs 299 hai.";
    expect(stripInventedUrgency(reply, "Bhai jaldi chahiye, urgent hai", salonFacts)).toBe(reply);
  });
  it("customer asks availability, facts silent: honest line, no invented count", () => {
    const out = stripInventedUrgency(
      "Sirf 1 slot bacha hai, haircut Rs 299 hai.",
      "Kal slot available hai kya?",
      salonFacts,
    );
    expect(out).toContain("Rs 299");
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("1 slot");
  });
  it("only invented sentence: honest fallback", () => {
    const out = stripInventedUrgency("Jaldi book karo warna slot full ho jayega.", "Aap kaise ho?", salonFacts);
    expect(out).toContain("team check karke confirm karegi");
    expect(out).not.toContain("Jaldi book");
  });
  it("plain price reply untouched", () => {
    const reply = "Adult haircut Rs 299 hai, kids haircut Rs 199 hai.";
    expect(stripInventedUrgency(reply, "Haircut kitne ka hai?", salonFacts)).toBe(reply);
  });

  it("bracket citation id with business suffix stripped", () => {
    expect(stripCitationIds("Combo Rs 399 me hai [cmxvn5wyf000k01ms7l4twnzt, business:8466558b-6fdf-4ae3-8201-e20078406538:hours].")).toBe("Combo Rs 399 me hai.");
  });
});
