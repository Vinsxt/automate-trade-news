import Link from "next/link";
import { RankingShell } from "@/components/ranking-shell";
import { BPS_URL } from "@/lib/bps/exports";

export default function MethodologyPage() {
  return <RankingShell beginner>
    <header className="space-y-2">
      <h1 className="page-title">How the export data is calculated</h1>
      <p className="text-secondary">Monthly Indonesian goods exports reported by <a href={BPS_URL} className="underline">BPS–Statistics Indonesia</a>.</p>
    </header>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">What the figures measure</h2>
      <p>Export value is reported in US dollars on a free-on-board (FOB) basis. Net weight is reported in kilograms. A destination is the country, territory, or entity recorded by Indonesia as the last known destination.</p>
      <p>For each six-digit HS 2022 product, the release sums the published Indonesian tariff lines and ports by destination and month. The app reports Indonesian shipments. Each destination’s total imports and its other suppliers are outside this dataset.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Ranking and comparing periods</h2>
      <p>Destinations can be sorted by total FOB value, net weight, or year-over-year change in FOB value for the selected period. Equal values share a rank. Growth is the percentage change from the same months of the prior year, provided the prior value is positive.</p>
      <p>Partial years are labeled year to date. An absent record is shown as unavailable. The latest months may be preliminary and BPS may revise them.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Use the results for research</h2>
      <p>Shipment values can move because of changes in prices, volume, or product mix. The figures describe past shipments and cannot establish buyer demand or predict sales.</p>
    </section>
    <section id="verify-bps" className="surface scroll-mt-5 space-y-3 p-5">
      <h2 className="section-title">Verify the BPS source</h2>
      <p>Open a destination’s monthly data table and note the HS code, destination, and month. In the <a href={BPS_URL} className="underline">BPS export portal</a>, select Exports and match those fields. For a six-digit product, add the Indonesian eight-digit tariff lines under that code, across ports. Compare FOB value in USD and net weight in kg. BPS can revise its figures after a release is published.</p>
      <p>Project operators can run <code>npm run verify:bps</code> to check every published total against the stored BPS rows for that release.</p>
    </section>
    <Link className="inline-flex min-h-11 items-center underline" href="/#products">Browse products</Link>
  </RankingShell>;
}
