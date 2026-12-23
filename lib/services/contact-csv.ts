/** CSV helpers for contact import/export. Pure functions, unit-tested. */

export type ContactCsvRow = { name: string | null; phone: string; tags: string[]; status: string };

function escapeCell(value: string) {
  // Neutralise spreadsheet formula injection, then quote as needed.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function contactsToCsv(rows: ContactCsvRow[]): string {
  const lines = ["name,phone,tags,status"];
  for (const row of rows) {
    lines.push([row.name ?? "", row.phone, row.tags.join(";"), row.status].map(escapeCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/** Minimal RFC-4180 parser: quoted cells, escaped quotes, CRLF/LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') { cell += '"'; i += 1; }
        else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell); cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** Normalise an Indian/international phone to digits with country code, or null if invalid. */
export function normalizeImportPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export type ParsedImport = {
  rows: Array<{ name: string | null; phone: string; tags: string[] }>;
  invalid: number;
};

/** Parse an import CSV with a header row containing at least a phone column. */
export function parseContactImportCsv(text: string, maxRows = 2000): ParsedImport {
  const table = parseCsv(text);
  if (!table.length) return { rows: [], invalid: 0 };
  const header = table[0].map((h) => h.trim().toLowerCase());
  const phoneIdx = header.findIndex((h) => ["phone", "mobile", "number", "whatsapp", "contact"].includes(h));
  const nameIdx = header.findIndex((h) => ["name", "customer", "customer name"].includes(h));
  const tagsIdx = header.findIndex((h) => ["tags", "tag", "segment"].includes(h));
  const hasHeader = phoneIdx !== -1;
  const dataRows = (hasHeader ? table.slice(1) : table).slice(0, maxRows);

  const seen = new Set<string>();
  const rows: ParsedImport["rows"] = [];
  let invalid = 0;
  for (const cells of dataRows) {
    const phone = normalizeImportPhone(cells[hasHeader ? phoneIdx : 1] ?? cells[0] ?? "");
    if (!phone || seen.has(phone)) { invalid += 1; continue; }
    seen.add(phone);
    const name = (nameIdx !== -1 ? cells[nameIdx] : hasHeader ? "" : cells[0])?.trim() || null;
    const tags = tagsIdx !== -1
      ? (cells[tagsIdx] ?? "").split(/[;|]/).map((t) => t.trim()).filter(Boolean).slice(0, 10)
      : [];
    rows.push({ name, phone, tags });
  }
  return { rows, invalid };
}
