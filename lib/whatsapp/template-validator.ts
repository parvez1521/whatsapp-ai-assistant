export class TemplateParameterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateParameterError";
  }
}

export type TemplateHeaderParam =
  | { type: "text"; text: string }
  | { type: "image" | "video" | "document"; link: string; filename?: string };

export type TemplateButtonParam = {
  index: number;
  subType: "url";
  text: string;
};

export type SuppliedTemplateParams = {
  header?: TemplateHeaderParam | null;
  body?: string[];
  buttons?: TemplateButtonParam[];
};

export type MetaSendComponent =
  | {
      type: "header";
      parameters: Array<
        | { type: "text"; text: string }
        | { type: "image"; image: { link: string } }
        | { type: "video"; video: { link: string } }
        | { type: "document"; document: { link: string; filename?: string } }
      >;
    }
  | {
      type: "body";
      parameters: Array<{ type: "text"; text: string }>;
    }
  | {
      type: "button";
      sub_type: "url";
      index: string;
      parameters: Array<{ type: "text"; text: string }>;
    };

type CatalogComponent = {
  type?: string;
  format?: string;
  text?: string;
  buttons?: Array<{ type?: string; url?: string; text?: string }>;
};

const PLACEHOLDER_RE = /\{\{(\d+)\}\}/g;

function extractPlaceholderIndices(text: string | undefined): number[] {
  if (!text) return [];
  const indices: number[] = [];
  for (const match of text.matchAll(PLACEHOLDER_RE)) {
    indices.push(Number(match[1]));
  }
  return indices;
}

function assertNonEmptyText(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new TemplateParameterError(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function assertValidMediaLink(link: unknown, label: string): string {
  const trimmed = assertNonEmptyText(link, label);
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new TemplateParameterError(`${label} must be a valid URL.`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new TemplateParameterError(`${label} must use http or https.`);
  }
  return trimmed;
}

export function validateAndBuildTemplateComponents(
  catalogComponentsRaw: unknown,
  supplied: SuppliedTemplateParams = {},
): MetaSendComponent[] {
  if (!Array.isArray(catalogComponentsRaw)) {
    throw new TemplateParameterError("Template catalog components must be an array.");
  }

  const catalogComponents = catalogComponentsRaw as CatalogComponent[];
  const result: MetaSendComponent[] = [];

  const headerComp = catalogComponents.find((c) => c.type?.toUpperCase() === "HEADER");
  if (headerComp) {
    const format = (headerComp.format || "TEXT").toUpperCase();
    if (format === "TEXT") {
      const indices = extractPlaceholderIndices(headerComp.text);
      if (indices.length > 1 || (indices.length === 1 && indices[0] !== 1)) {
        throw new TemplateParameterError("Template header supports at most one {{1}} placeholder.");
      }
      if (indices.length === 1) {
        if (!supplied.header || supplied.header.type !== "text") {
          throw new TemplateParameterError("Header requires a text parameter.");
        }
        result.push({
          type: "header",
          parameters: [{ type: "text", text: assertNonEmptyText(supplied.header.text, "Header text parameter") }],
        });
      } else if (supplied.header) {
        throw new TemplateParameterError("Extra header parameter supplied for static header.");
      }
    } else if (format === "IMAGE" || format === "VIDEO" || format === "DOCUMENT") {
      const expectedType = format.toLowerCase() as "image" | "video" | "document";
      if (!supplied.header || supplied.header.type !== expectedType) {
        throw new TemplateParameterError(`Header requires a ${expectedType} media parameter.`);
      }
      const link = assertValidMediaLink(supplied.header.link, `Header ${expectedType} link`);
      if (expectedType === "image") {
        result.push({ type: "header", parameters: [{ type: "image", image: { link } }] });
      } else if (expectedType === "video") {
        result.push({ type: "header", parameters: [{ type: "video", video: { link } }] });
      } else {
        result.push({
          type: "header",
          parameters: [
            {
              type: "document",
              document: {
                link,
                ...(supplied.header.filename?.trim() ? { filename: supplied.header.filename.trim() } : {}),
              },
            },
          ],
        });
      }
    } else if (supplied.header) {
      throw new TemplateParameterError(`Unsupported header format ${format} for parameters.`);
    }
  } else if (supplied.header) {
    throw new TemplateParameterError("Extra header parameter supplied; template has no header.");
  }

  const bodyComp = catalogComponents.find((c) => c.type?.toUpperCase() === "BODY");
  const bodyIndices = extractPlaceholderIndices(bodyComp?.text);
  const uniqueSorted = [...new Set(bodyIndices)].sort((a, b) => a - b);
  for (let i = 0; i < uniqueSorted.length; i += 1) {
    if (uniqueSorted[i] !== i + 1) {
      throw new TemplateParameterError(`Template body placeholders must be sequential 1..N (missing {{${i + 1}}}).`);
    }
  }
  const expectedBodyCount = uniqueSorted.length;
  const suppliedBody = supplied.body ?? [];
  if (suppliedBody.length !== expectedBodyCount) {
    throw new TemplateParameterError(
      `Body expects ${expectedBodyCount} parameter(s), received ${suppliedBody.length}.`,
    );
  }
  if (expectedBodyCount > 0) {
    result.push({
      type: "body",
      parameters: suppliedBody.map((val, idx) => ({
        type: "text",
        text: assertNonEmptyText(val, `Body parameter {{${idx + 1}}}`),
      })),
    });
  }

  const buttonsComp = catalogComponents.find((c) => c.type?.toUpperCase() === "BUTTONS");
  const expectedUrlButtonIndices = new Set<number>();
  if (buttonsComp && Array.isArray(buttonsComp.buttons)) {
    buttonsComp.buttons.forEach((btn, idx) => {
      if (btn.type?.toUpperCase() === "URL" && extractPlaceholderIndices(btn.url).length > 0) {
        expectedUrlButtonIndices.add(idx);
      }
    });
  }

  const suppliedButtons = supplied.buttons ?? [];
  const seenButtonIndices = new Set<number>();
  for (const btn of suppliedButtons) {
    if (!expectedUrlButtonIndices.has(btn.index)) {
      throw new TemplateParameterError(`Extra button parameter supplied for button index ${btn.index}.`);
    }
    if (seenButtonIndices.has(btn.index)) {
      throw new TemplateParameterError(`Duplicate button parameter for index ${btn.index}.`);
    }
    seenButtonIndices.add(btn.index);
    result.push({
      type: "button",
      sub_type: "url",
      index: String(btn.index),
      parameters: [{ type: "text", text: assertNonEmptyText(btn.text, `Button ${btn.index} parameter`) }],
    });
  }

  for (const expectedIdx of expectedUrlButtonIndices) {
    if (!seenButtonIndices.has(expectedIdx)) {
      throw new TemplateParameterError(`Missing URL parameter for button index ${expectedIdx}.`);
    }
  }

  return result;
}
