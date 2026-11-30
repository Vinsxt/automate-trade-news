import { z } from "zod";
import { tradeTermSchema } from "./delivery-terms";
import { freightBudgetSchema, idrCents, MAX_PLAN_MONEY } from "./freight-quote";

export const coffeeSources = {
  sandbox: "https://sip.kemendag.go.id/inaexport/export-sandbox",
  buyers: "https://sip.kemendag.go.id/inaexport",
  customs: "https://www.beacukai.go.id/tata-laksana-ekspor",
  parcels: "https://beacukai.go.id/faq-ekspor-barang-kiriman",
  coffee: "https://ditjendaglu.kemendag.go.id/berita/prosedur-dan-tantangan-ekspor-kopi-pasca-penghapusan-eksportir-terdaftar-kopi-etk",
  quarantine: "https://karantinaindonesia.go.id/banten/berita/mau-ekspor-tumbuhan-dan-produknya-ke-luar-negeri-inilah-cara-mendapatkan-phytosanitary-certificate",
  japan: "https://www.maff.go.jp/pps/j/introduction/english.html",
  capacity: "https://ppejp.kemendag.go.id/site/export-coaching-program",
  packing: "https://www.trade.gov/packing-list",
  terms: "https://library.iccwbo.org/clp/clp-incoterms-qa-2020.htm?AGENT=ICC_UK",
  payment: "https://www.trade.gov/report/trade-finance-guide",
  policeComplaints: "https://dumas.polri.go.id/",
  publicServiceComplaints: "https://ombudsman.go.id/faq",
};

export const savedBuyerTermsSchema = z.object({
  grade: z.string().max(80),
  quantity: z.string().max(20),
  tradeTerm: tradeTermSchema.optional(),
  arrivalDate: z.iso.date().optional(),
  paymentDate: z.iso.date().optional(),
});

export const planSchema = z.object({
  destination: z.string().max(12),
  shipment: z.enum(["", "sample", "order"]),
  buyer: z.enum(["", "yes", "no"]),
  capacity: z.string().max(20),
  grade: z.string().max(80).optional(),
  size: z.string().max(20),
  checks: z.boolean(),
  revenue: z.string().max(20),
  costs: z.string().max(20),
  earlyCosts: z.string().max(20),
  advance: z.string().max(20),
  freight: freightBudgetSchema.optional(),
  buyerTerms: savedBuyerTermsSchema.optional(),
  cashAvailable: z.string().max(20).optional(),
});

export type CoffeePlan = z.infer<typeof planSchema>;
export const blankPlan: CoffeePlan = {
  destination: "", shipment: "", buyer: "", capacity: "", size: "", checks: false,
  revenue: "", costs: "", earlyCosts: "", advance: "",
};

export function planWeight(value: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const parsed = Number(value);
  return parsed <= 1e12 ? parsed : null;
}

export function coffeeNextStep(plan: CoffeePlan) {
  const capacity = planWeight(plan.capacity);
  const size = planWeight(plan.size);
  if (!plan.destination) return "destination";
  if (capacity === 0 || (capacity !== null && size !== null && size > capacity)) return "resize";
  if (capacity === null) return "capacity";
  if (!plan.shipment) return "shipment";
  if (plan.buyer !== "yes") return "buyer";
  if (!size) return "quantity";
  if (!plan.checks) return "requirements";
  const budget = coffeeBudget(plan);
  if (budget.invalid || budget.balance === null || budget.cash === null) return "quote";
  return "review";
}

export function coffeeBudget(plan: CoffeePlan) {
  const revenue = idrCents(plan.revenue);
  const otherCosts = idrCents(plan.costs);
  const otherEarly = idrCents(plan.earlyCosts);
  const advance = idrCents(plan.advance);
  const { freight } = plan;
  const costs = freight && (otherCosts !== null || !plan.costs.trim()) ? (otherCosts ?? 0) + freight.total : otherCosts;
  const early = freight
    ? freight.early === null || (otherEarly === null && (Boolean(otherCosts) || Boolean(plan.earlyCosts.trim()) || costs === null))
      ? null : (otherEarly ?? 0) + freight.early
    : otherEarly;
  const invalid = (early !== null && costs !== null && early > costs)
    || (otherEarly !== null && freight && otherEarly > (otherCosts ?? 0))
    || (costs !== null && costs > MAX_PLAN_MONEY * 100)
    || (advance !== null && revenue !== null && advance > revenue);
  return {
    invalid: Boolean(invalid),
    balance: !invalid && revenue !== null && costs !== null ? (revenue - costs) / 100 : null,
    cash: !invalid && early !== null && advance !== null ? Math.max(0, early - advance) / 100 : null,
  };
}
