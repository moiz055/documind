import type { Doc } from "./types";

const STORAGE_KEY = "documind.docs.v1";
export const MAX_DOCS = 20;

function isDoc(value: unknown): value is Doc {
  if (typeof value !== "object" || value === null) return false;
  const doc = value as Record<string, unknown>;
  return (
    typeof doc.id === "string" &&
    typeof doc.name === "string" &&
    typeof doc.text === "string" &&
    typeof doc.addedAt === "number"
  );
}

export function loadDocs(): Doc[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isDoc).slice(-MAX_DOCS);
  } catch {
    return [];
  }
}

export function saveDocs(docs: Doc[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(docs.slice(-MAX_DOCS)));
    return true;
  } catch {
    // Storage can be full or disabled; the app keeps working in memory.
    return false;
  }
}
