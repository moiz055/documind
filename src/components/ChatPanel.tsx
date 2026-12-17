"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { ChatMessage } from "@/lib/types";
import type { AnswerMode, EngineState, LlmState } from "./DocuMindApp";

interface ChatPanelProps {
  messages: ChatMessage[];
  asking: boolean;
  engine: EngineState;
  llm: LlmState;
  answerMode: AnswerMode;
  onAnswerModeChange: (mode: AnswerMode) => void;
  onAsk: (question: string) => void;
  canAsk: boolean;
  docCount: number;
}

const SUGGESTIONS = [
  "Summarize the main points",
  "What are the key risks?",
  "List the action items",
];

export function ChatPanel({
  messages,
  asking,
  engine,
  llm,
  answerMode,
  onAnswerModeChange,
  onAsk,
  canAsk,
  docCount,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, asking]);

  function submit() {
    const question = input.trim();
    if (!question || asking || !canAsk) return;
    onAsk(question);
    setInput("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <section className="panel chat-panel" aria-label="Ask your documents">
      <div className="chat-head">
        <div className="chat-modes" role="group" aria-label="Answer mode">
          <button
            type="button"
            className={`mode-button ${answerMode === "local" ? "is-active" : ""}`}
            onClick={() => onAnswerModeChange("local")}
          >
            Local answers
          </button>
          <button
            type="button"
            className={`mode-button ${answerMode === "llm" ? "is-active" : ""}`}
            onClick={() => onAnswerModeChange("llm")}
            disabled={!llm.available}
            title={llm.available ? `AI answers with ${llm.model ?? "Gemini"}` : "Add GEMINI_API_KEY on the server to enable AI answers"}
          >
            AI answers {llm.available ? "" : "(needs key)"}
          </button>
        </div>
        <span className="chat-mode-hint">
          {answerMode === "llm" && llm.available
            ? `Gemini writes the answer from the retrieved passages (${llm.model ?? "gemini"}).`
            : "Answers are extracted locally from the retrieved passages."}
        </span>
      </div>

      <div className="chat-messages" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className="empty-state">
            <div className="empty-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
                <path d="M19 15l.9 2.6L22.5 18.5l-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z" />
              </svg>
            </div>
            <h2>Ask across your documents</h2>
            <p>
              Add a few sources on the left, then ask a question. DocuMind finds the most
              relevant passages and answers with citations.
            </p>
            <div className="suggestion-row">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="chip"
                  onClick={() => setInput(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <ol className="how-it-works">
              <li>Chunk your documents into overlapping passages.</li>
              <li>Embed the passages and your question locally with all-MiniLM-L6-v2.</li>
              <li>Rank by cosine similarity, then answer with citations.</li>
            </ol>
          </div>
        )}

        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="msg msg-user">
              <p>{message.text}</p>
            </div>
          ) : message.mode === "note" ? (
            <p key={message.id} className="msg-note">
              {message.text}
            </p>
          ) : (
            <article key={message.id} className="msg msg-assistant">
              <div className="msg-head">
                <span className="msg-author">DocuMind</span>
                {message.mode && (
                  <span className={`badge ${message.mode === "llm" ? "badge-llm" : "badge-local"}`}>
                    {message.mode === "llm" ? "Gemini" : "Local extractive"}
                  </span>
                )}
              </div>
              <p className="msg-text">{message.text}</p>
              {message.weak && (
                <p className="msg-hint">
                  Closest passage only - no direct answer was found. Try rephrasing the question
                  or adding more documents.
                </p>
              )}
              {message.citations && message.citations.length > 0 && (
                <details className="citations">
                  <summary>
                    {message.citations.length} source{message.citations.length > 1 ? "s" : ""}
                  </summary>
                  <ul>
                    {message.citations.map((citation, index) => (
                      <li key={`${citation.docName}-${index}`}>
                        <div className="citation-head">
                          <strong>{citation.docName}</strong>
                          <span className="score">
                            <span
                              className="score-bar"
                              style={{ width: `${Math.round(Math.min(1, Math.max(0, citation.score)) * 100)}%` }}
                            />
                            {Math.round(citation.score * 100)}%
                          </span>
                        </div>
                        <p>{citation.snippet}</p>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          ),
        )}

        {asking && (
          <div className="msg msg-assistant typing" aria-label="DocuMind is thinking">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
          </div>
        )}
      </div>

      <div className="composer">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            docCount === 0
              ? "Add a document first..."
              : engine.status === "loading"
                ? "Ask something - your question will be embedded once the model loads..."
                : "Ask a question about your documents..."
          }
          rows={2}
          disabled={!canAsk || asking}
          aria-label="Question"
        />
        <button
          type="button"
          className="button button-primary send-button"
          onClick={submit}
          disabled={!input.trim() || asking || !canAsk}
        >
          {asking ? "Thinking..." : "Ask"}
        </button>
      </div>
      <p className="composer-hint">Enter to send · Shift+Enter for a new line</p>
    </section>
  );
}
