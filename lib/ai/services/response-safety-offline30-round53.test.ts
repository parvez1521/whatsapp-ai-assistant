import { describe, expect, it } from "vitest";
import { stripInventedMembership } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 53: facts membership/loyalty/package par
// silent hon to invented "membership plan hai / monthly
// membership Rs 999 / loyalty points milenge / member discount /
// annual package" claim strip. Per-kind grounding: membership,
// loyalty points, package/plan alag-alag; service combo package
// price fact annual package ko ground nahi karti; aam discount
// fact member discount ko ground nahi karti (round 42 takraav).
const salonFacts = [
  "Adult haircut Rs 299 hai. Kids haircut Rs 199 hai.",
  "Salon subah 10 baje se raat 9 baje tak khula hai.",
];

describe("stripInventedMembership round53", () => {
  it("strips invented membership plan and gives honest team-check line on ask", () => {
    const out = stripInventedMembership(
      "Haan bhai, hamare yahan membership plan hai, aap le sakte hain.",
      "Kya aapke yahan membership plan hai?",
      salonFacts,
    );
    expect(out).not.toMatch(/membership plan hai/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("strips invented monthly membership price, salvages service price clause", () => {
    const out = stripInventedMembership(
      "Haircut Rs 299 hai, aur monthly membership Rs 999 me unlimited haircut milega.",
      "Haircut ka price kya hai?",
      salonFacts,
    );
    expect(out).toContain("Haircut Rs 299 hai");
    expect(out).not.toMatch(/membership|unlimited/);
    expect(out).not.toMatch(/team check/);
  });

  it("strips invented loyalty points claim", () => {
    const out = stripInventedMembership(
      "Har visit par aapko loyalty points milenge jo baad me redeem ho jayenge.",
      "Loyalty points milte hain kya?",
      salonFacts,
    );
    expect(out).not.toMatch(/loyalty points milenge/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("member discount stripped even when a general discount fact exists", () => {
    const out = stripInventedMembership(
      "Members ko 10% discount milega.",
      "Member discount milega kya?",
      [...salonFacts, "Festive season me 10% discount available hai."],
    );
    expect(out).not.toMatch(/Members ko 10% discount/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("annual package stripped; service package price fact does not ground it", () => {
    const out = stripInventedMembership(
      "Annual package Rs 9999 hai, poora saal fayda milega.",
      "Koi annual package hai kya?",
      [...salonFacts, "Bridal package Rs 4999 hai. Haircut aur shave ka combo package Rs 399 hai."],
    );
    expect(out).not.toMatch(/Annual package Rs 9999/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("grounded membership price and member discount kept", () => {
    const reply = "Membership plan Rs 999 per month hai aur members ko 10% discount milega.";
    const out = stripInventedMembership(reply, "Membership plan kya hai?", [
      ...salonFacts,
      "Membership plan Rs 999 per month hai. Members ko 10% discount milta hai.",
    ]);
    expect(out).toBe(reply);
  });

  it("per-kind: loyalty fact grounds loyalty only, membership claim still stripped", () => {
    const out = stripInventedMembership(
      "Har visit par loyalty points milenge. Membership plan bhi hai.",
      "Loyalty points aur membership hai kya?",
      [...salonFacts, "Har visit par loyalty points milte hain."],
    );
    expect(out).toContain("loyalty points milenge");
    expect(out).not.toMatch(/Membership plan bhi hai/);
  });

  it("grounded monthly plan kept", () => {
    const reply = "Monthly plan Rs 999 hai.";
    const out = stripInventedMembership(reply, "Monthly plan hai kya?", [
      ...salonFacts,
      "Monthly plan Rs 999 hai, isme 4 haircut shamil hain.",
    ]);
    expect(out).toBe(reply);
  });

  it("grounded annual package fact keeps annual package claim", () => {
    const reply = "Annual package Rs 9999 hai.";
    const out = stripInventedMembership(reply, "Annual package hai kya?", [
      ...salonFacts,
      "Annual package Rs 9999 hai.",
    ]);
    expect(out).toBe(reply);
  });

  it("negated reply untouched", () => {
    const reply = "Hamare yahan membership nahi hai aur loyalty points nahi milte.";
    expect(stripInventedMembership(reply, "Membership hai kya?", salonFacts)).toBe(reply);
  });

  it("hedged reply untouched", () => {
    const reply = "Membership hai ya nahi, team check karke confirm karegi.";
    expect(stripInventedMembership(reply, "Membership hai kya?", salonFacts)).toBe(reply);
  });

  it("english invented claim stripped with english honest line", () => {
    const out = stripInventedMembership(
      "Yes, we have a monthly membership for Rs 999 with member discount.",
      "Do you have a membership plan?",
      salonFacts,
    );
    expect(out).not.toMatch(/monthly membership/);
    expect(out).toMatch(/team will check and confirm/);
  });

  it("service combo package is not a membership claim", () => {
    const reply = "Haircut aur shave ka combo package Rs 399 hai.";
    expect(stripInventedMembership(reply, "Combo package kitne ka hai?", salonFacts)).toBe(reply);
  });

  it("team member is not a membership claim", () => {
    const reply = "Hamari team member aapko call karke booking confirm karegi.";
    expect(stripInventedMembership(reply, "Booking confirm hogi kya?", salonFacts)).toBe(reply);
  });

  it("membership grounded but invented member discount percent stripped", () => {
    const out = stripInventedMembership(
      "Members ko 20% discount milega.",
      "Member discount kitna milega?",
      [...salonFacts, "Membership plan Rs 999 per month hai."],
    );
    expect(out).not.toMatch(/20% discount/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("membership grounded but wrong membership price stripped", () => {
    const out = stripInventedMembership(
      "Monthly membership Rs 1499 hai.",
      "Membership kitne ki hai?",
      [...salonFacts, "Membership plan Rs 999 per month hai."],
    );
    expect(out).not.toMatch(/1499/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("clause salvage keeps grounded price, drops loyalty clause, no honest line when not asked", () => {
    const out = stripInventedMembership(
      "Facial Rs 799 hai, lekin loyalty points bhi milenge.",
      "Facial ka price kya hai?",
      [...salonFacts, "Facial Rs 799 hai."],
    );
    expect(out).toContain("Facial Rs 799 hai");
    expect(out).not.toMatch(/loyalty/);
    expect(out).not.toMatch(/team check/);
  });

  it("invented loyalty point count stripped even when loyalty is grounded", () => {
    const out = stripInventedMembership(
      "Har visit par 500 loyalty points milenge.",
      "Kitne loyalty points milenge?",
      [...salonFacts, "Har visit par 50 loyalty points milte hain."],
    );
    expect(out).not.toMatch(/500/);
    expect(out).toMatch(/team check karke confirm karegi/);
  });

  it("honest line itself is not stripped on re-run", () => {
    const honest = "Membership, loyalty points ya package/plan ki jaankari ke liye team check karke confirm karegi.";
    expect(stripInventedMembership(honest, "Membership hai kya?", salonFacts)).toBe(honest);
  });
});
