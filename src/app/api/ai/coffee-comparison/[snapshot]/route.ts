import { allowsAiOrigin, hasEmptyApiBody } from "@/lib/api/request";
import { withPublicAi } from "@/lib/ai/public-limits";
import { coffeeAnalysisStore, coffeeCacheScope, coffeeDailyCap } from "@/lib/ai/coffee-analysis-store";
import { resolveCoffeeAnalysis } from "@/lib/ai/coffee-analysis";
import { coffeeComparisonEvidence } from "@/lib/ai/coffee-comparison-evidence";
import { readBpsProduct, readBpsRelease } from "@/lib/bps/reader";
import { createRankedGemini, selectRankedFindings } from "@/lib/gemini/ranked";
import { comparisonQuery, fallbackCoffeeComparison, REPORTER_MARKETS } from "@/lib/trade/coffee-comparison";
import { COFFEE_HS6 } from "@/lib/trade/coffee-outlook";
import { EXPLANATION_MODEL, EXPLANATION_MODELS, traceBatch } from "@/lib/trade/ranked-explanation";

export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request, { params }: { params: Promise<{ snapshot: string }> }) {
  const url = new URL(request.url);
  if (!allowsAiOrigin(request)) {
    return Response.json({ message: "This request must come from the trade dashboard." }, { status: 403, headers });
  }
  const { snapshot } = await params;
  const options = comparisonQuery.safeParse(Object.fromEntries(url.searchParams));
  const markets = Object.values(REPORTER_MARKETS);
  if (!/^[a-f0-9]{64}$/.test(snapshot) || !options.success || new Set(url.searchParams.keys()).size !== url.searchParams.size ||
      !markets.includes(options.data.first) || !markets.includes(options.data.second)) {
    return Response.json({ message: "Choose two different markets and a valid comparison year." }, { status: 400, headers });
  }
  if (!await hasEmptyApiBody(request)) return Response.json({ message: "Send this request without a body." }, { status: 400, headers });
  return withPublicAi(request, async (budget) => {
    try {
      const product = await readBpsProduct(snapshot, COFFEE_HS6);
      if (!product) return Response.json({ message: "This green coffee release is unavailable." }, { status: 404, headers });
      const model = EXPLANATION_MODELS.find(item => item === process.env.TRADE_EXPLANATION_MODEL) ?? EXPLANATION_MODEL;
      const evidence = coffeeComparisonEvidence(product, options.data, model);
      if (!evidence) return Response.json({ message: "Comparison data is unavailable for these selections." }, { status: 422, headers });
      const fallbackSections = fallbackCoffeeComparison(evidence.findings);
      const fallback = { state: "data", sections: fallbackSections, coverage: evidence.period, generatedAt: null };
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      const local = budget.pool === "local";
      try {
        const latest = await readBpsRelease();
        const result = await resolveCoffeeAnalysis({
          evidence: coffeeCacheScope(evidence, local), snapshot, fallbackSections, allowGenerate: Boolean(apiKey) && latest?.id === snapshot,
        }, coffeeAnalysisStore(coffeeDailyCap(local), local, budget.db), async input => {
          if (!apiKey) return [];
          const slot = { hash: input.key, period: input.period, findings: input.findings };
          const response = await selectRankedFindings(createRankedGemini(apiKey), [slot], model, "coffee-comparison", options.data.shipment, budget);
          try { return traceBatch([slot], response)[0]; } catch { return []; }
        });
        return Response.json(result, { headers });
      } catch {
        return Response.json(fallback, { headers });
      }
    } catch {
      return Response.json({ message: "The market comparison is temporarily unavailable." }, { status: 503, headers });
    }
  });
}
