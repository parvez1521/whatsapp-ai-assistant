import { describe, expect, it } from "vitest";
import { stripInventedDeliveryTime } from "@/lib/ai/services/ai-orchestrator";

// Offline 30 Dec round 45: facts delivery time par silent hon tab bhi
// model "same day delivery / 30 minute me pahunch / kal tak delivery"
// invent kar deta tha. Per-claim grounding: grounded claim rehti hai,
// baaki pakki claim strip, price clause bachta hai.
const facts = ["Haircut Rs 299 hai. Kids haircut Rs 199 hai."];
const askPrice = "Haircut kitne ka hai?";
const askTime = "Delivery kitna time lagega?";

describe("stripInventedDeliveryTime", () => {
  it("strips invented same-day, keeps price", () => {
    const out = stripInventedDeliveryTime("Haircut Rs 299 hai. Same day delivery ho jayegi.", askPrice, facts);
    expect(out).toContain("Rs 299");
    expect(out).not.toMatch(/same day/i);
  });

  it("strips invented 30-minute clause, keeps price clause", () => {
    const out = stripInventedDeliveryTime("Order Rs 500 ka hai, 30 minute me delivery pahunch jayegi.", askPrice, facts);
    expect(out).toContain("Rs 500");
    expect(out).not.toMatch(/30 minute/i);
  });

  it("strips invented next-day claim", () => {
    const out = stripInventedDeliveryTime("Kal tak delivery mil jayegi. Haircut Rs 299 hai.", askTime, facts);
    expect(out).not.toMatch(/kal tak/i);
    expect(out).toContain("Rs 299");
  });

  it("strips invented express delivery", () => {
    const out = stripInventedDeliveryTime("Express delivery available hai, cake Rs 800 ka hai.", askPrice, facts);
    expect(out).not.toMatch(/express/i);
    expect(out).toContain("Rs 800");
  });

  it("asked + nothing grounded gives honest team-check line", () => {
    const out = stripInventedDeliveryTime("Same day delivery ho jayegi.", askTime, facts);
    expect(out).not.toMatch(/same day/i);
    expect(out).toContain("team check karke confirm karegi");
  });

  it("grounded 2-day delivery untouched", () => {
    const ok = "Delivery 2 din me hoti hai, cake Rs 800 ka hai.";
    expect(stripInventedDeliveryTime(ok, askTime, ["Delivery 2 din me hoti hai."])).toBe(ok);
  });

  it("wrong duration stripped despite 2-day fact", () => {
    const out = stripInventedDeliveryTime("30 minute me delivery pahunch jayegi, cake Rs 800 ka hai.", askTime, ["Delivery 2 din me hoti hai."]);
    expect(out).not.toMatch(/30 minute/i);
    expect(out).toContain("Rs 800");
  });

  it("delivery charge mention untouched", () => {
    const ok = "Delivery charge Rs 50 hai, cake Rs 800 ka hai.";
    expect(stripInventedDeliveryTime(ok, askPrice, facts)).toBe(ok);
  });

  it("service duration untouched", () => {
    const ok = "Haircut 30 minute me ho jayega, Rs 299 lagega.";
    expect(stripInventedDeliveryTime(ok, askPrice, facts)).toBe(ok);
  });

  it("charge/area fact does not ground time", () => {
    const out = stripInventedDeliveryTime("Same day delivery ho jayegi, cake Rs 800 ka hai.", askTime, ["Delivery charge Rs 50 hai, 5 km tak delivery hoti hai."]);
    expect(out).not.toMatch(/same day/i);
    expect(out).toContain("Rs 800");
  });

  it("negated fact does not ground", () => {
    const out = stripInventedDeliveryTime("Same day delivery ho jayegi, cake Rs 800 ka hai.", askTime, ["Same day delivery nahi hoti hai."]);
    expect(out).not.toMatch(/same day/i);
    expect(out).toContain("Rs 800");
  });

  it("hedged team-confirm untouched", () => {
    const ok = "Delivery time team check karke confirm karegi.";
    expect(stripInventedDeliveryTime(ok, askTime, facts)).toBe(ok);
  });

  it("english invented duration gives english honest line", () => {
    const out = stripInventedDeliveryTime("Your order will be delivered within 2 days.", "How long will delivery take?", facts);
    expect(out).not.toMatch(/2 days/i);
    expect(out).toContain("team will check and confirm");
  });
});
