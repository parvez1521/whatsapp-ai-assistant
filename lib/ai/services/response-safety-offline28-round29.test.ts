import { describe, expect, it } from "vitest";
import { appendGstInvoiceLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 29: GST invoice / pakka-bill ask + billing rule in facts, generic reply.
const facts = [
  "GST invoice milta hai, price me GST included hai.",
  "Monthly membership Rs 1500 hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("gst invoice: generic reply rescue", () => {
  it("replaces a generic team line with the GST rule", () => {
    const out = appendGstInvoiceLine("Team check karke bata degi.", "GST bill milega kya?", facts);
    expect(out).toContain("GST invoice milta hai");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply for a pakka-bill ask", () => {
    const out = appendGstInvoiceLine("Membership Rs 1500 hai.", "Pakka bill dete ho aap?", facts);
    expect(out).toContain("Rs 1500");
    expect(out).toContain("GST invoice milta hai");
  });
  it("answers an English invoice ask in English", () => {
    const out = appendGstInvoiceLine("The team will check and confirm.", "Do you provide a GST invoice?", facts);
    expect(out).toContain("GST invoice:");
    expect(out).toContain("GST invoice milta hai");
  });
  it("answers a GST-included-or-extra ask", () => {
    const out = appendGstInvoiceLine("Jaankari nahi hai.", "Price me GST included hai ya alag se lagega?", facts);
    expect(out).toContain("GST included hai");
  });
  it("uses an honest no-GST fact", () => {
    const out = appendGstInvoiceLine("Team bata degi.", "GST invoice milega?", ["GST invoice nahi milta, sirf receipt milti hai."]);
    expect(out).toContain("GST invoice nahi milta");
  });
  it("leaves a reply already stating the billing rule untouched", () => {
    const reply = "Haan, GST invoice milta hai.";
    expect(appendGstInvoiceLine(reply, "GST bill milega kya?", facts)).toBe(reply);
  });
  it("never substitutes a total-bill price fact for a billing rule", () => {
    const reply = "Team bata degi.";
    expect(appendGstInvoiceLine(reply, "GST bill milega kya?", ["Total bill Rs 500 hua."])).toBe(reply);
  });
  it("ignores a bill-amount ask (price territory)", () => {
    const reply = "Rs 500 hua hai.";
    expect(appendGstInvoiceLine(reply, "Mera bill kitna hua?", facts)).toBe(reply);
  });
  it("ignores an electricity-bill ask", () => {
    const reply = "Team bata degi.";
    expect(appendGstInvoiceLine(reply, "Bijli ka bill milega kya?", facts)).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendGstInvoiceLine(reply, "GST bill nahi diya, ye fraud hai, complaint karunga!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no billing rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendGstInvoiceLine(reply, "GST invoice milega kya?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores a plain membership price ask", () => {
    const reply = "Rs 1500 hai.";
    expect(appendGstInvoiceLine(reply, "Membership kitna hai?", facts)).toBe(reply);
  });
  it("handles a receipt ask with a receipt fact", () => {
    const out = appendGstInvoiceLine("Team confirm karke bata degi.", "Receipt milegi kya payment ke baad?", ["Payment ke baad receipt milti hai."]);
    expect(out).toContain("Bill ki jaankari:");
    expect(out).toContain("receipt milti hai");
  });
  it("strips a GST: prefix from the fact", () => {
    const out = appendGstInvoiceLine("Team bata degi.", "GST bill milega?", ["GST: invoice alag se charge hota hai."]);
    expect(out).toContain("invoice alag se charge hota hai");
    expect(out).not.toContain("jaankari: GST:");
  });
});
