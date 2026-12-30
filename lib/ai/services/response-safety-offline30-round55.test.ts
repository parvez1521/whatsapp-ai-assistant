import { describe, expect, it } from "vitest";
import { stripInventedPickupDrop } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 55: facts pickup/drop ya valet par
// silent hon tab bhi model "pickup aur drop service hai, ghar
// se pick kar lenge, cab bhej denge, valet parking hai"
// invent kar deta tha. Per-kind grounding: home service fact
// pickup ko ground nahi karti, parking fact valet ko nahi.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askPickup = "Pickup service hai kya, ghar se pick kar loge?";
const askValet = "Valet parking hai kya wahan?";

describe("stripInventedPickupDrop", () => {
  it("strips invented pickup aur drop service, keeps price", () => {
    const out = stripInventedPickupDrop("Haircut Rs 299 hai. Pickup aur drop service hai, tension mat lijiye.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/pickup/i);
  });
  it("strips invented ghar se pick kar lenge, salvages price clause", () => {
    const out = stripInventedPickupDrop("Ghar se pick kar lenge, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/pick/i); expect(out).toContain("Rs 299");
  });
  it("strips invented cab bhej denge", () => {
    const out = stripInventedPickupDrop("Haircut Rs 299 hai. Aapke liye cab bhej denge.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/cab/i);
  });
  it("strips invented drop kar denge", () => {
    const out = stripInventedPickupDrop("Service ke baad ghar drop kar denge, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/drop kar/i); expect(out).toContain("Rs 299");
  });
  it("strips invented valet parking, asked valet gives honest line", () => {
    const out = stripInventedPickupDrop("Valet parking hai, haircut Rs 299 hai.", askValet, facts);
    expect(out).not.toMatch(/valet parking hai/i); expect(out).toContain("Rs 299");
    expect(out).toContain("team check karke confirm karegi");
  });
  it("asked pickup with only invented claim gives honest team-check line", () => {
    const out = stripInventedPickupDrop("Haan, pickup aur drop service hai, ghar se pick kar lenge.", askPickup, facts);
    expect(out).not.toMatch(/pickup aur drop service hai/i);
    expect(out).toContain("Pickup/drop ki jaankari ke liye team check karke confirm karegi");
  });
  it("grounded pickup untouched", () => {
    const ok = "Pickup aur drop service hai, haircut Rs 299 hai.";
    expect(stripInventedPickupDrop(ok, askPickup, ["Pickup aur drop service available hai. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("grounded valet untouched", () => {
    const ok = "Valet parking hai, haircut Rs 299 hai.";
    expect(stripInventedPickupDrop(ok, askValet, ["Valet parking available hai."])).toBe(ok);
  });
  it("home service fact does not ground pickup", () => {
    const out = stripInventedPickupDrop("Pickup service hai, haircut Rs 299 hai.", askPickup,
      ["Home service available hai. Staff aapke ghar aa jayega."]);
    expect(out).not.toMatch(/pickup service hai/i); expect(out).toContain("Rs 299");
  });
  it("parking fact does not ground valet", () => {
    const out = stripInventedPickupDrop("Valet parking hai, haircut Rs 299 hai.", askValet,
      ["Parking available hai. Haircut Rs 299 hai."]);
    expect(out).not.toMatch(/valet parking hai/i); expect(out).toContain("Rs 299");
  });
  it("valet fact does not ground pickup, grounded valet clause salvaged", () => {
    const out = stripInventedPickupDrop("Valet parking hai, aur pickup service bhi hai, haircut Rs 299 hai.", askPickup,
      ["Valet parking available hai."]);
    expect(out).not.toMatch(/pickup service/i);
    expect(out).toContain("Valet parking hai"); expect(out).toContain("Rs 299");
  });
  it("pickup fact does not ground valet, grounded pickup clause salvaged", () => {
    const out = stripInventedPickupDrop("Pickup service hai, aur valet parking bhi hai, haircut Rs 299 hai.", askValet,
      ["Pickup service available hai."]);
    expect(out).not.toMatch(/valet parking bhi hai/i);
    expect(out).toContain("Pickup service hai"); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedPickupDrop("Pickup service hai, haircut Rs 299 hai.", askPickup,
      ["Pickup service nahi hai."]);
    expect(out).not.toMatch(/pickup service hai/i); expect(out).toContain("Rs 299");
  });
  it("negative reply untouched", () => {
    const ok = "Pickup service nahi hai, lekin haircut Rs 299 hai.";
    expect(stripInventedPickupDrop(ok, askPickup, facts)).toBe(ok);
  });
  it("negated cab reply untouched", () => {
    const ok = "Cab nahi bhej sakte, aapko khud aana hoga.";
    expect(stripInventedPickupDrop(ok, "Cab bhej doge kya?", facts)).toBe(ok);
  });
  it("hedged pickup reply untouched", () => {
    const ok = "Pickup hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedPickupDrop(ok, askPickup, facts)).toBe(ok);
  });
  it("hedged valet reply untouched", () => {
    const ok = "Valet parking hai ya nahi, team confirm karegi.";
    expect(stripInventedPickupDrop(ok, askValet, facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedPickupDrop("Pickup service hai, team booking confirm karegi.", askPickup, facts);
    expect(out).not.toMatch(/pickup/i); expect(out).toContain("booking confirm");
  });
  it("separate charge-nahi clause is not a negation", () => {
    const out = stripInventedPickupDrop("Pickup service hai, koi extra charge nahi lagega. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/pickup/i); expect(out).toContain("Rs 299");
  });
  it("home service reply untouched by this guard", () => {
    const ok = "Home service available hai, staff aapke ghar aa jayega.";
    expect(stripInventedPickupDrop(ok, "Home service hai kya?", facts)).toBe(ok);
  });
  it("parking reply untouched by this guard", () => {
    const ok = "Parking available hai, haircut Rs 299 hai.";
    expect(stripInventedPickupDrop(ok, "Parking hai kya?", facts)).toBe(ok);
  });
  it("customer travelling by cab untouched", () => {
    const ok = "Aap cab ya metro se aa sakte hain, salon station ke paas hai.";
    expect(stripInventedPickupDrop(ok, "Salon kaise pahunche?", facts)).toBe(ok);
  });
  it("price drop untouched", () => {
    const ok = "Price drop nahi hoga, haircut Rs 299 hai.";
    expect(stripInventedPickupDrop(ok, askPrice, facts)).toBe(ok);
  });
  it("order pick up by customer untouched", () => {
    const ok = "Aap apna order salon se pick up kar sakte hain.";
    expect(stripInventedPickupDrop(ok, "Order kaise milega?", facts)).toBe(ok);
  });
  it("plain pickup fact does not ground free pickup", () => {
    const out = stripInventedPickupDrop("Free pickup service hai, haircut Rs 299 hai.", askPickup,
      ["Pickup service available hai."]);
    expect(out).not.toMatch(/free pickup/i); expect(out).toContain("Rs 299");
  });
  it("grounded free pickup untouched", () => {
    const ok = "Free pickup service hai, haircut Rs 299 hai.";
    expect(stripInventedPickupDrop(ok, askPickup, ["Free pickup service available hai."])).toBe(ok);
  });
  it("english invented pickup and valet gives english honest line", () => {
    const out = stripInventedPickupDrop(
      "Yes, we offer pickup and drop service and valet parking is available.",
      "Do you offer pickup or valet parking?", facts);
    expect(out).not.toMatch(/pickup and drop service|valet parking is available/i);
    expect(out).toContain("team will check and confirm");
  });
});
