"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { chunkText } from "@/lib/chunk";
import { embedTexts, loadEmbedder } from "@/lib/embedder";
import { extractiveAnswer, isSummaryRequest, summarizeDocuments } from "@/lib/extractive";
import { rankChunks, rankChunksByKeyword, DEFAULT_TOP_K } from "@/lib/retrieval";
import { queryTerms } from "@/lib/similarity";
import { loadDocs, saveDocs } from "@/lib/storage";
import type { AnswerCitation, ChatMessage, Chunk, Doc, RankedChunk } from "@/lib/types";
import { ChatPanel } from "./ChatPanel";
import { DocumentPanel } from "./DocumentPanel";

export type EngineState =
  | { status: "loading"; progress?: number }
  | { status: "ready" }
  | { status: "fallback"; detail: string };

export interface LlmState {
  available: boolean;
  model?: string;
}

export type AnswerMode = "local" | "llm";

let idCounter = 0;

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter}`;
}

function toCitation(chunk: RankedChunk): AnswerCitation {
  return {
    docName: chunk.docName,
    snippet: chunk.text.length > 300 ? `${chunk.text.slice(0, 297)}...` : chunk.text,
    score: chunk.score,
  };
}

function EnginePill({ engine, onRetry }: { engine: EngineState; onRetry: () => void }) {
  if (engine.status === "ready") {
    return (
      <span className="status-pill is-ready">
        <span className="status-dot" /> Embeddings ready
      </span>
    );
  }
  if (engine.status === "fallback") {
    return (
      <span className="status-pill is-warning" title={engine.detail}>
        <span className="status-dot" /> Keyword mode
        <button type="button" className="pill-retry" onClick={onRetry}>
          Retry
        </button>
      </span>
    );
  }
  return (
    <span className="status-pill is-loading">
      <span className="status-dot" /> Loading model
      {typeof engine.progress === "number" ? ` ${Math.round(engine.progress)}%` : "..."}
    </span>
  );
}

export function DocuMindApp() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [engine, setEngine] = useState<EngineState>({ status: "loading" });
  const [llm, setLlm] = useState<LlmState>({ available: false });
  const [answerMode, setAnswerMode] = useState<AnswerMode>("local");
  const [storageWarning, setStorageWarning] = useState(false);
  const vectorCache = useRef(new Map<string, Float32Array>());
  const askingRef = useRef(false);

  const chunks = useMemo<Chunk[]>(
    () =>
      docs.flatMap((doc) =>
        chunkText(doc.text).map((text, index) => ({
          id: `${doc.id}:${index}`,
          docId: doc.id,
          docName: doc.name,
          index,
          text,
        })),
      ),
    [docs],
  );

  const chunkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const chunk of chunks) counts.set(chunk.docId, (counts.get(chunk.docId) ?? 0) + 1);
    return counts;
  }, [chunks]);

  useEffect(() => {
    setDocs(loadDocs());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) setStorageWarning(!saveDocs(docs));
  }, [docs, hydrated]);

  useEffect(() => {
    let cancelled = false;
    loadEmbedder((progress) => {
      if (cancelled || progress.status !== "progress" || typeof progress.progress !== "number") return;
      setEngine((current) =>
        current.status === "loading" ? { status: "loading", progress: progress.progress } : current,
      );
    })
      .then(() => {
        if (!cancelled) setEngine({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setEngine({ status: "fallback", detail: error instanceof Error ? error.message : String(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/answer")
      .then((response) => (response.ok ? response.json() : { available: false }))
      .then((data: { available?: boolean; model?: string }) => {
        if (!cancelled) setLlm({ available: Boolean(data.available), model: data.model });
      })
      .catch(() => {
        // The API is optional; local answers keep working without it.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function retryEngine() {
    setEngine({ status: "loading" });
    loadEmbedder((progress) => {
      if (progress.status !== "progress" || typeof progress.progress !== "number") return;
      setEngine((current) =>
        current.status === "loading" ? { status: "loading", progress: progress.progress } : current,
      );
    })
      .then(() => setEngine({ status: "ready" }))
      .catch((error: unknown) => {
        setEngine({ status: "fallback", detail: error instanceof Error ? error.message : String(error) });
      });
  }

  function handleAdd(name: string, text: string) {
    setDocs((current) => [
      ...current,
      { id: newId(), name: name.slice(0, 120), text, addedAt: Date.now() },
    ]);
  }

  function handleRemove(id: string) {
    setDocs((current) => current.filter((doc) => doc.id !== id));
  }

  function handleClear() {
    setDocs([]);
  }

  function appendMessage(message: ChatMessage) {
    setMessages((current) => [...current, message]);
  }

  async function handleAsk(question: string) {
    if (askingRef.current || chunks.length === 0) return;
    askingRef.current = true;
    setAsking(true);
    appendMessage({ id: newId(), role: "user", text: question });

    try {
      if (queryTerms(question).length === 0) {
        appendMessage({
          id: newId(),
          role: "assistant",
          mode: "note",
          text: "Add a few more words to your question so I know what to look for.",
        });
        return;
      }

      // Summary questions do not need retrieval: sample the documents directly.
      if (isSummaryRequest(question)) {
        const summary = summarizeDocuments(chunks);
        if (summary.text) {
          appendMessage({
            id: newId(),
            role: "assistant",
            mode: "summary",
            text: summary.text,
            query: question,
            citations: summary.citations,
          });
          return;
        }
      }

      let ranked: RankedChunk[] = [];
      if (engine.status === "ready") {
        try {
          const missing = chunks.filter((chunk) => !vectorCache.current.has(chunk.id));
          if (missing.length > 0) {
            const vectors = await embedTexts(missing.map((chunk) => chunk.text));
            missing.forEach((chunk, index) => vectorCache.current.set(chunk.id, vectors[index]));
          }
          const [questionVector] = await embedTexts([question]);
          const embedded = chunks.map((chunk) => ({
            ...chunk,
            vector: vectorCache.current.get(chunk.id) as Float32Array,
          }));
          ranked = rankChunks(questionVector, embedded, DEFAULT_TOP_K);
        } catch {
          appendMessage({
            id: newId(),
            role: "assistant",
            mode: "note",
            text: "Embedding failed, so this answer uses keyword search instead.",
          });
          ranked = rankChunksByKeyword(question, chunks, DEFAULT_TOP_K);
        }
      } else {
        ranked = rankChunksByKeyword(question, chunks, DEFAULT_TOP_K);
      }

      if (ranked.length === 0) {
        appendMessage({
          id: newId(),
          role: "assistant",
          mode: "note",
          text: "I couldn't find anything relevant in your documents. Try different wording or add more sources.",
        });
        return;
      }

      if (answerMode === "llm" && llm.available) {
        try {
          const response = await fetch("/api/answer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question,
              context: ranked.map((chunk) => ({ docName: chunk.docName, text: chunk.text })),
            }),
          });
          const data = (await response.json()) as { answer?: string; error?: string };
          if (!response.ok || !data.answer) {
            throw new Error(data.error ?? `Request failed (${response.status})`);
          }
          appendMessage({
            id: newId(),
            role: "assistant",
            mode: "llm",
            text: data.answer,
            query: question,
            citations: ranked.slice(0, 3).map(toCitation),
          });
          return;
        } catch (error) {
          appendMessage({
            id: newId(),
            role: "assistant",
            mode: "note",
            text: `AI answers are unavailable right now (${
              error instanceof Error ? error.message : "request failed"
            }). Showing the local answer instead.`,
          });
        }
      }

      const extracted = extractiveAnswer(question, ranked);
      if (!extracted.text) {
        appendMessage({
          id: newId(),
          role: "assistant",
          mode: "note",
          text: "I couldn't find a matching passage. Try rephrasing the question or adding more documents.",
        });
        return;
      }
      appendMessage({
        id: newId(),
        role: "assistant",
        mode: "extractive",
        text: extracted.text,
        weak: extracted.weak,
        query: question,
        citations: extracted.citations,
      });
    } finally {
      askingRef.current = false;
      setAsking(false);
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h8l4 4v14H6z" />
              <path d="M14 3v4h4M9 12h6M9 16h4" />
              <path d="M18.5 2.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
            </svg>
          </span>
          <div>
            <h1>DocuMind</h1>
            <p>Local-first document intelligence</p>
          </div>
        </div>
        <div className="header-right">
          <EnginePill engine={engine} onRetry={retryEngine} />
          <a
            className="gh-link"
            href="https://github.com/moiz055/documind"
            target="_blank"
            rel="noreferrer"
          >
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>

      <main className={`app-main ${docs.length > 0 ? "has-docs" : ""}`}>
        <DocumentPanel
          docs={docs}
          chunkCounts={chunkCounts}
          onAdd={handleAdd}
          onRemove={handleRemove}
          onClear={handleClear}
          storageWarning={storageWarning}
        />
        <ChatPanel
          messages={messages}
          asking={asking}
          engine={engine}
          llm={llm}
          answerMode={answerMode}
          onAnswerModeChange={setAnswerMode}
          onAsk={handleAsk}
          canAsk={chunks.length > 0}
          docCount={docs.length}
        />
      </main>

      <footer className="app-footer">
        <span>
          Built by{" "}
          <a href="https://github.com/moiz055" target="_blank" rel="noreferrer">
            Abdul Moiz
          </a>
        </span>
        <span className="footer-sep" aria-hidden="true">
          ·
        </span>
        <span>Embeddings run locally with all-MiniLM-L6-v2 via transformers.js</span>
      </footer>
    </div>
  );
}
