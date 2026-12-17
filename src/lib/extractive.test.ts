import { describe, expect, it } from "vitest";
import { extractiveAnswer } from "./extractive";
import type { RankedChunk } from "./types";

function ranked(id: string, text: string, score: number): RankedChunk {
  return { id, docId: "doc", docName: "handbook.md", index: Number(id), text, score };
}

describe("extractiveAnswer", () => {
  const chunks = [
    ranked(
      "0",
      "Our refund policy allows returns within 30 days of delivery. Opened items need a quality check. Contact support to start a return.",
      0.8,
    ),
    ranked("1", "Shipping is handled by courier partners across Pakistan.", 0.4),
  ];

  it("returns the sentence that matches the question", () => {
    const answer = extractiveAnswer("What is the refund policy?", chunks);
    expect(answer.text.toLowerCase()).toContain("refund policy");
    expect(answer.weak).toBe(false);
    expect(answer.citations[0].docName).toBe("handbook.md");
  });

  it("joins several sentences when they are all relevant", () => {
    const answer = extractiveAnswer("How do I return an item and contact support?", chunks, 3);
    expect(answer.text.split(".").length).toBeGreaterThan(2);
  });

  it("falls back to the closest passage when nothing matches", () => {
    const answer = extractiveAnswer("What is the capital of France?", chunks);
    expect(answer.weak).toBe(true);
    expect(answer.text.length).toBeGreaterThan(0);
    expect(answer.citations).toHaveLength(1);
  });

  it("handles empty retrieval results", () => {
    expect(extractiveAnswer("anything", [])).toEqual({ text: "", weak: false, citations: [] });
  });
});
