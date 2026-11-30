import { z } from "zod";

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

export const planSchema = z.object({
  destination: z.string().max(12),
  shipment: z.enum(["", "sample", "order"]),
  buyer: z.enum(["", "yes", "no"]),
  capacity: z.string().max(20),
  size: z.string().max(20),
  checks: z.boolean(),
  revenue: z.string().max(20),
  costs: z.string().max(20),
  earlyCosts: z.string().max(20),
  advance: z.string().max(20),
});

export type CoffeePlan = z.infer<typeof planSchema>;
export const blankPlan: CoffeePlan = {
  destination: "", shipment: "", buyer: "", capacity: "", size: "", checks: false,
  revenue: "", costs: "", earlyCosts: "", advance: "",
};

function nonnegative(value: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const parsed = Number(value);
  return parsed <= 1e12 ? parsed : null;
}

export function coffeeNextStep(plan: CoffeePlan) {
  const capacity = nonnegative(plan.capacity);
  const size = nonnegative(plan.size);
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
  const revenue = nonnegative(plan.revenue);
  const costs = nonnegative(plan.costs);
  const early = nonnegative(plan.earlyCosts);
  const advance = nonnegative(plan.advance);
  const invalid = (early !== null && costs !== null && early > costs)
    || (advance !== null && revenue !== null && advance > revenue);
  return {
    invalid,
    balance: !invalid && revenue !== null && costs !== null ? revenue - costs : null,
    cash: !invalid && early !== null && advance !== null ? Math.max(0, early - advance) : null,
  };
}
