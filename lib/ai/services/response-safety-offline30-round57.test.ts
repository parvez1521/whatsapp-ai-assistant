import { describe, expect, it } from "vitest";
import { stripInventedAudience } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 57: facts audience par silent hon tab bhi
// model "sirf gents salon hai / ladies ke liye nahi hai / unisex
// hai / sirf mahilaon ke liye hai" invent kar deta tha.
// Direction-wise grounding dono taraf: wahi direction grounded,
// ulta strip. Ladies-service fact sirf ladies-allowed ground
// karti hai; kids fact audience ko ground nahi karti.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai. Bacche aa sakte hain."];
const askPrice = "Haircut kitne ka hai?";
const askLadies = "Ladies aa sakti hain kya?";
const askUnisex = "Salon unisex hai kya?";

describe("stripInventedAudience", () => {
  it("strips invented sirf-gents, keeps price", () => {
    const out = stripInventedAudience("Haircut Rs 299 hai. Ye sirf gents salon hai.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/gents/i);
  });
  it("strips invented ladies-exclusion claim", () => {
    const out = stripInventedAudience("Ladies ke liye nahi hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/ladies/i); expect(out).toContain("Rs 299");
  });
  it("asked unisex gives honest line, kids fact does not ground", () => {
    const out = stripInventedAudience("Haan, salon unisex hai, aap aa sakti hain.", askUnisex, facts);
    expect(out).not.toMatch(/unisex hai/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("strips invented sirf-mahilaon claim", () => {
    const out = stripInventedAudience("Ye sirf mahilaon ke liye hai, facial Rs 799 hai.", askPrice, facts);
    expect(out).not.toMatch(/mahilaon/i); expect(out).toContain("Rs 799");
  });
  it("english only-for-women gives english honest line", () => {
    const out = stripInventedAudience("Yes, this salon is only for women.", "Is it for women?", facts);
    expect(out).not.toMatch(/only for women/i);
    expect(out).toContain("team will check and confirm");
  });
  it("grounded gents-only untouched", () => {
    const ok = "Ye sirf gents salon hai, haircut Rs 299 hai.";
    expect(stripInventedAudience(ok, askPrice, ["Sirf gents salon hai. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("gents-only fact does not ground unisex reply", () => {
    const out = stripInventedAudience("Salon unisex hai, haircut Rs 299 hai.", askUnisex, ["Sirf gents salon hai."]);
    expect(out).not.toMatch(/unisex/i); expect(out).toContain("Rs 299");
  });
  it("unisex fact does not ground sirf-gents reply", () => {
    const out = stripInventedAudience("Ye sirf gents salon hai, haircut Rs 299 hai.", askPrice, ["Unisex salon hai."]);
    expect(out).not.toMatch(/sirf gents/i); expect(out).toContain("Rs 299");
  });
  it("unisex fact grounds ladies-allowed", () => {
    const ok = "Ladies bhi aa sakti hain, haircut Rs 299 hai.";
    expect(stripInventedAudience(ok, askLadies, ["Unisex salon hai."])).toBe(ok);
  });
  it("ladies service fact does not ground ladies-only", () => {
    const out = stripInventedAudience("Ye sirf ladies ke liye hai, ladies haircut Rs 399 hai.", askPrice, ["Ladies haircut Rs 399 hai."]);
    expect(out).not.toMatch(/sirf ladies/i); expect(out).toContain("Rs 399");
  });
  it("ladies service fact grounds ladies-allowed", () => {
    const ok = "Ladies aa sakti hain, ladies haircut Rs 399 hai.";
    expect(stripInventedAudience(ok, askLadies, ["Ladies haircut Rs 399 hai."])).toBe(ok);
  });
  it("both-gender service facts ground unisex", () => {
    const ok = "Salon unisex hai, haircut Rs 299 hai.";
    expect(stripInventedAudience(ok, askUnisex, ["Gents haircut Rs 299 hai. Ladies haircut Rs 399 hai."])).toBe(ok);
  });
  it("ladies-only fact strips gents-allowed reply", () => {
    const out = stripInventedAudience("Gents bhi aa sakte hain, haircut Rs 299 hai.", askPrice, ["Sirf mahilaon ke liye hai."]);
    expect(out).not.toMatch(/gents bhi/i); expect(out).toContain("Rs 299");
  });
  it("negated unisex untouched", () => {
    const ok = "Ye unisex nahi hai, haircut Rs 299 hai.";
    expect(stripInventedAudience(ok, askUnisex, facts)).toBe(ok);
  });
  it("negated sirf-gents untouched", () => {
    const ok = "Sirf gents ke liye nahi hai, haircut Rs 299 hai.";
    expect(stripInventedAudience(ok, askPrice, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Unisex hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedAudience(ok, askUnisex, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedAudience("Salon unisex hai, team booking confirm karegi.", askUnisex, facts);
    expect(out).not.toMatch(/unisex hai/i);
  });
  it("service mention untouched", () => {
    const ok = "Ladies haircut Rs 399 hai, ye facial mahilaon ke liye hai.";
    expect(stripInventedAudience(ok, askPrice, facts)).toBe(ok);
  });
  it("strips invented dono-ke-liye, salvages price clause", () => {
    const out = stripInventedAudience("Gents aur ladies dono ke liye hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/dono ke liye/i); expect(out).toContain("Rs 299");
  });
  it("asked ladies-exclusion gives honest line", () => {
    const out = stripInventedAudience("Nahi, ladies ke liye nahi hai.", askLadies, facts);
    expect(out).not.toMatch(/ladies ke liye nahi/i);
    expect(out).toContain("team check karke confirm karegi");
  });
});
