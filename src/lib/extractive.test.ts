import { describe, expect, it } from "vitest";
import { extractiveAnswer, isSummaryRequest, summarizeDocuments } from "./extractive";
import type { Chunk, RankedChunk } from "./types";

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
    const multi = [
      ranked(
        "0",
        "The refund policy is generous. Our refund policy covers 30 days. Unrelated filler about parking.",
        0.8,
      ),
    ];
    const answer = extractiveAnswer("refund policy", multi, 3);
    expect(answer.text).toContain("generous");
    expect(answer.text).toContain("30 days");
    expect(answer.text).not.toContain("parking");
  });

  it("drops sentences that are much weaker than the best match", () => {
    const mixed = [
      ranked(
        "0",
        "The warranty covers manufacturing defects for 24 months. The parking garage closes at midnight.",
        0.8,
      ),
    ];
    const answer = extractiveAnswer("warranty", mixed);
    expect(answer.text).toContain("warranty");
    expect(answer.text).not.toContain("parking");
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

  it("matches numbered list items and never answers with a bare marker", () => {
    const numbered = [
      ranked(
        "0",
        "12. Verify that tapping the menu opens the navigation drawer. 13. Verify that the settings screen shows the user name.",
        0.7,
      ),
    ];
    const answer = extractiveAnswer("12", numbered);
    expect(answer.weak).toBe(false);
    expect(answer.text).toContain("navigation drawer");
    expect(answer.text.trim()).not.toBe("12.");
  });

  it("uses a substantive opening sentence when nothing matches", () => {
    const fragmentFirst = [ranked("0", "12. Verify the drawer opens cleanly on every screen size.", 0.5)];
    const answer = extractiveAnswer("completely unrelated words here", fragmentFirst);
    expect(answer.weak).toBe(true);
    expect(answer.text.length).toBeGreaterThan(30);
    expect(answer.text).not.toMatch(/^12\.$/);
  });
});

describe("isSummaryRequest", () => {
  it("recognizes summary-style questions", () => {
    expect(isSummaryRequest("Summarize the main points")).toBe(true);
    expect(isSummaryRequest("give me an overview")).toBe(true);
    expect(isSummaryRequest("What is this document about?")).toBe(true);
    expect(isSummaryRequest("tl;dr")).toBe(true);
  });

  it("rejects fact lookups", () => {
    expect(isSummaryRequest("What is the refund policy?")).toBe(false);
    expect(isSummaryRequest("How much does the Team plan cost?")).toBe(false);
  });
});

describe("summarizeDocuments", () => {
  function chunk(id: string, docId: string, docName: string, text: string): Chunk {
    return { id, docId, docName, index: Number(id), text };
  }

  it("takes opening sentences from each document with citations", () => {
    const chunks = [
      chunk("0", "a", "handbook.md", "Nimbus Notes is a note-taking app for small teams. It supports markdown and offline editing."),
      chunk("1", "a", "handbook.md", "Pricing starts at 8 dollars per member. Annual billing saves 20 percent."),
      chunk("2", "b", "security.md", "Notes are encrypted in transit with TLS and at rest with AES-256."),
    ];
    const summary = summarizeDocuments(chunks);
    expect(summary.text).toContain("note-taking app");
    expect(summary.text).toContain("encrypted in transit");
    expect(summary.citations.map((c) => c.docName)).toEqual(["handbook.md", "security.md"]);
    expect(summary.citations[0].score).toBeUndefined();
    expect(summary.weak).toBe(false);
  });

  it("returns nothing for documents without substantive text", () => {
    const summary = summarizeDocuments([chunk("0", "a", "tiny.txt", "1.")]);
    expect(summary.text).toBe("");
  });
});
