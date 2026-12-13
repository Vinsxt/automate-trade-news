import { TradeHeader } from "@/components/trade-header";

export default function MerchantLayout({ children }: LayoutProps<"/">) {
  return <>
    <TradeHeader />
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 leading-relaxed sm:px-8 sm:py-12">
      {children}
    </main>
  </>;
}
