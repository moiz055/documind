export interface ChunkOptions {
  /** Maximum characters per chunk. */
  maxChars?: number;
  /** Characters of the previous chunk repeated at the start of the next one. */
  overlapChars?: number;
}

export const DEFAULT_MAX_CHARS = 900;
export const DEFAULT_OVERLAP_CHARS = 160;

/** Normalize line endings and whitespace without changing the words. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split text into sentence-ish segments, keeping paragraphs without punctuation whole. */
export function splitSentences(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  const parts = normalized
    .split(/(?<=[.!?])\s+|\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  // Re-attach list markers ("12.", "a)", "iv.") and abbreviations ("e.g.", "Dr.")
  // to the sentence they belong to, so numbered documents do not produce
  // fragments like "12." and "e.g." does not end a sentence.
  const marker = /^(\d{1,3}|[ivxlcdm]{1,6}|[a-z])[.)]$/i;
  const abbreviation = /(?:^|\s)(?:e\.g|i\.e|etc|vs|mr|mrs|ms|dr|prof|sr|jr|fig|no|approx|al|inc|ltd|[a-z])\.$/i;
  const merged: string[] = [];
  for (const part of parts) {
    const previous = merged[merged.length - 1];
    if (previous !== undefined && (marker.test(previous) || abbreviation.test(previous))) {
      merged[merged.length - 1] = `${previous} ${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged;
}

function hardSplit(segment: string, maxChars: number): string[] {
  if (segment.length <= maxChars) return [segment];
  const pieces: string[] = [];
  for (let i = 0; i < segment.length; i += maxChars) {
    pieces.push(segment.slice(i, i + maxChars).trim());
  }
  return pieces.filter(Boolean);
}

/**
 * Split a document into overlapping chunks that are each at most `maxChars` long.
 * Every sentence of the input appears in at least one chunk.
 */
export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = options.overlapChars ?? DEFAULT_OVERLAP_CHARS;
  if (maxChars <= 0) throw new Error("maxChars must be positive");
  const overlap = Math.max(0, Math.min(overlapChars, Math.floor(maxChars / 2)));

  const segments = splitSentences(text).flatMap((s) => hardSplit(s, maxChars));
  if (segments.length === 0) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < segments.length) {
    let end = start;
    let length = 0;
    while (end < segments.length) {
      const addition = (end === start ? 0 : 1) + segments[end].length;
      if (end > start && length + addition > maxChars) break;
      length += addition;
      end += 1;
    }
    chunks.push(segments.slice(start, end).join(" "));
    if (end >= segments.length) break;

    // Rewind so the next chunk repeats the tail of this one, but always make progress.
    let next = end;
    let tailLength = 0;
    while (next > start + 1) {
      const addition = (next < end ? 1 : 0) + segments[next - 1].length;
      if (tailLength + addition > overlap) break;
      tailLength += addition;
      next -= 1;
    }
    start = next;
  }

  return chunks.filter((chunk) => chunk.trim().length > 0);
}
