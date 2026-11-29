import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateExports, compareExportPeriods, type BpsProduct } from "./exports";

test("BPS aggregation keeps zero and propagates unavailable measures across tariff lines", () => {
  assert.deepEqual(aggregateExports([
    ["2025-01", "JP", 0, 3], ["2025-01", "JP", 5, null], ["2025-01", "DE", 0, 0],
  ]), [["2025-01", "DE", 0, 0], ["2025-01", "JP", 5, null]]);
});

test("BPS ranking compares matching months, shares ties, and leaves unavailable destinations unranked", () => {
  const product: BpsProduct = {
    periods: ["2025-01", "2025-02", "2026-01"],
    countries: { DE: "Germany", JP: "Japan", US: "United States" },
    observations: [
      ["2025-01", "JP", 10, 2], ["2025-02", "JP", 100, 20], ["2025-01", "US", 0, 0],
      ["2026-01", "JP", 15, 3], ["2026-01", "DE", 15, 4], ["2026-01", "US", null, 7],
    ],
  };
  const result = compareExportPeriods(product, "2026");
  assert.deepEqual(result.destinations.map(({ id, growth, rank }) => [id, growth, rank]), [
    ["DE", null, 1], ["JP", 50, 1], ["US", null, null],
  ]);
  assert.deepEqual(compareExportPeriods(product, "2022").destinations, []);
});
