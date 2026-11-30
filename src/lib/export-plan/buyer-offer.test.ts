import assert from "node:assert/strict";
import { test } from "node:test";
import { blankPlan } from "./coffee";
import { buyerFollowUp, buyerIssueRequest, compareBuyerOffer, scanBuyerOffer } from "./buyer-offer";
import { datesIn } from "./delivery-terms";

const text = [
  "Grade: Grade 2",
  "Quantity: 120 kg",
  "Unit price: USD 8 per kg",
  "Order total: IDR 1.500.000",
  "Delivery term: CIF Yokohama",
  "Required arrival date: 12 Dec 2026",
  "Balance payment due Dec 30, 2026",
  "Contact: private@example.test",
].join("\n");

test("the offer scan keeps original evidence and does not guess ambiguous values", () => {
  const offer = scanBuyerOffer(text)!;
  assert.equal(offer.inputs.grade, "Grade 2");
  assert.equal(offer.inputs.quantity, "120");
  assert.equal(offer.inputs.tradeTerm, "CIF");
  assert.equal(offer.inputs.deliveryDate, "2026-12-12");
  assert.equal(offer.inputs.paymentDate, "2026-12-30");
  assert.equal(offer.inputs.total, "1500000");
  assert.equal(offer.inputs.advance, "");
  assert.deepEqual(offer.evidence.total, ["Unit price: USD 8 per kg", "Order total: IDR 1.500.000"]);
  assert.equal(scanBuyerOffer("Total USD 600")?.inputs.total, "");
  assert.equal(scanBuyerOffer("Total IDR 5,000 per kg")?.inputs.total, "");
  assert.equal(scanBuyerOffer("Total IDR 5,000\nTotal USD 500")?.inputs.total, "");
  assert.equal(scanBuyerOffer("Quantity: 100 kg or 120 kg")?.inputs.quantity, "");
  assert.equal(scanBuyerOffer("FOB Jakarta\nDelivery by: 12 Dec 2026")?.inputs.deliveryDate, "");
  assert.deepEqual(datesIn("Delivery 12/11/2026 or 2026-02-30"), []);
});

test("the offer check flags mismatches and withholds its budget handoff", () => {
  const plan = {
    ...blankPlan, grade: "Grade 1", size: "100", capacity: "100",
    freight: { total: 60_000_000, early: 60_000_000, tradeTerm: "FOB" as const, arrivalDate: "2026-12-18" },
  };
  const offer = { ...scanBuyerOffer(text)!.inputs, advance: "100000", timingConfirmed: true };
  const mismatch = compareBuyerOffer(plan, offer);
  assert.deepEqual(mismatch.issues, ["capacity", "quantity", "grade", "trade_term", "delivery_date"]);
  assert.equal(mismatch.canApply, false);
  assert.equal(mismatch.cash, null);
  const corrected = { ...offer, grade: "1", quantity: "100", tradeTerm: "FOB" as const, deliveryDate: "2026-12-20" };
  const budget = compareBuyerOffer(plan, corrected);
  assert.deepEqual(budget.issues, ["cash_gap"]);
  assert.equal(budget.balance, 900000);
  assert.equal(budget.cash, 500000);
  assert.equal(budget.canApply, true);
  const unconfirmed = compareBuyerOffer(plan, { ...corrected, timingConfirmed: false });
  assert.equal(unconfirmed.cash, null);
  assert.equal(unconfirmed.canApply, false);
  assert.equal(buyerFollowUp(unconfirmed.issues), "cost_timing");
  assert.equal(buyerIssueRequest.safeParse({ issues: budget.issues, offer: text }).success, false);
});
