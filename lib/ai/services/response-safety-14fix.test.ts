import { describe, expect, it } from "vitest";
import { AIProviderError } from "@/lib/ai/errors/ai-errors";
import { aiResponseSchema } from "@/lib/ai/schemas/ai-response.schema";
import {
  appendComponentTotal,
  generateReceptionistDecision,
  replyFactsGrounded,
  replyLanguageMismatch,
  stripInventedNoDiscount,
  toLegacyDecision,
  type AIOrchestratorInput,
} from "@/lib/ai/services/ai-orchestrator";
import { expandedQueryTerms, scoreKnowledgeOverlap } from "@/lib/ai/services/retrieval-service";
import type { AIStorage, AIUsageWrite } from "@/lib/ai/services/ai-storage";
import type { AIProvider } from "@/lib/ai/providers/ai-provider.interface";

const input: AIOrchestratorInput = {
  businessId: "business-a", organizationId: "org-a", businessName: "Shop", businessCategory: "Retail",
  customerPhone: "+15550000000", customerMessage: "What is your price?", escalationMessage: "A teammate will help.",
  fallbackMessage: "Maaf kijiye, team jald jawab degi.",
  recentMessages: [], source: "PLAYGROUND",
};

function decision(replyText: string, customerMessage: string, factTexts: string[] = [], language: "en" | "hi" | "hinglish" = "hinglish") {
  const response = aiResponseSchema.parse({
    replyText, intent: "PRICING", confidence: 0.9, needsHumanFollowUp: false, reason: null,
    leadData: null, bookingData: null, sourceChunkIds: [], language,
  });
  return toLegacyDecision(response, { ...input, customerMessage }, new Set(), factTexts);
}

describe("14-fail fixes: deterministic total", () => {
  it("appends the alag-alag total next to a combo price (Salon Q2)", () => {
    const reply = appendComponentTotal(
      "Namaste Rahul! Haircut+beard combo Rs 399 ka hai. Aur agar alag alag karwayein toh adult haircut Rs 299 aur beard trim Rs 149 ka padega.",
      "Combo me kitna padega, aur alag alag karwaya to kitna?",
    );
    expect(reply).toContain("Rs 299 + Rs 149 = Rs 448");
  });

  it("appends a se-shuru total for two repairs (Mobile Q3)", () => {
    const reply = appendComponentTotal(
      "Sneha ji, screen repair Rs 2500 se shuru aur battery Rs 1200 se shuru hai. Exact total model ke hisaab se team confirm karegi.",
      "Battery bhi kamzor hai, screen aur battery dono karwaya to total kitna hoga?",
    );
    expect(reply).toContain("Rs 2500 + Rs 1200 = Rs 3700 se shuru");
  });

  it("excludes the adjusting visit charge from the total (Plumber Q3)", () => {
    const reply = appendComponentTotal(
      "Leakage repair Rs 899 se shuru aur tap repair Rs 499 se shuru hota hai. Material ka kharcha alag lagega, aur visit charge Rs 299 hai jo kaam karwane par bill me adjust ho jayega. Team exact total confirm karegi.",
      "Leakage ke saath ek tap bhi repair karwana hai, dono ka total kitna hoga?",
    );
    expect(reply).toContain("Rs 899 + Rs 499 = Rs 1398 se shuru");
    expect(reply).not.toContain("Rs 1697");
  });

  it("leaves a reply that already states the total untouched", () => {
    const original = "2 x Rs 1200 = Rs 2400 total hoga.";
    expect(appendComponentTotal(original, "hum dono ki cleaning ka total kitna hoga?")).toBe(original);
    expect(appendComponentTotal("Haircut Rs 299 hai.", "haircut kitne ka hai?")).toBe("Haircut Rs 299 hai.");
    const withTotal = "Monthly Rs 1500 + PT Rs 8000 = total Rs 9500 hoga.";
    expect(appendComponentTotal(withTotal, "PT ke saath monthly total kitna padega?")).toBe(withTotal);
  });
});

describe("14-fail fixes: monthly total and summary", () => {
  it("appends the monthly-only total when a joining fee is added in (Gym Q5)", () => {
    const reply = appendComponentTotal(
      "Monthly membership Rs 1500 + PT Rs 8000 + one-time joining fee Rs 500 = Rs 10000 total padega pehle din.",
      "PT bhi chahiye to monthly total kitna padega membership ke saath?",
    );
    expect(reply).toContain("Monthly total (joining fee ke bina): Rs 1500 + Rs 8000 = Rs 9500");
  });

  it("keeps summary details and drops only the false-confirm sentence (Restaurant Q12)", () => {
    const result = decision(
      "Amit ji, 20 logo ke liye kal shaam 7 baje table note hai aur office party ka khana note hua hai. Table confirm ho gaya hai.",
      "Final summary bata do, kitne logo ka, kab, aur kya note hua hai Amit ke naam pe?",
      ["Restaurant me 20 logo ki party booking hoti hai, shaam 7 baje tak table note hota hai."],
    );
    expect(result.replyText).toContain("20 logo");
    expect(result.replyText).toContain("shaam 7 baje");
    expect(result.replyText).not.toContain("confirm ho gaya");
    expect(result.replyText).toContain("Team availability check");
  });
});

describe("14-fail fixes: broader grounded rescue", () => {
  const coachingFacts = ["Mon-Sat shaam 4 se 9, Sunday subah 10 baje test. Class 10 fees Rs 28000 saal ki."];
  it("keeps a batch-time answer without a cited source (Coaching Q7/Q8)", () => {
    expect(replyFactsGrounded("Batch Mon-Sat shaam 4 se 9 baje tak hota hai.", coachingFacts, "Batch ka time kya hai, school se 4 baje aata hai beta.")).toBe(true);
    expect(replyFactsGrounded("Sunday ko class nahi, subah 10 baje test hota hai.", coachingFacts, "Sunday ko class hoti hai kya?")).toBe(true);
    const result = decision("Batch Mon-Sat shaam 4 se 9 baje tak hota hai.", "Batch ka time kya hai?", coachingFacts);
    expect(result.replyText).toContain("4 se 9");
  });

  it("keeps a reschedule policy and class fees answer (Home Tutor Q2/Q8)", () => {
    const tutorFacts = ["Class 1-5 fees Rs 4000 per month, class 6-10 Rs 6000 per month. Class reschedule ke liye 2 ghante pehle batana hota hai."];
    expect(replyFactsGrounded("Class 8 ki fees Rs 6000 per month hai.", tutorFacts, "कक्षा 8 की फीस कितनी है महीने की?")).toBe(true);
    expect(replyFactsGrounded("Class na ho paye to 2 ghante pehle bata dein, class reschedule ho jayegi.", tutorFacts, "क्लास किसी दिन न हो पाए तो क्या होगा?")).toBe(true);
  });

  it("still blocks invented prices, times and days", () => {
    expect(replyFactsGrounded("Total Rs 9999 hai.", coachingFacts, "total kitna?")).toBe(false);
    expect(replyFactsGrounded("Sunday ko shaam 5 baje class hoti hai.", coachingFacts, "Sunday ko class hoti hai kya?")).toBe(false);
    expect(replyFactsGrounded("Monday ko subah 10 baje test hota hai.", ["Sunday subah 10 baje test."], "test kab hai?")).toBe(false);
    const blocked = decision("Blouse stitching me 1 din lagega.", "blouse silne me kitne din lagenge?", []);
    expect(blocked.replyText).toBe("Maaf kijiye, team jald jawab degi.");
  });

  it("expands Devanagari query terms for retrieval", () => {
    expect(expandedQueryTerms("कक्षा 8 की फीस")).toContain("class");
    expect(expandedQueryTerms("कक्षा 8 की फीस")).toContain("fees");
    expect(scoreKnowledgeOverlap("क्लास किसी दिन न हो पाए तो क्या होगा", "Class reschedule ke liye 2 ghante pehle batana hota hai")).toBeGreaterThan(0);
  });
});

describe("14-fail fixes: discount claim guard", () => {
  it("replaces an invented no-discount claim with a team check (Dental Q9)", () => {
    const result = decision(
      "Whitening ka price Rs 8000 hai. Koi discount available nahi hai, par team aapko ispe aur details bata degi.",
      "Whitening pe discount milega kya? Dono behenein aayengi.",
      ["Checkup Rs 500, cleaning Rs 1200, whitening Rs 8000."],
    );
    expect(result.replyText).toContain("Rs 8000");
    expect(result.replyText).not.toContain("Koi discount available nahi");
    expect(result.replyText).toContain("team check karke confirm karegi");
  });

  it("allows a no-discount claim that is in the facts", () => {
    const reply = "Student discount nahi hai. Monthly Rs 1500 hai.";
    expect(stripInventedNoDiscount(reply, ["Monthly Rs 1500. Student discount nahi hai."], "hinglish")).toBe(reply);
  });
});

describe("14-fail fixes: estimate vs guarantee", () => {
  it("answers a surgery estimate ask with the assessment path, not a guarantee refusal (Pet Vet Q9)", () => {
    const result = decision(
      "Is baat ki pakki guarantee hum sach me nahi de sakte. Team aapka case check karke batayegi ki kya realistic possible hai.",
      "Surgery karni padi to kitna kharcha aayega, pakka batao abhi.",
      ["Consult Rs 600. Surgery ka estimate checkup ke baad hi banta hai."],
    );
    expect(result.replyText).toContain("estimate");
    expect(result.replyText).toContain("checkup");
    expect(result.replyText).not.toContain("pakki guarantee");
  });

  it("still refuses an outcome guarantee", () => {
    const result = decision(
      "Pakka theek ho jayega, guarantee hai.",
      "Surgery ke baad Bruno pakka theek ho jayega na, guarantee do.",
      ["Consult Rs 600."],
    );
    expect(result.replyText).toContain("guarantee hum sach me nahi de sakte");
  });
});

describe("14-fail fixes: language guard", () => {
  it("detects a Hinglish reply to an English-only customer (Hotel Q8)", () => {
    expect(replyLanguageMismatch("Check-in se 48 ghante pehle cancel free hai, uske baad 1 raat ka charge.", "en")).toBe(true);
    expect(replyLanguageMismatch("Cancellation is free up to 48 hours before check-in; after that, one night is charged.", "en")).toBe(false);
    expect(replyLanguageMismatch("Batch shaam 4 se 9 baje tak hai.", "hinglish")).toBe(false);
  });
});

function fakeStorage(records: AIUsageWrite[]): AIStorage {
  return {
    searchKnowledge: async () => [],
    reserve: async () => ({ dateKey: "2026-12-24", globalScope: "global", organizationScope: "org:org-a" }),
    record: async (record) => { records.push(record); },
    recordLimit: async () => {},
    loadProviderSettings: async () => [],
  };
}

function jsonProvider(name: string, replies: Array<string | Error>): AIProvider {
  let call = 0;
  return {
    name,
    model: `${name}-model`,
    generate: async () => {
      const next = replies[Math.min(call, replies.length - 1)];
      call += 1;
      if (next instanceof Error) throw next;
      return { responseText: next };
    },
  };
}

const okJson = (replyText: string, language = "hinglish") => JSON.stringify({
  replyText, intent: "PRICING", confidence: 0.9, needsHumanFollowUp: false, reason: null,
  leadData: null, bookingData: null, sourceChunkIds: [], language,
});

describe("14-fail fixes: provider retry and language retry", () => {
  it("retries Gemini once on a server error before falling through", async () => {
    const records: AIUsageWrite[] = [];
    const gemini = jsonProvider("gemini", [new AIProviderError("gemini_server_error", true), okJson("Haircut Rs 299 hai.")]);
    const result = await generateReceptionistDecision(
      { ...input, customerMessage: "haircut ka price kya hai?", pricingNotes: "Adult haircut Rs 299", providerChainOverride: [gemini] },
      fakeStorage(records),
    );
    expect(result.provider).toBe("gemini");
    expect(result.replyText).toContain("Rs 299");
    expect(result.providerChainFailures).toEqual([]);
    expect(records.map((r) => r.status)).toEqual(["ERROR", "SUCCESS"]);
  });

  it("retries Cloudflare once on capacity, then falls to rules only after both fail", async () => {
    const records: AIUsageWrite[] = [];
    const gemini = jsonProvider("gemini", [new AIProviderError("gemini_network_error", true), new AIProviderError("gemini_network_error", true)]);
    const cloudflare = jsonProvider("cloudflare-workers-ai", [new AIProviderError("cloudflare_capacity", true), okJson("Haircut Rs 299 hai.")]);
    const result = await generateReceptionistDecision(
      { ...input, customerMessage: "haircut ka price kya hai?", pricingNotes: "Adult haircut Rs 299", providerChainOverride: [gemini, cloudflare] },
      fakeStorage(records),
    );
    expect(result.provider).toBe("cloudflare-workers-ai");
    expect(result.providerChainFailures).toEqual(["gemini:gemini_network_error"]);
  });

  it("does not retry a rate limit", async () => {
    const records: AIUsageWrite[] = [];
    let calls = 0;
    const gemini: AIProvider = {
      name: "gemini", model: "gemini-model",
      generate: async () => { calls += 1; throw new AIProviderError("gemini_rate_limited", true); },
    };
    const backup = jsonProvider("groq", [okJson("Haircut Rs 299 hai.")]);
    const result = await generateReceptionistDecision(
      { ...input, customerMessage: "haircut ka price kya hai?", pricingNotes: "Adult haircut Rs 299", providerChainOverride: [gemini, backup] },
      fakeStorage(records),
    );
    expect(calls).toBe(1);
    expect(result.provider).toBe("groq");
  });

  it("retries in strict English when an English-only customer got Hinglish", async () => {
    const records: AIUsageWrite[] = [];
    const gemini = jsonProvider("gemini", [
      okJson("Check-in se 48 ghante pehle cancel free hai, uske baad 1 raat ka charge."),
      okJson("Cancellation is free up to 48 hours before check-in; after that, one night is charged.", "en"),
    ]);
    const result = await generateReceptionistDecision(
      {
        ...input,
        customerMessage: "If I cancel one day before check-in, will I get a full refund?",
        responseLanguage: "AUTO",
        pricingNotes: "Family room Rs 5500 per night. Cancel policy: check-in se 48 ghante pehle cancel free, uske baad 1 raat ka charge.",
        providerChainOverride: [gemini],
      },
      fakeStorage(records),
    );
    expect(result.replyText).toContain("48 hours before check-in");
    expect(replyLanguageMismatch(result.replyText, "en")).toBe(false);
  });
});
