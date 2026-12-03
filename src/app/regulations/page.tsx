import type { Metadata } from "next";
import { TradeHeader } from "@/components/trade-header";
import { RegulationResearch } from "@/components/regulation-research";

export const metadata: Metadata = {
  title: "Export regulation research",
  description: "Research Indonesian export rules with official sources and verification dates.",
};

export default function RegulationsPage() {
  return <div className="research-shell min-h-screen">
    <TradeHeader />
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl space-y-6 px-4 py-7 sm:px-8 sm:py-10">
      <header className="space-y-2">
        <h1 className="page-title">Export regulation research</h1>
        <p className="text-secondary">Ask about Indonesian export documents, permits, or procedures in Indonesian or English.</p>
      </header>
      <RegulationResearch />
    </main>
  </div>;
}
