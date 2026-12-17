# DocuMind

**Local-first AI document assistant.** Add your own documents, ask questions across them, and get answers with citations. Embeddings and retrieval run entirely in your browser; an optional Gemini mode writes fuller answers from the retrieved passages.

![DocuMind answering a question with citations](docs/screenshot-answer.jpeg)

## Why it exists

Most "chat with your docs" demos send every document to a third-party API. DocuMind flips that around: your documents are chunked, embedded and searched on your own device with [transformers.js](https://huggingface.co/docs/transformers.js), and only the handful of retrieved passages can be sent to an LLM - and only if you enable that mode.

## Features

- **Add sources** by pasting text, dropping files onto the panel, or uploading: **PDF**, **Excel** (`.xlsx`, `.xls`, `.ods`), **Word** (`.docx`), CSV/TSV, JSON, Markdown, code, logs and other text files. Documents persist in local storage.
- **Local parsing**: PDFs, spreadsheets and Word files are converted to text in the browser with pdf.js, SheetJS and mammoth - the files themselves are never uploaded.
- **Local embeddings** with `all-MiniLM-L6-v2` (384-dimensional, quantized) running through ONNX Runtime Web - no API key needed.
- **Semantic retrieval** with cosine similarity over overlapping document chunks.
- **Cited answers** in two modes:
  - *Local extractive* (default): ranks individual sentences from the retrieved chunks and returns the best ones. Works completely offline.
  - *AI answers* (optional): sends only the retrieved passages to Gemini for a written answer with `[1]`-style citations. Requires `GEMINI_API_KEY`.
- **Graceful degradation**: if the model cannot load (offline first visit), the app falls back to lexical keyword ranking and says so.
- **Honest UI**: model loading progress, answer mode badges, relevance scores, and clear notes about what is sent where.
- **Privacy by default**: documents never leave the browser unless you enable AI answers, and even then only the top passages are sent.
- **Accessible & responsive**: keyboard-friendly controls, live regions for new answers, reduced-motion support, and a stacked layout on small screens.

![DocuMind landing screen](docs/screenshot-home.jpeg)

## How it works

```text
             ┌──────────────────────── browser ────────────────────────┐
 document ──▶│ chunk (900 chars, 160 overlap) ──▶ embed (MiniLM, ONNX)  │
             │                                                │        │
 question ──▶│ embed ──▶ cosine ranking, top 5 ──▶ extractive answer │
             │                                  │                    │
             │                                  ▼                    │
             │                       optional: POST /api/answer ──────┼──▶ Gemini
             └────────────────────────────────────────────────────────┘     │
                                                         answer + citations ◀┘
```

1. **Chunking** (`src/lib/chunk.ts`): sentence-aware splitting with overlap so answers are never cut in half at a boundary.
2. **Embedding** (`src/lib/embedder.ts`): the first visit downloads and caches the model; every passage and question is embedded the same way.
3. **Retrieval** (`src/lib/retrieval.ts`): cosine similarity ranks chunks; a lexical scorer (`src/lib/similarity.ts`) takes over when embeddings are unavailable.
4. **Answering** (`src/lib/extractive.ts` or `src/app/api/answer/route.ts`): extractive mode picks sentences by query-term overlap; AI mode calls Gemini from the server so the API key never reaches the browser.

## Tech stack

- [Next.js 16](https://nextjs.org/) (App Router) + React 19 + TypeScript
- [transformers.js](https://huggingface.co/docs/transformers.js) 4 (`@huggingface/transformers`) with `Xenova/all-MiniLM-L6-v2`
- [pdf.js](https://mozilla.github.io/pdf.js/), [SheetJS](https://sheetjs.com/) and [mammoth](https://github.com/mwilliamson/mammoth.js) for local file text extraction
- Gemini REST API (optional, server-side only)
- [Vitest](https://vitest.dev/) for unit tests
- Plain CSS (no UI framework)

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The first page load downloads the ~23 MB embedding model into the browser cache.

### Optional: AI-written answers

```bash
cp .env.example .env.local
# then set GEMINI_API_KEY=... (and optionally GEMINI_MODEL)
```

Get a key from [Google AI Studio](https://aistudio.google.com/). Without a key the app runs in local extractive mode and the AI mode button stays disabled.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm test` | Run the unit tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run eval` | Retrieval evaluation (`hit@3`, MRR) against a small labeled set |

## Testing and evaluation

Unit tests cover the pure logic - chunking invariants, cosine similarity, lexical scoring, ranking and extractive answering:

```bash
npm test
```

```text
 Test Files  5 passed (5)
      Tests  51 passed (51)
```

The retrieval evaluation embeds three sample documents and six labeled questions with the real model and reports **hit@3** and **MRR** (currently `6/6`, MRR `1.000`):

```bash
npm run eval
```

## Project structure

```text
src/
  app/
    page.tsx              Main screen
    layout.tsx            Metadata and page shell
    globals.css           Design system and layout
    icon.svg              Brand icon
    api/answer/route.ts   Optional Gemini endpoint (server-side key)
  components/
    DocuMindApp.tsx       State: documents, chunks, engine, messages
    DocumentPanel.tsx     Add/remove sources
    ChatPanel.tsx         Questions, answers and citations
  lib/
    chunk.ts              Sentence-aware overlapping chunking
    embedder.ts           transformers.js pipeline (browser)
    similarity.ts         Tokenizing, cosine similarity, lexical score
    file-extract.ts       PDF / Excel / Word / text extraction (browser)
    retrieval.ts          Vector and keyword ranking
    extractive.ts         Local answer synthesis
    storage.ts            localStorage persistence
    types.ts              Shared types
  **/*.test.ts            Unit tests
scripts/
  eval-retrieval.ts       Retrieval evaluation
docs/                     Screenshots
```

## Privacy and limitations

- Documents are stored in your browser's local storage and embeddings stay in memory. Nothing is uploaded by the app itself.
- With AI answers enabled, the retrieved passages (not whole documents) are sent to Gemini. The server route holds the API key.
- The embedding model is a small, general-purpose sentence encoder; very domain-specific wording may retrieve poorly. The eval script is the place to measure that.
- Scanned PDFs (images without a text layer) extract no text - OCR is not included. The app reports this instead of adding an empty document.
- The PDF worker script is fetched from a CDN on first PDF use (the parser itself is bundled), so the very first PDF needs an internet connection.
- The extractive answer mode stitches together existing sentences; it does not paraphrase.

## Deployment

The app is a standard Next.js project and deploys to Vercel (or any Node host). Set `GEMINI_API_KEY` in the project's environment variables only if you want AI answers. The embedding model is downloaded by the visitor's browser from the Hugging Face CDN, so no server-side model hosting is needed.

## Author

Abdul Moiz - [github.com/moiz055](https://github.com/moiz055) - abdulmoizm543@gmail.com

Released under the [MIT License](LICENSE).
