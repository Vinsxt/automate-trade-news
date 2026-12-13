import { readApiJson } from "@/lib/api/request";
import { withPublicAi, type PublicProviderBudget } from "@/lib/ai/public-limits";
import { withPrototypeTrial } from "@/lib/ai/prototype-trial";
import { merchantTrialEnabled } from "@/lib/merchant-prototype";
import { researchTrialOutcome, type TrialOutcome } from "@/lib/regulations/answers/trial-outcome";
import type { NextRequest } from "next/server";
import { regulationAnswerSetting, researchRegulation } from "@/lib/regulations/answers/research";
import { askInput } from "@/lib/regulations/hybrid/query";
import { regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };
const failure = (status: number, code: string) =>
  Response.json({ error: { code } }, { status, headers });

export async function POST(request: NextRequest) {
  const timings: Record<string, number> = {};
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
  const runtime = regulationSearchRuntime(request, signal, timings);
  const preflight = runtime.denied === null ? undefined : failure(runtime.denied, runtime.denied === 403 ? "regulation_ask_cross_origin" : "regulation_ask_not_configured");
  const run = async (budget: PublicProviderBudget): Promise<{ response: Response; outcome: TrialOutcome }> => {
    if (runtime.denied !== null) throw new Error("regulation_runtime_unavailable");
    const invalid = (status: number, code: string) => ({ response: failure(status, code), outcome: "invalid_request" as const });
    try {
      if (request.nextUrl.search) return invalid(400, "invalid_regulation_ask_parameters");
      const payload = await readApiJson(request, signal);
      if (payload.status) return invalid(payload.status, payload.status === 413 ? "request_body_too_large" : "invalid_regulation_ask_body");
      const processing = performance.now();
      const parsed = askInput.safeParse(payload.body);
      timings.query_processing = performance.now() - processing;
      const maxQuery = regulationAnswerSetting(process.env.REGULATION_ANSWER_QUERY_CHARS, 360, 20, 480);
      if (!parsed.success || parsed.data.query.length > maxQuery) return invalid(400, "invalid_regulation_ask_parameters");
      if (budget.trial) await runtime.ensureProductionPublication();
      const result = await researchRegulation(parsed.data, runtime, signal, timings, budget);
      if (!budget.trial) budget.noUsableResult = !result.answer.citations.length && result.answer.warnings.includes("semantic_search_unavailable");
      return { outcome: researchTrialOutcome(result), response: Response.json({ ...result.answer,
        canRetryGeneration: Boolean(result.generationFailure && result.generationFailure !== "budget_unavailable"),
        usage: result.usage, generationFailure: result.generationFailure }, { headers }) };
    } catch { return { outcome: "internal_failure", response: failure(signal.aborted ? 504 : 503, "regulation_ask_unavailable") }; }
  };
  return merchantTrialEnabled() ? withPrototypeTrial(request, signal, run, preflight)
    : withPublicAi(request, async (budget) => (await run(budget)).response, timings, preflight);
}
