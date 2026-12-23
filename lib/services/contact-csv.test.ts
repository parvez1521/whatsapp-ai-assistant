import { describe, expect, it } from "vitest";

import { contactsToCsv, normalizeImportPhone, parseContactImportCsv, parseCsv } from "@/lib/services/contact-csv";

describe("contactsToCsv", () => {
  it("exports header, tags and status with quoting", () => {
    const csv = contactsToCsv([
      { name: "Sharma, Rahul", phone: "919876543210", tags: ["vip", "salon"], status: "OPEN" },
      { name: null, phone: "919123456780", tags: [], status: "NO_CONVERSATION" },
    ]);
    expect(csv).toContain("name,phone,tags,status");
    expect(csv).toContain('"Sharma, Rahul",919876543210,vip;salon,OPEN');
    expect(csv).toContain(",919123456780,,NO_CONVERSATION");
  });

  it("neutralises spreadsheet formula injection", () => {
    const csv = contactsToCsv([{ name: "=HYPERLINK(evil)", phone: "919876543210", tags: [], status: "OPEN" }]);
    expect(csv).toContain("'=HYPERLINK(evil)");
  });
});

describe("parseCsv", () => {
  it("handles quoted commas, escaped quotes and CRLF", () => {
    expect(parseCsv('a,"b,c","d""e"\r\n1,2,3\n')).toEqual([["a", "b,c", 'd"e'], ["1", "2", "3"]]);
  });
});

describe("normalizeImportPhone", () => {
  it("adds India country code to 10-digit and 0-prefixed numbers", () => {
    expect(normalizeImportPhone("98765 43210")).toBe("919876543210");
    expect(normalizeImportPhone("09876543210")).toBe("919876543210");
    expect(normalizeImportPhone("+91-98765-43210")).toBe("919876543210");
  });
  it("rejects too-short numbers", () => {
    expect(normalizeImportPhone("12345")).toBeNull();
    expect(normalizeImportPhone("")).toBeNull();
  });
});

describe("parseContactImportCsv", () => {
  it("parses header CSV with tags, skips duplicates and invalid rows", () => {
    const parsed = parseContactImportCsv(
      "name,phone,tags\nRahul,9876543210,vip;salon\nRahul Again,+919876543210,\nBad,123,\nPriya,9123456780,new\n",
    );
    expect(parsed.rows).toEqual([
      { name: "Rahul", phone: "919876543210", tags: ["vip", "salon"] },
      { name: "Priya", phone: "919123456780", tags: ["new"] },
    ]);
    expect(parsed.invalid).toBe(2);
  });

  it("returns empty for empty input", () => {
    expect(parseContactImportCsv("")).toEqual({ rows: [], invalid: 0 });
  });
});
