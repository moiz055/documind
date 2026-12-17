import { splitSentences } from "./chunk";
import { queryTerms, termMatches, tokenize } from "./similarity";
import type { AnswerCitation, RankedChunk } from "./types";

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
      if (sentence.length < 24) return;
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
    const top = ranked[0];
    const first = splitSentences(top.text)[0] ?? top.text.slice(0, 240);
    return { text: first, weak: true, citations: [toCitation(top)] };
  }

  candidates.sort((a, b) => b.score - a.score);

  const selected: Candidate[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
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
