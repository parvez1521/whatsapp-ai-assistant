import { describe, expect, it } from "vitest";
import {
  appendAdvanceAmount,
  verifyAdvanceBase,
} from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 13 (PC merge day): live playground retest found two
// advance shapes the round-7 guards missed, plus the payment-rescue /
// round-9 guard interaction is covered on PC by response-safety-100fix.
const ask = "Advance aadha abhi du to kitna dena hoga, baaki kab?";

describe("advance base: delivery-included total (T012 live retest)", () => {
  it("corrects advance on items+delivery total to items total", () => {
    const out = verifyAdvanceBase(
      "Advance total ka 50 percent yaani Rs 539.50 abhi dena hoga, aur baaki kaam ke baad.",
      ask,
      [{ role: "assistant", content: "Items total Rs 980 hai, delivery Rs 99, total Rs 1079. 10% discount ke baad Rs 971.10, team confirm karegi." }],
    );
    expect(out).toContain("advance items total Rs 980 ka 50% = Rs 490 dena hoga");
  });
});

describe("advance amount: no amount stated, discount in history (T036 live retest)", () => {
  it("appends advance on pre-discount items total", () => {
    const out = appendAdvanceAmount(
      "Advance total ka 50 percent lagta hai, aur baaki kaam ke baad dena hota hai.",
      ask,
      [{ role: "assistant", content: "Pichle items total Rs 5500 par 10% discount ke baad Rs 4955 hota hai. Team is discount ko check karke confirm karegi." }],
    );
    expect(out).toContain("Advance items total Rs 5500 ka 50% = Rs 2750 dena hoga");
  });

  it("still bails when history has discount but no items total", () => {
    const reply = "Advance total ka 50 percent lagta hai, baaki kaam ke baad.";
    const out = appendAdvanceAmount(reply, ask, [
      { role: "assistant", content: "10% discount ke baad Rs 4955 hota hai, team confirm karegi." },
    ]);
    expect(out).toBe(reply);
  });
});
