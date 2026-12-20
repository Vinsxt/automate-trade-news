import { ResearchPlans } from "@/components/research-plans";
import { TradeHeader } from "@/components/trade-header";

export default function PricingPage() {
  return <>
    <TradeHeader />
    <main id="main-content" className="mx-auto max-w-[960px] space-y-6 px-4 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Research pricing</h1>
      <ResearchPlans />
    </main>
  </>;
}
