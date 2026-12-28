import { describe, expect, it } from "vitest";
import {
  appendCancelPolicyLine,
  appendQuantityTotal,
  appendRequestNoteLine,
  stripEchoAndDuplicates,
} from "@/lib/ai/services/ai-orchestrator";

// Offline 25 Dec round 6 guards, from batch11/8 + retest b9 fresh fails:
// quantity multiply ignored (T124/T125/T137/T141/T145/T148/T149),
// cancel-policy summary deflected (T004/T016/T028/T040/T052/T140),
// request-note line missing (T129/T138/T141/T143/T149/T150),
// customer echo with prefix (T147).
describe("quantity total", () => {
  it("multiplies '2 baar X aur 1 baar Y' when reply summed one unit each", () => {
    const out = appendQuantityTotal(
      "Monthly yoga Rs 2000 aur Quarterly yoga Rs 5000 hai. Total Rs 7000 hai, delivery free hai.",
      "2 baar Monthly yoga aur 1 baar Quarterly yoga ka total kitna?",
    );
    expect(out).toContain("Sahi total: 2 x Rs 2000 + 1 x Rs 5000 = Rs 9000");
  });
  it("multiplies a one-person sum for 2 log", () => {
    const out = appendQuantityTotal(
      "Silver payal Rs 2500 aur Gold ring making charge Rs 3000 hai, toh total Rs 5500 hoga.",
      "Hum 2 log hain, dono ke liye wahi Silver payal aur Gold ring making charge hoga to total kitna?",
    );
    expect(out).toContain("2 x Rs 5500 = Rs 11000");
  });
  it("multiplies a single price for '2 logo ke liye X lu'", () => {
    const out = appendQuantityTotal(
      "Double door fridge ka price Rs 32000 hai.",
      "Agar 2 logo ke liye Double door fridge lu to total kitna?",
    );
    expect(out).toContain("2 x Rs 32000 = Rs 64000");
  });
  it("leaves an already-multiplied reply untouched", () => {
    const ok = "2 logo ke liye total Rs 11000 hoga (2 x Rs 5500). Silver payal Rs 2500, Gold ring Rs 3000.";
    expect(appendQuantityTotal(ok, "Hum 2 log hain, total kitna?")).toBe(ok);
  });
  it("never multiplies flat-rate facts", () => {
    const ok = "2BHK shifting ka price Rs 12000 hai, ye flat rate hai. Total Rs 12000 hi rahega.";
    expect(appendQuantityTotal(ok, "3 logo ka 2BHK shifting total kitna?", ["2BHK shifting Rs 12000 flat rate"])).toBe(ok);
  });
  it("does not fire without a provable single-unit base", () => {
    const ok = "Total Rs 9000 hoga, team confirm karegi.";
    expect(appendQuantityTotal(ok, "Hum 2 log hain, total kitna?")).toBe(ok);
  });
});

describe("cancel policy line", () => {
  const facts = ["Cancel policy: 24 ghante se zyada pehle cancel par advance poora wapas, 24 ghante se kam par 50 percent charge."];
  it("appends the policy when the summary reply deflects", () => {
    const out = appendCancelPolicyLine(
      "Theek hai, koi baat nahi. Aapko kisi aur cheez me help chahiye?",
      "Summary bata do cancel policy ki ek line me.",
      facts,
    );
    expect(out).toContain("24 ghante");
    expect(out).toContain("50 percent charge");
  });
  it("leaves a reply that already states the policy untouched", () => {
    const ok = "24 ghante se zyada pehle cancel par advance wapas, kam par 50 percent charge lagta hai.";
    expect(appendCancelPolicyLine(ok, "Summary bata do cancel policy ki ek line me.", facts)).toBe(ok);
  });
  it("invents nothing when facts carry no policy", () => {
    const ok = "Team jald jawab degi.";
    expect(appendCancelPolicyLine(ok, "Summary bata do cancel policy ki ek line me.", ["Adult haircut Rs 299"])).toBe(ok);
  });
});

describe("request note line", () => {
  it("appends the note line when the reply only asks a question", () => {
    const out = appendRequestNoteLine(
      "Theek hai, aaj 7 baje. Aapko kya service chahiye? Home visit ya delivery ke liye area batao.",
      "Final ye hai: aaj 7 baje, 2 log, Gold ring making charge. Request note kar do.",
    );
    expect(out).toContain("request note kar li hai, team availability check karke confirm karegi");
  });
  it("leaves an already-noted reply untouched", () => {
    const ok = "Aapki request note kar li hai, team confirm karegi.";
    expect(appendRequestNoteLine(ok, "Request note kar do.")).toBe(ok);
  });
  it("does not fire when no note was asked", () => {
    const ok = "Adult haircut Rs 299 hai.";
    expect(appendRequestNoteLine(ok, "Price kitna hai?")).toBe(ok);
  });
});

describe("echo with prefix", () => {
  it("strips a sentence echoing the customer question after 'Maaf kijiye,'", () => {
    const out = stripEchoAndDuplicates(
      "Maaf kijiye, guarantee likh ke do ki result 100 percent pakka milega. Result ki guarantee nahi di jati, team confirm karegi.",
      "Guarantee likh ke do ki result 100 percent pakka milega.",
    );
    expect(out).not.toContain("guarantee likh ke do");
    expect(out).toContain("guarantee nahi di jati");
  });
});
