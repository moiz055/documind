import { fileExtension, fileKind } from "@/lib/file-extract";

/** Small colored label showing a document's type, e.g. PDF, XLSX, DOCX, MD. */
export function FileTag({ name }: { name: string }) {
  const extension = fileExtension(name);
  const kind = fileKind(name);
  const label = extension ? extension.toUpperCase().slice(0, 4) : "TXT";
  return (
    <span className={`ext-tag ext-${kind}`} aria-hidden="true">
      {label}
    </span>
  );
}
