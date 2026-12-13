import Link from "next/link";

export default function TermsPage() {
  return <>
    <h1 className="page-title">Syarat dan Ketentuan</h1>
    <p className="text-secondary">Ketentuan ini berlaku untuk penggunaan prototipe Global Trade Intelligence, yang dikelola secara independen oleh Vincent Hartono sebagai operator perorangan.</p>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Layanan dan penggunaan data</h2>
      <p>Pengunjung dapat melihat statistik dan peringkat ekspor yang bersumber dari BPS. Data menggambarkan pengiriman tercatat, dapat direvisi, dan digunakan sebagai bahan riset. Periksa sumber dan periode sebelum menggunakannya untuk mengambil keputusan perdagangan atau memenuhi persyaratan hukum.</p>
      <p>Gunakan situs secara wajar. Hindari tindakan yang mengganggu layanan atau berupaya mengakses data dan fungsi yang bersifat privat.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Status paket dan pembayaran</h2>
      <p>Layanan berlangganan Pro direncanakan untuk masa akses 30 hari dengan perpanjangan manual. Paket dan Harga menjelaskan akses yang tersedia pada prototipe dan rencana layanan berbayar. Pendaftaran akun, riset AI, dan pembayaran belum dibuka. Syarat transaksi akan ditampilkan sebelum pembelian tersedia.</p>
      <p>Lihat <Link href="/pricing" className="underline">Paket dan Harga</Link> dan <Link href="/pengembalian" className="underline">Kebijakan Pengembalian Dana dan Pembatalan</Link>. Untuk pertanyaan atau pengaduan, gunakan <Link href="/kontak" className="underline">Kontak dan Dukungan</Link>.</p>
    </section>
  </>;
}
