import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_QUESTION_CHARS = 2000;
const MAX_CONTEXT_CHARS = 24000;
const MAX_SOURCES = 8;

interface SourceInput {
  docName?: unknown;
  text?: unknown;
}

interface AnswerBody {
  question?: unknown;
  context?: unknown;
}

function modelName(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
}

/** Tells the client whether AI-written answers are configured. */
export function GET() {
  return NextResponse.json({ available: Boolean(process.env.GEMINI_API_KEY), model: modelName() });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "AI answers are not configured on this server. Add GEMINI_API_KEY to .env.local, or use the local extractive mode.",
      },
      { status: 501 },
    );
  }

  let body: AnswerBody;
  try {
    body = (await request.json()) as AnswerBody;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "A question is required." }, { status: 400 });
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return NextResponse.json({ error: "The question is too long." }, { status: 400 });
  }

  const sources = Array.isArray(body.context) ? (body.context as SourceInput[]) : [];
  const context = sources
    .filter((source) => typeof source?.text === "string" && (source.text as string).trim().length > 0)
    .slice(0, MAX_SOURCES)
    .map((source) => ({
      docName: typeof source.docName === "string" ? source.docName.slice(0, 120) : "Document",
      text: (source.text as string).trim(),
    }));

  if (context.length === 0) {
    return NextResponse.json({ error: "At least one context passage is required." }, { status: 400 });
  }

  const contextText = context
    .map((source, index) => `[${index + 1}] ${source.docName}\n${source.text}`)
    .join("\n\n")
    .slice(0, MAX_CONTEXT_CHARS);

  const prompt = [
    "You are DocuMind, a careful document assistant.",
    "Answer the question using only the provided sources.",
    "Cite the sources you use with their bracket numbers, for example [1].",
    "If the sources do not contain the answer, say so plainly instead of guessing.",
    "Keep the answer concise (at most 150 words).",
    "",
    "Sources:",
    contextText,
    "",
    `Question: ${question}`,
  ].join("\n");

  const model = modelName();
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 800 },
        }),
        signal: AbortSignal.timeout(30000),
      },
    );

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      return NextResponse.json(
        { error: `Gemini request failed (${response.status}). Check the API key and model name.`, detail },
        { status: 502 },
      );
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const answer = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!answer) {
      return NextResponse.json({ error: "Gemini returned an empty answer." }, { status: 502 });
    }

    return NextResponse.json({ answer, model });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: `Could not reach Gemini: ${message}` }, { status: 502 });
  }
}
