"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { Doc } from "@/lib/types";

const MAX_DOC_CHARS = 200_000;

interface DocumentPanelProps {
  docs: Doc[];
  chunkCounts: Map<string, number>;
  onAdd: (name: string, text: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 16h4" strokeLinecap="round" />
    </svg>
  );
}

export function DocumentPanel({ docs, chunkCounts, onAdd, onRemove, onClear }: DocumentPanelProps) {
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function handlePasteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (text.length > MAX_DOC_CHARS) {
      setError(`That text is too long (${text.length.toLocaleString()} characters). The limit is ${MAX_DOC_CHARS.toLocaleString()}.`);
      return;
    }
    onAdd(name.trim() || `Note ${docs.length + 1}`, text);
    setDraft("");
    setName("");
    setError(null);
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setError(null);
    for (const file of files) {
      if (file.size > MAX_DOC_CHARS) {
        setError(`${file.name} is too large. The limit is ${MAX_DOC_CHARS.toLocaleString()} characters.`);
        continue;
      }
      try {
        const text = await file.text();
        if (!text.trim()) {
          setError(`${file.name} appears to be empty.`);
          continue;
        }
        onAdd(file.name, text);
      } catch {
        setError(`Could not read ${file.name}.`);
      }
    }
  }

  return (
    <section className="panel sources-panel" aria-label="Documents">
      <div className="panel-head">
        <h2>
          Sources <span className="count-badge">{docs.length}</span>
        </h2>
        {docs.length > 0 && (
          <button type="button" className="link-button" onClick={onClear}>
            Clear all
          </button>
        )}
      </div>

      <form className="add-form" onSubmit={handlePasteSubmit}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Paste notes, an article, a README or a report..."
          rows={4}
          aria-label="Document text"
        />
        <div className="add-row">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Name (optional)"
            aria-label="Document name"
            maxLength={80}
          />
          <button type="submit" className="button button-primary" disabled={!draft.trim()}>
            Add text
          </button>
        </div>
        <label className="file-button">
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.ts,.tsx,.js,.jsx,.py,.html,.css,.yml,.yaml"
            onChange={handleFiles}
          />
          <FileIcon />
          Upload text files
        </label>
        <p className="field-hint">Text-based files only. Nothing is uploaded to a server.</p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>

      <ul className="doc-list">
        {docs.length === 0 && (
          <li className="doc-empty">
            No documents yet. Paste some text or upload a file to get started.
          </li>
        )}
        {docs.map((doc) => (
          <li key={doc.id} className="doc-item">
            <span className="doc-icon" aria-hidden="true">
              <FileIcon />
            </span>
            <span className="doc-info">
              <strong title={doc.name}>{doc.name}</strong>
              <span>
                {doc.text.length.toLocaleString()} chars · {chunkCounts.get(doc.id) ?? 0} chunks
              </span>
            </span>
            <button
              type="button"
              className="icon-button"
              onClick={() => onRemove(doc.id)}
              aria-label={`Remove ${doc.name}`}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <p className="panel-footnote">
        Documents stay in this browser (local storage). Only the passages needed to answer a
        question leave your device, and only when AI answers are enabled.
      </p>
    </section>
  );
}
