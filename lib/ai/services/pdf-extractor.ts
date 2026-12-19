const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 100_000;

export async function extractPdfText(file: File) {
  if (file.size > MAX_PDF_BYTES) throw new Error("PDF exceeds the 5 MiB upload limit.");
  if (file.size < 12) throw new Error("This PDF file is too small to be valid.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = new TextDecoder().decode(bytes.subarray(0, 5));
  const tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 2048)));
  if (header !== "%PDF-" || !tail.includes("%%EOF")) throw new Error("The uploaded file is not a valid PDF.");
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true, isEvalSupported: false } as Parameters<typeof pdfjs.getDocument>[0]);
    const document = await task.promise;
    const pages: string[] = [];
    let length = 0;
    for (let pageNo = 1; pageNo <= document.numPages; pageNo += 1) {
      const page = await document.getPage(pageNo);
      const content = await page.getTextContent();
      const text = content.items.map((item) => "str" in item ? item.str : "").join(" ").replace(/\s+/g, " ").trim();
      length += text.length;
      if (length > MAX_EXTRACTED_CHARS) throw new Error("PDF extracted text exceeds the 100,000 character limit.");
      if (text) pages.push(text);
    }
    const extracted = pages.join("\n\n").trim();
    if (!extracted) throw new Error("No embedded text was found. Scanned PDFs are not supported because OCR is not enabled.");
    return extracted;
  } catch (error) {
    if (error instanceof Error && (error.message.includes("limit") || error.message.includes("embedded text"))) throw error;
    throw new Error("Unable to read this PDF. Check that it is not malformed or password protected.");
  }
}
