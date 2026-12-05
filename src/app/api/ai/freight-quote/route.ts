import { withPublicAi } from "@/lib/ai/public-limits";
import { pickReviewPriority, readReviewBody } from "@/lib/ai/review-priority";
import { quoteFollowUp, quoteSignalsSchema } from "@/lib/export-plan/freight-quote";

const headers = { "Cache-Control": "no-store" };
export const maxDuration = 45;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(request.url).origin)) {
    return Response.json({ message: "Open the quote reviewer from the export plan." }, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ message: "Send structured review signals." }, { status: 415, headers });
  }
  const parsed = quoteSignalsSchema.safeParse(await readReviewBody(request));
  if (!parsed.success) return Response.json({ message: "Invalid review signals." }, { status: 400, headers });
  const { signals } = parsed.data;
  const canonical = signals.toSorted((a, b) => a.line - b.line);
  const fallback = { state: "local", line: quoteFollowUp(signals).line };
  if (canonical.length < 2 || !process.env.GEMINI_API_KEY?.trim()) return Response.json(fallback, { headers });
  return withPublicAi(request, async (budget) => {
    const line = await pickReviewPriority(canonical, canonical.map(signal => signal.line), "freight-quote-priority-v2",
      "Pick one signal a first-time exporter should clarify before accepting a freight quote. Prefer an unspecified exclusion, unresolved per-unit charge, or missing currency before payment timing. Consider the category and aspect together. Return only the chosen line ID in the choice field.", budget);
    return Response.json(line === null ? fallback : { state: "ai", line }, { headers });
  });
}
