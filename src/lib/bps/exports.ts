import { z } from "zod";

export const BPS_URL = "https://www.bps.go.id/en/exim";
export const FIRST_BPS_YEAR = 2022;
const month = /^\d{4}-(0[1-9]|1[0-2])$/;
const measure = z.number().finite().nonnegative().nullable();

export const bpsProductSchema = z.object({
  periods: z.array(z.string().regex(month)),
  countries: z.record(z.string(), z.string()),
  observations: z.array(z.tuple([z.string().regex(month), z.string(), measure, measure])),
});

export type BpsProduct = z.infer<typeof bpsProductSchema>;
export type BpsSort = "value" | "weight" | "growth";
type Totals = { value: number | null; weight: number | null };

function sum(left: number | null, right: number | null) {
  return left === null || right === null ? null : left + right;
}

function add(map: Map<string, Totals>, country: string, value: number | null, weight: number | null) {
  const previous = map.get(country);
  map.set(country, previous ? { value: sum(previous.value, value), weight: sum(previous.weight, weight) } : { value, weight });
}

export function aggregateExports(rows: Array<BpsProduct["observations"][number]>): BpsProduct["observations"] {
  const periods = new Map<string, Map<string, Totals>>();
  for (const [period, country, value, weight] of rows) {
    if (!periods.has(period)) periods.set(period, new Map());
    add(periods.get(period)!, country, value, weight);
  }
  return [...periods].sort(([a], [b]) => a.localeCompare(b)).flatMap(([period, countries]) =>
    [...countries].sort(([a], [b]) => a.localeCompare(b)).map<BpsProduct["observations"][number]>(([country, { value, weight }]) =>
      [period, country, value, weight]),
  );
}

export function compareExportPeriods(product: BpsProduct, year: string, sort: BpsSort = "value") {
  const periods = product.periods.filter(period => period.startsWith(year + "-")).sort();
  const previousYear = String(Number(year) - 1);
  const previousPeriods = new Set(periods.map(period => previousYear + period.slice(4)));
  const comparable = periods.length > 0 && [...previousPeriods].every(period => product.periods.includes(period));
  const current = new Map<string, Totals>();
  const prior = new Map<string, Totals>();
  const selected = new Set(periods);
  for (const [period, country, value, weight] of product.observations) {
    if (selected.has(period)) add(current, country, value, weight);
    if (comparable && previousPeriods.has(period)) add(prior, country, value, weight);
  }
  const destinations = [...current].map(([id, { value, weight }]) => {
    const previous = prior.get(id)?.value;
    const growth = value !== null && previous != null && previous > 0 ? (value / previous - 1) * 100 : null;
    return { id, name: product.countries[id] ?? id, value, weight, growth };
  }).sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity) || a.name.localeCompare(b.name, "en"));
  let rank = 0;
  return {
    periods,
    comparable,
    destinations: destinations.map((destination, index) => {
      if (index === 0 || destinations[index - 1][sort] !== destination[sort]) rank = index + 1;
      return { ...destination, rank: destination[sort] === null ? null : rank };
    }),
  };
}

const monthFormatter = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
export function formatBpsMonth(period: string) {
  return monthFormatter.format(new Date(period + "-01T00:00:00Z"));
}
