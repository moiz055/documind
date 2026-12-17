export interface Doc {
  id: string;
  name: string;
  text: string;
  addedAt: number;
}

export interface Chunk {
  id: string;
  docId: string;
  docName: string;
  index: number;
  text: string;
}

export interface EmbeddedChunk extends Chunk {
  vector: Float32Array;
}

export interface RankedChunk extends Chunk {
  score: number;
}

export interface AnswerCitation {
  docName: string;
  snippet: string;
  score?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  mode?: "extractive" | "llm" | "note" | "summary";
  weak?: boolean;
  query?: string;
  citations?: AnswerCitation[];
}
