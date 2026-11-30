import { z } from "zod";
import { coffeeBudget, type CoffeePlan } from "./coffee";
import { datesIn, oneCandidate, termsIn, type TradeTerm } from "./delivery-terms";
import { explicitQuoteMoney, idrCents, QUOTE_LIMIT } from "./freight-quote";

const issueIds = ["capacity", "quantity", "offer_quantity", "grade", "trade_term", "delivery_date", "cash_gap", "loss",
  "buyer_total", "advance", "payment_date", "cost_timing", "freight_costs", "confirm_details"] as const;
const issueSchema = z.enum(issueIds);
export type BuyerIssue = z.infer<typeof issueSchema>;
export const buyerIssueRequest = z.strictObject({ issues: z.array(issueSchema).min(1).max(issueIds.length) })
  .refine(({ issues }) => new Set(issues).size === issues.length);
export const buyerIssueResponse = z.strictObject({ state: z.enum(["ai", "local"]), issue: issueSchema });

export type OfferInputs = {
  grade: string; quantity: string; tradeTerm: TradeTerm | ""; deliveryDate: string; paymentDate: string;
  total: string; advance: string; timingConfirmed: boolean;
};

const gradePattern = /^\s*(?:(?:product|coffee|quality)\s+)?(?:grade|specifications?)\s*(?:[:=-]\s*|\s+)([^;,\n]{1,80})/i;
const inlineGrade = /\bgrade\s+([A-Z]?\d+[A-Z]?)\b/i;
const pricePattern = /\b(?:price|purchase total|order total|offer total|contract total|total(?: amount| value)?)\b/i;
const totalPattern = /\b(?:(?:purchase|order|offer|contract|grand) total|total(?: buyer payment| price| amount| value)?)\b/i;
const paymentPattern = /\b(?:payment|deposit|advance|upfront|balance|payable|net\s+\d+|before dispatch|after delivery|against documents|jatuh tempo)\b/i;
const deliveryPattern = /\b(?:delivery|deliver(?:ed)? by|arrival|eta|arrive(?:s)? by)\b/i;
const quantityPattern = /\b(\d+(?:[.,]\d{1,3})*)\s*(?:kg|kilograms?)\b/gi;
const normalizeGrade = (grade: string) => grade.trim().toLowerCase().replace(/^grade\s*[:=-]?\s*/, "").replace(/^g(?=\d)/, "");

function kilos(raw: string) {
  if (/^\d{1,3}(,\d{3})+$/.test(raw)) return raw.replaceAll(",", "");
  return /^\d+(?:\.\d{1,2})?$/.test(raw) && Number(raw) > 0 ? raw : "";
}

export function scanBuyerOffer(text: string) {
  const lines = text.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!text.trim() || text.length > QUOTE_LIMIT || lines.length > 80) return null;
  const grades = lines.filter(line => gradePattern.test(line) || inlineGrade.test(line));
  const quantities = lines.filter(line => [...line.matchAll(quantityPattern)].some(match =>
    !/(?:\/|per)\s*$/i.test(line.slice(0, match.index)) && !/\b(?:price|per-unit)\b/i.test(line)));
  const termLines = lines.filter(line => termsIn(line).length > 0);
  const delivery = lines.filter(line => deliveryPattern.test(line) && !paymentPattern.test(line));
  const payment = lines.filter(line => paymentPattern.test(line) || /\b(?:paid|pay)\b/i.test(line) && datesIn(line).length > 0);
  const prices = lines.filter(line => pricePattern.test(line) ||
    !payment.includes(line) && (explicitQuoteMoney(line).length > 0 || /[$€¥£]\s*\d/.test(line)));
  const totals = prices.filter(line => totalPattern.test(line) && !/\bper\b|\/\s*(?:kg|bag)|\b(?:sub[ -]?total|deposit|advance|balance)\b/i.test(line))
    .map(line => {
      const amounts = explicitQuoteMoney(line);
      return amounts.length === 1 && amounts[0].currency === "IDR" && idrCents(amounts[0].amount) !== null &&
        !/\d\s*[-–−]\s*\d|[$€¥£]/.test(line) ? amounts[0].amount : "";
    });
  const evidence = { grade: grades, quantity: quantities, tradeTerm: termLines, deliveryDate: delivery, paymentDate: payment, total: prices };
  const inputs: OfferInputs = {
    grade: oneCandidate(grades.map(line => (line.match(gradePattern) ?? line.match(inlineGrade))?.[1].trim() ?? ""), ""),
    quantity: oneCandidate(quantities.flatMap(line => [...line.matchAll(quantityPattern)].map(([, value]) => kilos(value)).filter(Boolean)), ""),
    tradeTerm: oneCandidate<TradeTerm | "">(termLines.flatMap(termsIn), ""),
    deliveryDate: oneCandidate(delivery.filter(line => /\b(?:arrival|arrive(?:s)?|at destination)\b/i.test(line)).flatMap(datesIn), ""),
    paymentDate: oneCandidate(payment.filter(line => /\b(?:balance|remaining|final|net|full payment|payment due)\b/i.test(line)).flatMap(datesIn), ""),
    total: totals.every(Boolean) ? oneCandidate(totals, "") : "", advance: "", timingConfirmed: false,
  };
  return { evidence, inputs };
}

export const buyerQuestions: Record<BuyerIssue, { label: string; question: string }> = {
  capacity: { label: "Offer quantity exceeds available stock", question: "Could we agree on a smaller first order or split the delivery to match the quantity I can supply?" },
  quantity: { label: "Offer quantity differs from planned quantity", question: "Could you confirm the net weight for this order so I can verify the freight quote before accepting?" },
  offer_quantity: { label: "Offer quantity needs confirmation", question: "Could you confirm the order’s net weight in kilograms so I can match it to the shipment plan?" },
  grade: { label: "Offer grade differs from your planned grade", question: "Could you confirm the required grade and quality specifications so I can match them against our stock?" },
  trade_term: { label: "Buyer and freight quote use different trade terms", question: "Could you confirm the agreed trade term and named place, including which costs each party will pay?" },
  delivery_date: { label: "Quoted arrival is after the requested arrival date", question: "Is your requested arrival date flexible? The freight estimate arrives later than the date in your offer." },
  cash_gap: { label: "Cash is needed before the buyer pays the balance", question: "Could you pay an advance before my first freight or shipment cost is due, and confirm the amount and payment date?" },
  loss: { label: "Estimated costs exceed the buyer payment", question: "Could we revisit the offered price or the costs each party will pay before I confirm the order?" },
  buyer_total: { label: "Buyer payment total is unresolved", question: "Could you confirm the total order value, its currency, and whether the price is per unit or for the full shipment?" },
  advance: { label: "Advance amount or availability is unresolved", question: "Will you pay an advance, and if so, how much will arrive before my shipment costs are due?" },
  payment_date: { label: "Balance payment date is unresolved", question: "Could you confirm when the balance is due and what event or document triggers payment?" },
  cost_timing: { label: "Costs due before the balance are unresolved", question: "Could you confirm the balance payment date or trigger so I can check which shipment costs are due first?" },
  freight_costs: { label: "Shipment costs are missing from the budget", question: "Could you confirm the trade term, named place, and which freight or destination costs you will cover?" },
  confirm_details: { label: "Ready to verify the order details", question: "Could you confirm the final specifications, quantity, delivery details, and payment schedule in writing before I accept?" },
};

export function compareBuyerOffer(plan: CoffeePlan, offer: OfferInputs) {
  const total = idrCents(offer.total);
  const advance = idrCents(offer.advance);
  const timingRequired = Boolean(plan.earlyCosts.trim() || plan.freight && plan.freight.early !== null);
  const timingReady = !timingRequired || offer.timingConfirmed;
  const estimate = coffeeBudget({ ...plan, revenue: offer.total, advance: offer.advance });
  const issues: BuyerIssue[] = [];
  if (offer.quantity && plan.capacity.trim() && Number(offer.quantity) > Number(plan.capacity)) issues.push("capacity");
  if (offer.quantity && plan.size.trim() && Number(offer.quantity) !== Number(plan.size)) issues.push("quantity");
  if (!offer.quantity && Number(plan.size) > 0) issues.push("offer_quantity");
  if (offer.grade.trim() && plan.grade?.trim() && normalizeGrade(offer.grade) !== normalizeGrade(plan.grade)) issues.push("grade");
  if (offer.tradeTerm && plan.freight?.tradeTerm && offer.tradeTerm !== plan.freight.tradeTerm) issues.push("trade_term");
  if (offer.deliveryDate && plan.freight?.arrivalDate && plan.freight.arrivalDate > offer.deliveryDate) issues.push("delivery_date");
  const shipmentMatches = !issues.length;
  const cash = shipmentMatches && timingReady ? estimate.cash : null;
  const balance = shipmentMatches ? estimate.balance : null;
  if (cash !== null && cash > 0) issues.push("cash_gap");
  if (balance !== null && balance < 0) issues.push("loss");
  if (total === null || total === 0) issues.push("buyer_total");
  if (advance === null || total !== null && advance > total) issues.push("advance");
  if (!offer.paymentDate) issues.push("payment_date");
  if (!timingReady || Boolean(plan.freight && plan.freight.early === null)) issues.push("cost_timing");
  if (!plan.freight && idrCents(plan.costs) === null) issues.push("freight_costs");
  if (!issues.length) issues.push("confirm_details");
  const canApply = shipmentMatches && timingReady && total !== null && total > 0 && advance !== null && advance <= total;
  return { issues, balance, cash, timingRequired, shipmentMatches, canApply };
}

export function buyerFollowUp(issues: BuyerIssue[]) {
  return issueIds.find(issue => issues.includes(issue)) ?? "confirm_details";
}
