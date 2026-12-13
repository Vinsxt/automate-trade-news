import Link from "next/link";
import { Compass } from "lucide-react";
import { merchantPrototype, prototypeLabel } from "@/lib/merchant-prototype";

export function TradeHeader({ trial = false }: { trial?: boolean } = {}) {
  return <header className="relative z-10 border-b border-line bg-background">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded focus:bg-surface focus:p-3 focus:text-ink">{merchantPrototype ? "Lewati ke konten" : "Skip to content"}</a>
    <div className="mx-auto flex min-h-16 w-full max-w-[1320px] flex-wrap items-center justify-between gap-x-4 px-4 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center gap-x-3">
        <Link href="/" className="inline-flex min-h-12 items-center gap-2 whitespace-nowrap text-sm font-semibold tracking-tight text-brand sm:text-base">
          <span className="trade-mark grid size-9 place-items-center rounded-lg border border-line bg-brand-light text-brand-strong"><Compass size={20} strokeWidth={1.6} aria-hidden="true" /></span>
          {merchantPrototype ? "Global Trade Intelligence" : "Export markets"}
        </Link>
        {merchantPrototype && <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-medium text-secondary">{prototypeLabel}</span>}
      </div>
      <nav aria-label={merchantPrototype ? "Navigasi utama" : "Main navigation"} className="flex flex-wrap gap-x-1 text-xs font-medium text-secondary sm:gap-x-3 sm:text-sm">
        <Link className="interactive-row inline-flex min-h-11 items-center rounded-md px-2 sm:px-3" href="/#products">{merchantPrototype ? "Katalog" : "Catalog"}</Link>
        {!merchantPrototype && <Link className="interactive-row inline-flex min-h-11 items-center rounded-md px-2 sm:px-3" href="/regulations">Regulations</Link>}
        {trial && <Link className="interactive-row inline-flex min-h-11 items-center rounded-md px-2 sm:px-3" href="/regulations">Uji coba riset</Link>}
        <Link className="interactive-row inline-flex min-h-11 items-center rounded-md px-2 sm:px-3" href="/methodology">{merchantPrototype ? "Metodologi" : "Data guide"}</Link>
        <Link className="interactive-row inline-flex min-h-11 items-center rounded-md px-2 sm:px-3" href="/pricing">{merchantPrototype ? "Paket dan Harga" : "Pricing"}</Link>
        {!merchantPrototype && <Link className="interactive-row inline-flex min-h-11 items-center rounded-md px-2 sm:px-3" href="/account">Account</Link>}
      </nav>
    </div>
  </header>;
}
