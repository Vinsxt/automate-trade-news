import Link from "next/link";

export default function AboutPage() {
  return <>
    <h1 className="page-title">Tentang Kami</h1>
    <p className="text-secondary">Global Trade Intelligence adalah prototipe publik yang membantu eksportir Indonesia menelusuri pasar tujuan berdasarkan data perdagangan yang telah dipublikasikan.</p>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Riset pasar ekspor dari data BPS</h2>
      <p>Pilih produk berdasarkan kode HS, lalu bandingkan negara tujuan menurut nilai ekspor, berat bersih, dan perubahan nilai. Setiap peringkat menyertakan periode dan sumber agar hasilnya dapat diperiksa.</p>
      <p>Prototipe menyediakan penelusuran data dan peringkat. Riset berbantuan AI, akun pelanggan, dan pembelian paket Pro masih dalam persiapan.</p>
      <Link href="/#products" className="inline-flex min-h-11 items-center underline">Jelajahi katalog produk</Link>
    </section>
  </>;
}
