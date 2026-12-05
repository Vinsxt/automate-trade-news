import { withPublicAi } from "@/lib/ai/public-limits";
import { pickReviewPriority, readReviewBody } from "@/lib/ai/review-priority";
import { readinessPriority, readinessRequest } from "@/lib/export-plan/readiness";

const headers = { "Cache-Control": "no-store" };
export const maxDuration = 45;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(request.url).origin)) {
    return Response.json({ message: "Open the shipment readiness check from the export plan." }, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ message: "Send structured shipment issues." }, { status: 415, headers });
  }
  const parsed = readinessRequest.safeParse(await readReviewBody(request));
  if (!parsed.success) return Response.json({ message: "Invalid shipment issues." }, { status: 400, headers });
  const issues = parsed.data.issues.toSorted();
  const fallback = { state: "local", issue: readinessPriority(issues) };
  if (issues.length < 2 || !process.env.GEMINI_API_KEY?.trim()) return Response.json(fallback, { headers });
  return withPublicAi(request, async (budget) => {
    const issue = await pickReviewPriority(issues, issues, "shipment-readiness-priority-v1",
      "Choose one blocker a first-time exporter should resolve before accepting an order or booking freight. Consider whether the shipment can be fulfilled, whether official checks are recorded, whether buyer or freight commitments are unresolved, and whether there is a funding gap. Return one supplied issue code as choice.", budget);
    return Response.json(issue ? { state: "ai", issue } : fallback, { headers });
  });
}
