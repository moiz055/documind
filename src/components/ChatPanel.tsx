"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { ChatMessage } from "@/lib/types";
import type { AnswerMode, EngineState, LlmState } from "./DocuMindApp";
import { FileTag } from "./FileTag";
import { Highlight } from "./Highlight";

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
  { icon: "spark", label: "Summarize the main points" },
  { icon: "shield", label: "What are the key risks?" },
  { icon: "list", label: "List the action items" },
];

function SuggestionIcon({ name }: { name: string }) {
  if (name === "shield") {
    return (
      <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M12 3l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z" />
        <path d="M9 12l2 2 4-4" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "list") {
    return (
      <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M9 6h11M9 12h11M9 18h11" />
        <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15M13 5l7 7-7 7" />
    </svg>
  );
}

function SparkMark() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M19 15l.9 2.6L22.5 18.5l-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z" />
    </svg>
  );
}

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
      // Do not send while an IME (e.g. Urdu or Chinese input) is composing.
      if (event.nativeEvent.isComposing) return;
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
              <SparkMark />
            </div>
            <h2>Ask across your documents</h2>
            <p>
              Add a few sources, then ask a question. DocuMind finds the most relevant
              passages and answers with citations.
            </p>
            <div className="suggestion-row">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.label}
                  type="button"
                  className="chip"
                  onClick={() => setInput(suggestion.label)}
                  disabled={!canAsk}
                  title={canAsk ? undefined : "Add a document first"}
                >
                  <SuggestionIcon name={suggestion.icon} />
                  {suggestion.label}
                </button>
              ))}
            </div>
            <ol className="how-it-works">
              <li>
                <span className="step-number">1</span>
                <span>Your documents are split into overlapping passages.</span>
              </li>
              <li>
                <span className="step-number">2</span>
                <span>Passages and questions are embedded locally with all-MiniLM-L6-v2.</span>
              </li>
              <li>
                <span className="step-number">3</span>
                <span>The closest passages are ranked and answered with citations.</span>
              </li>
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
            <article key={message.id} className={`msg msg-assistant ${message.weak ? "is-weak" : ""}`}>
              <div className="msg-head">
                <span className="msg-avatar" aria-hidden="true">
                  <SparkMark />
                </span>
                <span className="msg-author">DocuMind</span>
                {message.mode && (
                  <span className={`badge ${message.mode === "llm" ? "badge-llm" : "badge-local"}`}>
                    {message.mode === "llm"
                      ? "Gemini"
                      : message.mode === "summary"
                        ? "Local summary"
                        : "Local extractive"}
                  </span>
                )}
              </div>
              <p className="msg-text">{message.text}</p>
              {message.weak && (
                <p className="msg-hint">
                  No direct answer found - this is the closest passage. Try rephrasing the
                  question or adding more documents.
                </p>
              )}
              {message.citations && message.citations.length > 0 && (
                <div className="answer-sources">
                  <p className="sources-label">
                    {message.citations.length === 1 ? "Source" : `Sources (${message.citations.length})`}
                  </p>
                  <ul>
                    {message.citations.map((citation, index) => (
                      <li key={`${citation.docName}-${index}`}>
                        <div className="citation-head">
                          <FileTag name={citation.docName} />
                          <strong title={citation.docName}>{citation.docName}</strong>
                          {typeof citation.score === "number" && (
                            <span className="score" title="Relevance to the question">
                              <span
                                className="score-bar"
                                style={{ width: `${Math.round(Math.min(1, Math.max(0, citation.score)) * 100)}%` }}
                              />
                              {Math.round(citation.score * 100)}%
                            </span>
                          )}
                        </div>
                        <p className="citation-snippet">
                          <Highlight text={citation.snippet} query={message.query} />
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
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
        <div className="composer-box">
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
            className="send-button"
            onClick={submit}
            disabled={!input.trim() || asking || !canAsk}
            aria-label="Ask"
            title="Ask (Enter)"
          >
            {asking ? <span className="send-spinner" aria-hidden="true" /> : <SendIcon />}
          </button>
        </div>
        <p className="composer-hint">Enter to send · Shift+Enter for a new line</p>
      </div>
    </section>
  );
}
