import Link from "next/link";
import { BPS_URL } from "@/lib/bps/exports";
import { merchantLinks, prototypeLabel } from "@/lib/merchant-prototype";

export function MerchantFooter() {
  // Paint after the landing page's isolated viewport background.
  return <footer className="relative z-0 mt-auto shrink-0 border-t border-line bg-surface">
    <div className="mx-auto w-full max-w-[1320px] space-y-2 px-4 py-5 sm:px-8 lg:px-12">
      <p className="font-semibold text-ink">Global Trade Intelligence <span className="text-sm font-normal text-secondary">· {prototypeLabel}</span></p>
      <nav aria-label="Informasi dan kebijakan" className="flex flex-wrap gap-x-5 text-sm">
        {merchantLinks.map(({ href, label }) => <Link key={href} href={href}
          className="inline-flex min-h-11 items-center underline underline-offset-4">{label}</Link>)}
      </nav>
      <p className="text-sm text-secondary">Sumber data ekspor <a href={BPS_URL} className="underline">Badan Pusat Statistik</a>.</p>
    </div>
  </footer>;
}
