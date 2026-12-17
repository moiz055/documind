import type { FeatureExtractionPipeline } from "@huggingface/transformers";

export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

export interface ModelProgress {
  status: string;
  file?: string;
  progress?: number;
}

let pipelinePromise: Promise<FeatureExtractionPipeline> | null = null;
let progressListener: ((progress: ModelProgress) => void) | undefined;

/**
 * Load the sentence-embedding model once. transformers.js caches the model
 * files in the browser, so this is only slow on the very first visit.
 */
export function loadEmbedder(onProgress?: (progress: ModelProgress) => void): Promise<FeatureExtractionPipeline> {
  if (onProgress) progressListener = onProgress;
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowLocalModels = false;
      return pipeline("feature-extraction", EMBEDDING_MODEL, {
        dtype: "q8",
        progress_callback: (event: { status?: string; file?: string; progress?: number }) => {
          progressListener?.({
            status: event.status ?? "progress",
            file: event.file,
            progress: event.progress,
          });
        },
      });
    })();
    pipelinePromise.catch(() => {
      // Allow a later retry instead of caching the failure forever.
      pipelinePromise = null;
    });
  }
  return pipelinePromise;
}

/** Embed texts into normalized 384-dimensional vectors. */
export async function embedTexts(texts: string[]): Promise<Float32Array[]> {
  if (texts.length === 0) return [];
  const embedder = await loadEmbedder();
  const output = await embedder(texts, { pooling: "mean", normalize: true });
  const rows = output.tolist() as number[][];
  return rows.map((row) => Float32Array.from(row));
}
