import type { PublicProviderBudget } from "./public-limits";
import { createRankedGemini, selectRankedFindings } from "../gemini/ranked";
import { COFFEE_HS6, fallbackCoffeeOutlook } from "../trade/coffee-outlook";
import { EXPLANATION_MODEL, EXPLANATION_MODELS, traceBatch } from "../trade/ranked-explanation";
import { readBpsProduct, readBpsRelease } from "../bps/reader";
import { bpsCoffeeEvidence } from "../bps/coffee";
import { resolveCoffeeAnalysis, type CoffeeAnalysisView } from "./coffee-analysis";
import { coffeeAnalysisStore, coffeeCacheScope, coffeeDailyCap } from "./coffee-analysis-store";

export async function runCoffeeAnalysis(snapshotId?: string, dailyCap?: number, budget?: PublicProviderBudget):
  Promise<{ result: CoffeeAnalysisView } | { status: 404 | 422; message: string }> {
  const local = budget?.pool === "local";
  const cap = dailyCap ?? coffeeDailyCap(local);
  const model = EXPLANATION_MODELS.find(name => name === (process.env.TRADE_EXPLANATION_MODEL || EXPLANATION_MODEL));
  if (!model || !Number.isInteger(cap) || cap < 1 || cap > 20) throw new Error("Invalid coffee analysis configuration");
  const latest = await readBpsRelease();
  const release = !snapshotId || snapshotId === latest?.id ? latest : await readBpsRelease(snapshotId);
  if (!release) return { status: 404, message: "This green coffee release is unavailable." };
  const product = await readBpsProduct(release.id, COFFEE_HS6);
  if (!product) return { status: 404, message: "This green coffee release is unavailable." };
  const evidence = coffeeCacheScope(bpsCoffeeEvidence(product, model), local);
  if (!evidence.findings.length) return { status: 422, message: "This release does not have enough data for an outlook." };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const log = (event: string, durationMs?: number) => console.info(JSON.stringify({
    event: `coffee_analysis_${event}`, ...(durationMs === undefined ? {} : { durationMs }),
  }));
  try {
    const result = await resolveCoffeeAnalysis({
      evidence, snapshot: release.id, allowGenerate: release.id === latest?.id && Boolean(apiKey),
    }, coffeeAnalysisStore(cap, local, budget?.db), async input => {
      if (!apiKey) throw new Error("Gemini is unavailable");
      const slot = { hash: input.key, period: input.period, findings: input.findings };
      const raw = await selectRankedFindings(createRankedGemini(apiKey), [slot], model, "coffee", undefined, budget);
      try {
        return traceBatch([slot], raw)[0];
      } catch {
        return []; // Let the resolver record invalid content without caching it.
      }
    }, undefined, log);
    return { result };
  } catch {
    log("analysis_unavailable");
    return { result: { state: "data", generatedAt: null, coverage: evidence.period, sections: fallbackCoffeeOutlook(evidence) } };
  }
}
