import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { ExportGlobe } from "@/components/export-globe";
import { ProductLinkFeedback } from "@/components/product-link-feedback";
import { Button } from "@/components/ui/button";
import { TradeHeader } from "@/components/trade-header";
import { PRODUCT_GROUPS, TRADE_SOURCES } from "@/lib/trade/beginner-catalog";
import { MARKETS, PRODUCTS, COHORT_PERIODS } from "@/lib/trade/cohort";

const productLabels: Record<string, string> = {
  "090111": "Green coffee",
  "151190": "Other palm oil and fractions",
  "180400": "Cocoa butter, fat and oil",
  "180500": "Unsweetened cocoa powder",
  "400122": "Natural rubber, technically specified",
  "401110": "Passenger car tyres",
  "610910": "Knitted cotton T-shirts and vests",
  "620342": "Woven cotton trousers for men and boys",
  "640399": "Leather-upper footwear",
  "640411": "Textile-upper sports footwear",
  "940360": "Other wooden furniture",
};

export default function Home() {
  return <div className="landing-page relative isolate min-h-screen w-full">
    <TradeHeader />
    <main id="main-content" tabIndex={-1} className="relative">
      <ExportGlobe>
        <div className="landing-intro">
          <h1>Find your next export market.</h1>
          <p>Find where Indonesian products are imported, track changes in import value, and see which countries supply each market.</p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Button asChild size="lg" className="gap-4">
              <a href="#products">Browse products <ArrowDown size={17} aria-hidden="true" /></a>
            </Button>
            <Link href="/methodology" className="interactive-row inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold text-secondary">
              How it works <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </ExportGlobe>

      <section id="products" className="landing-catalog scroll-mt-5">
        <div className="mx-auto max-w-[1320px] px-5 py-9 sm:px-8 sm:py-12 lg:px-12">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="landing-catalog-title">Explore the catalog</h2>
              <p className="mt-2 text-secondary">Choose a product to see its destination markets.</p>
            </div>
            <dl className="catalog-coverage">
              <div><dt>Products</dt><dd>{Object.keys(PRODUCTS).length}</dd></div>
              <div><dt>Markets</dt><dd>{Object.keys(MARKETS).length}</dd></div>
              <div><dt>Trade years</dt><dd>{COHORT_PERIODS[0]}–{COHORT_PERIODS.at(-1)}</dd></div>
            </dl>
          </div>
          <div className="grid items-start gap-8 lg:grid-cols-3">
            {PRODUCT_GROUPS.map(group => <section key={group.name} className="landing-category min-w-0">
              <div className="landing-category-image relative aspect-[2.5/1]">
                <Image src={group.image} alt="" fill sizes="(min-width: 1320px) 395px, (min-width: 1024px) 33vw, 100vw" className="object-cover" />
              </div>
              <h3 className="landing-category-title relative pb-4">{group.name}</h3>
              <ul>
                {group.codes.map(hs6 => <li key={hs6} className="border-t border-line">
                  <Link href={`/mulai/${hs6}`} title={PRODUCTS[hs6]} className="landing-product-link interactive-row group flex min-h-15 items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="block text-sm font-semibold leading-snug text-ink">{productLabels[hs6] ?? PRODUCTS[hs6]}</span>
                      <span className="mt-1 block text-xs tabular-nums text-muted group-hover:text-secondary group-active:text-secondary">HS {hs6}</span>
                    </span>
                    <ProductLinkFeedback />
                  </Link>
                </li>)}
              </ul>
            </section>)}
          </div>
        </div>
      </section>
    </main>
    <footer className="landing-footer relative z-10">
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap justify-between gap-2 px-5 py-6 text-sm sm:px-8 lg:px-12">
        <p>Annual import data from <a className="underline underline-offset-4" href={TRADE_SOURCES.comtrade.href}>UN Comtrade</a>.</p>
        <Link className="underline underline-offset-4" href="/methodology">How the data is calculated</Link>
      </div>
    </footer>
  </div>;
}
