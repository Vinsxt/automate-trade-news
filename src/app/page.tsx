import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { ExportGlobe } from "@/components/export-globe";
import { ProductLinkFeedback } from "@/components/product-link-feedback";
import { Button } from "@/components/ui/button";
import { TradeHeader } from "@/components/trade-header";
import { PRODUCT_GROUPS } from "@/lib/trade/beginner-catalog";
import { PRODUCTS } from "@/lib/trade/cohort";
import { BPS_URL, formatBpsMonth } from "@/lib/bps/exports";
import { readBpsRelease } from "@/lib/bps/reader";

const featuredProduct = "090111";

const productLabels: Record<string, string> = {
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

async function LatestTradeMonth() {
  await connection();
  const release = await readBpsRelease().catch(() => null);
  return <dd>{release ? formatBpsMonth(release.last_period) : "Unavailable"}</dd>;
}

export default function Home() {
  return <div className="landing-page relative isolate min-h-screen w-full">
    <TradeHeader />
    <main id="main-content" tabIndex={-1} className="relative">
      <ExportGlobe>
        <div className="landing-intro">
          <h1>Find your next export market.</h1>
          <p>See where Indonesia ships its products. Compare monthly export value, weight, and growth by destination.</p>
          <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button asChild size="lg" className="gap-4">
              <Link href={`/mulai/${featuredProduct}`}>Research coffee <ArrowUpRight size={17} aria-hidden="true" /></Link>
            </Button>
            <a href="#products" className="interactive-row inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-secondary">
              Browse products <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </ExportGlobe>

      <section id="products" aria-labelledby="catalog-title" tabIndex={-1} className="landing-catalog scroll-mt-5">
        <div className="mx-auto max-w-[1320px] px-5 py-9 sm:px-8 sm:py-12 lg:px-12">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="catalog-title" className="landing-catalog-title">Explore the catalog</h2>
              <p className="mt-2 text-secondary">Choose a product to see its destination markets.</p>
            </div>
            <dl className="catalog-coverage">
              <div><dt>Products</dt><dd>{Object.keys(PRODUCTS).length}</dd></div>
              <div><dt>Source</dt><dd><a href={BPS_URL} className="underline underline-offset-4">BPS</a></dd></div>
              <div><dt>Latest trade month</dt><Suspense fallback={<dd>Loading…</dd>}><LatestTradeMonth /></Suspense></div>
            </dl>
          </div>
          <article className="catalog-feature surface mb-9 grid sm:mb-12 sm:grid-cols-2" aria-labelledby="catalog-coffee">
            <div className="catalog-feature-copy">
              <p className="catalog-feature-code text-sm font-medium text-brand-strong">HS {featuredProduct}</p>
              <h3 id="catalog-coffee" className="landing-catalog-title mt-2">Green coffee</h3>
              <p className="mt-3 max-w-[38ch] text-secondary">Compare destinations for Indonesia’s unroasted coffee and build a plan for your first shipment.</p>
              <Button asChild variant="outline" className="mt-5 gap-4">
                <Link href={`/mulai/${featuredProduct}`}>Explore green coffee <ProductLinkFeedback /></Link>
              </Button>
            </div>
            <div className="catalog-feature-image relative" aria-hidden="true">
              <Image src="/trade/green-coffee.webp" alt="" fill sizes="(min-width: 1320px) 612px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
            </div>
          </article>
          <div className="grid items-start gap-8 md:grid-cols-3">
            {PRODUCT_GROUPS.map(group => <section key={group.name} className="landing-category min-w-0">
              <div className="landing-category-image relative aspect-[2.5/1]">
                <Image src={group.image} alt="" fill sizes="(min-width: 1320px) 395px, (min-width: 768px) 33vw, 100vw" className="object-cover" />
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
        <p>Data source: <a className="underline underline-offset-4" href={BPS_URL}>BPS Statistics Indonesia</a>.</p>
        <Link className="underline underline-offset-4" href="/methodology">How the data is calculated</Link>
      </div>
    </footer>
  </div>;
}
