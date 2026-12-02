import { z } from "zod";
import { compareBuyerOffer } from "./buyer-offer";
import { coffeeBudget, planWeight, type CoffeePlan } from "./coffee";
import { idrCents } from "./freight-quote";

const issueOrder = ["shipment", "stock", "product", "delivery", "official", "buyer", "freight", "exclusions",
  "budget", "cash_amount", "cash_gap", "loss"] as const;
const issueSchema = z.enum(issueOrder);
export type ReadinessIssue = z.infer<typeof issueSchema>;
export const readinessRequest = z.strictObject({ issues: z.array(issueSchema).min(1).max(issueOrder.length) })
  .refine(({ issues }) => new Set(issues).size === issues.length);
export const readinessResponse = z.strictObject({ state: z.enum(["ai", "local"]), issue: issueSchema });

export const readinessActions = {
  shipment: { label: "Shipment details are incomplete", action: "Confirm the destination, shipment type, grade, and net weight.", link: "export-plan-shipment" },
  stock: { label: "Available stock needs confirmation", action: "Confirm what you can supply or lower the planned quantity to fit available stock.", link: "export-plan-shipment" },
  product: { label: "Buyer grade or quantity differs from the shipment", action: "Confirm the required grade and net weight with the buyer and reconcile them with your plan.", link: "buyer-offer-review" },
  delivery: { label: "Buyer delivery terms conflict with the freight quote", action: "Agree on a trade term and arrival date that the freight quote can meet.", link: "buyer-offer-review" },
  official: { label: "Official requirements still need your check", action: "Review the linked export and destination requirements for this shipment.", link: "export-plan-checks" },
  buyer: { label: "Buyer terms are incomplete", action: "Review the buyer offer and save the agreed grade, quantity, trade term, arrival date, and balance payment date.", link: "buyer-offer-review" },
  freight: { label: "Freight details are incomplete", action: "Confirm the freight charges, trade term, and expected arrival from the quote.", link: "freight-quote-review" },
  exclusions: { label: "Freight exclusions still need your review", action: "Confirm which exclusions apply, who pays them, and when they are due.", link: "freight-quote-review" },
  budget: { label: "The budget is missing valid amounts or timing", action: "Check the buyer payment, costs, and amounts due before the balance.", link: "export-plan-budget" },
  cash_amount: { label: "Cash available for this shipment is unknown", action: "Enter the cash you can set aside for this shipment.", link: "readiness-cash-available" },
  cash_gap: { label: "Available cash falls short before the buyer pays", action: "Ask the buyer about an additional advance before your first shipment cost is due.", link: "buyer-offer-review" },
  loss: { label: "The current estimate shows a loss", action: "Review the buyer price and confirmed costs before committing.", link: "export-plan-budget" },
} satisfies Record<ReadinessIssue, { label: string; action: string; link: string }>;

export function shipmentReadiness(plan: CoffeePlan) {
  const fulfillment: ReadinessIssue[] = [];
  const verification: ReadinessIssue[] = [];
  const funding: ReadinessIssue[] = [];
  const planned = planWeight(plan.size);
  const capacity = planWeight(plan.capacity);
  if (!plan.destination || !plan.shipment || !plan.grade?.trim() || !planned) fulfillment.push("shipment");
  if (!capacity || (planned !== null && planned > capacity)) fulfillment.push("stock");

  const terms = plan.buyerTerms;
  if (terms) {
    const { issues } = compareBuyerOffer(plan, {
      grade: terms.grade, quantity: terms.quantity, tradeTerm: terms.tradeTerm ?? "",
      deliveryDate: terms.arrivalDate ?? "", paymentDate: terms.paymentDate ?? "",
      total: plan.revenue, advance: plan.advance, timingConfirmed: true,
    });
    if (issues.includes("quantity") || issues.includes("grade")) fulfillment.push("product");
    if (issues.includes("trade_term") || issues.includes("delivery_date")) fulfillment.push("delivery");
  }

  if (!terms?.grade.trim() || !planWeight(terms.quantity) || !terms.tradeTerm || !terms.arrivalDate || !terms.paymentDate) verification.push("buyer");
  if (!plan.freight?.tradeTerm || !plan.freight.arrivalDate) verification.push("freight");
  if (plan.freight && !plan.freight.exclusionsReviewed) verification.push("exclusions");
  if (!plan.checks) verification.push("official");

  const budget = coffeeBudget(plan);
  const available = idrCents(plan.cashAvailable ?? "");
  const needed = budget.cash === null ? null : Math.round(budget.cash * 100);
  const gap = needed !== null && available !== null ? Math.max(0, needed - available) : null;
  if (budget.invalid || budget.balance === null || needed === null) funding.push("budget");
  if (available === null) funding.push("cash_amount");
  if (gap !== null && gap > 0) funding.push("cash_gap");
  if (budget.balance !== null && budget.balance < 0) funding.push("loss");
  const all = [...fulfillment, ...funding, ...verification];
  return { fulfillment, funding, verification, issues: issueOrder.filter(issue => all.includes(issue)), needed, gap };
}

export function readinessPriority(issues: ReadinessIssue[]) {
  return issueOrder.find(issue => issues.includes(issue)) ?? null;
}
