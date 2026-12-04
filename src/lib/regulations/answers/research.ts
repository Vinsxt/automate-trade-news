import { digest } from "../documents/chunk";
import type { SearchInput } from "../hybrid/query";
import type { regulationSearchRuntime } from "../hybrid/runtime";
import { answerFromEvidence, buildEvidence, regulatoryPrompt, validateSelection } from "./answer";
import { answerModel, selectRegulationEvidence } from "./gemini";

export function regulationAnswerSetting(value: string | undefined, fallback: number, min: number, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export async function researchRegulation(input: SearchInput, runtime: NonNullable<ReturnType<typeof regulationSearchRuntime>>,
  signal: AbortSignal, timings: Record<string, number>) {
  const setting = regulationAnswerSetting;
  let started = performance.now();
  const search = await runtime.search(input);
  timings.retrieval = performance.now() - started;
  const context = { question: search.query, mode: search.mode, asOf: search.asOf, product: search.product ?? null,
    coverage: search.productCoverage };
  started = performance.now();
  const evidence = buildEvidence(search,
    setting(process.env.REGULATION_ANSWER_CONTEXT_TOKENS, 6500, 1500, 12000) -
      Buffer.byteLength(regulatoryPrompt + JSON.stringify(context)), setting(process.env.REGULATION_ANSWER_EVIDENCE_LIMIT, 6, 1, 10));
  const fallback = answerFromEvidence(search, evidence);
  timings.context = performance.now() - started;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!evidence.length || fallback.evidenceStatus === "conflicting" || !apiKey || process.env.REGULATION_ANSWERS_ENABLED !== "true") {
    return { answer: fallback };
  }

  try {
    const output = setting(process.env.REGULATION_ANSWER_OUTPUT_TOKENS, 600, 128, 1500);
    const key = digest(JSON.stringify([regulatoryPrompt, answerModel(), output, context, evidence]));
    const cached = await runtime.db.rpc("read_regulation_answer", { key });
    if (!cached.error && cached.data) {
      try {
        return { answer: answerFromEvidence(search, evidence, validateSelection(cached.data, evidence, search.query), "cache") };
      } catch { /* Revalidate current sources if the saved selection is invalid. */ }
    }
    const budget = await runtime.db.rpc("reserve_regulation_answer", {
      cap: setting(process.env.REGULATION_ANSWER_DAILY_CAP, 10, 1, 100),
    });
    if (budget.error || !budget.data) return { answer: fallback, generationFailure: "budget_unavailable" };

    started = performance.now();
    const result = await selectRegulationEvidence(apiKey, context, evidence, output,
      AbortSignal.any([signal, AbortSignal.timeout(12_000)]))
      .finally(() => { timings.gemini = performance.now() - started; });
    let chosen;
    try { chosen = validateSelection(result.text, evidence, search.query, true); } catch { /* Preserve evidence when no section can be validated. */ }
    await runtime.db.rpc("finish_regulation_answer", {
      key, selected: chosen ? JSON.stringify({ sections: chosen }) : null, prompt_tokens: result.input, completion_tokens: result.output,
    });
    return {
      answer: chosen ? answerFromEvidence(search, evidence, chosen, "gemini") : fallback,
      usage: { inputTokens: result.input, outputTokens: result.output },
      generationFailure: chosen ? undefined : "invalid_grounding",
    };
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? error.status : undefined;
    return { answer: fallback, generationFailure: status === 429 ? "provider_rate_limit" : "generation_unavailable" };
  }
}
