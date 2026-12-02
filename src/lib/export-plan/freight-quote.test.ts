import assert from "node:assert/strict";
import { test } from "node:test";
import { blankPlan, coffeeBudget, planSchema } from "./coffee";
import { confirmedFreightBudget, quoteFollowUp, quoteSignalsSchema, scanFreightQuote } from "./freight-quote";

const quote = [
  "Freight IDR 600,000",
  "Documents USD 10",
  "Pickup Rp 75.000,50",
  "Storage excluded",
  "Payment due 10 Dec 2026",
  "Grand total IDR 1,700,000",
  "Insurance IDR 10,000 per kg",
  "Quote prepared for seller@example.test",
].join("\n");

test("quote review keeps source text on the device and only suggests safe IDR defaults", () => {
  const review = scanFreightQuote(quote)!;
  assert.deepEqual(review.lines.map(line => line.kind), [
    "charge", "charge", "charge", "excluded", "terms", "total", "charge", "other",
  ]);
  assert.deepEqual(review.lines.map(line => line.idr), ["600000", "", "75000.50", "", "", "", "", ""]);
  assert.equal(review.lines[3].text, "Storage excluded");
  assert.equal(quoteFollowUp(review.signals).line, 3);
  assert.equal(quoteFollowUp(review.signals, 72).line, 3);
  assert.equal(quoteFollowUp(review.signals, 1).line, 1);
  const payload = quoteSignalsSchema.parse({ signals: review.signals });
  assert.doesNotMatch(JSON.stringify(payload), /600|2026|@|Storage excluded|seller/i);
  assert.equal(quoteSignalsSchema.safeParse({ signals: review.signals, quote }).success, false);
  assert.equal(scanFreightQuote("Freight IDR 10,000-12,000")?.lines[0].idr, "");
  assert.equal(scanFreightQuote("Freight $150")?.lines[0].idr, "");
});

test("confirmed freight excludes quoted totals and preserves unknown timing", () => {
  const { lines } = scanFreightQuote(quote)!;
  const freight = confirmedFreightBudget(lines, {
    0: { payer: true, idr: "600000", timing: "before" },
    1: { payer: true, idr: "150000", timing: "" },
    3: { payer: true, idr: "25000", timing: "before" },
    5: { payer: true, idr: "1700000", timing: "before" },
  });
  assert.deepEqual(freight, { total: 75_000_000, early: null });
  assert.equal(confirmedFreightBudget(lines, { 1: { payer: true, idr: "", timing: "before" } }), null);
  assert.equal(confirmedFreightBudget(lines, { 5: { payer: true, idr: "1700000", timing: "before" } }), null);
  assert.equal(coffeeBudget({ ...blankPlan, freight: freight!, revenue: "1500000", advance: "100000" }).cash, null);
});

test("freight folds into the budget once while existing costs and older drafts still work", () => {
  const legacy = { ...blankPlan, revenue: "1500000", costs: "50000", earlyCosts: "20000", advance: "100000" };
  assert.equal(planSchema.safeParse(legacy).success, true);
  assert.deepEqual(coffeeBudget(legacy), { invalid: false, balance: 1450000, cash: 0 });
  const freight = { total: 75_000_000, early: 60_000_000 };
  assert.deepEqual(coffeeBudget({ ...legacy, freight }), { invalid: false, balance: 700000, cash: 520000 });
  assert.equal(coffeeBudget({ ...legacy, freight, earlyCosts: "" }).cash, null);
  assert.equal(coffeeBudget({ ...legacy, freight, earlyCosts: "50001" }).invalid, true);
  assert.equal(coffeeBudget({ ...blankPlan, freight, advance: "100000" }).cash, 500000);
});
