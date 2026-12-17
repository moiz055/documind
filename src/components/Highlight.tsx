import { queryTerms, termMatches } from "@/lib/similarity";

const WORD_PATTERN = /([A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*)/;

/** Render text with the words that match the query wrapped in <mark>. */
export function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query) return <>{text}</>;
  const terms = queryTerms(query);
  if (terms.length === 0) return <>{text}</>;

  const pieces = text.split(WORD_PATTERN);
  return (
    <>
      {pieces.map((piece, index) => {
        // Odd indexes are the captured words, even indexes are separators.
        if (index % 2 === 0) return piece;
        const word = piece.toLowerCase();
        return terms.some((term) => termMatches(word, term)) ? <mark key={index}>{piece}</mark> : piece;
      })}
    </>
  );
}
