import assert from "node:assert/strict";
import test from "node:test";
import { EXPLANATION_MODEL } from "./ranked-explanation";
import { coffeeOutlookEvidence, coffeeOverview, traceCoffeeOutlook } from "./coffee-outlook";
import type { RankedRelease } from "./ranked-snapshot";

function rankedRow(overrides: Partial<RankedRelease["rankings"][number]> = {}): RankedRelease["rankings"][number] {
  return {
    reporter: 276, marketName: "Germany", hs6: "090111", edition: "H6", referenceYear: 2025,
    method: "opportunity-v1", eligibleCount: 3, shortlisted: true, reason: null, score: 50,
    hasWeightComparison: false, components: { marketSize: 0, importGrowth: -12, indonesiaShareGain: 1.8 },
    points: { marketSize: 0, importGrowth: 50, indonesiaShareGain: 100 }, ...overrides,
  };
}

test("coffee leaders use a complete multi-year sum and preserve exact cutoff ties", () => {
  const ranking = { hs6: "090111", productName: "Coffee", referenceYear: 2025, rankings: [
    rankedRow({ reporter: 276, marketName: "Germany", score: 100 }),
    rankedRow({ reporter: 842, marketName: "United States", score: 30 }),
    rankedRow({ reporter: 392, marketName: "Japan", score: null, components: null }),
    rankedRow({ reporter: 528, marketName: "Netherlands" }),
    rankedRow({ reporter: 156, marketName: "China" }),
  ] };
  const observations = (values: (number | null)[]) => values.map((importValue, index) => ({ period: String(2022 + index), importValue }));
  const overview = coffeeOverview(ranking, new Map([
    [276, observations([1, 2, 3, 10])],
    [842, observations([9, 10, 11, 12])],
    [392, observations([1, 2, 5, 8])],
    [528, observations([4, 4, 4, 4])],
    [156, observations([100, null, 100, 100])],
  ]));
  assert.deepEqual(overview.leaders.map(row => row.reporter), [842, 276, 392, 528]);
  assert.equal(overview.markets.length, 4);
  const evidence = coffeeOutlookEvidence(overview, EXPLANATION_MODEL);
  assert.match(traceCoffeeOutlook(evidence, ["direction-0", "potential-1", "risk-value"])[0], /United States.*2026/);
  assert.throws(() => traceCoffeeOutlook(evidence, ["potential-1", "direction-0", "risk-value"]));
  assert.throws(() => traceCoffeeOutlook(evidence, ["direction-99", "potential-check", "risk-value"]));
});
