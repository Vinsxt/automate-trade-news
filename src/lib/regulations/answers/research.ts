import type { PublicProviderBudget } from "../../ai/public-limits";
import { digest } from "../documents/chunk";
import { ZodError } from "zod";
import { understandQuery, type AskInput } from "../hybrid/query";
import { prepareQuestion } from "../hybrid/question";
import type { regulationSearchRuntime } from "../hybrid/runtime";
import { answerFromEvidence, buildEvidence, regulatoryPrompt, validateSelection } from "./answer";
import { answerModel, interpretRegulationQuestion, selectRegulationEvidence } from "./gemini";

export function regulationAnswerSetting(value: string | undefined, fallback: number, min: number, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export async function researchRegulation(input: AskInput, runtime: Extract<ReturnType<typeof regulationSearchRuntime>, { db: unknown }>,
  signal: AbortSignal, timings: Record<string, number>, budget: PublicProviderBudget) {
  const setting = regulationAnswerSetting;
  const question = prepareQuestion(input);
  const { original, effective, answerLanguage, contextualDocuments, clarify, contextualTopic } = question;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiEnabled = !!apiKey && process.env.REGULATION_ANSWERS_ENABLED === "true";
  let interpreted: Awaited<ReturnType<typeof interpretRegulationQuestion>> | undefined;
  let interpretation: "deterministic" | "gemini" | "fallback" = "deterministic";
  if (question.interpret && !clarify && geminiEnabled) {
    const began = performance.now();
    try {
      interpreted = await interpretRegulationQuestion(apiKey, original, effective.query,
        AbortSignal.any([signal, AbortSignal.timeout(4_000)]), budget);
      interpretation = "gemini";
    } catch { interpretation = "fallback"; }
    finally { timings.interpretation = performance.now() - began; }
  }
  let started = performance.now();
  const dbBefore = timings.postgres ?? 0;
  const contextFocus = contextualTopic === "cost" || contextualTopic === "issuer" ? contextualTopic : undefined;
  const search = await runtime.search(effective, budget, { hints: interpreted?.hints, contextualDocuments, clarify: !!clarify, contextFocus });
  timings.retrieval = performance.now() - started;
  if (timings.postgres !== undefined) timings.postgres_retrieval = timings.postgres - dbBefore;
  const previousDefaultLanguage = understandQuery(search.query).language === "en" ? "en" : "id";
  const context = { question: original, mode: search.mode, asOf: search.asOf, product: search.product ?? null, coverage: search.productCoverage,
    ...(original !== search.query && { resolvedQuestion: search.query }),
    ...(previousDefaultLanguage !== answerLanguage && { answerLanguage }),
  };
  started = performance.now();
  const evidence = buildEvidence(search,
    setting(process.env.REGULATION_ANSWER_CONTEXT_TOKENS, 6500, 1500, 12000) -
      Buffer.byteLength(regulatoryPrompt + JSON.stringify(context)), setting(process.env.REGULATION_ANSWER_EVIDENCE_LIMIT, 6, 1, 10), answerLanguage);
  const render = (chosen?: ReturnType<typeof validateSelection>, generation?: "gemini" | "cache") => {
    const answer = answerFromEvidence(search, evidence, chosen, generation, answerLanguage, contextualDocuments);
    const en = answerLanguage === "en";
    if (clarify === "reference") answer.answer = en ? "Which document or requirement are you asking about?" : "Dokumen atau persyaratan mana yang Anda maksud?";
    if (clarify === "product") answer.answer = en ? "Which form of the product are you exporting? Give the product description or HS code if you know it."
      : "Produk dalam bentuk apa yang akan Anda ekspor? Sebutkan deskripsi produk atau kode HS jika diketahui.";
    if (contextualDocuments && contextualTopic === "issuer" && answer.sections.some((section) => section.evidenceIds.some((id) =>
      evidence.some((item) => item.id === id && item.identifier?.startsWith("PMK 155/PMK.04/2022") && item.article === "2"))) &&
      evidence.every((item) => item.applicability === "general_export")) {
      answer.evidenceStatus = "partial";
      answer.answer = en ? "The cited customs rules show where to file the PEB. They do not identify where to obtain each supporting document."
        : "Aturan kepabeanan yang dirujuk menunjukkan tempat penyampaian PEB. Sumber tersebut belum menjelaskan tempat memperoleh setiap dokumen pelengkap.";
    }
    return { ...answer, query: original,
      ...(!clarify && { researchContext: { query: search.query, productHs: effective.productHs, asOf: effective.asOf } }),
      interpretation,
      ...(interpreted && { interpretationUsage: { inputTokens: interpreted.inputTokens, outputTokens: interpreted.outputTokens } }),
    };
  };
  const fallback = render();
  timings.context = performance.now() - started;
  if (!evidence.length || clarify || fallback.evidenceStatus === "conflicting" || !geminiEnabled) {
    return { answer: fallback, clarification: Boolean(clarify) };
  }

  let deadline: AbortSignal | undefined;
  try {
    const output = setting(process.env.REGULATION_ANSWER_OUTPUT_TOKENS, 600, 128, 1500);
    const key = budget.pool === "local"
      ? digest(JSON.stringify([["local", ...runtime.cacheScope], regulatoryPrompt, answerModel(), output, context, evidence]))
      : null;
    if (key) {
      const cached = await runtime.db.rpc("read_regulation_answer", { key });
      if (!cached.error && cached.data) {
        try {
          const validation = performance.now();
          const chosen = validateSelection(cached.data, evidence, search.query);
          timings.grounding = performance.now() - validation;
          return { answer: render(chosen, "cache") };
        } catch { /* Revalidate current sources if the saved selection is invalid. */ }
      }
      const reservation = await runtime.db.rpc("reserve_regulation_answer", {
        cap: setting(process.env.REGULATION_ANSWER_DAILY_CAP, 10, 1, 100),
      });
      if (reservation.error || !reservation.data) return { answer: fallback, generationFailure: "budget_unavailable" };
    }

    started = performance.now();
    deadline = AbortSignal.timeout(12_000);
    const result = await selectRegulationEvidence(apiKey, context, evidence, output,
      AbortSignal.any([signal, deadline]), budget)
      .finally(() => { timings.gemini = performance.now() - started; });
    let chosen;
    let generationFailure: string | undefined;
    const validation = performance.now();
    try {
      chosen = validateSelection(result.text, evidence, search.query, !budget.trial);
    } catch (error) {
      generationFailure = error instanceof ZodError || error instanceof SyntaxError ? "invalid_model_output" : "invalid_grounding";
    }
    timings.grounding = performance.now() - validation;
    if (key) await runtime.db.rpc("finish_regulation_answer", {
      key, selected: chosen ? JSON.stringify({ sections: chosen }) : null, prompt_tokens: result.input, completion_tokens: result.output,
    });
    return {
      answer: chosen ? render(chosen, "gemini") : fallback,
      usage: { inputTokens: result.input, outputTokens: result.output },
      generationFailure,
    };
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? error.status : undefined;
    const generationFailure = error instanceof Error && error.message === "provider_capacity" ? "budget_unavailable"
      : deadline?.aborted ? "provider_timeout" : status === 429 ? "provider_rate_limit" : "generation_unavailable";
    return { answer: fallback, generationFailure };
  }
}
