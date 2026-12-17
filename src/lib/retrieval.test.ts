import { describe, expect, it } from "vitest";
import { rankChunks, rankChunksByKeyword } from "./retrieval";
import type { Chunk, EmbeddedChunk } from "./types";

function embedded(id: string, text: string, vector: number[]): EmbeddedChunk {
  return { id, docId: "doc", docName: "notes.txt", index: Number(id), text, vector: Float32Array.from(vector) };
}

function chunk(id: string, text: string): Chunk {
  return { id, docId: "doc", docName: "notes.txt", index: Number(id), text };
}

describe("rankChunks", () => {
  const chunks = [
    embedded("0", "cats are independent animals", [1, 0, 0]),
    embedded("1", "dogs are loyal companions", [0, 1, 0]),
    embedded("2", "kittens are baby cats", [0.9, 0.1, 0]),
  ];

  it("orders by cosine similarity and keeps the top k", () => {
    const ranked = rankChunks([1, 0, 0], chunks, 2);
    expect(ranked.map((c) => c.id)).toEqual(["0", "2"]);
    expect(ranked[0].score).toBeCloseTo(1);
  });

  it("keeps the closest chunks even when similarity is zero", () => {
    const ranked = rankChunks([0, 0, 1], chunks);
    expect(ranked).toHaveLength(3);
    for (const chunk of ranked) expect(chunk.score).toBe(0);
  });
});

describe("rankChunksByKeyword", () => {
  const chunks = [
    chunk("0", "The refund policy covers unopened items for 30 days."),
    chunk("1", "Shipping takes three to five working days."),
    chunk("2", "Contact support about refunds or damaged parcels."),
  ];

  it("ranks matching chunks and drops unrelated ones", () => {
    const ranked = rankChunksByKeyword("refund policy", chunks, 5);
    expect(ranked.map((c) => c.id)).toContain("0");
    expect(ranked.map((c) => c.id)).not.toContain("1");
    expect(ranked[0].score).toBeGreaterThan(0);
  });

  it("returns an empty list for an empty query", () => {
    expect(rankChunksByKeyword("the and of", chunks)).toEqual([]);
  });
});
