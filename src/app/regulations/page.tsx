import { Suspense } from "react";
import { catalogProduct, hasProduct } from "@/lib/regulations/products";
import { PRODUCTS } from "@/lib/trade/cohort";
import type { Metadata } from "next";
import { TradeHeader } from "@/components/trade-header";
import { RegulationResearch } from "@/components/regulation-research";
import { merchantPrototype } from "@/lib/merchant-prototype";

export const metadata: Metadata = {
  title: "Export regulation research",
  description: "Research Indonesian export rules with official sources and verification dates.",
};

async function ProductResearch({ searchParams }: Pick<PageProps<"/regulations">, "searchParams">) {
  const { hs } = await searchParams;
  return <RegulationResearch product={typeof hs === "string" && hasProduct(hs) ? catalogProduct(hs) : undefined}
    products={Object.keys(PRODUCTS).sort().map(catalogProduct)} trial={merchantPrototype} />;
}

export default function RegulationsPage({ searchParams }: PageProps<"/regulations">) {
  return <div className="research-shell min-h-screen">
    <TradeHeader trial={merchantPrototype} />
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl space-y-6 px-4 py-7 sm:px-8 sm:py-10">
      <header className="space-y-2">
        <h1 className="page-title">{merchantPrototype ? "Uji coba riset regulasi ekspor" : "Export regulation research"}</h1>
        <p className="text-secondary">{merchantPrototype ? "Semua pengunjung berbagi kuota lima pertanyaan per hari. Kuota kembali tersedia pukul 00.00 WIB. Pertanyaan yang diproses tetap dihitung meski hasilnya tidak lengkap atau riset gagal. Hasil riset bukan nasihat hukum." : "Ask about Indonesian export documents, permits, or procedures in Indonesian or English."}</p>
      </header>
      <Suspense fallback={null}><ProductResearch searchParams={searchParams} /></Suspense>
    </main>
  </div>;
}
