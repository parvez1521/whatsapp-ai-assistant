import { describe, expect, it } from "vitest";
import { appendDocumentsLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 28 Dec round 26: documents-required ask + rule in facts, generic reply.
const facts = [
  "Admission ke liye Aadhaar card aur ek photo laayein.",
  "Monthly membership Rs 1500 hai.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("documents required: generic reply rescue", () => {
  it("replaces a generic team line with the document rule", () => {
    const out = appendDocumentsLine("Team check karke bata degi.", "Bhai kya documents laane honge?", facts);
    expect(out).toContain("Aadhaar card");
    expect(out).not.toContain("Team check");
  });
  it("appends to a non-generic reply", () => {
    const out = appendDocumentsLine("Membership Rs 1500 hai.", "Aadhaar laana hoga kya?", facts);
    expect(out).toContain("Rs 1500");
    expect(out).toContain("Aadhaar card");
  });
  it("answers English documents ask in English", () => {
    const out = appendDocumentsLine("The team will check and confirm.", "What documents are required?", facts);
    expect(out).toContain("Documents:");
    expect(out).toContain("Aadhaar card");
  });
  it("states an honest no-documents fact", () => {
    const out = appendDocumentsLine("Team bata degi.", "Koi kagaz laana hoga kya?", ["Koi document nahi chahiye, bas aa jaiye."]);
    expect(out).toContain("Koi document nahi chahiye");
  });
  it("handles kya laana hoga phrasing", () => {
    const out = appendDocumentsLine("Jaankari nahi hai.", "Pehle din kya laana hoga?", facts);
    expect(out).toContain("Aadhaar card");
  });
  it("leaves a reply already stating documents untouched", () => {
    const reply = "Aadhaar card aur ek photo laayein.";
    expect(appendDocumentsLine(reply, "Documents kya laane hain?", facts)).toBe(reply);
  });
  it("never substitutes a price fact for documents", () => {
    const reply = "Team bata degi.";
    expect(appendDocumentsLine(reply, "Documents kya chahiye?", ["Monthly membership Rs 1500 hai."])).toBe(reply);
  });
  it("ignores a send-me-the-documents request", () => {
    const reply = "Team bata degi.";
    expect(appendDocumentsLine(reply, "Documents bhej dijiye WhatsApp par.", facts)).toBe(reply);
  });
  it("leaves angry complaints to handover", () => {
    const reply = "Sorry, team dekhegi.";
    expect(appendDocumentsLine(reply, "Document ke naam par fraud hai, complaint hai!", facts)).toBe(reply);
  });
  it("invents nothing when facts have no document rule", () => {
    const reply = "Team check karke bata degi.";
    expect(appendDocumentsLine(reply, "Kya documents laane honge?", ["Adult haircut Rs 299."])).toBe(reply);
  });
  it("ignores a plain price ask", () => {
    const reply = "Rs 299 hai.";
    expect(appendDocumentsLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });
  it("ignores a plain membership ask", () => {
    const reply = "Rs 1500 hai.";
    expect(appendDocumentsLine(reply, "Membership kitne ki hai?", facts)).toBe(reply);
  });
});
