import { describe, expect, it } from "vitest";
import { stripInventedProductClaim } from "./ai-orchestrator";

const facts = ["Tuesday-Sunday subah 10 se raat 9, Monday band. Adult haircut Rs 299, kids haircut Rs 199 hai. Salon Andheri West, Link Road par hai."];
const askProduct = "Products organic hain kya, chemical-free hai?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedProductClaim round92", () => {
  it("strips invented organic, keeps price", () => {
    const o = stripInventedProductClaim("Hum 100% organic products use karte hain, haircut Rs 299 hai.", askPrice, facts);
    expect(o).not.toMatch(/organic/i);
    expect(o).toContain("Rs 299");
  });
  it("strips invented chemical-free, honest line when asked", () => {
    const o = stripInventedProductClaim("Products chemical-free hain.", askProduct, facts);
    expect(o).not.toMatch(/chemical-free/i);
    expect(o).toContain("team check karke confirm karegi");
  });
  it("strips ammonia-free, herbal, chemical-use, cruelty, tested", () => {
    expect(stripInventedProductClaim("Ammonia-free colour lagate hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/ammonia/i);
    expect(stripInventedProductClaim("Natural herbal products lagate hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/herbal/i);
    expect(stripInventedProductClaim("Chemical products use hote hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/chemical/i);
    expect(stripInventedProductClaim("Cruelty-free vegan products hain, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/cruelty|vegan/i);
    expect(stripInventedProductClaim("Ye dermatologically tested hai, haircut Rs 299 hai.", askPrice, facts)).not.toMatch(/dermatologically/i);
  });
  it("kind-wise: organic fact does not ground chemical-free", () => {
    expect(stripInventedProductClaim("Products chemical-free hain, haircut Rs 299 hai.", askPrice, ["Salon me organic products use hote hain."])).not.toMatch(/chemical-free/i);
  });
  it("keeps grounded organic", () => {
    const ok = "Organic products use karte hain, haircut Rs 299 hai.";
    expect(stripInventedProductClaim(ok, askProduct, ["Salon me organic products use hote hain."])).toBe(ok);
  });
  it("keeps hedged team-check line", () => {
    const ok = "Organic hai ya nahi, team check karke batayegi.";
    expect(stripInventedProductClaim(ok, askProduct, facts)).toBe(ok);
  });
  it("near-miss natural look untouched", () => {
    const ok = "Natural look milega, haircut Rs 299 hai.";
    expect(stripInventedProductClaim(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const o = stripInventedProductClaim("We use organic products here.", "Are your products organic?", facts);
    expect(o).toContain("team will check and confirm");
  });
});
