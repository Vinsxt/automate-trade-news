import { generateWithBudget } from "../../ai/public-gemini";
import type { PublicProviderBudget } from "../../ai/public-limits";
import { ThinkingLevel } from "@google/genai";
import { createRankedGemini } from "../../gemini/ranked";
import { EXPLANATION_MODEL, EXPLANATION_MODELS } from "../../trade/ranked-explanation";
import { regulatoryPrompt, sections, type buildEvidence } from "./answer";

export const answerModel = () => EXPLANATION_MODELS.find((model) => model === process.env.TRADE_EXPLANATION_MODEL) ?? EXPLANATION_MODEL;

export async function selectRegulationEvidence(apiKey: string, research: { question: string; mode: string; asOf: string;
  product: { hsCode: string; name: string } | null; coverage?: string }, evidence: ReturnType<typeof buildEvidence>,
  maxOutputTokens: number, abortSignal: AbortSignal, budget: PublicProviderBudget) {
  const result = await generateWithBudget(createRankedGemini(apiKey), {
    model: answerModel(), contents: JSON.stringify({ ...research, evidence }),
    config: { abortSignal, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, maxOutputTokens,
      systemInstruction: regulatoryPrompt, responseMimeType: "application/json",
      responseJsonSchema: { type: "object", properties: { sections: { type: "array", maxItems: 6, items: {
        type: "object", properties: { kind: { type: "string", enum: [...sections] },
          evidenceIds: { type: "array", minItems: 1, maxItems: 1, items: { type: "string", enum: evidence.map((item) => item.id) } },
          takeaway: { type: "string", enum: [...new Set(evidence.map((item) => item.takeaway))] } },
        required: ["kind", "evidenceIds", "takeaway"],
      } } }, required: ["sections"] },
    },
  }, budget);
  return { text: result.text ?? "", input: result.usageMetadata?.promptTokenCount ?? 0,
    output: (result.usageMetadata?.candidatesTokenCount ?? 0) + (result.usageMetadata?.thoughtsTokenCount ?? 0) };
}
