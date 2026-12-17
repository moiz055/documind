/** Text extraction for the file types DocuMind accepts. Everything runs in the browser. */

export type FileKind = "pdf" | "sheet" | "word" | "text";

const SHEET_EXTENSIONS = new Set(["xlsx", "xls", "ods"]);
const WORD_EXTENSIONS = new Set(["docx"]);
const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "log",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "html",
  "css",
  "yml",
  "yaml",
  "xml",
  "sql",
  "php",
  "dart",
  "java",
  "c",
  "cpp",
  "h",
  "sh",
  "ps1",
  "env",
]);

/** Every extension the file input accepts, without dots. */
export const ACCEPTED_EXTENSIONS: string[] = [
  "pdf",
  ...SHEET_EXTENSIONS,
  ...WORD_EXTENSIONS,
  ...TEXT_EXTENSIONS,
];

export const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(",");

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function fileKind(name: string): FileKind {
  const extension = fileExtension(name);
  if (extension === "pdf") return "pdf";
  if (SHEET_EXTENSIONS.has(extension)) return "sheet";
  if (WORD_EXTENSIONS.has(extension)) return "word";
  return "text";
}

/** Whether the file type is one the app knows how to read. */
export function isAcceptedFileName(name: string): boolean {
  return ACCEPTED_EXTENSIONS.includes(fileExtension(name));
}

/**
 * Heuristic for content that is not text (e.g. a binary file dropped on the
 * panel): NUL bytes or a high share of control/replacement characters.
 */
export function looksBinary(text: string): boolean {
  if (text.includes("\u0000")) return true;
  const sample = text.slice(0, 4000);
  if (sample.length === 0) return false;
  const control = (sample.match(/[\u0000-\u0008\u000E-\u001F\uFFFD]/g) ?? []).length;
  return control / sample.length > 0.05;
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  // The parser itself is bundled locally; only its worker script comes from the CDN.
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) pages.push(text);
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
  return pages.join("\n\n");
}

async function extractSpreadsheet(file: File): Promise<string> {
  const imported = await import("xlsx");
  const XLSX = (imported.default ?? imported) as typeof import("xlsx");
  const workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
  const sections: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    if (csv) sections.push(`Sheet: ${sheetName}\n${csv}`);
  }
  return sections.join("\n\n");
}

async function extractWord(file: File): Promise<string> {
  const imported = await import("mammoth");
  const mammoth = imported.default ?? imported;
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value;
}

/**
 * Read a file and return its plain text.
 * PDFs, spreadsheets and Word documents are parsed locally with pdf.js, SheetJS and mammoth.
 */
export async function extractTextFromFile(file: File): Promise<string> {
  switch (fileKind(file.name)) {
    case "pdf":
      return extractPdf(file);
    case "sheet":
      return extractSpreadsheet(file);
    case "word":
      return extractWord(file);
    default:
      return file.text();
  }
}
