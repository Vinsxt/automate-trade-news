import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { regulationAnswerSetting, researchRegulation } from "@/lib/regulations/answers/research";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { boundedJson, regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };
const failure = (status: number, code: string, extra?: HeadersInit) =>
  Response.json({ error: { code } }, { status, headers: { ...headers, ...extra } });

export async function POST(request: NextRequest) {
  const started = performance.now();
  const timings: Record<string, number> = {};
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
  const runtime = regulationSearchRuntime(request, signal, timings);
  if (runtime.denied === 401) return failure(401, "invalid_guest_session");
  if (runtime.denied !== null) return failure(runtime.denied, runtime.denied === 403 ? "regulation_ask_cross_origin" : "regulation_ask_not_configured");
  if (runtime.cookie) (await cookies()).set(runtime.cookie);
  try {
    const admission = await runtime.db.rpc("admit_regulation_search");
    if (admission.error) return failure(503, "regulation_ask_unavailable");
    if (!admission.data) return failure(429, "regulation_ask_rate_limited", { "Retry-After": "60" });
    let payload: unknown;
    try { payload = await boundedJson(request, signal); }
    catch { return failure(signal.aborted ? 408 : 400, "invalid_regulation_ask_body"); }

    const processing = performance.now();
    const parsed = searchInput.safeParse(payload);
    timings.query_processing = performance.now() - processing;
    const maxQuery = regulationAnswerSetting(process.env.REGULATION_ANSWER_QUERY_CHARS, 360, 20, 480);
    if (!parsed.success || parsed.data.query.length > maxQuery) return failure(400, "invalid_regulation_ask_parameters");
    const result = await researchRegulation(parsed.data, runtime, signal, timings);
    timings.total = performance.now() - started;
    const timingHeader = Object.entries(timings).map(([name, elapsed]) => `${name};dur=${elapsed.toFixed(1)}`).join(", ");
    return Response.json({ ...result.answer,
      canRetryGeneration: Boolean(result.generationFailure && result.generationFailure !== "budget_unavailable"),
      usage: result.usage, generationFailure: result.generationFailure }, {
      headers: { ...headers, "Server-Timing": timingHeader },
    });
  } catch { return failure(signal.aborted ? 504 : 503, "regulation_ask_unavailable"); }
}
