import { describe, expect, it } from "vitest";
import { appendAddressLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 16: address ask + address in facts, generic reply.
const facts = [
  "Address: Shop 12, MG Road, near City Mall, Pune 411001.",
  "Landmark: City Mall ke saamne wali gali.",
  "Adult haircut Rs 299, Kids haircut Rs 199.",
];

describe("address: generic reply rescue", () => {
  it("replaces a generic team line with the address", () => {
    const out = appendAddressLine(
      "Team check karke bata degi.",
      "Bhai address kya hai?",
      facts,
    );
    expect(out).toContain("MG Road");
    expect(out).not.toContain("Team check");
  });

  it("landmark ask prefers the landmark sentence", () => {
    const out = appendAddressLine(
      "Is baare me jaankari nahi hai.",
      "Landmark kya hai shop ka?",
      facts,
    );
    expect(out).toContain("City Mall ke saamne");
  });

  it("English address line for English ask", () => {
    const out = appendAddressLine(
      "The team will confirm shortly.",
      "Where are you located? Please share your address.",
      facts,
    );
    expect(out).toContain("Our address:");
    expect(out).toContain("MG Road");
  });

  it("non-generic reply keeps its text and gains the address", () => {
    const out = appendAddressLine(
      "Haan ji, aaiye zaroor.",
      "Shop kahan hai?",
      facts,
    );
    expect(out).toContain("aaiye zaroor");
    expect(out).toContain("MG Road");
  });
});

describe("address: untouched cases", () => {
  it("reply already naming an address", () => {
    const reply = "Hum MG Road par hain, City Mall ke paas.";
    expect(appendAddressLine(reply, "Address kya hai?", facts)).toBe(reply);
  });

  it("reply already naming a pincode", () => {
    const reply = "Hum Pune 411001 me hain.";
    expect(appendAddressLine(reply, "Location bhejo", facts)).toBe(reply);
  });

  it("order-status ask is not the shop address", () => {
    const reply = "Team check karke bata degi.";
    expect(appendAddressLine(reply, "Mera order kahan hai?", facts)).toBe(reply);
  });

  it("non-location ask untouched", () => {
    const reply = "Haircut Rs 299 hai.";
    expect(appendAddressLine(reply, "Haircut kitna hai?", facts)).toBe(reply);
  });

  it("no address in facts, nothing invented", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendAddressLine(reply, "Address kya hai?", ["Haircut Rs 299 hai."]),
    ).toBe(reply);
  });

  it("delivery-area fact is not used as the address", () => {
    const reply = "Team check karke bata degi.";
    expect(
      appendAddressLine(reply, "Address kya hai?", [
        "Delivery sirf MG Road area me hoti hai.",
      ]),
    ).toBe(reply);
  });
});
