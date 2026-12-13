import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { ExportGlobe } from "@/components/export-globe";
import { ProductLinkFeedback } from "@/components/product-link-feedback";
import { Button } from "@/components/ui/button";
import { TradeHeader } from "@/components/trade-header";
import { PRODUCT_GROUPS } from "@/lib/trade/beginner-catalog";
import { PRODUCTS } from "@/lib/trade/cohort";
import { BPS_URL, formatBpsMonth } from "@/lib/bps/exports";
import { readBpsRelease } from "@/lib/bps/reader";
import { merchantPrototype, merchantTrialEnabled, prototypeNotice } from "@/lib/merchant-prototype";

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

const productLabelsId: Record<string, string> = {
  "090111": "Biji kopi hijau",
  "151110": "Minyak sawit mentah",
  "151190": "Minyak sawit dan fraksi lainnya",
  "180400": "Lemak dan minyak kakao",
  "180500": "Bubuk kakao tanpa pemanis",
  "400122": "Karet alam spesifikasi teknis",
  "401110": "Ban mobil penumpang",
  "610910": "Kaus rajut katun",
  "620342": "Celana tenun katun untuk pria dan anak laki-laki",
  "640399": "Alas kaki dengan bagian atas kulit",
  "640411": "Sepatu olahraga dengan bagian atas tekstil",
  "940360": "Furnitur kayu lainnya",
};

const categoriesId: Record<string, string> = {
  "Coffee and cocoa": "Kopi dan kakao",
  "Palm oil and rubber": "Minyak sawit, karet, dan ban",
  "Clothing, footwear and furniture": "Pakaian, alas kaki, dan furnitur",
};

function PrototypeHero({ children }: { children: ReactNode }) {
  return <>
    <div aria-hidden="true" className="landing-field pointer-events-none" />
    <section className="landing-hero mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12">
      {children}
      <div className="landing-globe" aria-hidden="true">
        <div className="landing-globe-visual">
          <div className="landing-poster absolute inset-0">
            <Image src="/trade/globe-ocean-poster.webp" alt="" fill sizes="(min-width: 900px) 500px, 72vw" className="object-contain" />
          </div>
        </div>
      </div>
    </section>
  </>;
}

const Hero = merchantPrototype ? PrototypeHero : ExportGlobe;

async function LatestTradeMonth() {
  await connection();
  const release = await readBpsRelease().catch(() => null);
  return <dd>{release ? formatBpsMonth(release.last_period) : merchantPrototype ? "Belum tersedia" : "Unavailable"}</dd>;
}

export default function Home() {
  return <div className="landing-page relative isolate min-h-screen w-full">
    <TradeHeader trial={merchantTrialEnabled()} />
    <main id="main-content" tabIndex={-1} className="relative">
      <Hero>
        <div className="landing-intro">
          <h1>{merchantPrototype ? "Temukan pasar ekspor Indonesia." : "Find your next export market."}</h1>
          <p>{merchantPrototype ? "Bandingkan pasar tujuan berdasarkan nilai, berat, dan pertumbuhan ekspor bulanan dari data Badan Pusat Statistik." : "See where Indonesia ships its products. Compare monthly export value, weight, and growth by destination."}</p>
          {merchantPrototype && <p>{prototypeNotice}</p>}
          <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button asChild size="lg" className="gap-4">
              <a href="#products">{merchantPrototype ? "Jelajahi produk" : "Browse products"} <ArrowDown size={17} aria-hidden="true" /></a>
            </Button>
            <Link href="/methodology" className="interactive-row inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-secondary">
              {merchantPrototype ? "Metodologi data" : "How it works"} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </Hero>

      <section id="products" aria-labelledby="catalog-title" tabIndex={-1} className="landing-catalog scroll-mt-5">
        <div className="mx-auto max-w-[1320px] px-5 py-9 sm:px-8 sm:py-12 lg:px-12">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="catalog-title" className="landing-catalog-title">{merchantPrototype ? "Katalog produk ekspor" : "Explore the catalog"}</h2>
              <p className="mt-2 text-secondary">{merchantPrototype ? "Pilih produk untuk melihat peringkat negara tujuan dan riwayat ekspor." : "Choose a product to see its destination markets."}</p>
            </div>
            <dl className="catalog-coverage">
              <div><dt>{merchantPrototype ? "Produk" : "Products"}</dt><dd>{Object.keys(PRODUCTS).length}</dd></div>
              <div><dt>{merchantPrototype ? "Sumber" : "Source"}</dt><dd><a href={BPS_URL} className="underline underline-offset-4">BPS</a></dd></div>
              <div><dt>{merchantPrototype ? "Bulan data terakhir" : "Latest trade month"}</dt><Suspense fallback={<dd>{merchantPrototype ? "Memuat…" : "Loading…"}</dd>}><LatestTradeMonth /></Suspense></div>
            </dl>
          </div>
          <div className="grid items-start gap-8 md:grid-cols-3">
            {PRODUCT_GROUPS.map(group => <section key={group.name} className="landing-category min-w-0">
              <div className="landing-category-image relative aspect-[2.5/1]">
                <Image src={group.image} alt="" fill sizes="(min-width: 1320px) 395px, (min-width: 768px) 33vw, 100vw" className="object-cover" />
              </div>
              <h3 className="landing-category-title relative pb-4">{merchantPrototype ? categoriesId[group.name] : group.name}</h3>
              <ul>
                {group.codes.map(hs6 => <li key={hs6} className="border-t border-line">
                  <Link href={`/mulai/${hs6}`} title={merchantPrototype ? productLabelsId[hs6] : PRODUCTS[hs6]} className="landing-product-link interactive-row group flex min-h-15 items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="block text-sm font-semibold leading-snug text-ink">{(merchantPrototype ? productLabelsId[hs6] : productLabels[hs6]) ?? PRODUCTS[hs6]}</span>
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
    {!merchantPrototype && <footer className="landing-footer relative z-10">
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap justify-between gap-2 px-5 py-6 text-sm sm:px-8 lg:px-12">
        <p>Data source: <a className="underline underline-offset-4" href={BPS_URL}>BPS Statistics Indonesia</a>.</p>
        <Link className="underline underline-offset-4" href="/methodology">How the data is calculated</Link>
      </div>
    </footer>}
  </div>;
}
