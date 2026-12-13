import Link from "next/link";
import { supportEmail } from "@/lib/merchant-prototype";

export default function RefundPage() {
  return <>
    <h1 className="page-title">Kebijakan Pengembalian Dana dan Pembatalan</h1>
    <p className="text-secondary">Prototipe dapat digunakan secara gratis. Pembelian dan penagihan belum tersedia.</p>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Rencana masa akses dan pembatalan</h2>
      <p>Pro direncanakan berlaku selama 30 hari sejak akses diaktifkan. Perpanjangan dilakukan secara manual. Jika pengguna memilih untuk berhenti, masa akses berakhir pada tanggal kedaluwarsa tanpa tagihan perpanjangan otomatis.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Rencana penanganan pengaduan transaksi</h2>
      <p>Ketika pembayaran tersedia, kirim pengaduan mengenai pembayaran ganda, nominal yang keliru, atau akses yang belum aktif ke <a href={`mailto:${supportEmail}?subject=Pengaduan%20transaksi%20Global%20Trade%20Intelligence`} className="break-all underline">{supportEmail}</a>. Cantumkan nomor pesanan, tanggal transaksi, dan kendala yang dialami. Simpan tanda terima dan sembunyikan data pembayaran sensitif pada lampiran.</p>
      <p>Tim dukungan akan memeriksa transaksi dan menyampaikan hasil serta tindak lanjut lewat email. Ketentuan, kelayakan, dan waktu pemrosesan pengembalian dana akan ditampilkan sebelum pembelian dibuka, dengan tetap menghormati hak konsumen yang berlaku.</p>
      <Link href="/kontak" className="inline-flex min-h-11 items-center underline">Lihat saluran dukungan</Link>
    </section>
  </>;
}
