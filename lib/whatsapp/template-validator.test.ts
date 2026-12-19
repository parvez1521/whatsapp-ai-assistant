import { describe, expect, it } from "vitest";
import {
  TemplateParameterError,
  validateAndBuildTemplateComponents,
} from "./template-validator";

describe("validateAndBuildTemplateComponents", () => {
  it("builds valid header text, body, and URL button parameters in exact Meta Cloud API shape", () => {
    const components = [
      { type: "HEADER", format: "TEXT", text: "Booking for {{1}}" },
      { type: "BODY", text: "Hello {{1}}, your appointment is on {{2}}." },
      {
        type: "BUTTONS",
        buttons: [
          { type: "QUICK_REPLY", text: "Confirm" },
          { type: "URL", text: "View", url: "https://example.com/b/{{1}}" },
        ],
      },
    ];

    const built = validateAndBuildTemplateComponents(components, {
      header: { type: "text", text: "Dental Checkup" },
      body: ["Alice", "May 18"],
      buttons: [{ index: 1, subType: "url", text: "bk_123" }],
    });

    expect(built).toEqual([
      { type: "header", parameters: [{ type: "text", text: "Dental Checkup" }] },
      {
        type: "body",
        parameters: [
          { type: "text", text: "Alice" },
          { type: "text", text: "May 18" },
        ],
      },
      {
        type: "button",
        sub_type: "url",
        index: "1",
        parameters: [{ type: "text", text: "bk_123" }],
      },
    ]);
  });

  it("builds valid media header parameters (image/video/document)", () => {
    const components = [
      { type: "HEADER", format: "IMAGE" },
      { type: "BODY", text: "Welcome {{1}}!" },
    ];
    const built = validateAndBuildTemplateComponents(components, {
      header: { type: "image", link: "https://cdn.example.com/banner.png" },
      body: ["Bob"],
    });
    expect(built).toEqual([
      { type: "header", parameters: [{ type: "image", image: { link: "https://cdn.example.com/banner.png" } }] },
      { type: "body", parameters: [{ type: "text", text: "Bob" }] },
    ]);
  });

  it("rejects missing, extra, empty, and wrong-type parameters with clear errors", () => {
    const components = [
      { type: "HEADER", format: "DOCUMENT" },
      { type: "BODY", text: "Hi {{1}}, code {{2}}." },
      { type: "BUTTONS", buttons: [{ type: "URL", text: "Open", url: "https://example.com/{{1}}" }] },
    ];

    // Wrong media type
    expect(() =>
      validateAndBuildTemplateComponents(components, {
        header: { type: "image", link: "https://cdn.example.com/a.png" },
        body: ["A", "B"],
        buttons: [{ index: 0, subType: "url", text: "x" }],
      }),
    ).toThrow(TemplateParameterError);

    // Missing body param
    expect(() =>
      validateAndBuildTemplateComponents(components, {
        header: { type: "document", link: "https://cdn.example.com/a.pdf" },
        body: ["A"],
        buttons: [{ index: 0, subType: "url", text: "x" }],
      }),
    ).toThrow(/Body expects 2 parameter\(s\), received 1/);

    // Extra body param
    expect(() =>
      validateAndBuildTemplateComponents(components, {
        header: { type: "document", link: "https://cdn.example.com/a.pdf" },
        body: ["A", "B", "C"],
        buttons: [{ index: 0, subType: "url", text: "x" }],
      }),
    ).toThrow(/Body expects 2 parameter\(s\), received 3/);

    // Empty body param
    expect(() =>
      validateAndBuildTemplateComponents(components, {
        header: { type: "document", link: "https://cdn.example.com/a.pdf" },
        body: ["A", "   "],
        buttons: [{ index: 0, subType: "url", text: "x" }],
      }),
    ).toThrow(/non-empty string/);

    // Missing URL button param
    expect(() =>
      validateAndBuildTemplateComponents(components, {
        header: { type: "document", link: "https://cdn.example.com/a.pdf" },
        body: ["A", "B"],
      }),
    ).toThrow(/Missing URL parameter for button index 0/);
  });
});
