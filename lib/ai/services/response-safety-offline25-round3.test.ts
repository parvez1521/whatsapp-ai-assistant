import { describe, expect, it } from "vitest";
import { appendAdvanceAmount, appendComponentTotal, correctPercentMath, truncateReply } from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec round 3 guards: transcript patterns T012/T057 + threshold totals.
describe("cross-sentence percent math", () => {
  it("corrects discount payable when base is in the previous sentence", () => {
    const out = correctPercentMath("Total Rs 2000 hai. 10% discount ke baad Rs 1700 padega.");
    expect(out).toContain("Rs 1800");
    expect(out).not.toContain("Rs 1700");
  });
  it("corrects advance when base is in the previous sentence", () => {
    expect(correctPercentMath("Final total Rs 1500 hai. 50 percent advance Rs 600 dena hoga.")).toContain("Rs 750");
  });
  it("leaves correct cross-sentence math untouched", () => {
    const ok = "Total Rs 2000 hai. 10% discount ke baad Rs 1800 padega.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
  it("leaves discount-value wording untouched cross-sentence", () => {
    const ok = "Total Rs 2000 hai. 10% discount me Rs 200 ki bachat hogi.";
    expect(correctPercentMath(ok)).toBe(ok);
  });
});

describe("fact-dump total guard", () => {
  it("does not sum the whole catalogue from a rules fact dump (T057)", () => {
    const dump = "TripWala Travels, Andheri. Hours: Roz subah 10 se raat 8. Prices: Goa package Rs 15000, Manali package Rs 12000, Jaipur package Rs 8000. Policy: cancel 24 ghante pehle advance wapas milta hai.";
    expect(appendComponentTotal(dump, "Can you give me a 30 percent discount on that total?")).toBe(dump);
  });
  it("still appends a total for two listed selected items", () => {
    const out = appendComponentTotal("Haircut Rs 299 hai aur beard trim Rs 149 hai.", "dono ka total kitna hoga?");
    expect(out).toContain("Rs 299 + Rs 149 = Rs 448");
  });
  it("excludes threshold amount from appended components, keeps the charge", () => {
    const out = appendComponentTotal(
      "Haircut Rs 299 aur beard Rs 149 hai. Rs 1000 se kam total par extra charge Rs 99 lagega.",
      "total kitna hoga?",
    );
    expect(out).toContain("Rs 299 + Rs 149 + Rs 99 = Rs 547");
    expect(out).not.toContain("Rs 1547");
  });
});

describe("truncateReply", () => {
  it("keeps whole sentences inside the cap", () => {
    const text = "Pehli baat ye hai ki price fix hai. Dusri baat ye hai ki team confirm karegi aur phir aapko call bhi karegi kal subah.";
    const out = truncateReply(text, 60);
    expect(out).toBe("Pehli baat ye hai ki price fix hai.");
  });
  it("never cuts mid-word", () => {
    const text = "Advance booking ke liye total ka 50 percent advance lagta hai aur baaki kaam ke baad dena hota hai hamesha.";
    const out = truncateReply(text, 55);
    expect(out.endsWith(".")).toBe(true);
    expect(text.startsWith(out.slice(0, -1))).toBe(true);
    expect(out).not.toContain("lag.");
  });
  it("leaves short replies untouched", () => {
    expect(truncateReply("Theek hai.", 400)).toBe("Theek hai.");
  });
});

describe("appendAdvanceAmount", () => {
  const history = [
    { role: "customer" as const, content: "2 biryani aur 1 paneer ka total kitna?" },
    { role: "assistant" as const, content: "Items total Rs 980 hai, delivery ke saath final total Rs 1079 hoga." },
  ];
  it("does not guess when history has two different totals", () => {
    const reply = "Advance booking ke liye total ka 50 percent advance lagta hai, baaki kaam ke baad.";
    expect(appendAdvanceAmount(reply, "Advance aadha abhi du to kitna dena hoga?", history)).toBe(reply);
  });
  it("appends computed advance from a single unambiguous total", () => {
    const single = [{ role: "assistant" as const, content: "Aapka final total Rs 2000 hoga." }];
    const out = appendAdvanceAmount(
      "Advance booking ke liye total ka 50 percent advance lagta hai, baaki kaam ke baad dena hota hai.",
      "Advance aadha abhi du to kitna dena hoga?",
      single,
    );
    expect(out).toContain("Advance (50% of Rs 2000) = Rs 1000");
  });
  it("does not append when discount makes the base ambiguous", () => {
    const discounted = [{ role: "assistant" as const, content: "Discount ke baad final total Rs 1800 hoga." }];
    const reply = "Total ka 50 percent advance lagta hai.";
    expect(appendAdvanceAmount(reply, "advance kitna dena hoga?", discounted)).toBe(reply);
  });
  it("does not append when reply already states an advance amount", () => {
    const single = [{ role: "assistant" as const, content: "Aapka final total Rs 2000 hoga." }];
    const reply = "50 percent advance Rs 1000 dena hoga.";
    expect(appendAdvanceAmount(reply, "advance kitna dena hoga?", single)).toBe(reply);
  });
});
