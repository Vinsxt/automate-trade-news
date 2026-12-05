import { generateWithBudget } from "../ai/public-gemini";
import type { PublicProviderBudget } from "../ai/public-limits";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { BEGINNER_CHOICES } from "../trade/beginner-brief";
import type { ExplanationModel, rankingEvidence } from "../trade/ranked-explanation";

export function createRankedGemini(apiKey: string) {
  return new GoogleGenAI({
    apiKey, enterprise: false, apiVersion: "v1beta",
    httpOptions: { baseUrl: "https://generativelanguage.googleapis.com/", retryOptions: { attempts: 1 } },
  });
}

export async function selectRankedFindings(ai: GoogleGenAI, misses: ReturnType<typeof rankingEvidence>[], model: ExplanationModel,
  mode: "ranked" | "beginner" | "coffee" | "coffee-comparison" = "ranked", shipment?: "sample" | "order" | "", budget?: PublicProviderBudget) {
  const coffee = mode === "coffee" || mode === "coffee-comparison";
  // Send transformed signals only. Exact values, product, market and release IDs stay local.
  const response = await generateWithBudget(ai, {
    model,
    contents: JSON.stringify(misses.map((row, slot) => ({
      slot, evidence: row.findings.map(({ id, signal }) => ({ id, signal })),
    }))),
    config: {
      abortSignal: AbortSignal.timeout(coffee ? 30_000 : 55_000),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: mode === "coffee-comparison"
        ? `Help a beginner compare two green coffee destinations. Shipment: ${shipment || "undecided"}. For each slot choose one direction-, one potential-, then one risk- ID. Lead with the shipment evidence most relevant to the seller's buyer contacts. Pick one useful next action given the shipment and buyer context, favoring the next unresolved check before spending money. Use only supplied evidence IDs.`
        : mode === "coffee"
        ? "Build a cautious outlook for Indonesian green coffee exports. For each slot choose exactly one direction-, one potential-, then one risk- ID. Prioritize a destination with large Indonesian shipments, a destination with a positive latest export trend if supported, and a caveat that materially qualifies the outlook. Use only supplied evidence identifiers."
        : mode === "beginner"
        ? "For each anonymous slot return IDs in this order: lead fact, qualifying fact, research question. Use only IDs in that slot. A fact cannot start with check-, and weight-gap cannot lead. If another fact has the opposite direction from the lead, use one as the qualifier. If the lead is neutral and a signal fell, qualify with a falling signal. Avoid pairing size with annual. Pick a check- question that helps a first-time exporter act on the evidence."
        : "For every slot choose the two findings most useful to an exporter comparing markets, most useful first. Return only slot numbers and evidence IDs.",
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "array", minItems: misses.length, maxItems: misses.length,
        items: { type: "object", properties: {
          slot: { type: "integer" },
          findings: { type: "array", minItems: mode === "ranked" ? 1 : 3, maxItems: 3,
            items: { type: "string", enum: coffee ? misses.flatMap(row => row.findings.map(finding => finding.id)) : mode === "beginner" ? [...BEGINNER_CHOICES] : ["size", "growth", "share"] } },
        }, required: ["slot", "findings"] },
      },
    },
  }, budget);
  return response.text ?? "";
}
