import { describe, expect, it } from "vitest";
import { appendComponentTotal, correctPercentMath, stripOptionsTotal } from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec guards: transcript patterns T007/T008/T019/T020.
describe("percent word-form guard", () => {
  it("corrects '10 percent' discount payable (T019)", () => {
    const out = correctPercentMath("Pehle ka items total Rs 22000 tha, us par 10 percent discount (Rs 2200) minus karne ke baad final total Rs 19900 hoga.");
    expect(out).toContain("Rs 19800");
    expect(out).not.toContain("Rs 19900");
  });
  it("corrects '50 percent' advance amount", () => {
    expect(correctPercentMath("Total Rs 2000 ka 50 percent advance Rs 800 dena hoga.")).toContain("Rs 1000");
  });
  it("leaves reversed-order advance sentence untouched", () => {
    const ok = "50% advance Rs 800 dena hoga, total Rs 2000 hai.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
  it("leaves correct percent-word math untouched", () => {
    const ok = "Rs 1000 par 10 percent discount ke baad Rs 900 padega.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
});

describe("options total guard", () => {
  it("strips sum-of-all-options total while asking which service (T008)", () => {
    const reply = "Aapko kaun sa service karwana hai? Hamare paas Checkup (Rs 500), Cleaning (Rs 1200), X-ray (Rs 300) aur Whitening (Rs 8000) available hain. Aap batayein, team price confirm kar degi. Total: Rs 500 + Rs 1200 + Rs 300 + Rs 8000 = Rs 10000 hoga.";
    const out = stripOptionsTotal(reply);
    expect(out).not.toContain("Rs 10000");
    expect(out).toContain("Checkup (Rs 500)");
    expect(out).toContain("kaun sa service");
  });
  it("keeps a real total when no service choice is asked", () => {
    const ok = "Teeno ka total: Rs 500 + Rs 1200 + Rs 300 = Rs 2000 hoga. Kal aayenge kya?";
    expect(stripOptionsTotal(ok)).toBe(ok);
  });
  it("appendComponentTotal does not invent an options total", () => {
    const reply = "Aapko kaunsa course karwana hai? Class 10 Rs 3000, Class 12 Rs 4000 hai.";
    expect(appendComponentTotal(reply, "wo wala kitna lagega?")).toBe(reply);
  });
});

describe("stated total with intermediate subtotal", () => {
  it("verifies subtotal + charge, not parts + subtotal + charge (T007)", () => {
    const out = appendComponentTotal(
      "Dental checkup Rs 500 aur X-ray Rs 300 = Rs 800 total hua (Rs 1000 se kam hone par extra charge Rs 99 lagega, total Rs 897).",
      "sirf papa aur mera rakho, naya total?",
    );
    expect(out).toContain("Sahi total: Rs 800 + Rs 99 = Rs 899");
  });
  it("leaves correct subtotal + charge total untouched", () => {
    const ok = "Haircut Rs 299 aur beard Rs 149 = Rs 448, extra charge Rs 99, total Rs 547 hoga.";
    expect(appendComponentTotal(ok, "total kitna hoga?")).toBe(ok);
  });
});
