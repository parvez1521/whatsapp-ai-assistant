import { describe, expect, it } from "vitest";
import { stripInventedOnlineConsult } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 58: facts online consultation par silent
// hon tab bhi model "online consultation ho jayegi, video call
// par doctor se baat, teleconsultation available, ghar baithe
// doctor se baat" invent kar deta tha. WhatsApp chat khud online
// consultation nahi hai — WhatsApp message ya online appointment
// booking wali fact ground nahi karti. Online fact video claim
// ground nahi karti; video fact online/tele claim bhi ground
// karti hai.
const facts = ["Consultation fee Rs 499 hai. Clinic subah 10 se raat 8 khula hai."];
const askFee = "Consultation fee kitni hai?";
const askOnline = "Online consultation ho jayega kya?";
const askVideo = "Video call par doctor se baat ho sakti hai kya?";

describe("stripInventedOnlineConsult", () => {
  it("strips invented online consultation, keeps fee", () => {
    const out = stripInventedOnlineConsult("Consultation fee Rs 499 hai. Online consultation bhi ho jayegi.", askFee, facts);
    expect(out).toContain("Rs 499"); expect(out).not.toMatch(/online consultation/i);
  });
  it("strips invented video call with doctor", () => {
    const out = stripInventedOnlineConsult("Video call par doctor se baat ho jayegi. Clinic subah 10 baje khulta hai.", askFee, facts);
    expect(out).not.toMatch(/video call/i); expect(out).toContain("10 baje");
  });
  it("asked teleconsultation gives honest team-check line", () => {
    const out = stripInventedOnlineConsult("Haan, teleconsultation available hai.", askOnline, facts);
    expect(out).not.toMatch(/teleconsultation available/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("strips invented ghar baithe claim and its companion clause", () => {
    const out = stripInventedOnlineConsult("Ghar baithe doctor se baat ho jayegi, clinic aane ki zaroorat nahi.", askOnline, facts);
    expect(out).not.toMatch(/ghar baithe|zaroorat nahi/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("strips invented Zoom claim", () => {
    const out = stripInventedOnlineConsult("Zoom par doctor se baat ho jayegi.", askVideo, facts);
    expect(out).not.toMatch(/zoom/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("grounded online consultation untouched", () => {
    const ok = "Online consultation ho jayegi, fee Rs 499 hai.";
    expect(stripInventedOnlineConsult(ok, askOnline, ["Online consultation available hai. Fee Rs 499 hai."])).toBe(ok);
  });
  it("online fact does not ground video claim, online clause salvaged", () => {
    const out = stripInventedOnlineConsult("Online consultation ho jayegi, aur video call par doctor se baat bhi ho jayegi.", askVideo, ["Online consultation available hai."]);
    expect(out).not.toMatch(/video call/i);
    expect(out).toContain("Online consultation ho jayegi");
    expect(out).toContain("team check karke confirm karegi");
  });
  it("video fact grounds teleconsultation claim", () => {
    const ok = "Teleconsultation available hai, fee Rs 499 hai.";
    expect(stripInventedOnlineConsult(ok, askOnline, ["Video consultation available hai."])).toBe(ok);
  });
  it("WhatsApp chat fact does not ground online consultation", () => {
    const out = stripInventedOnlineConsult("Online consultation ho jayegi.", askOnline, ["WhatsApp par message karein, team reply karegi."]);
    expect(out).not.toMatch(/ho jayegi/);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("online booking fact does not ground online consultation", () => {
    const out = stripInventedOnlineConsult("Online consultation book kar sakte hain.", askOnline, ["Online appointment book kar sakte hain."]);
    expect(out).not.toMatch(/book kar sakte/);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("explicit WhatsApp consultation fact grounds online claim", () => {
    const ok = "Online consultation ho jayegi.";
    expect(stripInventedOnlineConsult(ok, askOnline, ["WhatsApp par consultation ho jati hai."])).toBe(ok);
  });
  it("WhatsApp consultation fact does not ground video claim", () => {
    const out = stripInventedOnlineConsult("Video call par doctor se baat ho jayegi.", askVideo, ["WhatsApp par consultation ho jati hai."]);
    expect(out).not.toMatch(/video call par doctor/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedOnlineConsult("Online consultation ho jayegi, fee Rs 499 hai.", askFee, ["Online consultation nahi hoti."]);
    expect(out).not.toMatch(/online consultation/i); expect(out).toContain("Rs 499");
  });
  it("negative reply untouched", () => {
    const ok = "Online consultation nahi hoti, clinic aana padega.";
    expect(stripInventedOnlineConsult(ok, askOnline, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Online consultation hoga ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedOnlineConsult(ok, askOnline, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedOnlineConsult("Online consultation ho jayegi, team booking confirm karegi.", askOnline, facts);
    expect(out).not.toMatch(/online consultation ho jayegi/i);
  });
  it("WhatsApp chat reply is not a consultation claim", () => {
    const ok = "WhatsApp par message kar dijiye, team yahin reply karegi.";
    expect(stripInventedOnlineConsult(ok, askOnline, facts)).toBe(ok);
  });
  it("online appointment reply untouched", () => {
    const ok = "Online appointment book kar sakte hain, clinic me doctor milenge.";
    expect(stripInventedOnlineConsult(ok, askOnline, facts)).toBe(ok);
  });
  it("clinic aane ki zaroorat nahi is not a negation", () => {
    const out = stripInventedOnlineConsult("Online consultation me clinic aane ki zaroorat nahi hai, ghar se hi baat ho jayegi.", askFee, facts);
    expect(out).not.toMatch(/zaroorat|ghar se/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("priced invented online consultation stripped", () => {
    const out = stripInventedOnlineConsult("Online consultation Rs 499 hai.", askFee, facts);
    expect(out).not.toMatch(/Rs 499/);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("clause salvage keeps fee clause", () => {
    const out = stripInventedOnlineConsult("Fee Rs 499 hai, lekin online consultation ho jayegi.", askFee, facts);
    expect(out).toContain("Rs 499"); expect(out).not.toMatch(/online/i);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedOnlineConsult("Yes, we offer online consultations and video calls with the doctor.", "Do you offer online consultation?", facts);
    expect(out).not.toMatch(/we offer|video calls/i);
    expect(out).toContain("team will check and confirm");
  });
  it("english grounded video consultation untouched", () => {
    const ok = "Video consultation is available, fee is Rs 499.";
    expect(stripInventedOnlineConsult(ok, "Is video consultation available?", ["Video consultations are available."])).toBe(ok);
  });
});
