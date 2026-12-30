import { describe, expect, it } from "vitest";
import { verifyAdvanceBase } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 50 (pc48 retest T036): model discounted
// total ko hi advance bol deta tha — "50 percent advance
// Rs 4950" jabki sahi advance Rs 2750 hai. Advance-adjacent
// amount expected se bada, items total se chhota aur history me
// discounted total ho to sahi advance se badlo.
const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";
const hist = [
  { role: "customer" as const, content: "CA service ka total aur 10 percent discount ke baad kitna?" },
  { role: "assistant" as const, content: "Pichle items total Rs 5500 par 10% discount ke baad Rs 4950 hota hai. Team is discount ko check karke confirm karegi." },
];

describe("verifyAdvanceBase round50", () => {
  it("replaces discounted total labeled as advance", () => {
    const out = verifyAdvanceBase("Aapka total amount Rs 5500 hai (10% discount ke baad), jiska 50 percent advance Rs 4950 abhi dena hoga aur baaki ka amount kaam ke baad dena hoga.", ask, hist);
    expect(out).not.toMatch(/advance Rs 4950/);
    expect(out).toContain("Rs 2750");
  });
  it("still replaces wrong-base advance", () => {
    const out = verifyAdvanceBase("Advance Rs 2475 dena hoga, baaki baad me.", ask, hist);
    expect(out).not.toMatch(/2475/);
    expect(out).toContain("2750");
  });
  it("correct advance untouched", () => {
    const ok = "Advance Rs 2750 dena hoga, baaki kaam ke baad.";
    expect(verifyAdvanceBase(ok, ask, hist)).toBe(ok);
  });
  it("discounted total statement kept", () => {
    const out = verifyAdvanceBase("Discount ke baad total Rs 4950 hai, advance Rs 2750 dena hoga.", ask, hist);
    expect(out).toContain("Rs 4950");
  });
});
