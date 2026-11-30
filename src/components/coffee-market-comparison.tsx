"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { BPS_URL } from "@/lib/bps/exports";
import {
  buyerChoice, buyerForMarket, coffeeComparisonFindings, comparisonPeriod, destinationWithArticle, fallbackCoffeeComparison, shipmentChoice,
  type CoffeeComparisonMarket, type CoffeeScenario,
} from "@/lib/trade/coffee-comparison";
import { AiAnalysisPanel } from "./ai-analysis-panel";

const money = new Intl.NumberFormat("en-US", { currency: "USD", currencyDisplay: "code", style: "currency", maximumFractionDigits: 0 });
const kilos = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const field = "field-control mt-1 block w-full min-w-0";
const comtrade = "https://comtrade.un.org/en/";
const show = (value: number | null | undefined, formatter: Intl.NumberFormat) =>
  value == null ? "Unavailable" : formatter.format(value);

export function CoffeeMarketComparison({ markets, snapshot, importPublishedAt }: {
  markets: CoffeeComparisonMarket[]; snapshot: string; importPublishedAt?: string;
}) {
  const [firstId, setFirstId] = useState(markets[0].id);
  const [secondId, setSecondId] = useState(markets[1].id);
  const [shipment, setShipment] = useState<CoffeeScenario["shipment"]>("");
  const [buyer, setBuyer] = useState<CoffeeScenario["buyer"]>("");
  const first = markets.find(item => item.id === firstId)!;
  const second = markets.find(item => item.id === secondId)!;
  const year = comparisonPeriod(first, second);
  const firstYear = first.years.find(row => row.year === year);
  const secondYear = second.years.find(row => row.year === year);
  const complete = [firstYear, secondYear].every(row => row && row.exports !== null && row.imports !== null);
  const query = new URLSearchParams({ first: first.id, second: second.id, year: year ?? "", shipment, buyer });
  const choices = markets.toSorted((a, b) => a.name.localeCompare(b.name, "en"));
  const fallback = year && fallbackCoffeeComparison(coffeeComparisonFindings([
    { name: destinationWithArticle(first.id, first.name), value: firstYear?.exports ?? null },
    { name: destinationWithArticle(second.id, second.name), value: secondYear?.exports ?? null },
  ], year, { buyer, shipment }));
  const largerImporter = (firstYear?.imports ?? 0) > (secondYear?.imports ?? 0) ? first : second;

  return <details id="compare-coffee-markets" className="surface group scroll-mt-6">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-panel)] p-4 sm:px-6 [&::-webkit-details-marker]:hidden">
      <span className="space-y-1">
        <span className="block text-lg font-semibold text-ink">Compare two markets with AI</span>
        <span className="block text-sm text-secondary">Look at trade evidence and decide what to check before your first shipment.</span>
      </span>
      <ChevronDown size={18} className="shrink-0 text-brand-strong group-open:rotate-180 motion-safe:transition-transform" aria-hidden="true" />
    </summary>
    <section aria-label="Green coffee market comparison" className="space-y-5 border-t border-line p-4 sm:p-6">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold text-ink">Destinations</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-sm font-medium">First destination
            <select className={field} value={firstId} onChange={event => { setFirstId(event.target.value); setBuyer(""); }}>
              {choices.map(item => <option key={item.id} value={item.id} disabled={item.id === secondId}>{item.name}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-sm font-medium">Second destination
            <select className={field} value={secondId} onChange={event => { setSecondId(event.target.value); setBuyer(""); }}>
              {choices.map(item => <option key={item.id} value={item.id} disabled={item.id === firstId}>{item.name}</option>)}
            </select>
          </label>
        </div>
      </fieldset>
      <p className="text-sm text-secondary">
        {complete ? `Latest common year · ${year}.` : year
          ? `Showing ${year}, the latest complete BPS year. Some source values are unavailable.`
          : "A complete BPS year is unavailable for this release."}
        {" "}Trade history can help you shortlist markets. Check buyer interest separately.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[{ market: first, row: firstYear }, { market: second, row: secondYear }].map(({ market, row }) =>
          <section className="min-w-0 rounded-xl border border-line bg-background p-4" key={market.id}>
            <h3 className="text-lg font-semibold text-ink">{market.name}</h3>
            <dl className="mt-3 space-y-3 text-sm">
              <div className="border-t border-line pt-3">
                <dt className="text-secondary"><a href={BPS_URL} className="underline underline-offset-4">BPS</a> · Exports from Indonesia</dt>
                <dd className="mt-1 font-semibold tabular-nums text-ink">{show(row?.exports, money)}{row?.exports != null && " FOB"}</dd>
                <dd className="mt-1 text-xs tabular-nums text-secondary">{show(row?.weight, kilos)}{row?.weight != null && " kg net"}</dd>
              </div>
              <div className="border-t border-line pt-3">
                <dt className="text-secondary"><a href={comtrade} className="underline underline-offset-4">UN Comtrade</a> · Imports from all suppliers</dt>
                <dd className="mt-1 font-semibold tabular-nums text-ink">{show(row?.imports, money)}</dd>
              </div>
            </dl>
          </section>)}
      </div>
      {firstYear?.imports != null && secondYear?.imports != null && firstYear.imports !== secondYear.imports &&
        <p className="text-sm text-secondary">
          In {year}, {destinationWithArticle(largerImporter.id, largerImporter.name)} reported more green coffee imports from all suppliers.
        </p>}
      {importPublishedAt && <p className="text-xs text-secondary">Import snapshot published {importPublishedAt.slice(0, 10)} UTC.</p>}
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold text-ink">Your shipment</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-sm font-medium">What are you sending?
            <select className={field} value={shipment} onChange={event => setShipment(shipmentChoice.parse(event.target.value))}>
              <option value="">Undecided</option><option value="sample">Sample</option><option value="order">Commercial order</option>
            </select>
          </label>
          <label className="min-w-0 text-sm font-medium">Where do you have a buyer prospect?
            <select className={field} value={buyer} onChange={event => setBuyer(buyerChoice.parse(event.target.value))}>
              <option value="">Not sure yet</option><option value="neither">Neither destination</option>
              <option value="first">{first.name}</option><option value="second">{second.name}</option><option value="both">Both destinations</option>
            </select>
          </label>
        </div>
      </fieldset>
      {year && fallback && <AiAnalysisPanel comparison key={query.toString()}
        endpoint={`/api/ai/coffee-comparison/${snapshot}?${query}`}
        fallback={{ state: "data", sections: fallback, coverage: year, generatedAt: null }} />}
      <div className="flex flex-wrap gap-x-5">
        {([["first", first], ["second", second]] as const).map(([position, market]) => {
          const plan = new URLSearchParams({ snapshot, market: market.id, planShipment: shipment, planBuyer: buyerForMarket(buyer, position) });
          if (year) plan.set("year", year);
          return <Link key={market.id} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-strong underline underline-offset-4"
            href={`/mulai/090111?${plan}#first-export-plan`} prefetch={false}>
            Plan a shipment to {destinationWithArticle(market.id, market.name)} <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
          </Link>;
        })}
      </div>
    </section>
  </details>;
}
