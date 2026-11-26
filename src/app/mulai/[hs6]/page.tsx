import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AiAnalysisPanel } from "@/components/ai-analysis-panel";
import { LazyImportValueChart } from "@/components/lazy-import-value-chart";
import { RankingShell, SnapshotDate, formatNumber } from "@/components/ranking-shell";
import { ResearchSkeleton } from "@/components/research-skeleton";
import { BPS_URL, FIRST_BPS_YEAR, compareExportPeriods, formatBpsMonth, type BpsProduct, type BpsSort } from "@/lib/bps/exports";
import { readBpsProduct, readBpsRelease } from "@/lib/bps/reader";
import { bpsCoffeeEvidence } from "@/lib/bps/coffee";
import { EXPLANATION_MODEL } from "@/lib/trade/ranked-explanation";
import { fallbackCoffeeOutlook } from "@/lib/trade/coffee-outlook";
import { PRODUCTS } from "@/lib/trade/cohort";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const display = (value: number | null, formatter: Intl.NumberFormat) => value === null ? "—" : formatter.format(value);
const legacyMarkets: Record<string, string> = {
  "36": "AU", "156": "CN", "276": "DE", "392": "JP", "528": "NL",
  "699": "IN", "702": "SG", "784": "AE", "826": "GB", "842": "US",
};
const columns = ["Destination", "FOB value (USD)", "Net weight (kg)", "Value change"];
const cell = "px-3 py-2.5";
type Props = PageProps<"/mulai/[hs6]">;

function History({ product, markets }: { product: BpsProduct; markets: string[] }) {
  const names = markets.map(id => product.countries[id]);
  const rows = new Map(product.observations.filter(([, country]) => markets.includes(country)).map(row =>
    [JSON.stringify(row.slice(0, 2)), row] as const));
  const history = product.periods.map(period => ({
    period,
    observations: markets.map(id => rows.get(JSON.stringify([period, id]))),
  }));
  return <section className="surface min-w-0 space-y-4 p-4 sm:p-6" aria-labelledby="export-history">
    <h2 id="export-history" className="section-title">Monthly export history</h2>
    <p className="text-sm text-secondary">FOB value in US dollars</p>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {names.map((name, index) => <li key={markets[index]} className="flex items-center gap-2">
        <span className={`w-5 border-t-2 ${index === 0 ? "border-[var(--chart-primary)]" : "border-dashed border-[var(--chart-secondary)]"}`} aria-hidden="true" />
        {name}
      </li>)}
    </ul>
    <LazyImportValueChart data={history.map(row => ({
      period: row.period, values: row.observations.map(item => item?.[2] ?? null),
    }))} series={names} exportMonths />
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand-strong">View monthly data table</summary>
      <div className="max-h-96 overflow-auto" role="region" aria-label="Monthly export data" tabIndex={0}>
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">Monthly exports for {names.join(" and ")}</caption>
          <thead className="sticky top-0 bg-surface">
            <tr>{["Month", "Destination", "FOB value (USD)", "Net weight (kg)"].map(label =>
              <th scope="col" className={cell} key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>{history.toReversed().flatMap(row => markets.map((id, index) => {
            const observation = row.observations[index];
            return <tr className="border-t border-line" key={`${row.period}:${id}`}>
              <th scope="row" className={`${cell} whitespace-nowrap font-medium`}>{formatBpsMonth(row.period)}</th>
              <td className={cell}>{names[index]}</td>
              <td className={cell}>{display(observation?.[2] ?? null, dollars)}</td>
              <td className={cell}>{display(observation?.[3] ?? null, formatNumber)}</td>
            </tr>;
          }))}</tbody>
        </table>
      </div>
    </details>
  </section>;
}

async function Research({ params, searchParams }: Props) {
  const [{ hs6 }, query] = await Promise.all([params, searchParams]);
  if (!Object.hasOwn(PRODUCTS, hs6)) notFound();
  const href = `/mulai/${hs6}`;
  const header = <header className="research-arrival space-y-2">
    <Link href="/#products" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline">Choose another product</Link>
    <h1 className="page-title">{hs6 === "090111" ? "Green coffee" : PRODUCTS[hs6]}</h1>
    <p className="text-sm text-secondary">HS {hs6} · HS 2022 · Indonesian exports · <a className="underline" href={BPS_URL}>BPS–Statistics Indonesia</a></p>
  </header>;
  const validSorts = new Set(["value", "weight", "growth"]);
  if (Object.values(query).some(Array.isArray) ||
      (query.year !== undefined && !/^\d{4}$/.test(String(query.year))) ||
      (query.sort !== undefined && !validSorts.has(String(query.sort))) ||
      (query.snapshot !== undefined && !/^[a-f0-9]{64}$/.test(String(query.snapshot)))) {
    return <>{header}<p role="alert">Choose a valid release, year, and ranking metric.</p><Link href={href} className="underline">Reset filters</Link></>;
  }

  const snapshot = typeof query.snapshot === "string" ? query.snapshot : undefined;
  const release = await readBpsRelease(snapshot).then(async data => data ?? (snapshot ? readBpsRelease() : null)).catch(() => undefined);
  if (!release) return <>{header}<p role="status">
    {release === undefined ? "The BPS release could not be loaded. Reload to try again." : "No BPS release has been published yet."}
  </p></>;
  const product = await readBpsProduct(release.id, hs6).catch(() => null);
  if (!product) return <>{header}<p role="status">BPS export data for this product is temporarily unavailable.</p></>;
  const years = Array.from({ length: Number(release.last_period.slice(0, 4)) - FIRST_BPS_YEAR + 1 }, (_, index) => String(FIRST_BPS_YEAR + index)).reverse();
  const year = typeof query.year === "string" ? query.year : years[0];
  const sort = (query.sort ?? "value") as BpsSort;
  const { periods, destinations, comparable } = compareExportPeriods(product, year, sort);
  const markets = [...new Set([query.market, query.compare].filter((id): id is string => typeof id === "string" && Boolean(id))
    .map(id => legacyMarkets[id] ?? id))];
  const validMarkets = markets.filter(id => Object.hasOwn(product.countries, id));
  const last = periods.at(-1);
  const earlierRelease = Boolean(snapshot && snapshot !== release.id);
  const newParams = (market: string) => new URLSearchParams({ snapshot: release.id, year, sort, market });
  const displayedCountries = Object.entries(product.countries).sort(([, a], [, b]) => a.localeCompare(b, "en"));
  const evidence = hs6 === "090111" ? bpsCoffeeEvidence(product, EXPLANATION_MODEL) : null;
  return <>
    {header}
    <p className="text-sm text-secondary">
      Coverage {formatBpsMonth(release.first_period)}–{formatBpsMonth(release.last_period)} · <SnapshotDate publishedAt={release.published_at} stale={false} />
      {release.stale && " · Latest trade month is more than four months old"}
    </p>
    {earlierRelease && <p role="status" className="text-sm">This link referred to a different data source. The latest BPS release is shown.</p>}
    <form action={href} className="surface grid grid-cols-2 items-end gap-3 p-4 sm:flex sm:flex-wrap">
      <input type="hidden" name="snapshot" value={release.id} />
      <label className="text-sm font-medium">Trade year
        <select name="year" defaultValue={year} className="field-control mt-1 block w-full">
          {years.map(item => <option key={item} value={item}>{item}{!product.periods.some(period => period.startsWith(item)) ? " · unavailable" : ""}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium">Rank by
        <select name="sort" defaultValue={sort} className="field-control mt-1 block w-full">
          <option value="value">Export value</option><option value="weight">Net weight</option><option value="growth">Value growth</option>
        </select>
      </label>
      {["market", "compare"].map((name, index) => <label key={name} className="min-w-0 text-sm font-medium">
        {index === 0 ? "Destination" : "Compare with"}
        <select name={name} defaultValue={validMarkets[index] ?? ""} className="field-control mt-1 block w-full sm:max-w-52">
          <option value="">{index === 0 ? "All destinations" : "No comparison"}</option>
          {displayedCountries.map(([id, country]) => <option key={id} value={id}>{country}</option>)}
        </select>
      </label>)}
      <button type="submit" className="action-primary">Apply filters</button>
    </form>
    {markets.length !== validMarkets.length && <p role="status">A selected destination is unavailable in this release.</p>}
    {validMarkets.length > 0 && <History product={product} markets={validMarkets} />}
    {!validMarkets.length && evidence?.findings.length ? <section id="coffee-outlook" className="scroll-mt-5" aria-label="Green coffee outlook"><AiAnalysisPanel key={release.id}
      endpoint={`/api/ai/coffee-outlook/${release.id}`} periodLabel="Green coffee exports"
      fallback={{ state: "data", sections: fallbackCoffeeOutlook(evidence), coverage: evidence.period, generatedAt: null }} /></section> : null}
    <section className="space-y-3" aria-labelledby="destinations">
      <h2 id="destinations" className="section-title">Destination rankings</h2>
      {last ? <p className="text-sm text-secondary">
        {formatBpsMonth(periods[0])}–{formatBpsMonth(last)}{periods.length < 12 && " · Year to date"}
        {comparable && ` · Value change compares the same months in ${Number(year) - 1}`}
        {" · — indicates unavailable data"}
      </p> : <p role="status">BPS has no monthly export data available for {year}.</p>}
      {destinations.length > 0 && <div role="region" aria-labelledby="destinations" tabIndex={0} className="surface max-h-[34rem] overflow-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <caption className="sr-only">Destination rankings for {year}</caption>
          <thead className="sticky top-0 bg-surface">
            <tr>{columns.map(label => <th scope="col" className={cell} key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>{destinations.map(row => <tr className="border-t border-line" key={row.id}>
            <th scope="row" className={`${cell} font-medium`}>
              {row.rank !== null && <span className="mr-2 text-muted">{row.rank}.</span>}
              <Link href={`${href}?${newParams(row.id)}`} prefetch={false} className="text-brand-strong underline">{row.name}</Link>
            </th>
            <td className={cell}>{display(row.value, dollars)}</td>
            <td className={cell}>{display(row.weight, formatNumber)}</td>
            <td className={cell}>{row.growth === null ? "—" : `${formatNumber.format(row.growth)}%`}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </>;
}

export default function ProductPage(props: Props) {
  return <RankingShell beginner><Suspense fallback={<ResearchSkeleton label="Loading BPS export data" />}><Research {...props} /></Suspense></RankingShell>;
}
