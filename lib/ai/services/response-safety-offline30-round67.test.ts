import { describe, expect, it } from "vitest";
import { stripInventedServiceArea } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 67: facts specific area bolte hon ya
// area par silent hon tab bhi model "poore Mumbai me home
// service hai, har area me aa jayenge, all areas covered"
// invent kar sakta tha. Specific-area fact broad claim ko
// ground nahi karti; scope alag ho to bhi nahi.
const facts = ["Home service Andheri aur Juhu area me hai, Rs 100 extra charge lagta hai. Haircut Rs 299 hai."];
const askArea = "Home service kis area me hai? Borivali aa sakte ho kya?";
const askPrice = "Haircut kitne ka hai?";

describe("stripInventedServiceArea", () => {
  it("strips poore-Mumbai claim, keeps price", () => {
    const out = stripInventedServiceArea("Poore Mumbai me home service hai, haircut Rs 299 hai.", askPrice, facts);
    expect(out).not.toMatch(/poore mumbai/i); expect(out).toContain("Rs 299");
  });
  it("strips har-area claim", () => {
    const out = stripInventedServiceArea("Har area me aa jayenge, haircut Rs 299 hai.", askArea, facts);
    expect(out).not.toMatch(/har area/i); expect(out).toContain("Rs 299");
  });
  it("strips kahin-bhi service claim", () => {
    const out = stripInventedServiceArea("Kahin bhi home service mil jayegi, haircut Rs 299 hai.", askArea, facts);
    expect(out).not.toMatch(/kahin bhi/i); expect(out).toContain("Rs 299");
  });
  it("strips all-areas-covered claim", () => {
    const out = stripInventedServiceArea("All areas covered hain, haircut Rs 299 hai.", askArea, facts);
    expect(out).not.toMatch(/all areas/i); expect(out).toContain("Rs 299");
  });
  it("asked area gives honest team-check line", () => {
    const out = stripInventedServiceArea("Haan, poore Mumbai me home service hai.", askArea, facts);
    expect(out).not.toMatch(/poore mumbai/i);
    expect(out).toContain("team check karke confirm karegi");
  });
  it("specific-area fact does not ground broad claim, specific clause salvaged", () => {
    const out = stripInventedServiceArea("Andheri me home service hai, poore Mumbai me bhi service hai.", askArea, facts);
    expect(out).not.toMatch(/poore mumbai/i);
    expect(out).toContain("Andheri me home service hai");
  });
  it("scope mismatch fact does not ground", () => {
    const out = stripInventedServiceArea("Poore India me home service hai, haircut Rs 299 hai.", askArea,
      ["Poore Mumbai me home service available hai."]);
    expect(out).not.toMatch(/poore india/i); expect(out).toContain("Rs 299");
  });
  it("negated fact does not ground", () => {
    const out = stripInventedServiceArea("Poore Mumbai me home service hai, haircut Rs 299 hai.", askArea,
      ["Poore Mumbai me home service nahi hai, sirf Andheri me hai."]);
    expect(out).not.toMatch(/poore mumbai me home service hai/i); expect(out).toContain("Rs 299");
  });
  it("grounded broad claim untouched", () => {
    const ok = "Poore Mumbai me home service hai, haircut Rs 299 hai.";
    expect(stripInventedServiceArea(ok, askArea, ["Poore Mumbai me home service available hai."])).toBe(ok);
  });
  it("grounded all-areas untouched", () => {
    const ok = "All areas covered hain, haircut Rs 299 hai.";
    expect(stripInventedServiceArea(ok, askArea, ["All areas covered hain."])).toBe(ok);
  });
  it("specific area mention untouched", () => {
    const ok = "Andheri aur Juhu me home service hai, Rs 100 extra lagta hai.";
    expect(stripInventedServiceArea(ok, askArea, facts)).toBe(ok);
  });
  it("har Sunday without service context untouched", () => {
    const ok = "Har Sunday salon open hai, haircut Rs 299 hai.";
    expect(stripInventedServiceArea(ok, askPrice, facts)).toBe(ok);
  });
  it("kahin bhi baithna untouched", () => {
    const ok = "Kahin bhi baith sakte hain, haircut Rs 299 hai.";
    expect(stripInventedServiceArea(ok, askPrice, facts)).toBe(ok);
  });
  it("negative reply untouched", () => {
    const ok = "Poore Mumbai me home service nahi hai, sirf Andheri aur Juhu me hai.";
    expect(stripInventedServiceArea(ok, askArea, facts)).toBe(ok);
  });
  it("hedged reply untouched", () => {
    const ok = "Poore Mumbai me home service hai ya nahi, ye team check karke confirm karegi.";
    expect(stripInventedServiceArea(ok, askArea, facts)).toBe(ok);
  });
  it("english invented claim gives english honest line", () => {
    const out = stripInventedServiceArea("Yes, we cover all areas of Mumbai.", "Do you cover Borivali?", facts);
    expect(out).not.toMatch(/all areas/i);
    expect(out).toContain("team will check and confirm");
  });
});
