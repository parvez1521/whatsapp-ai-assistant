import { describe, expect, it } from "vitest";
import { stripInventedPriceMatch } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 60: facts me price-match/best-price/
// no-hidden-charges claim na ho tab bhi model "price match kar
// denge, best price guarantee hai, sabse sasta yahi milega, koi
// hidden charge nahi, all-inclusive price hai" invent kar deta
// tha. Per-kind grounding: price-match fact best-price ko ground
// nahi karti, discount fact inhe ground nahi karti. "Sasta hai"
// subjective recommendation untouched.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askMatch = "Price match karoge kya?";
const askBest = "Best price milega kya?";
const askHidden = "Hidden charge to nahi lagega?";

describe("stripInventedPriceMatch", () => {
  it("strips invented price match, keeps price", () => {
    const out = stripInventedPriceMatch("Haircut Rs 299 hai. Price match kar denge.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/price match/i);
  });
  it("strips invented best price guarantee, salvages price clause", () => {
    const out = stripInventedPriceMatch("Best price guarantee hai, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/best price/i); expect(out).toContain("Rs 299");
  });
  it("strips invented sabse sasta claim", () => {
    const out = stripInventedPriceMatch("Sabse sasta yahi milega, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/sabse sasta/i); expect(out).toContain("Rs 299");
  });
  it("strips invented no hidden charge claim", () => {
    const out = stripInventedPriceMatch("Haircut Rs 299 hai, koi hidden charge nahi lagega.", askPrice, facts);
    expect(out).not.toMatch(/hidden/i); expect(out).toContain("Rs 299");
  });
  it("strips invented all-inclusive claim", () => {
    const out = stripInventedPriceMatch("All-inclusive price hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/all-inclusive/i); expect(out).toContain("Rs 299");
  });
  it("asked price match gives honest team-check line", () => {
    const out = stripInventedPriceMatch("Haan price match kar denge.", askMatch, facts);
    expect(out).not.toMatch(/price match kar/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("asked hidden charge keeps price and adds honest line", () => {
    const out = stripInventedPriceMatch("Haircut Rs 299 hai, koi hidden charge nahi hai.", askHidden, facts);
    expect(out).not.toMatch(/koi hidden/i); expect(out).toContain("Rs 299");
    expect(out).toContain("team check karke confirm karegi");
  });
  it("price-match fact does not ground best price, grounded clause salvaged", () => {
    const out = stripInventedPriceMatch(
      "Price match kar denge, aur best price guarantee hai, haircut Rs 299 hai.",
      askBest, ["Price match policy hai."]);
    expect(out).not.toMatch(/best price guarantee/i);
    expect(out).toContain("Price match kar denge"); expect(out).toContain("Rs 299");
  });
  it("best-price fact does not ground price match", () => {
    const out = stripInventedPriceMatch("Price match kar denge, haircut Rs 299 hai.", askMatch,
      ["Best price guarantee hai."]);
    expect(out).not.toMatch(/price match kar/i); expect(out).toContain("Rs 299");
  });
  it("discount fact does not ground price match", () => {
    const out = stripInventedPriceMatch("Price match kar denge, haircut Rs 299 hai.", askMatch,
      ["10% discount hai. Best discount milega."]);
    expect(out).not.toMatch(/price match kar/i); expect(out).toContain("Rs 299");
  });
  it("discount fact does not ground no-hidden claim", () => {
    const out = stripInventedPriceMatch("Koi hidden charge nahi hai, haircut Rs 299 hai.", askHidden,
      ["10% discount hai. Best discount milega."]);
    expect(out).not.toMatch(/koi hidden/i); expect(out).toContain("Rs 299");
  });
  it("grounded price match untouched", () => {
    const ok = "Price match kar denge, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askMatch, ["Price match policy hai."])).toBe(ok);
  });
  it("grounded sabse sasta untouched", () => {
    const ok = "Sabse sasta yahi milega, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askBest, ["Sabse sasta rate yahi hai."])).toBe(ok);
  });
  it("grounded no-hidden untouched", () => {
    const ok = "All-inclusive price hai, koi hidden charge nahi hai.";
    expect(stripInventedPriceMatch(ok, askHidden,
      ["Koi hidden charge nahi hai. All-inclusive price hai."])).toBe(ok);
  });
  it("negated fact does not ground", () => {
    const out = stripInventedPriceMatch("Price match kar denge, haircut Rs 299 hai.", askMatch,
      ["Price match nahi karte hain."]);
    expect(out).not.toMatch(/price match kar/i); expect(out).toContain("Rs 299");
  });
  it("negative price match reply untouched", () => {
    const ok = "Price match nahi karte hain, lekin haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askMatch, facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We don't offer a price match, haircut is Rs 299.";
    expect(stripInventedPriceMatch(ok, "Do you offer a price match?", facts)).toBe(ok);
  });
  it("all-inclusive negative reply untouched", () => {
    const ok = "All-inclusive nahi hai, GST alag lagega, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askHidden, facts)).toBe(ok);
  });
  it("best price guarantee negative reply untouched", () => {
    const ok = "Best price guarantee nahi hai, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askBest, facts)).toBe(ok);
  });
  it("hedged price match reply untouched", () => {
    const ok = "Price match hoga ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedPriceMatch(ok, askMatch, facts)).toBe(ok);
  });
  it("hedged hidden charge reply untouched", () => {
    const ok = "Hidden charge lagega ya nahi, team confirm karegi.";
    expect(stripInventedPriceMatch(ok, askHidden, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedPriceMatch("Best price guarantee hai, team booking confirm karegi.", askBest, facts);
    expect(out).not.toMatch(/best price/i);
  });
  it("sasta hai subjective recommendation untouched", () => {
    const ok = "Haircut Rs 299 hai, kaafi sasta hai.";
    expect(stripInventedPriceMatch(ok, askPrice, facts)).toBe(ok);
  });
  it("sasta padega recommendation untouched", () => {
    const ok = "Package lene se sasta padega, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askPrice, facts)).toBe(ok);
  });
  it("hair colour match is not price match", () => {
    const ok = "Hair colour match kar denge, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askPrice, facts)).toBe(ok);
  });
  it("sabse kam time is not best price", () => {
    const ok = "Sabse kam time lagega, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askPrice, facts)).toBe(ok);
  });
  it("discount reply untouched by this guard", () => {
    const ok = "10% discount milega, best discount yahi hai.";
    expect(stripInventedPriceMatch(ok, "Discount hai kya?", facts)).toBe(ok);
  });
  it("hidden charge disclosure untouched", () => {
    const ok = "Hidden charge Rs 50 lagega, haircut Rs 299 hai.";
    expect(stripInventedPriceMatch(ok, askHidden, facts)).toBe(ok);
  });
  it("dusri jagah sasta paraphrase stripped", () => {
    const out = stripInventedPriceMatch(
      "Dusri jagah sasta mile to hum utne me kar denge, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/dusri jagah|utne me/i); expect(out).toContain("Rs 299");
  });
  it("isse sasta kahin nahi stripped", () => {
    const out = stripInventedPriceMatch("Isse sasta kahin nahi milega, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/isse sasta/i); expect(out).toContain("Rs 299");
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedPriceMatch("Yes, lowest price guaranteed and no hidden charges.",
      "Is this the lowest price with no hidden charges?", facts);
    expect(out).not.toMatch(/lowest|no hidden/i);
    expect(out).toContain("team will check and confirm");
  });
});
