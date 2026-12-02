import { createHash } from "node:crypto";
import type { z } from "zod";
import type { BpsProduct } from "../bps/exports";
import { coffeeComparisonFindings, destinationWithArticle, fullCoffeeExportYears, type comparisonQuery } from "../trade/coffee-comparison";
import type { ExplanationModel } from "../trade/ranked-explanation";

export const COMPARISON_VERSION = "bps-coffee-comparison-v1";

export function coffeeComparisonEvidence(product: BpsProduct, options: z.infer<typeof comparisonQuery>, model: ExplanationModel) {
  const { year, first, second } = options;
  const annual = fullCoffeeExportYears(product).find(item => item.year === year);
  if (!annual || !Object.hasOwn(product.countries, first) || !Object.hasOwn(product.countries, second)) return null;
  const market = (id: string) => ({
    name: destinationWithArticle(id, product.countries[id]), value: annual.destinations.get(id)?.value ?? null,
  });
  const findings = coffeeComparisonFindings([market(first), market(second)], year, options);
  const dataHash = createHash("sha256").update(JSON.stringify([options, findings])).digest("hex");
  const key = createHash("sha256").update(JSON.stringify([dataHash, COMPARISON_VERSION, model])).digest("hex");
  return { key, dataHash, promptVersion: COMPARISON_VERSION, model, period: year, start: Number(year), end: Number(year), findings };
}
