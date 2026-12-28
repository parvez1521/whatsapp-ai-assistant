import { describe, expect, it } from "vitest";
import { appendAgeLimitLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 28: age-limit / kids-allowed ask + age rule in facts, generic reply.
const facts = [
  "Minimum age 16 saal hai, isse kam allowed nahi hai.",
  "Monthly membership Rs 1500 hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("age limit: generic reply rescue", () => {
  it("replaces a generic team line with the age rule for a 12-year-old ask", () => {
    const out = appendAgeLimitLine("Team check karke bata degi.", "Mera beta 12 saal ka hai, admission hoga kya?", facts);
    expect(out).toContain("Minimum age 16 saal");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendAgeLimitLine("Membership Rs 1500 hai.", "Bacche allowed hain kya yahan?", facts);
    expect(out).toContain("Rs 1500");
    expect(out).toContain("Minimum age 16 saal");
  });
  it("answers an English age ask in English", () => {
    const out = appendAgeLimitLine("The team will check and confirm.", "Can a 14 year old join?", facts);
    expect(out).toContain("Age limit:");
    expect(out).toContain("Minimum age 16 saal");
  });
  it("answers a minimum-age ask directly", () => {
    const out = appendAgeLimitLine("Jaankari nahi hai.", "Minimum age kya hai join karne ke liye?", facts);
    expect(out).toContain("Minimum age 16 saal");
  });
  it("uses a kids-batch fact for a kids ask", () => {
    const out = appendAgeLimitLine("Team bata degi.", "Meri beti 7 saal ki hai, class join kar sakti hai?", ["Kids batch 5 saal se upar ke baccho ke liye hai."]);
    expect(out).toContain("Kids batch 5 saal se upar");
  });
  it("leaves a reply already stating the age rule untouched", () => {
    const reply = "16 saal se kam allowed nahi hai.";
    expect(appendAgeLimitLine(reply, "Beta 12 saal ka hai, chalega?", facts)).toBe(reply);
  });
  it("never substitutes a kids price fact for an age rule", () => {
    const reply = "Team bata degi.";
    expect(appendAgeLimitLine(reply, "Bacche allowed hain kya?", ["Kids haircut Rs 199 hai."])).toBe(reply);
  });
  it("ignores a kids price ask (variant prices territory)", () => {
    const reply = "Rs 199 hai.";
    expect(appendAgeLimitLine(reply, "Baccho ka haircut kitne ka hai?", facts)).toBe(reply);
  });
  it("ignores a plain membership price ask", () => {
    const reply = "Rs 1500 hai.";
    expect(appendAgeLimitLine(reply, "Membership kitna hai?", facts)).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendAgeLimitLine(reply, "Mere bacche ko chot lagi, complaint hai!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no age rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendAgeLimitLine(reply, "Beta 10 saal ka hai, admission hoga?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores an unrelated timing ask mentioning kids batch time only", () => {
    const reply = "Shaam 5 baje hai.";
    expect(appendAgeLimitLine(reply, "Kids batch kab hota hai?", facts)).toBe(reply);
  });
  it("handles an umar ask in Hinglish", () => {
    const out = appendAgeLimitLine("Team confirm karke bata degi.", "Join karne ke liye umar kitni honi chahiye?", facts);
    expect(out).toContain("Age ki jaankari:");
    expect(out).toContain("Minimum age 16 saal");
  });
  it("strips an Age limit: prefix from the fact", () => {
    const out = appendAgeLimitLine("Team bata degi.", "14 saal ka ladka join kar sakta hai?", ["Age limit: 18 saal se upar hi allowed hai."]);
    expect(out).toContain("18 saal se upar hi allowed hai");
    expect(out).not.toContain("Age limit: Age limit");
  });
});
