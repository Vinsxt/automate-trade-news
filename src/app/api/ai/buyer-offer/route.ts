import { withPublicAi } from "@/lib/ai/public-limits";
import { pickReviewPriority, readReviewBody } from "@/lib/ai/review-priority";
import { buyerFollowUp, buyerIssueRequest } from "@/lib/export-plan/buyer-offer";

const headers = { "Cache-Control": "no-store" };
export const maxDuration = 45;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(request.url).origin)) {
    return Response.json({ message: "Open the buyer offer check from the export plan." }, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ message: "Send structured offer issues." }, { status: 415, headers });
  }
  const parsed = buyerIssueRequest.safeParse(await readReviewBody(request));
  if (!parsed.success) return Response.json({ message: "Invalid offer issues." }, { status: 400, headers });
  const issues = parsed.data.issues.toSorted();
  const fallback = { state: "local", issue: buyerFollowUp(issues) };
  if (issues.length < 2 || !process.env.GEMINI_API_KEY?.trim()) return Response.json(fallback, { headers });
  return withPublicAi(request, async (budget) => {
    const issue = await pickReviewPriority(issues, issues, "buyer-offer-priority-v1",
      "Pick one issue to clarify before accepting a first export order. Consider quantity or grade mismatch, conflicting delivery terms or date, cash gap, loss, and unresolved inputs. A cash gap based on confirmed payment timing may justify clarifying the advance. Use only a supplied issue code and return it as choice.", budget);
    return Response.json(issue ? { state: "ai", issue } : fallback, { headers });
  });
}
