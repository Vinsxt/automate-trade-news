import { allowsAiOrigin, readApiJson } from "@/lib/api/request";
import { withPublicAi } from "@/lib/ai/public-limits";
import { pickReviewPriority } from "@/lib/ai/review-priority";
import { buyerFollowUp, buyerIssueRequest } from "@/lib/export-plan/buyer-offer";

const headers = { "Cache-Control": "no-store" };
export const maxDuration = 45;

export async function POST(request: Request) {
  if (!allowsAiOrigin(request)) {
    return Response.json({ message: "Open the buyer offer check from the export plan." }, { status: 403, headers });
  }
  if (new URL(request.url).search) return Response.json({ message: "Unexpected query parameters." }, { status: 400, headers });
  const input = await readApiJson(request);
  if (input.status) return Response.json({ message: "Invalid review request body." }, { status: input.status, headers });
  const parsed = buyerIssueRequest.safeParse(input.body);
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
