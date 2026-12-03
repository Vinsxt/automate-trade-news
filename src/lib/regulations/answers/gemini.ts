import { ThinkingLevel } from "@google/genai";
import { createRankedGemini } from "../../gemini/ranked";
import { EXPLANATION_MODEL, EXPLANATION_MODELS } from "../../trade/ranked-explanation";
import { regulatoryPrompt, sections, type buildEvidence } from "./answer";

export const answerModel = () => EXPLANATION_MODELS.find((model) => model === process.env.TRADE_EXPLANATION_MODEL) ?? EXPLANATION_MODEL;

export async function selectRegulationEvidence(apiKey: string, query: string, evidence: ReturnType<typeof buildEvidence>,
  maxOutputTokens: number, abortSignal: AbortSignal) {
  const result = await createRankedGemini(apiKey).models.generateContent({
    model: answerModel(), contents: JSON.stringify({ question: query, evidence }),
    config: { abortSignal, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, maxOutputTokens,
      systemInstruction: regulatoryPrompt, responseMimeType: "application/json",
      responseJsonSchema: { type: "object", properties: { sections: { type: "array", maxItems: 6, items: {
        type: "object", properties: { kind: { type: "string", enum: [...sections] },
          evidenceIds: { type: "array", minItems: 1, maxItems: 3, items: { type: "string", enum: evidence.map((item) => item.id) } } },
        required: ["kind", "evidenceIds"],
      } } }, required: ["sections"] },
    },
  });
  return { text: result.text ?? "", input: result.usageMetadata?.promptTokenCount ?? 0,
    output: (result.usageMetadata?.candidatesTokenCount ?? 0) + (result.usageMetadata?.thoughtsTokenCount ?? 0) };
}
