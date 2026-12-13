import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { FirstExportPlan } from "@/components/first-export-plan";
import { CoffeeMarketComparison } from "@/components/coffee-market-comparison";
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
import { merchantPrototype } from "@/lib/merchant-prototype";
import { coffeeComparisonMarkets, planBuyerChoice, REPORTER_MARKETS, shipmentChoice } from "@/lib/trade/coffee-comparison";
import { readRankedImportSeries, readRankedRelease } from "@/lib/trade/ranked-reader";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const compactDollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
});
const display = (value: number | null, formatter: Intl.NumberFormat) => value === null ? "—" : formatter.format(value);
const columns = ["Destination", "FOB value (USD)", "Net weight (kg)", "Value change"];
const cell = "px-3 py-2.5";
type Props = PageProps<"/mulai/[hs6]">;

async function CoffeeComparison({ product, snapshot, preferred }: {
  product: BpsProduct; snapshot: string; preferred: string[];
}) {
  const published = await readRankedRelease("090111").then(async release => release && ({
    series: await readRankedImportSeries(release.id), publishedAt: release.publishedAt,
  })).catch(() => null);
  const markets = coffeeComparisonMarkets(product, published?.series ?? new Map(), preferred);
  if (markets.length < 2) return null;
  return <CoffeeMarketComparison markets={markets} snapshot={snapshot} importPublishedAt={published?.publishedAt} />;
}

function History({ product, markets }: { product: BpsProduct; markets: string[] }) {
  const names = markets.map(id => product.countries[id]);
  const rows = new Map(product.observations.filter(([, country]) => markets.includes(country)).map(row =>
    [JSON.stringify(row.slice(0, 2)), row] as const));
  const history = product.periods.map(period => ({
    period,
    observations: markets.map(id => rows.get(JSON.stringify([period, id]))),
  }));
  return <section className="surface min-w-0 space-y-4 p-4 sm:p-6" aria-labelledby="export-history">
    <h2 id="export-history" className="section-title scroll-mt-5">Monthly export history</h2>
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
  const isCoffee = hs6 === "090111";
  const header = <header className={`research-arrival ${isCoffee ? "coffee-arrival surface p-5 sm:p-7" : ""}`}>
    {isCoffee && <div className="coffee-arrival-image absolute inset-y-0 right-0 hidden w-1/2 overflow-hidden sm:block" aria-hidden="true">
      <Image src="/trade/green-coffee.webp" alt="" fill sizes="(min-width: 1024px) 480px, 50vw" className="object-cover" />
    </div>}
    <div className="relative space-y-2">
      <Link href="/#products" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline">{isCoffee ? "Back to catalog" : "Choose another product"}</Link>
      <h1 className={`page-title ${isCoffee ? "coffee-title" : ""}`}>{isCoffee ? "Green coffee" : PRODUCTS[hs6]}</h1>
      <p className="text-sm text-secondary">HS {hs6} · {isCoffee ? <>Indonesian exports · <a className="underline" href={BPS_URL}>BPS</a></> : <>HS 2022 · Indonesian exports · <a className="underline" href={BPS_URL}>BPS Statistics Indonesia</a></>}</p>
      {!merchantPrototype && <Link href={{ pathname: "/regulations", query: { hs: hs6 } }}
        className="inline-flex min-h-12 items-center text-sm font-semibold text-brand-strong underline">Research export regulations</Link>}
    </div>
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
    .map(id => REPORTER_MARKETS[id] ?? id))];
  const validMarkets = markets.filter(id => Object.hasOwn(product.countries, id));
  const planShipment = shipmentChoice.safeParse(query.planShipment);
  const planBuyer = planBuyerChoice.safeParse(query.planBuyer);
  const scenario = isCoffee && validMarkets[0] && planShipment.success && planBuyer.success
    ? { shipment: planShipment.data, buyer: planBuyer.data } : undefined;
  const last = periods.at(-1);
  const earlierRelease = Boolean(snapshot && snapshot !== release.id);
  const newParams = (market: string) => new URLSearchParams({ snapshot: release.id, year, sort, market });
  const displayedCountries = Object.entries(product.countries).sort(([, a], [, b]) => a.localeCompare(b, "en"));
  const coffeeShipments = isCoffee ? (sort === "value" ? destinations : compareExportPeriods(product, year).destinations) : [];
  const leaders = coffeeShipments.filter(row => row.rank !== null && row.rank <= 3);
  const coffeeValues = new Map(coffeeShipments.map(row => [row.id, row.value]));
  const evidence = isCoffee && !merchantPrototype ? bpsCoffeeEvidence(product, EXPLANATION_MODEL) : null;
  const filters = <form action={isCoffee ? `${href}#research-results` : href}
    className={`grid grid-cols-2 items-end gap-3 p-4 sm:flex sm:flex-wrap ${isCoffee ? "" : "surface"}`}>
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
    </form>;
  const releaseDetails = <p className="text-sm text-secondary">
      Coverage {formatBpsMonth(release.first_period)}–{formatBpsMonth(release.last_period)} · <SnapshotDate publishedAt={release.published_at} stale={false} />
      {!isCoffee && release.stale && " · Latest trade month is more than four months old"}
    </p>;
  return <>
    {header}
    {releaseDetails}
    {isCoffee && release.stale && <p className="text-sm text-secondary">Latest trade month is more than four months old.</p>}
    {earlierRelease && <p role="status" className="text-sm">This link referred to a different data source. The latest BPS release is shown.</p>}
    {last && leaders.length > 0 && <section aria-labelledby="coffee-leaders" className="space-y-4">
      <div className="space-y-1">
        <h2 id="coffee-leaders" className="section-title">Top 3 destinations</h2>
        <p className="text-sm text-secondary">Export value (USD) · {periods[0] !== last && `${formatBpsMonth(periods[0]).replace(` ${year}`, "")}–`}{formatBpsMonth(last)}</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {leaders.map(row => <li key={row.id} className="surface min-w-0">
          <Link href={`${href}?${newParams(row.id)}#export-history`} prefetch={false}
            className="interactive-row grid h-full content-between gap-3 rounded-[var(--radius-panel)] p-4">
            <span className="flex items-center gap-2 font-semibold text-ink">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-light text-sm text-brand-strong">{row.rank}</span>
              {row.name}
              <ArrowUpRight size={16} className="ml-auto shrink-0 text-brand-strong" aria-hidden="true" />
            </span>
            <span className="metric-value" aria-hidden="true" title={display(row.value, dollars)}>{display(row.value, compactDollars)}</span>
            <span className="sr-only">{display(row.value, dollars)} USD. View monthly history.</span>
          </Link>
        </li>)}
      </ol>
      <a className="inline-flex min-h-11 items-center text-sm font-semibold underline" href="#destinations">See all destinations</a>
    </section>}
    {isCoffee && !merchantPrototype && <Suspense fallback={<p role="status" className="text-sm text-secondary">Loading market comparison…</p>}>
      <CoffeeComparison key={`${release.id}:${validMarkets.join(",")}`} product={product} snapshot={release.id}
        preferred={[...validMarkets, ...leaders.map(row => row.id)]} />
    </Suspense>}
    {isCoffee && !merchantPrototype && <FirstExportPlan key={`${validMarkets[0] ?? "all"}:${scenario?.shipment ?? ""}:${scenario?.buyer ?? ""}`}
      selected={validMarkets[0]} scenario={scenario}
      period={last ? (periods[0] === last ? formatBpsMonth(last) : `${formatBpsMonth(periods[0])}–${formatBpsMonth(last)}`) : undefined}
      destinations={displayedCountries.map(([id, name]) => {
        const value = coffeeValues.get(id);
        return { id, name, value: value == null ? null : dollars.format(value) };
      })} />}
    {!validMarkets.length && evidence?.findings.length ? <section id="coffee-outlook" className="scroll-mt-5" aria-label="Green coffee outlook"><AiAnalysisPanel key={release.id}
      endpoint={`/api/ai/coffee-outlook/${release.id}`}
      fallback={{ state: "data", sections: fallbackCoffeeOutlook(evidence), coverage: evidence.period, generatedAt: null }} /></section> : null}
    <div id="research-results" className="scroll-mt-5 space-y-6">
      {markets.length !== validMarkets.length && <p role="status">A selected destination is unavailable in this release.</p>}
      {validMarkets.length > 0 && <History product={product} markets={validMarkets} />}
      {isCoffee ? <details className="surface group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-[var(--radius-panel)] px-4 py-3 text-sm font-semibold text-brand-strong [&::-webkit-details-marker]:hidden">
          <ChevronDown size={16} className="shrink-0 group-open:rotate-180 motion-safe:transition-transform" aria-hidden="true" />
          Change year or compare destinations
        </summary>
        {filters}
      </details> : filters}
      <section className="scroll-mt-5 space-y-3" aria-labelledby="destinations">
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
    </div>
    <div>
      <Link className="inline-flex min-h-11 items-center text-sm underline" href="/methodology#verify-bps">Verify BPS data</Link>
    </div>
  </>;
}

export default function ProductPage(props: Props) {
  return <RankingShell beginner><Suspense fallback={<ResearchSkeleton label="Loading BPS export data" />}><div lang="en" className="space-y-6"><Research {...props} /></div></Suspense></RankingShell>;
}
