import { describe, expect, it } from "vitest";
import { cosineSimilarity, keywordScore, queryTerms, tokenize } from "./similarity";

describe("tokenize", () => {
  it("lowercases and keeps hyphenated and apostrophized words", () => {
    expect(tokenize("Don't stop the well-known thing")).toEqual([
      "don't",
      "stop",
      "the",
      "well-known",
      "thing",
    ]);
  });
});

describe("queryTerms", () => {
  it("drops stopwords, duplicates and single letters", () => {
    expect(queryTerms("What is the refund policy for the order?")).toEqual([
      "refund",
      "policy",
      "order",
    ]);
  });
});

describe("cosineSimilarity", () => {
  it("is 1 for identical vectors", () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
  });

  it("is 0 for orthogonal vectors", () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it("returns 0 for mismatched or empty vectors", () => {
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([], [])).toBe(0);
  });

  it("ignores magnitude", () => {
    expect(cosineSimilarity([1, 1], [5, 5])).toBeCloseTo(1);
  });
});

describe("keywordScore", () => {
  it("scores a matching passage above an unrelated one", () => {
    const query = "refund policy";
    const relevant = keywordScore(query, "Our refund policy allows returns within 30 days.");
    const unrelated = keywordScore(query, "The garden grows tomatoes in summer.");
    expect(relevant).toBeGreaterThan(unrelated);
    expect(unrelated).toBe(0);
  });

  it("returns 0 when the query has no meaningful terms", () => {
    expect(keywordScore("the of and", "anything at all")).toBe(0);
  });

  it("prefers a focused passage over a longer diluted one", () => {
    const query = "shipping cost";
    const focused = keywordScore(query, "Shipping cost is free over Rs 5000.");
    const diluted = keywordScore(
      query,
      "Shipping cost is free over Rs 5000. " + "Filler words about many other unrelated things. ".repeat(30),
    );
    expect(focused).toBeGreaterThan(diluted);
  });
});
