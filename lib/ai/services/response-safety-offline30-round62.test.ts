import { describe, expect, it } from "vitest";
import { stripInventedHygiene } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 62: facts hygiene par silent hon tab bhi
// model "tools sanitized/sterilized hain, disposable blade har
// customer ke liye, fresh towel milta hai, poori hygiene maintain
// hoti hai" invent kar deta tha. Per-kind grounding hai aur
// saaf-suthra/clean jagah wali subjective line untouched hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askHygiene = "Tools sanitized hote hain kya? Hygiene kaisi hai?";

describe("stripInventedHygiene", () => {
  it("strips invented sanitized tools, keeps price", () => {
    const out = stripInventedHygiene("Haircut Rs 299 hai. Saare tools sanitized hain.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/sanitized/i);
  });
  it("strips invented sterilized, salvages price clause", () => {
    const out = stripInventedHygiene("Tools sterilized hote hain, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/sterilized/i); expect(out).toContain("Rs 299");
  });
  it("strips invented disposable blade per customer", () => {
    const out = stripInventedHygiene("Har customer ke liye disposable blade use hota hai, haircut Rs 299 hai.",
      "Blade naya hota hai kya?", facts);
    expect(out).not.toMatch(/disposable/i); expect(out).toContain("Rs 299");
  });
  it("strips invented fresh towel", () => {
    const out = stripInventedHygiene("Fresh towel milta hai, haircut Rs 299 hai.", "Towel milta hai kya?", facts);
    expect(out).not.toMatch(/towel/i); expect(out).toContain("Rs 299");
  });
  it("strips invented general hygiene claim", () => {
    const out = stripInventedHygiene("Poori hygiene maintain hoti hai, haircut Rs 299 hai.", askHygiene, facts);
    expect(out).not.toMatch(/hygiene maintain/i); expect(out).toContain("Rs 299");
  });
  it("asked hygiene gives honest team-check line", () => {
    const out = stripInventedHygiene("Haan, tools sanitized hain.", askHygiene, facts);
    expect(out).not.toMatch(/sanitized/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("sanitized fact does not ground disposable, sanitized clause salvaged", () => {
    const out = stripInventedHygiene("Tools sanitized hain, aur disposable blade bhi use hota hai, haircut Rs 299 hai.",
      askHygiene, ["Tools har use ke baad sanitized hote hain."]);
    expect(out).not.toMatch(/disposable/i);
    expect(out).toContain("Tools sanitized hain"); expect(out).toContain("Rs 299");
  });
  it("fresh towel fact does not ground sterilized", () => {
    const out = stripInventedHygiene("Tools sterilized hain, haircut Rs 299 hai.", askHygiene,
      ["Har customer ko fresh towel milta hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/sterilized/i); expect(out).toContain("Rs 299");
  });
  it("sterilized fact does not ground sanitized", () => {
    const out = stripInventedHygiene("Tools sanitized hain, haircut Rs 299 hai.", askHygiene,
      ["Tools sterilized hote hain."]);
    expect(out).not.toMatch(/sanitized/i); expect(out).toContain("Rs 299");
  });
  it("general hygiene fact does not ground sterilized", () => {
    const out = stripInventedHygiene("Tools sterilized hain, haircut Rs 299 hai.", askHygiene,
      ["Poori hygiene maintain hoti hai."]);
    expect(out).not.toMatch(/sterilized/i); expect(out).toContain("Rs 299");
  });
  it("sanitized fact does not ground general hygiene claim", () => {
    const out = stripInventedHygiene("Poori hygiene maintain hoti hai, haircut Rs 299 hai.", askHygiene,
      ["Tools sanitized hote hain."]);
    expect(out).not.toMatch(/hygiene maintain/i); expect(out).toContain("Rs 299");
  });
  it("hand sanitizer fact does not ground tools sanitized", () => {
    const out = stripInventedHygiene("Tools sanitized hain, haircut Rs 299 hai.", askHygiene,
      ["Entry par hand sanitizer available hai."]);
    expect(out).not.toMatch(/sanitized/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedHygiene("Fresh towel milta hai, haircut Rs 299 hai.", "Towel milta hai kya?",
      ["Fresh towel nahi milta hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/fresh towel milta/i); expect(out).toContain("Rs 299");
  });
  it("grounded sanitized untouched", () => {
    const ok = "Tools sanitized hain, haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, askHygiene, ["Tools har use ke baad sanitized hote hain."])).toBe(ok);
  });
  it("grounded disposable untouched", () => {
    const ok = "Har customer ke liye disposable blade use hota hai, haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, "Blade naya hota hai kya?", ["Disposable blade har customer ke liye use hota hai."])).toBe(ok);
  });
  it("grounded fresh towel untouched", () => {
    const ok = "Fresh towel milta hai, haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, "Towel milta hai kya?", ["Har customer ko fresh towel milta hai."])).toBe(ok);
  });
  it("grounded general hygiene untouched", () => {
    const ok = "Poori hygiene maintain hoti hai, haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, askHygiene, ["Hygiene maintain ki jati hai."])).toBe(ok);
  });
  it("subjective saaf-suthra untouched", () => {
    const ok = "Salon bilkul saaf-suthra hai, haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, "Salon saaf hai kya?", facts)).toBe(ok);
  });
  it("subjective clean jagah untouched", () => {
    const ok = "Jagah bilkul clean hai, safai achhi hai, haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, "Jagah clean hai kya?", facts)).toBe(ok);
  });
  it("negative reply untouched", () => {
    const ok = "Fresh towel nahi milta hai, lekin haircut Rs 299 hai.";
    expect(stripInventedHygiene(ok, "Towel milta hai kya?", facts)).toBe(ok);
  });
  it("english negative reply untouched", () => {
    const ok = "We don't use disposable blades, haircut is Rs 299.";
    expect(stripInventedHygiene(ok, "Do you use disposable blades?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Tools sanitized hote hain ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedHygiene(ok, askHygiene, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedHygiene("Tools sanitized hain, team booking confirm karegi.", askHygiene, facts);
    expect(out).not.toMatch(/sanitized/i);
  });
  it("negated towel clause salvaged while invented sanitized stripped", () => {
    const out = stripInventedHygiene("Tools sanitized hain, fresh towel nahi milta, haircut Rs 299 hai.",
      askPrice, facts);
    expect(out).not.toMatch(/sanitized/i);
    expect(out).toContain("fresh towel nahi milta"); expect(out).toContain("Rs 299");
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedHygiene("Yes, all tools are sterilized and we maintain full hygiene.",
      "Are your tools sterilized?", facts);
    expect(out).not.toMatch(/sterilized|maintain full/i);
    expect(out).toContain("team will check and confirm");
  });
});
