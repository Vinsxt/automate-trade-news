import { createHash } from "node:crypto";
import { ThinkingLevel } from "@google/genai";
import { coffeeAnalysisStore } from "@/lib/ai/coffee-analysis-store";
import { readBpsRelease } from "@/lib/bps/reader";
import { createRankedGemini } from "@/lib/gemini/ranked";
import { quoteFollowUp, quotePrioritySchema, quoteSignalsSchema } from "@/lib/export-plan/freight-quote";
import { EXPLANATION_MODEL, EXPLANATION_MODELS } from "@/lib/trade/ranked-explanation";

const headers = { "Cache-Control": "no-store" };
const bodyLimit = 8_192;
const promptVersion = "freight-quote-priority-v1";
export const maxDuration = 45;

async function readSignals(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing request body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > bodyLimit) throw new Error("Request too large");
      body += decoder.decode(part.value, { stream: true });
    }
    return quoteSignalsSchema.parse(JSON.parse(body + decoder.decode())).signals;
  } catch {
    await reader.cancel().catch(() => {});
    throw new Error("Invalid review signals");
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(request.url).origin)) {
    return Response.json({ message: "Open the quote reviewer from the export plan." }, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ message: "Send structured review signals." }, { status: 415, headers });
  }
  const signals = await readSignals(request).catch(() => null);
  if (!signals) {
    return Response.json({ message: "Invalid review signals." }, { status: 400, headers });
  }

  const fallback = Response.json({ state: "local", line: quoteFollowUp(signals).line }, { headers });
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = EXPLANATION_MODELS.find(item => item === process.env.TRADE_EXPLANATION_MODEL) ?? EXPLANATION_MODEL;
  if (!apiKey || signals.length < 2) return fallback;
  try {
    const latest = await readBpsRelease();
    if (!latest) return fallback;
    const store = coffeeAnalysisStore(Number(process.env.COFFEE_AI_DAILY_CAP ?? 1));
    const canonical = signals.toSorted((a, b) => a.line - b.line);
    const key = createHash("sha256").update(JSON.stringify([promptVersion, model, canonical])).digest("hex");
    const reservation = await store.reserve({ snapshot: latest.id, evidence: { key, model, promptVersion }, allowGenerate: true });
    if (reservation.state !== "reserved") return fallback;

    let status: "provider_error" | "invalid" | "passed" = "provider_error";
    try {
      const response = await createRankedGemini(apiKey).models.generateContent({
        model,
        contents: JSON.stringify(canonical),
        config: {
          abortSignal: AbortSignal.timeout(25_000),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: "Pick one signal a first-time exporter should clarify before accepting a freight quote. Prefer an unspecified exclusion, unresolved per-unit charge, or missing currency before payment timing. Consider the category and aspect together. Return only the line ID for the selected signal.",
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object", required: ["line"],
            properties: { line: { type: "integer", enum: canonical.map(signal => signal.line) } },
          },
        },
      });
      status = "invalid";
      const { line } = quotePrioritySchema.parse(JSON.parse(response.text ?? ""));
      if (!canonical.some(signal => signal.line === line)) return fallback;
      status = "passed";
      return Response.json({ state: "ai", line }, { headers });
    } catch {
      return fallback;
    } finally {
      await store.finish(reservation.attemptId, status).catch(() => {});
    }
  } catch {
    return fallback;
  }
}
