import { describe, expect, it } from "vitest";
import { stripInventedWarranty } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 39: facts me warranty ka zikr na ho tab bhi
// model pakki warranty claim jod deta hai ("1 saal ki warranty
// milegi"). Facts silent hon to invented warranty clause strip;
// facts me warranty ho, hedged jawab ho, ya normal reply ho to
// untouched.
const salonFacts = [
  "Adult haircut Rs 299 hai.",
  "Kids haircut Rs 199 hai.",
  "Timing subah 10 se raat 9 baje tak hai.",
];
const warrantyFacts = [...salonFacts, "Warranty: 6 mahine ki service warranty milti hai."];

describe("invented warranty strip round39", () => {
  it("invented 1 saal warranty stripped, price kept", () => {
    const out = stripInventedWarranty("Haircut Rs 299 hai. Saath me 1 saal ki warranty milegi.", "haircut kitne ka hai?", salonFacts);
    expect(out).toContain("Rs 299");
    expect(out).not.toContain("warranty");
  });
  it("warranty ask gets honest team line", () => {
    const out = stripInventedWarranty("Is par 6 mahine guarantee hai.", "warranty kitni hai?", salonFacts);
    expect(out).toContain("team check");
    expect(out).not.toContain("6 mahine");
  });
  it("lifetime warranty stripped, price kept", () => {
    const out = stripInventedWarranty("Lifetime warranty ke saath aata hai, price Rs 4999 hai.", "price batao", salonFacts);
    expect(out).toContain("Rs 4999");
    expect(out).not.toContain("warranty");
  });
  it("word-number warranty term stripped", () => {
    const out = stripInventedWarranty("Ek saal ki warranty milegi.", "warranty hai kya?", salonFacts);
    expect(out).toContain("team check");
    expect(out).not.toContain("Ek saal");
  });
  it("warranty years claim stripped", () => {
    const out = stripInventedWarranty("Warranty 2 years ki milegi.", "warranty?", salonFacts);
    expect(out).toContain("team check");
    expect(out).not.toContain("2 years");
  });
  it("facts with warranty untouched", () => {
    const out = stripInventedWarranty("6 mahine ki service warranty milti hai.", "warranty kitni hai?", warrantyFacts);
    expect(out).toContain("6 mahine");
  });
  it("hedged warranty answer untouched", () => {
    const out = stripInventedWarranty("Warranty hai ya nahi, team confirm karegi.", "warranty hai kya?", salonFacts);
    expect(out).toContain("team confirm");
  });
  it("result guarantee refusal untouched", () => {
    const out = stripInventedWarranty("Result ki guarantee nahi de sakte.", "result pakka hoga?", salonFacts);
    expect(out).toContain("guarantee nahi");
  });
  it("normal price reply untouched", () => {
    const out = stripInventedWarranty("Adult haircut Rs 299 hai, kids Rs 199 hai.", "price?", salonFacts);
    expect(out).toContain("Rs 299");
    expect(out).toContain("Rs 199");
  });
  it("clause strip keeps price and adds honest line on ask", () => {
    const out = stripInventedWarranty("Price Rs 299 hai aur 1 saal warranty milegi.", "price aur warranty?", salonFacts);
    expect(out).toContain("Rs 299");
    expect(out).toContain("team check");
    expect(out).not.toContain("1 saal");
  });
  it("english invented warranty gets english honest line", () => {
    const out = stripInventedWarranty("It comes with a 1 year warranty.", "is there a warranty?", salonFacts);
    expect(out).toContain("team will check");
    expect(out).not.toContain("1 year");
  });
  it("guarantee card claim stripped", () => {
    const out = stripInventedWarranty("Guarantee card milega saath me.", "kya milega?", salonFacts);
    expect(out).not.toContain("Guarantee card");
  });
});
