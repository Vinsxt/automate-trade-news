import Link from "next/link";
import { RankingShell } from "@/components/ranking-shell";
import { BPS_URL } from "@/lib/bps/exports";

export default function MethodologyPage() {
  return <RankingShell beginner>
    <header className="space-y-2">
      <h1 className="page-title">Metodologi dan Sumber Data</h1>
      <p className="text-secondary">Statistik ekspor barang bulanan Indonesia dari <a href={BPS_URL} className="underline">Badan Pusat Statistik</a>.</p>
    </header>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Cakupan statistik</h2>
      <p>Nilai ekspor dinyatakan dalam dolar AS dengan dasar free on board (FOB). Berat bersih dinyatakan dalam kilogram. Tujuan adalah negara, wilayah, atau entitas yang dicatat sebagai tujuan terakhir pengiriman.</p>
      <p>Untuk setiap produk berkode HS 2022 enam digit, data menjumlahkan pos tarif dan pelabuhan yang dipublikasikan menurut tujuan dan bulan. Angka tersebut mencakup pengiriman dari Indonesia. Total impor dan pemasok lain di negara tujuan berada di luar cakupan ini.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Pemeringkatan dan perbandingan periode</h2>
      <p>Tujuan dapat diurutkan menurut nilai FOB, berat bersih, atau pertumbuhan nilai FOB. Angka yang sama mendapat peringkat yang sama. Pertumbuhan membandingkan bulan yang sama pada tahun sebelumnya bila nilai sebelumnya positif.</p>
      <p>Periode yang belum genap setahun ditampilkan sebagai data tahun berjalan. Catatan yang tidak tersedia ditandai dengan tanda pisah. Angka terbaru dapat bersifat sementara dan dapat direvisi oleh BPS.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Penggunaan hasil</h2>
      <p>Nilai pengiriman dapat berubah karena harga, volume, atau komposisi produk. Gunakan angka ini untuk menelusuri riwayat ekspor. Untuk menilai permintaan pembeli dan potensi penjualan, gunakan sumber tambahan.</p>
    </section>
    <section id="verify-bps" className="surface scroll-mt-5 space-y-3 p-5">
      <h2 className="section-title">Cara memeriksa sumber BPS</h2>
      <p>Catat kode HS, negara tujuan, dan bulan dari tabel bulanan. Di <a href={BPS_URL} className="underline">portal ekspor BPS</a>, pilih ekspor dan cocokkan ketiga unsur tersebut. Untuk produk enam digit, jumlahkan semua pos tarif Indonesia delapan digit di bawah kode itu dari seluruh pelabuhan. Bandingkan nilai FOB dalam USD dan berat bersih dalam kg.</p>
    </section>
    <Link className="inline-flex min-h-11 items-center underline" href="/#products">Jelajahi katalog produk</Link>
  </RankingShell>;
}
