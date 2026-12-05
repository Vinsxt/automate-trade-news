import { generateWithBudget } from "./public-gemini";
import type { PublicProviderBudget } from "./public-limits";
import { createHash } from "node:crypto";
import { ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { readBpsRelease } from "../bps/reader";
import { createRankedGemini } from "../gemini/ranked";
import { EXPLANATION_MODEL, EXPLANATION_MODELS } from "../trade/ranked-explanation";
import { coffeeAnalysisStore } from "./coffee-analysis-store";

export async function readReviewBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 8_192) throw new Error("Review body too large");
      body += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function pickReviewPriority<T extends string | number>(
  signals: object, choices: T[], promptVersion: string, instruction: string, budget: PublicProviderBudget,
): Promise<T | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = EXPLANATION_MODELS.find(item => item === process.env.TRADE_EXPLANATION_MODEL) ?? EXPLANATION_MODEL;
  if (!apiKey || choices.length < 2) return null;
  try {
    const latest = await readBpsRelease();
    if (!latest) return null;
    const store = coffeeAnalysisStore(Number(process.env.COFFEE_AI_DAILY_CAP ?? 1));
    const key = createHash("sha256").update(JSON.stringify([promptVersion, model, signals])).digest("hex");
    const reservation = await store.reserve({ snapshot: latest.id, evidence: { key, model, promptVersion }, allowGenerate: true });
    if (reservation.state !== "reserved") return null;

    let status: "provider_error" | "invalid" | "passed" = "provider_error";
    try {
      const response = await generateWithBudget(createRankedGemini(apiKey), {
        model,
        contents: JSON.stringify(signals),
        config: {
          abortSignal: AbortSignal.timeout(25_000),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: instruction,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object", required: ["choice"],
            properties: { choice: { type: typeof choices[0] === "number" ? "integer" : "string", enum: choices } },
          },
        },
      }, budget);
      status = "invalid";
      const { choice } = z.strictObject({ choice: z.union([z.string(), z.number()]) }).parse(JSON.parse(response.text ?? ""));
      const selected = choices.find(option => option === choice);
      if (selected === undefined) return null;
      status = "passed";
      return selected;
    } catch {
      return null;
    } finally {
      await store.finish(reservation.attemptId, status).catch(() => {});
    }
  } catch {
    return null;
  }
}
