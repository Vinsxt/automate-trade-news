import assert from "node:assert/strict";
import { test } from "node:test";
import { blankPlan, planSchema, type CoffeePlan } from "./coffee";
import { readinessPriority, shipmentReadiness } from "./readiness";

const draft: CoffeePlan = {
  ...blankPlan, destination: "JP", shipment: "order", buyer: "yes", capacity: "120", size: "100", grade: "Grade 1",
  checks: true, revenue: "1500000", advance: "100000", cashAvailable: "200000",
  freight: { total: 60_000_000, early: 60_000_000, tradeTerm: "FOB", arrivalDate: "2026-12-18", exclusionsReviewed: true },
  buyerTerms: { grade: "1", quantity: "100", tradeTerm: "FOB", arrivalDate: "2026-12-20", paymentDate: "2026-12-30" },
};

test("readiness uses the budget cash needed after advance and treats zero as known", () => {
  const ready = shipmentReadiness(draft);
  assert.deepEqual(ready.issues, ["cash_gap"]);
  assert.equal(ready.needed, 50_000_000);
  assert.equal(ready.gap, 30_000_000);
  assert.equal(shipmentReadiness({ ...draft, cashAvailable: "0" }).gap, 50_000_000);
  assert.deepEqual(shipmentReadiness({ ...draft, cashAvailable: "500000" }).issues, []);
  assert.equal(shipmentReadiness({ ...draft, cashAvailable: "" }).gap, null);
  assert.equal(shipmentReadiness({ ...draft, freight: { ...draft.freight!, early: null } }).needed, null);
});

test("readiness reconciles changed shipment facts and distinguishes outdated drafts", () => {
  const check = shipmentReadiness({
    ...draft, size: "130", grade: "Grade 2", checks: false,
    freight: { ...draft.freight!, tradeTerm: "CIF", arrivalDate: "2026-12-22", exclusionsReviewed: false },
  });
  assert.deepEqual(check.fulfillment, ["stock", "product", "delivery"]);
  assert.deepEqual(check.verification, ["exclusions", "official"]);
  assert.equal(readinessPriority(check.issues), "stock");
  assert.equal(planSchema.safeParse(blankPlan).success, true);
  assert.ok(shipmentReadiness(blankPlan).issues.includes("buyer"));
  assert.ok(shipmentReadiness(blankPlan).issues.includes("official"));
});
