import { describe, expect, it } from "vitest";
import { stripInventedChannel } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 49: facts channel par silent hon tab bhi
// model "hamari app se book kar lo / website par order / online
// booking available / link par click karo" invent kar deta tha.
// Per-channel grounding: app fact website ko ground nahi karti.
// Online payment (UPI) aur WhatsApp channel claim nahi hain.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askApp = "App se book kar sakta hu kya?";
const askWeb = "Website par booking ho jayegi kya?";

describe("stripInventedChannel", () => {
  it("strips invented app, keeps price", () => {
    const out = stripInventedChannel("Haircut Rs 299 hai. Hamari app se book kar lo, slot mil jayega.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/app/i);
  });
  it("strips invented website", () => {
    const out = stripInventedChannel("Website par order kar sakte hain, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/website/i); expect(out).toContain("Rs 299");
  });
  it("strips invented online booking", () => {
    const out = stripInventedChannel("Online booking available hai. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/online booking/i); expect(out).toContain("Rs 299");
  });
  it("strips invented link", () => {
    const out = stripInventedChannel("Booking link par click karke book karo, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/link/i); expect(out).toContain("Rs 299");
  });
  it("asked app gives honest team-check line", () => {
    const out = stripInventedChannel("Haan, app se book ho jayega.", askApp, facts);
    expect(out).not.toMatch(/ho jayega/i);
    expect(out).toContain("team check karke confirm karegi");
    expect(out).toContain("WhatsApp");
  });
  it("grounded app untouched", () => {
    const ok = "Hamari app se book kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedChannel(ok, askApp, ["Booking hamari app se hoti hai."])).toBe(ok);
  });
  it("app fact does not ground website", () => {
    const out = stripInventedChannel("Website par book kar sakte hain, haircut Rs 299 hai.", askWeb, ["Booking hamari app se hoti hai."]);
    expect(out).not.toMatch(/website par book/i); expect(out).toContain("Rs 299");
  });
  it("website fact does not ground app", () => {
    const out = stripInventedChannel("App se book kar sakte hain, haircut Rs 299 hai.", askApp, ["Website par booking hoti hai."]);
    expect(out).not.toMatch(/app se book/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedChannel("App se book kar sakte hain, haircut Rs 299 hai.", askApp, ["Hamari koi app nahi hai."]);
    expect(out).not.toMatch(/app se book/i); expect(out).toContain("Rs 299");
  });
  it("negative reply untouched", () => {
    const ok = "Hamari koi app nahi hai, booking yahi WhatsApp par ho jayegi.";
    expect(stripInventedChannel(ok, askApp, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "App hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedChannel(ok, askApp, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedChannel("App se book kar lo, team booking confirm karegi.", askApp, facts);
    expect(out).not.toMatch(/app se book/i);
  });
  it("online payment untouched", () => {
    const ok = "Payment online UPI se kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedChannel(ok, "Payment kaise karu?", facts)).toBe(ok);
  });
  it("whatsapp channel untouched", () => {
    const ok = "Aap yahi WhatsApp par booking kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedChannel(ok, askPrice, facts)).toBe(ok);
  });
  it("english honest line", () => {
    const out = stripInventedChannel("Yes, you can book on our app.", "Can I book on the app?", facts);
    expect(out).not.toMatch(/book on our app/i);
    expect(out).toContain("team will check and confirm");
  });
});
