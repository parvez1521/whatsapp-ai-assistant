import { describe, expect, it } from "vitest";
import { stripInventedCancelReschedule } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 48: facts cancel/reschedule policy par
// silent hon tab bhi model "kabhi bhi cancel, koi charge nahi /
// free cancellation / kitni bhi baar reschedule / 24 ghante pehle
// cancel" invent kar deta tha. Per-type grounding: cancel fact
// reschedule ko ground nahi karti. Notice hours, max baar,
// free/no-charge aur kabhi-bhi ko apni grounding chahiye.
// Action ack ("booking cancel kar di hai") policy claim nahi hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askCancel = "Booking cancel kar sakta hu kya?";
const askResched = "Reschedule ho jayega kya?";

describe("stripInventedCancelReschedule", () => {
  it("strips invented anytime free cancel, keeps price", () => {
    const out = stripInventedCancelReschedule("Haircut Rs 299 hai. Kabhi bhi cancel kar sakte hain, koi charge nahi lagega.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/cancel/i);
  });

  it("strips invented free cancellation", () => {
    const out = stripInventedCancelReschedule("Free cancellation available hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/cancellation/i); expect(out).toContain("Rs 299");
  });

  it("strips invented unlimited reschedule", () => {
    const out = stripInventedCancelReschedule("Kitni bhi baar reschedule ho jayega. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/reschedule/i); expect(out).toContain("Rs 299");
  });

  it("strips invented notice hours", () => {
    const out = stripInventedCancelReschedule("24 ghante pehle cancel kar sakte hain, haircut Rs 299 hai.", askCancel, facts);
    expect(out).not.toMatch(/24 ghante/i); expect(out).toContain("Rs 299");
  });

  it("asked + nothing grounded gives honest team-check line", () => {
    const out = stripInventedCancelReschedule("Haan, reschedule ho jayega.", askResched, facts);
    expect(out).not.toMatch(/ho jayega/i); expect(out).toContain("team check karke confirm karegi");
  });

  it("cancel fact does not ground reschedule", () => {
    const out = stripInventedCancelReschedule("Reschedule ho jayega, haircut Rs 299 hai.", askResched, ["Booking cancel kar sakte hain."]);
    expect(out).not.toMatch(/reschedule ho jayega/i); expect(out).toContain("Rs 299");
  });

  it("reschedule fact does not ground cancel", () => {
    const out = stripInventedCancelReschedule("Cancel kar sakte hain, haircut Rs 299 hai.", askCancel, ["Reschedule ho sakta hai."]);
    expect(out).not.toMatch(/cancel kar sakte/i); expect(out).toContain("Rs 299");
  });

  it("free stripped when fact only says reschedule", () => {
    const out = stripInventedCancelReschedule("Bina charge reschedule ho jayega, haircut Rs 299 hai.", askResched, ["Reschedule ho sakta hai."]);
    expect(out).not.toMatch(/bina charge/i); expect(out).toContain("Rs 299");
  });

  it("wrong max times stripped", () => {
    const out = stripInventedCancelReschedule("5 baar reschedule kar sakte hain, haircut Rs 299 hai.", askResched, ["Ek booking max 2 baar reschedule ho sakti hai."]);
    expect(out).not.toMatch(/5 baar/i); expect(out).toContain("Rs 299");
  });

  it("negated fact does not ground", () => {
    const out = stripInventedCancelReschedule("Cancel kar sakte hain, haircut Rs 299 hai.", askCancel, ["Cancellation allowed nahi hai."]);
    expect(out).not.toMatch(/cancel kar sakte/i); expect(out).toContain("Rs 299");
  });

  it("refund fact does not ground cancel", () => {
    const out = stripInventedCancelReschedule("Cancel kar sakte hain, haircut Rs 299 hai.", askCancel, ["Refund 7 din me mil jata hai."]);
    expect(out).not.toMatch(/cancel kar sakte/i); expect(out).toContain("Rs 299");
  });

  it("mixed team-booking clause is not a hedge", () => {
    const out = stripInventedCancelReschedule("Kabhi bhi cancel kar sakte hain, team booking confirm karegi.", askCancel, facts);
    expect(out).not.toMatch(/kabhi bhi/i);
  });

  it("appendReschedulePolicyLine output grounded untouched", () => {
    const ok = "Reschedule policy: reschedule kam se kam 2 ghante pehle batane par hota hai, aur ek booking max 2 baar reschedule ho sakti hai.";
    expect(stripInventedCancelReschedule(ok, askResched, ["Reschedule kam se kam 2 ghante pehle batana padta hai. Ek booking max 2 baar reschedule ho sakti hai."])).toBe(ok);
  });

  it("grounded cancel untouched", () => {
    const ok = "Cancel kar sakte hain, haircut Rs 299 hai.";
    expect(stripInventedCancelReschedule(ok, askCancel, ["Booking cancel kar sakte hain."])).toBe(ok);
  });

  it("negative reply untouched", () => {
    const ok = "Cancel nahi ho sakta hai, booking pakki hai.";
    expect(stripInventedCancelReschedule(ok, askCancel, facts)).toBe(ok);
  });

  it("hedged reply untouched", () => {
    const ok = "Cancel ho payega ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedCancelReschedule(ok, askCancel, facts)).toBe(ok);
  });

  it("action ack untouched", () => {
    const ok = "Theek hai, aapki booking cancel kar di hai.";
    expect(stripInventedCancelReschedule(ok, askCancel, facts)).toBe(ok);
  });

  it("reschedule ack untouched", () => {
    const ok = "Theek hai, reschedule kar dete hain, naya time bata dijiye.";
    expect(stripInventedCancelReschedule(ok, askResched, facts)).toBe(ok);
  });

  it("english honest line", () => {
    const out = stripInventedCancelReschedule("Yes, free cancellation is available anytime.", "Can I cancel my booking?", facts);
    expect(out).not.toMatch(/free cancellation/i);
    expect(out).toContain("team will check and confirm");
  });

  it("refund-on-cancel statement is not a cancel-availability claim", () => {
    const ok = "Admission ke 7 din ke andar cancel to fees wapas mil jati hai.";
    expect(stripInventedCancelReschedule(ok, "Admission ke baad mann badal gaya to paisa wapas milega kya?", [])).toBe(ok);
  });

  it("advance-wapas statement is not a cancel-availability claim", () => {
    const ok = "Bulk order 1 din pehle cancel to advance wapas mil jata hai.";
    expect(stripInventedCancelReschedule(ok, "Order cancel karna pade to advance wapas milega kya?", [])).toBe(ok);
  });
});
