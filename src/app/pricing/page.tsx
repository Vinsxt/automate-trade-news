import Link from "next/link";
import { merchantPrototype } from "@/lib/merchant-prototype";
import { ResearchPlans } from "@/components/research-plans";
import { TradeHeader } from "@/components/trade-header";

export default function PricingPage() {
  return <>
    <TradeHeader />
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-[960px] space-y-6 px-4 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{merchantPrototype ? "Paket dan Harga" : "Research pricing"}</h1>
      {merchantPrototype && <p className="text-secondary">Pada prototipe publik ini, statistik ekspor dan perbandingan pasar tujuan tersedia secara gratis. Riset AI Free, langganan Pro, dan pembayaran masih dalam tahap pengembangan.</p>}
      <ResearchPlans />
      {merchantPrototype && <section className="surface space-y-3 p-5">
        <h2 className="section-title">Cara berlangganan saat layanan dibuka</h2>
        <p>Pengguna akan melihat harga dalam rupiah dan ketentuan sebelum mengonfirmasi pembayaran. Akses Pro berlaku 30 hari setelah pembayaran dikonfirmasi. Pengguna memilih sendiri kapan akan memperpanjang.</p>
        <p>Untuk pertanyaan tentang penagihan atau akses, lihat <Link href="/kontak" className="underline">Kontak dan Dukungan</Link> dan <Link href="/pengembalian" className="underline">Kebijakan Pengembalian Dana dan Pembatalan</Link>.</p>
      </section>}
    </main>
  </>;
}
