import { describe, expect, it } from "vitest";
import { appendComponentTotal, correctPercentMath } from "@/lib/ai/services/ai-orchestrator";

// Offline 24 Dec guards: batch6/10 patterns (Ollama percent/total slips).
describe("percent math guard", () => {
  it("corrects a wrong discount payable", () => {
    expect(correctPercentMath("Rs 1000 par 10% discount ke baad Rs 850 padega.")).toContain("Rs 900");
  });
  it("corrects a wrong advance amount", () => {
    expect(correctPercentMath("Rs 2000 ka 50% advance Rs 800 dena hoga.")).toContain("Rs 1000");
  });
  it("leaves correct discount math untouched", () => {
    const ok = "Rs 1000 par 10% discount ke baad Rs 900 padega.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
  it("leaves discount-value wording untouched", () => {
    const ok = "Rs 1000 par 10% discount matlab Rs 100 ki bachat.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
  it("ignores percent sentences without discount/advance cue", () => {
    const ok = "Rs 1000 ki cheez par tax 18% hai, bill Rs 1180 aayega.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
});

describe("stated total verification", () => {
  it("appends corrected total on extra-zero slip", () => {
    const out = appendComponentTotal("Room Rs 4500 aur khana Rs 5400, total Rs 990000 hoga.", "total kitna hoga?");
    expect(out).toContain("Rs 9900");
    expect(out).toContain("Sahi total");
  });
  it("leaves a correct stated total untouched", () => {
    const ok = "Room Rs 4500 aur khana Rs 5400, total Rs 9900 hoga.";
    expect(appendComponentTotal(ok, "total kitna hoga?")).toBe(ok);
  });
  it("does not second-guess a discount total", () => {
    const ok = "Room Rs 4500 aur khana Rs 5400, 10% discount ke baad total Rs 8910 hoga.";
    expect(appendComponentTotal(ok, "total kitna hoga?")).toBe(ok);
  });
});
