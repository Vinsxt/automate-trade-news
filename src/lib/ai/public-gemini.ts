import type { GenerateContentParameters, GoogleGenAI } from "@google/genai";
import { recordProviderFailure, type PublicProviderBudget } from "./public-limits";

export async function generateWithBudget(ai: GoogleGenAI, params: GenerateContentParameters, budget?: PublicProviderBudget, optionalCapacity = false) {
  if (!budget) return ai.models.generateContent(params);
  const { abortSignal, ...config } = params.config ?? {};
  const input = Buffer.byteLength(JSON.stringify({ contents: params.contents, config }));
  const output = (config.maxOutputTokens ?? 768) + 1_024;
  const reservation = await budget.reserve({ gemini_calls: 1, gemini_input: input, gemini_output: output }, optionalCapacity);
  const response = await ai.models.generateContent({
    ...params, config: { ...config, maxOutputTokens: config.maxOutputTokens ?? 768,
      abortSignal: AbortSignal.any(abortSignal ? [abortSignal, budget.signal] : [budget.signal]) },
  }).catch(async (error: unknown) => {
    if (!budget.signal.aborted) await recordProviderFailure(budget.db, budget.pool, "gemini", abortSignal?.aborted ? "timeout" : "upstream_error");
    throw error;
  });
  const usage = response.usageMetadata;
  if (usage) await budget.record(reservation, {
    gemini_calls: 1, ...(usage.promptTokenCount !== undefined && { gemini_input: usage.promptTokenCount }),
    ...(usage.candidatesTokenCount !== undefined || usage.thoughtsTokenCount !== undefined
      ? { gemini_output: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0) } : {}),
  });
  if (budget.blocked) throw budget.blocked;
  return response;
}
