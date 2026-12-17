import { describe, expect, it } from "vitest";
import {
  ACCEPTED_EXTENSIONS,
  ACCEPT_ATTRIBUTE,
  fileExtension,
  fileKind,
  isAcceptedFileName,
  looksBinary,
} from "./file-extract";

describe("fileExtension", () => {
  it("returns the lowercase extension", () => {
    expect(fileExtension("Report.PDF")).toBe("pdf");
    expect(fileExtension("notes.final.md")).toBe("md");
  });

  it("returns an empty string when there is no extension", () => {
    expect(fileExtension("README")).toBe("");
  });
});

describe("fileKind", () => {
  it("classifies PDFs", () => {
    expect(fileKind("paper.pdf")).toBe("pdf");
  });

  it("classifies spreadsheets", () => {
    expect(fileKind("budget.xlsx")).toBe("sheet");
    expect(fileKind("old.xls")).toBe("sheet");
    expect(fileKind("data.ods")).toBe("sheet");
  });

  it("classifies Word documents", () => {
    expect(fileKind("essay.docx")).toBe("word");
  });

  it("treats unknown and text extensions as text", () => {
    expect(fileKind("notes.md")).toBe("text");
    expect(fileKind("archive.zip")).toBe("text");
    expect(fileKind("README")).toBe("text");
  });
});

describe("accept configuration", () => {
  it("includes the documented formats", () => {
    for (const extension of ["pdf", "xlsx", "xls", "ods", "docx", "md", "json", "csv"]) {
      expect(ACCEPTED_EXTENSIONS).toContain(extension);
    }
  });

  it("builds a dotted accept attribute", () => {
    expect(ACCEPT_ATTRIBUTE).toContain(".pdf");
    expect(ACCEPT_ATTRIBUTE).toContain(".docx");
    expect(ACCEPT_ATTRIBUTE.split(",").every((entry) => entry.startsWith("."))).toBe(true);
  });
});

describe("isAcceptedFileName", () => {
  it("accepts supported documents", () => {
    for (const name of ["paper.pdf", "budget.XLSX", "notes.docx", "readme.md", "data.csv", "main.ts"]) {
      expect(isAcceptedFileName(name)).toBe(true);
    }
  });

  it("rejects binary and unknown files", () => {
    for (const name of ["photo.png", "archive.zip", "app.exe", "README", "song.mp3"]) {
      expect(isAcceptedFileName(name)).toBe(false);
    }
  });
});

describe("looksBinary", () => {
  it("flags content with NUL bytes", () => {
    expect(looksBinary("hello\u0000world")).toBe(true);
  });

  it("flags a high share of control or replacement characters", () => {
    expect(looksBinary("\u0001\u0002\u0003\uFFFD\uFFFD\uFFFDabc")).toBe(true);
  });

  it("accepts normal text, including tabs, newlines and unicode", () => {
    expect(looksBinary("Normal text\twith tabs\nand newlines")).toBe(false);
    expect(looksBinary("Urdu: یہ ایک دستاویز ہے۔ Emoji: 🚀")).toBe(false);
  });

  it("accepts empty input", () => {
    expect(looksBinary("")).toBe(false);
  });
});
