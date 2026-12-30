import { describe, expect, it } from "vitest";
import { stripInventedAgeThreshold } from "@/lib/ai/services/ai-orchestrator";

// Offline 29 Dec round 40: facts me age rule na ho tab bhi model
// invented threshold jod deta hai ("bachcha 5 saal se bada hona
// chahiye" — 29 Dec retest flaw). Wahi number facts me age context
// me ho to untouched, warna clause strip; age puchhi ho to honest
// team line.
const salonFacts = [
  "Adult haircut Rs 299 hai.",
  "Kids haircut Rs 199 hai (12 saal se kam).",
  "Timing subah 10 se raat 9 baje tak hai.",
];
const noAgeFacts = ["Adult haircut Rs 299 hai.", "Timing subah 10 se raat 9 baje tak hai."];

describe("invented age threshold strip round40", () => {
  it("invented 5 saal threshold stripped, price kept", () => {
    const out = stripInventedAgeThreshold("Kids haircut Rs 199 hai, bachcha 5 saal se bada hona chahiye.", "bachche ka haircut?", salonFacts);
    expect(out).toContain("Rs 199");
    expect(out).not.toContain("5 saal");
  });
  it("invented 18 saal rule gets honest team line", () => {
    const out = stripInventedAgeThreshold("Sirf 18 saal se upar walo ke liye hai.", "age limit hai kya?", noAgeFacts);
    expect(out).toContain("team check");
    expect(out).not.toContain("18 saal");
  });
  it("fact-backed 12 saal threshold untouched", () => {
    const out = stripInventedAgeThreshold("Kids haircut 12 saal se kam bachcho ke liye Rs 199 hai.", "kids price?", salonFacts);
    expect(out).toContain("12 saal");
    expect(out).toContain("Rs 199");
  });
  it("english below-years threshold stripped", () => {
    const out = stripInventedAgeThreshold("Only for children below 10 years.", "is it for kids?", noAgeFacts);
    expect(out).toContain("team will check");
    expect(out).not.toContain("10 years");
  });
  it("18+ claim stripped, price kept", () => {
    const out = stripInventedAgeThreshold("18+ age ke liye hi allowed hai, price Rs 999 hai.", "price batao", noAgeFacts);
    expect(out).toContain("Rs 999");
    expect(out).not.toContain("18+");
  });
  it("minimum age claim stripped", () => {
    const out = stripInventedAgeThreshold("Minimum age 16 saal hai.", "umar kitni chahiye?", noAgeFacts);
    expect(out).toContain("team check");
    expect(out).not.toContain("16 saal");
  });
  it("hedged age answer untouched", () => {
    const out = stripInventedAgeThreshold("Umar ki pakki jaankari nahi hai, team confirm karegi.", "age limit?", noAgeFacts);
    expect(out).toContain("team confirm");
  });
  it("normal price reply untouched", () => {
    const out = stripInventedAgeThreshold("Adult haircut Rs 299 hai, kids Rs 199 hai.", "price?", salonFacts);
    expect(out).toContain("Rs 299");
    expect(out).toContain("Rs 199");
  });
  it("timing reply untouched", () => {
    const out = stripInventedAgeThreshold("Timing subah 10 se raat 9 baje tak hai.", "timing?", salonFacts);
    expect(out).toContain("10 se raat 9");
  });
  it("clause strip keeps price", () => {
    const out = stripInventedAgeThreshold("Hair spa Rs 799 hai aur 3 saal se chhote bachche allowed nahi.", "spa price?", salonFacts);
    expect(out).toContain("Rs 799");
    expect(out).not.toContain("3 saal");
  });
  it("fact number reused for customer child untouched", () => {
    const out = stripInventedAgeThreshold("Bachcha 12 saal se kam hai to kids haircut Rs 199 lagega.", "mera bachcha 8 saal ka hai", salonFacts);
    expect(out).toContain("12 saal");
    expect(out).toContain("Rs 199");
  });
  it("bade variant stripped, price kept, experience fact does not back it", () => {
    const facts = [...salonFacts, "Barber ko 5 saal ka experience hai."];
    const out = stripInventedAgeThreshold("Kids haircut 5 saal se bade bachcho ke liye Rs 199 me hota hai.", "mera beta 4 saal ka hai", facts);
    expect(out).toContain("Rs 199");
    expect(out).not.toContain("5 saal");
  });
  it("senior age threshold stripped", () => {
    const out = stripInventedAgeThreshold("Above 60 years ke liye senior discount hai.", "discount hai?", noAgeFacts);
    expect(out).not.toContain("60 years");
  });
});
