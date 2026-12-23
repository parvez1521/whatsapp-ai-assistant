import { describe, expect, it } from "vitest";

import { buildMetaTemplatePayload, createTemplateSchema, validateTemplateBody } from "@/lib/whatsapp/template-create-service";

describe("validateTemplateBody", () => {
  it("accepts sequential placeholders with matching examples", () => {
    expect(validateTemplateBody("Hi {{1}}, appointment {{2}} ko hai", ["Rahul", "kal"])).toBeNull();
    expect(validateTemplateBody("Bina placeholder wala message", [])).toBeNull();
  });
  it("rejects out-of-order placeholders", () => {
    expect(validateTemplateBody("Hi {{2}}", ["x"])).toContain("sequential");
    expect(validateTemplateBody("Hi {{1}} {{3}}", ["x", "y"])).toContain("sequential");
  });
  it("rejects example count mismatch", () => {
    expect(validateTemplateBody("Hi {{1}} {{2}}", ["x"])).toContain("example");
  });
  it("rejects named variables", () => {
    expect(validateTemplateBody("Hi {{name}}", [])).toContain("{{1}}");
  });
});

describe("buildMetaTemplatePayload", () => {
  it("builds BODY with examples and optional FOOTER", () => {
    const payload = buildMetaTemplatePayload({
      channelId: "c1", name: "reminder_v2", category: "UTILITY", language: "en_US",
      bodyText: "Hi {{1}}", footerText: "Reply STOP to opt out", examples: ["Rahul"],
    });
    expect(payload).toEqual({
      name: "reminder_v2", category: "UTILITY", language: "en_US", allow_category_change: true,
      components: [
        { type: "BODY", text: "Hi {{1}}", example: { body_text: [["Rahul"]] } },
        { type: "FOOTER", text: "Reply STOP to opt out" },
      ],
    });
  });
});

describe("createTemplateSchema", () => {
  it("rejects invalid names and categories", () => {
    const base = { channelId: "c1", category: "UTILITY", language: "en_US", bodyText: "Hi" };
    expect(createTemplateSchema.safeParse({ ...base, name: "Bad Name!" }).success).toBe(false);
    expect(createTemplateSchema.safeParse({ ...base, name: "good_name1" }).success).toBe(true);
    expect(createTemplateSchema.safeParse({ ...base, name: "ok", category: "SPAM" }).success).toBe(false);
  });
});
