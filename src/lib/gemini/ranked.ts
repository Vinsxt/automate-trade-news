import { generateWithBudget } from "../ai/public-gemini";
import type { PublicProviderBudget } from "../ai/public-limits";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { ExplanationModel, rankingEvidence } from "../trade/ranked-explanation";

export function createRankedGemini(apiKey: string) {
  return new GoogleGenAI({
    apiKey, enterprise: false, apiVersion: "v1beta",
    httpOptions: { baseUrl: "https://generativelanguage.googleapis.com/", retryOptions: { attempts: 1 } },
  });
}

export async function selectRankedFindings(ai: GoogleGenAI, misses: ReturnType<typeof rankingEvidence>[], model: ExplanationModel,
  mode: "coffee" | "coffee-comparison", shipment?: "sample" | "order" | "", budget?: PublicProviderBudget) {
  // Send transformed signals only. Exact values, product, market and release IDs stay local.
  const response = await generateWithBudget(ai, {
    model,
    contents: JSON.stringify(misses.map((row, slot) => ({
      slot, evidence: row.findings.map(({ id, signal }) => ({ id, signal })),
    }))),
    config: {
      abortSignal: AbortSignal.timeout(30_000),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: mode === "coffee-comparison"
        ? `Help a beginner compare two green coffee destinations. Shipment: ${shipment || "undecided"}. For each slot choose one direction-, one potential-, then one risk- ID. Lead with the shipment evidence most relevant to the seller's buyer contacts. Pick one useful next action given the shipment and buyer context, favoring the next unresolved check before spending money. Use only supplied evidence IDs.`
        : "Build a cautious outlook for Indonesian green coffee exports. For each slot choose exactly one direction-, one potential-, then one risk- ID. Prioritize a destination with large Indonesian shipments, a destination with a positive latest export trend if supported, and a caveat that materially qualifies the outlook. Use only supplied evidence identifiers.",
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "array", minItems: misses.length, maxItems: misses.length,
        items: { type: "object", properties: {
          slot: { type: "integer" },
          findings: { type: "array", minItems: 3, maxItems: 3,
            items: { type: "string", enum: misses.flatMap(row => row.findings.map(finding => finding.id)) } },
        }, required: ["slot", "findings"] },
      },
    },
  }, budget);
  return response.text ?? "";
}
