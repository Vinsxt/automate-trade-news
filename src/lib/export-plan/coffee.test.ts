import assert from "node:assert/strict";
import { test } from "node:test";
import { blankPlan, coffeeBudget, coffeeNextStep, planSchema, type CoffeePlan } from "./coffee";

const order: CoffeePlan = { ...blankPlan, destination: "JP", shipment: "order", buyer: "yes", size: "100", capacity: "150" };

test("prioritizes shipment blockers before financial review", () => {
  assert.equal(coffeeNextStep(blankPlan), "destination");
  assert.equal(coffeeNextStep({ ...order, capacity: "" }), "capacity");
  assert.equal(coffeeNextStep({ ...order, capacity: "0" }), "resize");
  assert.equal(coffeeNextStep({ ...order, size: "151" }), "resize");
  assert.equal(coffeeNextStep({ ...order, shipment: "" }), "shipment");
  assert.equal(coffeeNextStep({ ...order, buyer: "no" }), "buyer");
  assert.equal(coffeeNextStep({ ...order, size: "0" }), "quantity");
  assert.equal(coffeeNextStep(order), "requirements");
  assert.equal(coffeeNextStep({ ...order, checks: true }), "quote");
  assert.equal(coffeeNextStep({ ...order, checks: true, revenue: "100", costs: "60", earlyCosts: "50", advance: "0" }), "review");
});

test("distinguishes unknown amounts from zero and rejects inconsistent amounts", () => {
  assert.deepEqual(coffeeBudget(blankPlan), { invalid: false, balance: null, cash: null });
  assert.deepEqual(coffeeBudget({ ...order, revenue: "100", costs: "120", earlyCosts: "70", advance: "20" }),
    { invalid: false, balance: -20, cash: 50 });
  assert.equal(coffeeBudget({ ...order, revenue: "0", advance: "1" }).invalid, true);
  assert.equal(coffeeBudget({ ...order, costs: "40", earlyCosts: "41" }).invalid, true);
  assert.equal(coffeeBudget({ ...order, earlyCosts: "0", advance: "0" }).cash, 0);
  assert.equal(planSchema.safeParse({ ...order, checks: "true" }).success, false);
});
