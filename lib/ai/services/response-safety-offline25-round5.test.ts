import { describe, expect, it } from "vitest";
import {
  appendCancelChargeAmount,
  appendComponentTotal,
  normalizeDeliveryWording,
} from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec round 5 guards: parenthetical total mismatch (T107),
// backwards delivery-free reasoning (T097/T112/T119), cancel-charge amount
// rescue (T104/T116).
describe("parenthetical component total", () => {
  it("corrects a stated total that disagrees with its breakdown, even with 'koi discount nahi'", () => {
    const out = appendComponentTotal(
      "Family ke liye total Rs 400 hoga (BP check Rs 100 + Sugar test Rs 150 + Home delivery Rs 50). Koi discount nahi hai, team confirm karegi.",
      "Teeno ka total kitna?",
    );
    expect(out).toContain("Sahi total: Rs 100 + Rs 150 + Rs 50 = Rs 300");
  });
  it("leaves a correct parenthetical breakdown untouched", () => {
    const ok = "Total Rs 1500 hoga (Rs 300 + Rs 1200). Delivery free hai.";
    expect(appendComponentTotal(ok, "Dono ka total kitna?")).toBe(ok);
  });
  it("still does not verify across a real discount", () => {
    const ok = "Total Rs 270 hoga (Rs 100 + Rs 150 + Rs 50), 10% discount ke baad.";
    expect(appendComponentTotal(ok, "Teeno ka total kitna?")).toBe(ok);
  });
});

describe("delivery wording", () => {
  it("rewrites 'charge Rs 0 lagta hai' to nahi lagega", () => {
    const out = normalizeDeliveryWording(
      "Aapka total Rs 9900 hai, jo ki Rs 1000 se zyada hai. To extra ya delivery charge Rs 0 lagta hai.",
    );
    expect(out).toContain("delivery charge nahi lagega (Rs 0)");
  });
  it("fixes backwards free-delivery reasoning above the limit", () => {
    const out = normalizeDeliveryWording(
      "Total Rs 6000 hoga. Delivery free hai kyunki total Rs 6000 se bhi zyada nahi hai.",
    );
    expect(out).toContain("total Rs 6000 free-delivery limit se upar hai");
    expect(out).not.toContain("zyada nahi");
  });
  it("never declares free delivery below the limit", () => {
    const below = "Total Rs 800 hoga. Delivery free hai kyunki total limit se kam hai.";
    expect(normalizeDeliveryWording(below)).toBe(below);
  });
  it("leaves correct delivery wording untouched", () => {
    const ok = "Total Rs 1500 hoga. Delivery charge nahi lagega, total free-delivery limit se upar hai.";
    expect(normalizeDeliveryWording(ok)).toBe(ok);
  });
});

describe("cancel charge amount", () => {
  const facts = ["Policy: 24 ghante se kam time par cancel karne par 50 percent charge lagta hai."];
  it("appends charge/refund from the policy percent and stated price", () => {
    const out = appendCancelChargeAmount(
      "5 ghante pehle cancel par 50% charge lagta hai, baaki wapas milega.",
      "Wash and fold per kg ka price Rs 80 hai, 5 ghante pehle cancel par kitna katega aur kitna wapas milega?",
      facts,
    );
    expect(out).toContain("Rs 80 ka 50% = Rs 40 katega");
    expect(out).toContain("Rs 40 wapas milega");
  });
  it("uses the facts percent when the reply only defers to the team", () => {
    const out = appendCancelChargeAmount(
      "Team confirm karke bata degi ki kitna charge lagta hai aur kitna wapas milega.",
      "Car driving course ka price Rs 6000 hai, 5 ghante pehle cancel par kitna katega aur kitna wapas milega?",
      facts,
    );
    expect(out).toContain("Rs 3000 katega");
    expect(out).toContain("Rs 3000 wapas milega");
  });
  it("does not guess without a percent source", () => {
    const reply = "Team confirm karke bata degi.";
    expect(appendCancelChargeAmount(reply, "Price Rs 6000 hai, cancel par kitna katega?", [])).toBe(reply);
  });
  it("leaves already-stated charge/refund untouched", () => {
    const ok = "50% charge lagega. Matlab Rs 40 katega aur Rs 40 wapas milega.";
    expect(
      appendCancelChargeAmount(ok, "Price Rs 80 hai, cancel par kitna katega aur kitna wapas milega?", facts),
    ).toBe(ok);
  });
  it("ignores non-cancel questions", () => {
    const ok = "Price Rs 80 hai.";
    expect(appendCancelChargeAmount(ok, "Price Rs 80 hai kya?", facts)).toBe(ok);
  });
});
