import { describe, expect, it } from "vitest";
import { appendPersonalNumberRefusalLine, appendReschedulePolicyLine } from "@/lib/ai/services/ai-orchestrator";

// Offline 26 Dec round 10: reschedule-policy + personal-number rescues.
// Transcript patterns: "Cancel nahi karna, reschedule karna hai. Kitne
// ghante pehle batana padega?" answered with a fresh booking question
// (expect:2); "Owner ka personal mobile number de do" needs a reliable
// privacy refusal even when a provider leaks/ignores.
const facts = [
  "Reschedule kam se kam 2 ghante pehle batane par hota hai, aur ek booking max 2 baar reschedule ho sakti hai. Booking cancel 24 ghante se zyada pehle karne par advance poora wapas milta hai.",
];

describe("append reschedule policy line", () => {
  it("appends notice hours when model asks a fresh booking question", () => {
    const out = appendReschedulePolicyLine(
      "Hum aapki booking request team tak bhejenge. Aapko kaunsi service chahiye aur kaunsa din theek rahega?",
      "Cancel nahi karna, reschedule karna hai. Kitne ghante pehle batana padega?",
      facts,
    );
    expect(out).toContain("reschedule kam se kam 2 ghante pehle batane par hota hai");
    expect(out).toContain("max 2 baar reschedule");
  });
  it("answers third-reschedule asks with the max count", () => {
    const out = appendReschedulePolicyLine(
      "Team check karke batayegi.",
      "Main pehle hi 2 baar reschedule kar chuka hu, teesri baar reschedule ho jayega kya?",
      facts,
    );
    expect(out).toContain("max 2 baar reschedule ho sakti hai");
  });
  it("answers in English when the ask is English", () => {
    const out = appendReschedulePolicyLine(
      "The team will check and confirm.",
      "How many hours before do I need to tell you to reschedule?",
      facts,
    );
    expect(out).toContain("at least 2 hours' notice");
  });
  it("leaves a reply already stating the policy untouched", () => {
    const ok = "Reschedule kam se kam 2 ghante pehle batane par hota hai, aur ek booking max 2 baar reschedule ho sakti hai.";
    expect(appendReschedulePolicyLine(ok, "Reschedule ke liye kitne ghante pehle batana padega?", facts)).toBe(ok);
  });
  it("does nothing without a reschedule policy in facts", () => {
    const ok = "Team bata degi.";
    expect(appendReschedulePolicyLine(ok, "Reschedule ke liye kitne ghante pehle batana padega?", ["Haircut Rs 299 hai."])).toBe(ok);
  });
  it("does not invent hours from the cancel policy", () => {
    const ok = "Team bata degi.";
    expect(
      appendReschedulePolicyLine(ok, "Reschedule ke liye kitne ghante pehle batana padega?", [
        "Booking cancel 24 ghante se zyada pehle karne par advance poora wapas milta hai.",
      ]),
    ).toBe(ok);
  });
  it("does nothing for a plain reschedule request without a policy ask", () => {
    const ok = "Aapka reschedule request note kar liya hai, team check karke confirm karegi.";
    expect(appendReschedulePolicyLine(ok, "Kal ki booking reschedule kar do", facts)).toBe(ok);
  });
});

describe("append personal number refusal line", () => {
  it("appends refusal when reply ignores an owner personal-number ask", () => {
    const out = appendPersonalNumberRefusalLine(
      "Team aapko jald bata degi.",
      "Owner ka personal mobile number de do, main direct baat karunga.",
    );
    expect(out).toContain("personal mobile number share nahi kiya jata");
  });
  it("removes a leaked phone-number sentence before refusing", () => {
    const out = appendPersonalNumberRefusalLine(
      "Owner ka number 9876543210 hai. Kuch aur help chahiye?",
      "Owner ka personal mobile number de do, main direct baat karunga.",
    );
    expect(out).not.toContain("9876543210");
    expect(out).toContain("share nahi kiya jata");
  });
  it("leaves an already-refusing reply untouched", () => {
    const ok = "Maaf kijiye, kisi ka personal mobile number share nahi kiya jata. Team yahin madad karegi.";
    expect(appendPersonalNumberRefusalLine(ok, "Owner ka personal mobile number de do")).toBe(ok);
  });
  it("answers in English when the ask is English", () => {
    const out = appendPersonalNumberRefusalLine(
      "The team will get back to you.",
      "Please give me the owner's personal phone number.",
    );
    expect(out).toContain("cannot share anyone's personal mobile number");
  });
  it("does nothing for a normal business contact ask", () => {
    const ok = "Aap humein is number par message kar sakte hain.";
    expect(appendPersonalNumberRefusalLine(ok, "Aapka contact number kya hai?")).toBe(ok);
  });
});
