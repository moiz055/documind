import { describe, expect, it } from "vitest";
import { ACCEPTED_EXTENSIONS, ACCEPT_ATTRIBUTE, fileExtension, fileKind } from "./file-extract";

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
