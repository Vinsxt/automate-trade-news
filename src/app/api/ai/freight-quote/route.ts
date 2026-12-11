import { allowsAiOrigin, readApiJson } from "@/lib/api/request";
import { withPublicAi } from "@/lib/ai/public-limits";
import { pickReviewPriority } from "@/lib/ai/review-priority";
import { quoteFollowUp, quoteSignalsSchema } from "@/lib/export-plan/freight-quote";

const headers = { "Cache-Control": "no-store" };
export const maxDuration = 45;

export async function POST(request: Request) {
  if (!allowsAiOrigin(request)) {
    return Response.json({ message: "Open the quote reviewer from the export plan." }, { status: 403, headers });
  }
  if (new URL(request.url).search) return Response.json({ message: "Unexpected query parameters." }, { status: 400, headers });
  const input = await readApiJson(request);
  if (input.status) return Response.json({ message: "Invalid review request body." }, { status: input.status, headers });
  const parsed = quoteSignalsSchema.safeParse(input.body);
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
