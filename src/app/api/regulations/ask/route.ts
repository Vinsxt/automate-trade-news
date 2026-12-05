import { withPublicAi } from "@/lib/ai/public-limits";
import type { NextRequest } from "next/server";
import { regulationAnswerSetting, researchRegulation } from "@/lib/regulations/answers/research";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { boundedJson, regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };
const failure = (status: number, code: string) =>
  Response.json({ error: { code } }, { status, headers });

export async function POST(request: NextRequest) {
  const started = performance.now();
  const timings: Record<string, number> = {};
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
  const runtime = regulationSearchRuntime(request, signal, timings);
  if (runtime.denied === 401) return failure(401, "invalid_guest_session");
  if (runtime.denied !== null) return failure(runtime.denied, runtime.denied === 403 ? "regulation_ask_cross_origin" : "regulation_ask_not_configured");
  return withPublicAi(request, async (budget) => {
    try {
      let payload: unknown;
      try { payload = await boundedJson(request, signal); }
      catch { return failure(signal.aborted ? 408 : 400, "invalid_regulation_ask_body"); }

      const processing = performance.now();
      const parsed = searchInput.safeParse(payload);
      timings.query_processing = performance.now() - processing;
      const maxQuery = regulationAnswerSetting(process.env.REGULATION_ANSWER_QUERY_CHARS, 360, 20, 480);
      if (!parsed.success || parsed.data.query.length > maxQuery) return failure(400, "invalid_regulation_ask_parameters");
      const result = await researchRegulation(parsed.data, runtime, signal, timings, budget);
      timings.total = performance.now() - started;
      const timingHeader = Object.entries(timings).map(([name, elapsed]) => `${name};dur=${elapsed.toFixed(1)}`).join(", ");
      return Response.json({ ...result.answer,
        canRetryGeneration: Boolean(result.generationFailure && result.generationFailure !== "budget_unavailable"),
        usage: result.usage, generationFailure: result.generationFailure }, {
        headers: { ...headers, "Server-Timing": timingHeader },
      });
    } catch { return failure(signal.aborted ? 504 : 503, "regulation_ask_unavailable"); }
  }, runtime);
}
