import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocuMind - Local-first AI document assistant",
  description:
    "Ask questions across your own documents. Embeddings and retrieval run in your browser, and every answer comes with citations.",
  applicationName: "DocuMind",
  authors: [{ name: "Abdul Moiz", url: "https://github.com/moiz055" }],
  keywords: ["AI", "RAG", "document assistant", "embeddings", "transformers.js", "Next.js"],
  openGraph: {
    title: "DocuMind - Local-first AI document assistant",
    description:
      "Ask questions across your own documents with in-browser embeddings, retrieval and citations.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#070b12",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
