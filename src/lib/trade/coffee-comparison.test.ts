import assert from "node:assert/strict";
import test from "node:test";
import type { BpsProduct } from "../bps/exports";
import { coffeeComparisonEvidence } from "../ai/coffee-comparison-evidence";
import { traceCoffeeOutlook } from "./coffee-outlook";
import { buyerForMarket, coffeeComparisonMarkets, comparisonPeriod, fallbackCoffeeComparison } from "./coffee-comparison";
import { EXPLANATION_MODEL } from "./ranked-explanation";

const year = (value: string) => Array.from({ length: 12 }, (_, i) => `${value}-${String(i + 1).padStart(2, "0")}`);
const product: BpsProduct = {
  countries: { US: "United States", DE: "Germany", AE: "United Arab Emirates" },
  periods: [...year("2024"), ...year("2025"), "2026-01"],
  observations: [
    ["2024-01", "US", 12, 4], ["2024-01", "DE", 6, 2], ["2024-01", "AE", 4, 2],
    ["2025-01", "US", 10, 4], ["2025-01", "DE", 0, 0], ["2026-01", "US", 100, 50],
  ],
};
const imports = new Map([
  [842, [{ period: "2025", importValue: 400 }, { period: "2024", importValue: 300 }]],
  [276, [{ period: "2025", importValue: 0 }]],
  [784, [{ period: "2024", importValue: 100 }]],
]);
const scenario = { first: "US", second: "DE", year: "2025", buyer: "second", shipment: "sample" } as const;

test("comparison uses the newest common complete year and distinguishes absent values from reported zero", () => {
  const [us, germany, emirates] = coffeeComparisonMarkets(product, imports, ["US", "DE"]);
  assert.equal(comparisonPeriod(us, germany), "2025");
  assert.equal(comparisonPeriod(us, emirates), "2024");
  assert.deepEqual(germany.years[0], { year: "2025", exports: 0, weight: 0, imports: 0 });
  assert.deepEqual(emirates.years[0], { year: "2025", exports: null, weight: null, imports: null });
  const [first, second] = coffeeComparisonMarkets(product, new Map(), ["US", "DE"]);
  assert.equal(comparisonPeriod(first, second), "2025");
});

test("comparison guidance is scoped to the exact scenario and validates the AI's choices", () => {
  const evidence = coffeeComparisonEvidence(product, scenario, EXPLANATION_MODEL)!;
  assert.equal(coffeeComparisonEvidence(product, { ...scenario, year: "2026" }, EXPLANATION_MODEL), null);
  assert.notEqual(evidence.key, coffeeComparisonEvidence(product, { ...scenario, buyer: "neither" }, EXPLANATION_MODEL)?.key);
  assert.match(fallbackCoffeeComparison(evidence.findings)[1], /sample weight/);
  assert.match(traceCoffeeOutlook(evidence, ["direction-1", "potential-check", "risk-buyers"])[0], /Germany/);
  assert.throws(() => traceCoffeeOutlook(evidence, ["direction-1", "potential-buyer", "risk-buyers"]));
  assert.equal(buyerForMarket(scenario.buyer, "first"), "no");
  assert.equal(buyerForMarket(scenario.buyer, "second"), "yes");
});
