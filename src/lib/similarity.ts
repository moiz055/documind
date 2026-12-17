const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "had",
  "has",
  "have",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "may",
  "me",
  "might",
  "must",
  "my",
  "no",
  "not",
  "of",
  "on",
  "or",
  "our",
  "should",
  "so",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "to",
  "up",
  "us",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

/** Lowercase word tokens, keeping internal apostrophes and hyphens. */
export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g) ?? [];
}

/** Unique, meaningful query terms. */
export function queryTerms(text: string): string[] {
  return [...new Set(tokenize(text).filter((t) => !STOPWORDS.has(t) && t.length > 1))];
}

/**
 * Whether a passage token matches a query term.
 * Exact matches always count; longer words also match their stem
 * ("returns" ~ "return", "items" ~ "item") to keep retrieval forgiving.
 */
export function termMatches(token: string, term: string): boolean {
  if (token === term) return true;
  if (term.length < 4 || token.length < 4) return false;
  return token.startsWith(term) || term.startsWith(token);
}

/** Cosine similarity between two equal-length vectors. */
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Lexical relevance used when the embedding model is unavailable.
 * Rewards matching query terms (with diminishing returns for repeats)
 * and normalizes by passage length so long chunks do not always win.
 */
export function keywordScore(query: string, passage: string): number {
  const terms = queryTerms(query);
  if (terms.length === 0) return 0;
  const tokens = tokenize(passage);
  if (tokens.length === 0) return 0;

  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);

  let score = 0;
  for (const term of terms) {
    let count = 0;
    for (const [token, tokenCount] of counts) {
      if (termMatches(token, term)) count += tokenCount;
    }
    if (count > 0) score += 1 + Math.log(count);
  }
  return score / Math.sqrt(tokens.length);
}
