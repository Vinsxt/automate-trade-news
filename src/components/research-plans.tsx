import { Suspense } from "react";
import { connection } from "next/server";
import { readCurrentProPrice } from "@/lib/pricing/current-price";
import { merchantPrototype } from "@/lib/merchant-prototype";

const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

async function ProPrice() {
  await connection();
  const result = await readCurrentProPrice().catch(() => null);
  if (result && result.status !== "unavailable") {
    return <p className="text-sm text-secondary">
      <strong className="text-lg font-semibold tabular-nums text-ink">Rp{number.format(result.price.price_idr)}</strong> {merchantPrototype ? "per 30 hari" : "per 30 days"}
      {result.status === "fallback" && <span className="block">{merchantPrototype ? "Harga terakhir yang terverifikasi" : "Last verified price"}</span>}
    </p>;
  }
  return <p className="text-sm text-secondary">{merchantPrototype ? "Harga Pro belum tersedia." : "Pro pricing is currently unavailable."}</p>;
}

export function ResearchPlans() {
  return <div className="grid gap-3 sm:grid-cols-2">
    <div className="surface space-y-2 p-5">
      <h2 className="font-semibold text-ink">Free</h2>
      <p className="text-sm text-secondary"><strong className="text-lg font-semibold text-ink">Rp0</strong></p>
      <p className="text-sm text-secondary">{merchantPrototype ? "Katalog, statistik, dan peringkat ekspor dapat diakses sekarang." : "5 questions per day · 50 per calendar month"}</p>
      {merchantPrototype && <p className="text-sm text-secondary">Rencana riset AI Free: 5 pertanyaan per hari dan 50 per bulan kalender.</p>}
    </div>
    <div className="surface space-y-2 p-5">
      <h2 className="font-semibold text-ink">Pro</h2>
      <Suspense fallback={<p className="text-sm text-secondary">{merchantPrototype ? "Memuat harga Pro…" : "Loading Pro price…"}</p>}><ProPrice /></Suspense>
      <p className="text-sm text-secondary">{merchantPrototype ? "Rencana riset AI Pro: 20 pertanyaan per hari dan 300 per masa akses." : "20 questions per day · 300 per 30-day period"}</p>
      <p className="text-sm text-secondary">{merchantPrototype ? "Rencana masa akses 30 hari. Perpanjangan manual. Pembelian belum dibuka." : "Renews manually. Upgrades are not available yet."}</p>
    </div>
  </div>;
}
