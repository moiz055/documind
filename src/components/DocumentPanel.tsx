"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent } from "react";
import { ACCEPT_ATTRIBUTE, extractTextFromFile, fileExtension, fileKind } from "@/lib/file-extract";
import type { Doc } from "@/lib/types";

const MAX_DOC_CHARS = 200_000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface DocumentPanelProps {
  docs: Doc[];
  chunkCounts: Map<string, number>;
  onAdd: (name: string, text: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 16V4m0 0L7 9m5-5 5 5" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function ExtensionTag({ name }: { name: string }) {
  const extension = fileExtension(name);
  const kind = fileKind(name);
  const label = extension ? extension.toUpperCase().slice(0, 4) : "TXT";
  return (
    <span className={`ext-tag ext-${kind}`} aria-hidden="true">
      {label}
    </span>
  );
}

export function DocumentPanel({ docs, chunkCounts, onAdd, onRemove, onClear }: DocumentPanelProps) {
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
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

  async function handleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          setError(`${file.name} is larger than 10 MB.`);
          continue;
        }
        try {
          const text = (await extractTextFromFile(file)).trim();
          if (!text) {
            setError(`${file.name}: no readable text found.`);
            continue;
          }
          if (text.length > MAX_DOC_CHARS) {
            setError(`${file.name}: extracted text is too long (${text.length.toLocaleString()} characters, limit ${MAX_DOC_CHARS.toLocaleString()}).`);
            continue;
          }
          onAdd(file.name, text);
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : "unknown error";
          setError(`${file.name}: could not be read (${message}).`);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (files.length > 0) void handleFiles(files);
  }

  function handleDragOver(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 0) void handleFiles(event.dataTransfer.files);
  }

  return (
    <section
      className={`panel sources-panel ${dragging ? "is-dragging" : ""}`}
      aria-label="Documents"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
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
          rows={3}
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

        <label className="drop-zone">
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            accept={ACCEPT_ATTRIBUTE}
            onChange={handleFileInput}
          />
          <span className="drop-icon">
            <UploadIcon />
          </span>
          <span className="drop-title">{busy ? "Reading files..." : "Drop files here or browse"}</span>
          <span className="drop-hint">PDF, Excel, Word, CSV, text, code and more</span>
        </label>
        <p className="field-hint">Files are parsed in your browser. Nothing is uploaded.</p>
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
            <ExtensionTag name={doc.name} />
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
              <CloseIcon />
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
