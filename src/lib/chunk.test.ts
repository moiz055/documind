import { describe, expect, it } from "vitest";
import { chunkText, normalizeText, splitSentences } from "./chunk";

const longText = Array.from(
  { length: 40 },
  (_, i) => `Sentence number ${i + 1} talks about topic ${i % 5} and adds a little more detail to the paragraph.`,
).join(" ");

describe("normalizeText", () => {
  it("normalizes line endings and runs of spaces", () => {
    expect(normalizeText("Hello\r\n\r\n\r\nworld  \t again")).toBe("Hello\n\nworld again");
  });
});

describe("splitSentences", () => {
  it("splits on sentence punctuation", () => {
    expect(splitSentences("One thing. Two things! Three?")).toHaveLength(3);
  });

  it("returns an empty list for blank input", () => {
    expect(splitSentences("   \n  ")).toEqual([]);
  });

  it("keeps numbered list markers with their sentence", () => {
    expect(splitSentences("12. Verify the drawer opens. 13. Verify settings.")).toEqual([
      "12. Verify the drawer opens.",
      "13. Verify settings.",
    ]);
  });

  it("keeps letter and roman numeral markers attached", () => {
    expect(splitSentences("a) First item. iv. Fourth item.")).toEqual(["a) First item.", "iv. Fourth item."]);
  });

  it("does not split after common abbreviations", () => {
    expect(splitSentences("Use a tool, e.g. a hammer. Then rest.")).toEqual([
      "Use a tool, e.g. a hammer.",
      "Then rest.",
    ]);
    expect(splitSentences("Dr. Smith arrived. He waited.")).toEqual(["Dr. Smith arrived.", "He waited."]);
    expect(splitSentences("Compare apples vs. oranges. Both are fruit.")).toEqual([
      "Compare apples vs. oranges.",
      "Both are fruit.",
    ]);
  });
});

describe("chunkText", () => {
  it("returns no chunks for empty input", () => {
    expect(chunkText("")).toEqual([]);
  });

  it("keeps short documents in a single chunk", () => {
    const chunks = chunkText("A short note. With two sentences.");
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain("short note");
  });

  it("respects the maximum chunk size", () => {
    const chunks = chunkText(longText, { maxChars: 300, overlapChars: 60 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(300);
  });

  it("covers every sentence of the input", () => {
    const chunks = chunkText(longText, { maxChars: 300, overlapChars: 60 });
    const joined = chunks.join(" ");
    for (let i = 1; i <= 40; i += 1) {
      expect(joined).toContain(`Sentence number ${i} `);
    }
  });

  it("overlaps consecutive chunks", () => {
    const sentences = Array.from({ length: 20 }, (_, i) => `Unique marker ${i} appears exactly here.`);
    const chunks = chunkText(sentences.join(" "), { maxChars: 160, overlapChars: 80 });
    expect(chunks.length).toBeGreaterThan(2);
    let shared = 0;
    for (let i = 1; i < chunks.length; i += 1) {
      const previous = chunks[i - 1].split(" ").slice(-6).join(" ");
      if (chunks[i].includes(previous.split(" ")[0])) shared += 1;
    }
    expect(shared).toBeGreaterThan(0);
  });

  it("hard-splits a single enormous segment", () => {
    const chunks = chunkText("x".repeat(2500), { maxChars: 500 });
    expect(chunks.length).toBe(5);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(500);
  });

  it("rejects an invalid maxChars", () => {
    expect(() => chunkText("hello", { maxChars: 0 })).toThrow();
  });
});
