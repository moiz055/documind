import { cosineSimilarity, keywordScore } from "./similarity";
import type { Chunk, EmbeddedChunk, RankedChunk } from "./types";

export const DEFAULT_TOP_K = 5;

/** Rank chunks by cosine similarity to the query vector. */
export function rankChunks(
  queryVector: ArrayLike<number>,
  chunks: EmbeddedChunk[],
  k: number = DEFAULT_TOP_K,
): RankedChunk[] {
  return chunks
    .map((chunk) => ({
      id: chunk.id,
      docId: chunk.docId,
      docName: chunk.docName,
      index: chunk.index,
      text: chunk.text,
      score: cosineSimilarity(queryVector, chunk.vector),
    }))
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Rank chunks lexically when embeddings are unavailable. */
export function rankChunksByKeyword(
  query: string,
  chunks: Chunk[],
  k: number = DEFAULT_TOP_K,
): RankedChunk[] {
  return chunks
    .map((chunk) => ({ ...chunk, score: keywordScore(query, chunk.text) }))
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
