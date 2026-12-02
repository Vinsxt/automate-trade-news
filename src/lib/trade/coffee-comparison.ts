import { z } from "zod";
import { compareExportPeriods, type BpsProduct } from "../bps/exports";

export const REPORTER_MARKETS: Record<string, string> = {
  "36": "AU", "156": "CN", "276": "DE", "392": "JP", "528": "NL",
  "699": "IN", "702": "SG", "784": "AE", "826": "GB", "842": "US",
};

export const shipmentChoice = z.enum(["", "sample", "order"]);
export const buyerChoice = z.enum(["", "neither", "first", "second", "both"]);
export const planBuyerChoice = z.enum(["", "yes", "no"]);
export const comparisonQuery = z.strictObject({
  first: z.string().regex(/^[A-Z]{2}$/),
  second: z.string().regex(/^[A-Z]{2}$/),
  year: z.string().regex(/^20\d{2}$/),
  shipment: shipmentChoice,
  buyer: buyerChoice,
}).refine(({ first, second }) => first !== second);

type Scenario = Pick<z.infer<typeof comparisonQuery>, "shipment" | "buyer">;
export type CoffeeScenario = Scenario;
type MarketYear = { year: string; exports: number | null; weight: number | null; imports: number | null };
export type CoffeeComparisonMarket = { id: string; name: string; years: MarketYear[] };

export function fullCoffeeExportYears(product: BpsProduct) {
  const years = [...new Set(product.periods.map(period => period.slice(0, 4)))].toSorted().reverse();
  return years.flatMap(year => {
    const result = compareExportPeriods(product, year);
    if (new Set(result.periods).size !== 12) return [];
    return [{ year, destinations: new Map(result.destinations.map(({ id, value, weight }) => [id, { value, weight }])) }];
  });
}

export function coffeeComparisonMarkets(
  product: BpsProduct,
  imports: ReadonlyMap<number, { period: string; importValue: number | null }[]>,
  preferred: string[],
): CoffeeComparisonMarket[] {
  const years = fullCoffeeExportYears(product);
  return Object.entries(REPORTER_MARKETS).flatMap(([reporter, id]) => {
    if (!Object.hasOwn(product.countries, id)) return [];
    const history = imports.get(Number(reporter));
    return [{
      id, name: product.countries[id],
      years: years.map(({ year, destinations }) => ({
        year, exports: destinations.get(id)?.value ?? null, weight: destinations.get(id)?.weight ?? null,
        imports: history?.find(row => row.period === year)?.importValue ?? null,
      })),
    }];
  }).sort((a, b) => {
    const priority = (id: string) => preferred.includes(id) ? preferred.indexOf(id) : preferred.length;
    return priority(a.id) - priority(b.id) || a.name.localeCompare(b.name, "en");
  });
}

export function comparisonPeriod(first: CoffeeComparisonMarket, second: CoffeeComparisonMarket) {
  return first.years.find(row => row.exports !== null && row.imports !== null &&
    second.years.some(other => other.year === row.year && other.exports !== null && other.imports !== null))?.year
    ?? first.years[0]?.year;
}

export function buyerForMarket(buyer: Scenario["buyer"], market: "first" | "second") {
  if (!buyer) return "";
  return buyer === "both" || buyer === market ? "yes" : "no";
}

export function destinationWithArticle(id: string, name: string) {
  return ["AE", "GB", "NL", "US"].includes(id) && !/^the /i.test(name) ? `the ${name}` : name;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function coffeeComparisonFindings(markets: [{ name: string; value: number | null }, { name: string; value: number | null }],
  year: string, { buyer, shipment }: CoffeeScenario) {
  const facts = markets.map(({ name, value }, index) => {
    const reference = markets[1 - index].value;
    const position = index === 0 ? "first" : "second";
    const contact = buyer === position || buyer === "both" ? "has a prospective buyer"
      : buyer ? "has no prospective buyer" : "buyer status is unknown";
    const scale = value === null ? "missing shipments"
      : reference === null ? "recorded shipments with no comparison" : value === reference ? "equal shipment value"
      : value > reference ? "higher shipment value" : "lower shipment value";
    return {
      id: `direction-${index}`, signal: `The ${position} destination has ${scale}; seller ${contact} there.`,
      text: value === null ? `BPS shipment value for ${name} is unavailable for ${year}.`
        : `BPS recorded ${dollars.format(value)} in Indonesian green coffee exports to ${name} in ${year}.`
          + (reference === null ? "" : ` Exports to ${markets[1 - index].name} totaled ${dollars.format(reference)}.`),
      values: value === null ? [] : [value],
    };
  });
  const buyerStep = {
    id: "potential-buyer", signal: "Find a buyer when the seller has no prospect or buyer status is unknown.",
    text: "Draft a buyer brief with your grade, available quantity, and lead time. Use it to start a conversation through InaExport.",
    values: [],
  };
  const checkingStep = {
    id: "potential-check", signal: "A buyer exists. Verify the filing route and destination requirements with the importer.",
    text: "Ask your importer to confirm the official filing route and destination requirements for your shipment.",
    values: [],
  };
  const specsStep = {
    id: "potential-specs", signal: "A buyer exists for a sample. Confirm what the prospect wants to evaluate before shipping it.",
    text: "Ask your prospective buyer which grade, sample weight, and delivery date they want before requesting a quote.",
    values: [],
  };
  const weightStep = {
    id: "potential-weight", signal: "A buyer exists for a commercial order. Confirm quantity before pricing freight.",
    text: "Agree on the planned net weight with your buyer and confirm available stock before requesting an itemized freight quote.",
    values: [],
  };
  const hasBuyer = buyer === "first" || buyer === "second" || buyer === "both";
  const actions = hasBuyer
    ? [...(shipment === "sample" ? [specsStep] : shipment === "order" ? [weightStep] : []), checkingStep]
    : [buyerStep, {
      id: "potential-supply", signal: "Confirm what is available when a buyer is still being identified.",
      text: "Confirm the grade, quantity, and lead time you can offer so your first buyer conversation is specific.",
      values: [],
    }];
  const risk = {
    id: "risk-buyers", signal: "Trade values describe past shipments and cannot establish buyer intent.",
    text: "Recorded trade shows past shipments. Verify buyer interest and shipment requirements before committing.",
    values: [],
  };
  return [...facts, ...actions, risk];
}

export function fallbackCoffeeComparison(findings: ReturnType<typeof coffeeComparisonFindings>) {
  const facts = findings.filter(item => item.id.startsWith("direction-"));
  const lead = facts.toSorted((a, b) => (b.values[0] ?? -1) - (a.values[0] ?? -1))[0];
  return [lead.text, findings.find(item => item.id.startsWith("potential-"))!.text,
    findings.find(item => item.id.startsWith("risk-"))!.text];
}
