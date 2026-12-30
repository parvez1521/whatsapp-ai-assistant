import { describe, expect, it } from "vitest";
import { stripInventedBrandClaim } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 61: facts branded/original par silent hon
// tab bhi model "branded products use karte hain, premium brand
// ka product use hota hai, original parts lagte hain, genuine
// spares hi milenge" invent kar deta tha. Per-kind grounding:
// branded fact original-parts ko ground nahi karti aur ulta bhi;
// service/brand mention akele grounding nahi hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai. Repair Rs 499 hai."];
const askPrice = "Haircut kitne ka hai?";
const askBranded = "Branded products use karte ho kya?";
const askParts = "Original parts lagte hain kya?";

describe("stripInventedBrandClaim", () => {
  it("strips invented branded products, keeps price", () => {
    const out = stripInventedBrandClaim("Haircut Rs 299 hai. Hum branded products use karte hain.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/branded/i);
  });
  it("strips invented premium brand product, salvages price clause", () => {
    const out = stripInventedBrandClaim("Premium brand ka product use hota hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/premium brand/i); expect(out).toContain("Rs 299");
  });
  it("strips invented original parts, salvages repair price", () => {
    const out = stripInventedBrandClaim("Original parts lagte hain, repair Rs 499 hai.", askPrice, facts);
    expect(out).not.toMatch(/original/i); expect(out).toContain("Rs 499");
  });
  it("strips invented genuine spares in english, adds english honest line", () => {
    const out = stripInventedBrandClaim("We use genuine spare parts, repair is Rs 499.",
      "Do you use genuine parts?", facts);
    expect(out).not.toMatch(/genuine/i); expect(out).toContain("Rs 499");
    expect(out).toContain("team will check and confirm");
  });
  it("asked branded gives honest team-check line", () => {
    const out = stripInventedBrandClaim("Haan, branded products use karte hain.", askBranded, facts);
    expect(out).not.toMatch(/branded products use/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("asked original parts gives honest team-check line", () => {
    const out = stripInventedBrandClaim("Haan, original parts lagte hain.", askParts, facts);
    expect(out).not.toMatch(/original parts lagte/i);
    expect(out).toContain("Original parts ki jaankari ke liye team check karke confirm karegi");
  });
  it("duplicate negation does not save positive original claim", () => {
    const out = stripInventedBrandClaim("Duplicate parts nahi lagate, original parts lagte hain, repair Rs 499 hai.",
      askParts, facts);
    expect(out).not.toMatch(/original parts lagte/i); expect(out).toContain("Rs 499");
  });
  it("branded claim stripped, hedged original clause salvaged", () => {
    const out = stripInventedBrandClaim(
      "Branded products use karte hain, original parts hai ya nahi team confirm karegi.", askParts, facts);
    expect(out).not.toMatch(/branded/i); expect(out).toContain("team confirm karegi");
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedBrandClaim("Branded products use karte hain, team booking confirm karegi.",
      askBranded, facts);
    expect(out).not.toMatch(/branded/i);
  });
  it("strips bare sirf branded use claim", () => {
    const out = stripInventedBrandClaim("Sirf branded hi use karte hain, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/branded/i); expect(out).toContain("Rs 299");
  });
  it("strips reverse parts 100% original claim", () => {
    const out = stripInventedBrandClaim("Parts 100% original hote hain, repair Rs 499 hai.", askPrice, facts);
    expect(out).not.toMatch(/original/i); expect(out).toContain("Rs 499");
  });
  it("strips english we use branded products, salvages price", () => {
    const out = stripInventedBrandClaim("We use branded products, haircut is Rs 299.", askPrice, facts);
    expect(out).not.toMatch(/branded/i); expect(out).toContain("Rs 299");
  });
  it("branded fact does not ground original parts, branded clause salvaged", () => {
    const out = stripInventedBrandClaim(
      "Branded products use karte hain, aur original parts bhi lagte hain, repair Rs 499 hai.",
      askParts, ["Hum branded products use karte hain. Repair Rs 499 hai."]);
    expect(out).not.toMatch(/original parts bhi/i);
    expect(out).toContain("Branded products use karte hain"); expect(out).toContain("Rs 499");
  });
  it("original parts fact does not ground branded products", () => {
    const out = stripInventedBrandClaim("Branded products use karte hain, haircut Rs 299 hai.",
      askBranded, ["Original parts lagte hain. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/branded products use/i); expect(out).toContain("Rs 299");
  });
  it("service brand mention fact does not ground branded use claim", () => {
    const out = stripInventedBrandClaim("Branded products use karte hain, haircut Rs 299 hai.",
      askBranded, ["L'Oreal hair spa Rs 999 hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/branded products use/i); expect(out).toContain("Rs 299");
  });
  it("brand mention fact does not ground original parts claim", () => {
    const out = stripInventedBrandClaim("Original parts lagte hain, repair Rs 499 hai.",
      askParts, ["Bosch washing machine repair Rs 499 hai."]);
    expect(out).not.toMatch(/original parts lagte/i); expect(out).toContain("Rs 499");
  });
  it("branded available fact without use claim does not ground use claim", () => {
    const out = stripInventedBrandClaim("Branded products use karte hain, haircut Rs 299 hai.",
      askBranded, ["Branded products available hain. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/branded products use/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedBrandClaim("Branded products use karte hain, haircut Rs 299 hai.",
      askBranded, ["Branded products use nahi karte. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/branded products use karte hain, haircut/i);
    expect(out).toContain("Rs 299");
  });
  it("subjective quality reply untouched", () => {
    const ok = "Quality achhi hai, premium quality ke products use karte hain, haircut Rs 299 hai.";
    expect(stripInventedBrandClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("best quality products reply untouched", () => {
    const ok = "Best quality products use karte hain, haircut Rs 299 hai.";
    expect(stripInventedBrandClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("negated branded reply untouched", () => {
    const ok = "Branded products use nahi karte, haircut Rs 299 hai.";
    expect(stripInventedBrandClaim(ok, askBranded, facts)).toBe(ok);
  });
  it("original parts guarantee negation untouched", () => {
    const ok = "Original parts ki guarantee nahi dete, repair Rs 499 hai.";
    expect(stripInventedBrandClaim(ok, askParts, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We don't use branded products, haircut is Rs 299.";
    expect(stripInventedBrandClaim(ok, "Do you use branded products?", facts)).toBe(ok);
  });
  it("hedged branded reply untouched", () => {
    const ok = "Branded products use hote hain ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedBrandClaim(ok, askBranded, facts)).toBe(ok);
  });
  it("hedged original parts reply untouched", () => {
    const ok = "Original parts lagte hain ya nahi, team confirm karegi.";
    expect(stripInventedBrandClaim(ok, askParts, facts)).toBe(ok);
  });
  it("grounded branded reply untouched", () => {
    const ok = "Branded products use karte hain, haircut Rs 299 hai.";
    expect(stripInventedBrandClaim(ok, askBranded,
      ["Hum branded products use karte hain. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("grounded original parts reply untouched", () => {
    const ok = "Original parts lagte hain, repair Rs 499 hai.";
    expect(stripInventedBrandClaim(ok, askParts,
      ["Sirf original parts lagte hain. Repair Rs 499 hai."])).toBe(ok);
  });
  it("genuine spares fact grounds original parts reply", () => {
    const ok = "Original parts lagte hain, repair Rs 499 hai.";
    expect(stripInventedBrandClaim(ok, askParts,
      ["Genuine spares hi use hote hain. Repair Rs 499 hai."])).toBe(ok);
  });
  it("premium brand fact grounds branded reply", () => {
    const ok = "Branded products use karte hain, haircut Rs 299 hai.";
    expect(stripInventedBrandClaim(ok, askBranded,
      ["Premium brand ke products use karte hain. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("service brand name reply untouched by this guard", () => {
    const ok = "L'Oreal hair spa Rs 999 hai, haircut Rs 299 hai.";
    expect(stripInventedBrandClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("both kinds grounded untouched", () => {
    const ok = "Branded products use karte hain aur original parts lagte hain, repair Rs 499 hai.";
    expect(stripInventedBrandClaim(ok, askParts,
      ["Branded products use karte hain. Original parts lagte hain. Repair Rs 499 hai."])).toBe(ok);
  });
});
