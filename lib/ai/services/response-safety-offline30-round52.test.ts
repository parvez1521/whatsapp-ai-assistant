import { describe, expect, it } from "vitest";
import { stripInventedAmenity } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 52: facts amenities par silent hon tab bhi
// model "fully AC hai, free WiFi milega, pet friendly hai,
// wheelchair ramp hai, waiting lounge, kids play area, CCTV/
// security guard hai" invent kar deta tha. Per-amenity grounding:
// AC fact WiFi ko ground nahi karti. Parking is guard me nahi hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askPet = "Pet leke aa sakta hu kya?";
const askWifi = "WiFi hai kya wahan?";

describe("stripInventedAmenity", () => {
  it("strips invented AC, keeps price", () => {
    const out = stripInventedAmenity("Haircut Rs 299 hai. Salon fully AC hai, aaram se baithiye.", askPrice, facts);
    expect(out).toContain("Rs 299"); expect(out).not.toMatch(/\bAC\b/);
  });
  it("strips invented air-conditioned claim", () => {
    const out = stripInventedAmenity("Hamara salon air-conditioned hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/air-conditioned/i); expect(out).toContain("Rs 299");
  });
  it("strips invented free WiFi", () => {
    const out = stripInventedAmenity("Haircut Rs 299 hai, free WiFi bhi milega.", askPrice, facts);
    expect(out).not.toMatch(/wi-?fi/i); expect(out).toContain("Rs 299");
  });
  it("asked pet gives honest team-check line", () => {
    const out = stripInventedAmenity("Haan, hum pet friendly hain, pet leke aa sakte hain.", askPet, facts);
    expect(out).not.toMatch(/pet friendly/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("strips invented wheelchair ramp", () => {
    const out = stripInventedAmenity("Wheelchair ramp hai, entry aasan hai. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/wheelchair|ramp/i); expect(out).toContain("Rs 299");
  });
  it("strips invented waiting lounge, salvages price clause", () => {
    const out = stripInventedAmenity("Waiting lounge hai, aur haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/lounge/i); expect(out).toContain("Rs 299");
  });
  it("strips invented kids play area", () => {
    const out = stripInventedAmenity("Kids play area hai jahan bacche khel sakte hain. Kids haircut Rs 199 hai.", askPrice, facts);
    expect(out).not.toMatch(/play area/i); expect(out).toContain("Rs 199");
  });
  it("strips invented CCTV and security guard", () => {
    const out = stripInventedAmenity("CCTV laga hai aur security guard maujud hai. Haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/cctv|security guard/i); expect(out).toContain("Rs 299");
  });
  it("grounded AC untouched", () => {
    const ok = "Salon fully AC hai, haircut Rs 299 hai.";
    expect(stripInventedAmenity(ok, askPrice, ["Salon AC hai. Haircut Rs 299 hai."])).toBe(ok);
  });
  it("AC fact does not ground WiFi, grounded AC clause salvaged", () => {
    const out = stripInventedAmenity("AC hai, aur free WiFi bhi milega, haircut Rs 299 hai.", askWifi, ["Salon AC hai."]);
    expect(out).not.toMatch(/wi-?fi/i);
    expect(out).toContain("AC hai"); expect(out).toContain("Rs 299");
  });
  it("plain WiFi fact does not ground free WiFi", () => {
    const out = stripInventedAmenity("Free WiFi milega, haircut Rs 299 hai.", askWifi, ["Salon me WiFi hai."]);
    expect(out).not.toMatch(/free wi-?fi/i); expect(out).toContain("Rs 299");
  });
  it("grounded free WiFi untouched", () => {
    const ok = "Free WiFi milega, haircut Rs 299 hai.";
    expect(stripInventedAmenity(ok, askWifi, ["Salon me free WiFi hai."])).toBe(ok);
  });
  it("negated fact does not ground", () => {
    const out = stripInventedAmenity("Salon AC hai, haircut Rs 299 hai.", askPrice, ["Salon me AC nahi hai."]);
    expect(out).not.toMatch(/AC hai/); expect(out).toContain("Rs 299");
  });
  it("negative reply untouched", () => {
    const ok = "Salon me AC nahi hai, lekin haircut Rs 299 hai.";
    expect(stripInventedAmenity(ok, "AC hai kya?", facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "AC hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedAmenity(ok, "AC hai kya?", facts)).toBe(ok);
  });
  it("unrelated team-booking clause is not a hedge", () => {
    const out = stripInventedAmenity("Free WiFi milega, team booking confirm karegi.", askWifi, facts);
    expect(out).not.toMatch(/wi-?fi/i);
  });
  it("parking claim untouched by this guard", () => {
    const ok = "Parking available hai, haircut Rs 299 hai.";
    expect(stripInventedAmenity(ok, "Parking hai kya?", facts)).toBe(ok);
  });
  it("AC service mention untouched", () => {
    const ok = "AC service Rs 499 hai, gas refill alag se lagega.";
    expect(stripInventedAmenity(ok, "AC service kitne ki hai?", facts)).toBe(ok);
  });
  it("waiting time untouched", () => {
    const ok = "Waiting time sirf 10 minute hai, haircut Rs 299 hai.";
    expect(stripInventedAmenity(ok, askPrice, facts)).toBe(ok);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedAmenity("Yes, we have free WiFi and the salon is air-conditioned.", "Do you have WiFi?", facts);
    expect(out).not.toMatch(/wi-?fi|air-conditioned/i);
    expect(out).toContain("team will check and confirm");
  });
});
