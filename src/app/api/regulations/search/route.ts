import { readApiJson } from "@/lib/api/request";
import { withPublicAi } from "@/lib/ai/public-limits";
import type { NextRequest } from "next/server";
import { researchInput } from "@/lib/regulations/hybrid/query";
import { regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 15;
const headers = { "Cache-Control": "no-store" };
const respond = (status: number, code: string) => Response.json({ error: { code } }, { status, headers });

export async function POST(request: NextRequest) {
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(11_000)]);
  const runtime = regulationSearchRuntime(request, signal);
  return withPublicAi(request, async (budget) => {
    if (runtime.denied !== null) throw new Error("regulation_runtime_unavailable");
    try {
      if (request.nextUrl.search) return respond(400, "invalid_regulation_search_parameters");
      const payload = await readApiJson(request, signal);
      if (payload.status) return respond(payload.status, payload.status === 413 ? "request_body_too_large" : "invalid_regulation_search_body");
      const validated = researchInput.safeParse(payload.body);
      if (!validated.success) return respond(400, "invalid_search_parameters");

      const result = await runtime.search(validated.data, budget);
      budget.noUsableResult = !result.evidence.length && result.warnings.includes("semantic_search_unavailable");
      const evidence = result.evidence.map(({ id, documentId, ...excerpt }) => {
        void id;
        void documentId;
        return excerpt;
      });
      return Response.json({ ...result, evidence }, { headers });
    } catch {
      return respond(signal.aborted ? 504 : 503, signal.aborted ? "regulation_search_timeout" : "regulation_search_unavailable");
    }
  }, undefined, runtime.denied === null ? undefined : respond(runtime.denied, runtime.denied === 403 ? "regulation_search_cross_origin" : "regulation_search_not_configured"));
}
