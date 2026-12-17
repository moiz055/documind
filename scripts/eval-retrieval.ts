/**
 * Retrieval evaluation: checks that semantic search finds the right source
 * document for a set of questions.
 *
 * Run with `npm run eval`. The first run downloads the embedding model
 * (~23 MB, cached afterwards), so it needs an internet connection once.
 */
import { pipeline } from "@huggingface/transformers";
import { chunkText } from "../src/lib/chunk";
import { cosineSimilarity } from "../src/lib/similarity";

interface EvalDoc {
  id: string;
  text: string;
}

interface EvalCase {
  question: string;
  expectedDoc: string;
}

const documents: EvalDoc[] = [
  {
    id: "handbook",
    text: `Nimbus Notes Product Handbook

Nimbus Notes is a note-taking app for small teams. It supports markdown notes, shared folders and offline editing on Android, iOS and desktop.

Pricing: the Free plan includes three shared folders and unlimited personal notes. The Team plan costs 8 dollars per member per month and adds version history and priority support. Annual billing saves 20 percent.

Refund policy: subscriptions can be refunded within 14 days of purchase if the account has used less than 100 AI credits. Refunds are returned to the original payment method within five to ten business days.`,
  },
  {
    id: "security",
    text: `Nimbus Notes Security Policy

Notes are encrypted in transit with TLS 1.2 or newer. Workspace data is encrypted at rest with AES-256.

Team administrators can export all workspace data as markdown at any time. Deleted notes stay in the trash for 30 days before permanent removal.

Two-factor authentication is available on all plans and required for administrators on the Team plan. Report vulnerabilities to security@example.com.`,
  },
  {
    id: "release-notes",
    text: `Nimbus Notes Release 2.4

New in this release: offline mode now caches the last 200 notes on desktop, and conflicts are resolved by keeping both versions and marking one as a copy.

The editor gained a table of contents block and faster search across large workspaces. The mobile app now supports split-screen on Android tablets.

Known issue: drag-and-drop of attachments can fail on older Safari versions. A fix is planned for release 2.5.`,
  },
];

const cases: EvalCase[] = [
  { question: "How much does the Team plan cost?", expectedDoc: "handbook" },
  { question: "How long do refunds take?", expectedDoc: "handbook" },
  { question: "How long are deleted notes kept before removal?", expectedDoc: "security" },
  { question: "Is two-factor authentication available?", expectedDoc: "security" },
  { question: "How many notes does offline mode cache?", expectedDoc: "release-notes" },
  { question: "What is the known Safari problem?", expectedDoc: "release-notes" },
];

async function main() {
  console.log("Loading embedding model (cached after the first run)...");
  const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

  const embed = async (texts: string[]): Promise<number[][]> => {
    const output = await extractor(texts, { pooling: "mean", normalize: true });
    return output.tolist() as number[][];
  };

  const chunks = documents.flatMap((doc) =>
    chunkText(doc.text).map((text, index) => ({ docId: doc.id, text, index })),
  );
  const chunkVectors = await embed(chunks.map((chunk) => chunk.text));

  let hits = 0;
  let reciprocalRank = 0;

  for (const testCase of cases) {
    const [questionVector] = await embed([testCase.question]);
    const ranked = chunks
      .map((chunk, index) => ({ ...chunk, score: cosineSimilarity(questionVector, chunkVectors[index]) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    const rank = ranked.findIndex((chunk) => chunk.docId === testCase.expectedDoc);
    if (rank >= 0) {
      hits += 1;
      reciprocalRank += 1 / (rank + 1);
    }
    console.log(`${rank >= 0 ? "PASS" : "FAIL"}  ${testCase.question}  (expected ${testCase.expectedDoc}, got ${ranked.map((c) => c.docId).join(" > ")})`);
  }

  console.log(`\nhit@3 = ${hits}/${cases.length}  |  MRR = ${(reciprocalRank / cases.length).toFixed(3)}`);
  if (hits < cases.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
