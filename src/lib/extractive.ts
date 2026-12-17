import { splitSentences } from "./chunk";
import { queryTerms, termMatches, tokenize } from "./similarity";
import type { AnswerCitation, Chunk, RankedChunk } from "./types";

export interface ExtractedAnswer {
  text: string;
  weak: boolean;
  citations: AnswerCitation[];
}

interface Candidate {
  sentence: string;
  chunk: RankedChunk;
  chunkRank: number;
  sentenceIndex: number;
  score: number;
}

/** Count of letters and digits, ignoring punctuation and spaces. */
function contentLength(sentence: string): number {
  return (sentence.match(/[\p{L}\p{N}]/gu) ?? []).length;
}

function substantiveSentences(text: string): string[] {
  return splitSentences(text).filter((sentence) => contentLength(sentence) >= 20);
}

/** True when the question asks for an overview rather than a specific fact. */
export function isSummaryRequest(question: string): boolean {
  const normalized = question.toLowerCase();
  return /\b(summar|overview|main points|key points|tl;?dr|gist)\b/.test(normalized) ||
    /\bwhat is (this|the) (document|file|pdf|text) about\b/.test(normalized);
}

/**
 * A short extractive summary: the opening sentences of each document,
 * at most two per document. Needs no embeddings, so it also works
 * while the model is still loading.
 */
export function summarizeDocuments(chunks: Chunk[], maxSentences = 5): ExtractedAnswer {
  const sentences: string[] = [];
  const citations: AnswerCitation[] = [];
  const perDoc = new Map<string, number>();
  const citedDocs = new Set<string>();

  for (const chunk of chunks) {
    if (sentences.length >= maxSentences) break;
    const used = perDoc.get(chunk.docId) ?? 0;
    if (used >= 2) continue;
    const sentence = substantiveSentences(chunk.text)[0];
    if (!sentence) continue;
    sentences.push(sentence);
    perDoc.set(chunk.docId, used + 1);
    if (!citedDocs.has(chunk.docId)) {
      citedDocs.add(chunk.docId);
      citations.push({
        docName: chunk.docName,
        snippet: chunk.text.length > 320 ? `${chunk.text.slice(0, 317)}...` : chunk.text,
      });
    }
  }

  return { text: sentences.join(" "), weak: false, citations };
}

function toCitation(chunk: RankedChunk): AnswerCitation {
  return {
    docName: chunk.docName,
    snippet: chunk.text.length > 320 ? `${chunk.text.slice(0, 317)}...` : chunk.text,
    score: chunk.score,
  };
}

/**
 * Build an answer from the retrieved chunks without a language model:
 * rank individual sentences by query-term overlap and return the best few.
 */
export function extractiveAnswer(
  question: string,
  ranked: RankedChunk[],
  maxSentences = 3,
): ExtractedAnswer {
  if (ranked.length === 0) return { text: "", weak: false, citations: [] };

  const terms = new Set(queryTerms(question));
  const candidates: Candidate[] = [];

  ranked.forEach((chunk, chunkRank) => {
    splitSentences(chunk.text).forEach((sentence, sentenceIndex) => {
      if (contentLength(sentence) < 20) return;
      const tokens = tokenize(sentence);
      let overlap = 0;
      for (const term of terms) {
        if (tokens.some((token) => termMatches(token, term))) overlap += 1;
      }
      if (overlap === 0) return;
      const score =
        overlap / Math.sqrt(tokens.length) +
        0.35 * chunk.score -
        0.04 * sentenceIndex -
        0.02 * chunkRank;
      candidates.push({ sentence, chunk, chunkRank, sentenceIndex, score });
    });
  });

  if (candidates.length === 0) {
    // No sentence shares a term with the question: show the opening of the
    // closest chunk instead of a useless fragment like "12.".
    for (const chunk of ranked) {
      const sentences = substantiveSentences(chunk.text);
      if (sentences.length > 0) {
        return {
          text: sentences.slice(0, 2).join(" "),
          weak: true,
          citations: [toCitation(chunk)],
        };
      }
    }
    const top = ranked[0];
    return {
      text: top.text.slice(0, 280),
      weak: true,
      citations: [toCitation(top)],
    };
  }

  candidates.sort((a, b) => b.score - a.score);

  const selected: Candidate[] = [];
  const seen = new Set<string>();
  const bestScore = candidates[0].score;
  for (const candidate of candidates) {
    // Skip sentences that are far weaker than the best match; they add noise.
    if (selected.length > 0 && candidate.score < bestScore * 0.6) break;
    const key = candidate.sentence.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(candidate);
    if (selected.length >= maxSentences) break;
  }

  // Present sentences in document order so the answer reads naturally.
  selected.sort((a, b) => a.chunkRank - b.chunkRank || a.sentenceIndex - b.sentenceIndex);

  const citations: AnswerCitation[] = [];
  const cited = new Set<string>();
  for (const candidate of selected) {
    if (cited.has(candidate.chunk.id)) continue;
    cited.add(candidate.chunk.id);
    citations.push(toCitation(candidate.chunk));
  }

  return {
    text: selected.map((c) => c.sentence).join(" "),
    weak: false,
    citations,
  };
}
