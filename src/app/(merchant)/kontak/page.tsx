import Link from "next/link";
import { supportEmail } from "@/lib/merchant-prototype";

export default function ContactPage() {
  return <>
    <h1 className="page-title">Kontak dan Dukungan</h1>
    <p className="text-secondary">Hubungi kami untuk pertanyaan tentang data, penggunaan situs, atau rencana paket berlangganan.</p>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Email dukungan</h2>
      <a className="inline-flex min-h-11 max-w-full break-all font-semibold underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>
      <p>Sertakan tautan halaman, kode HS atau periode data jika relevan, dan penjelasan singkat masalahnya. Simpan salinan pesan agar Anda dapat menindaklanjuti melalui utas yang sama.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Masukan tentang prototipe</h2>
      <p>Tombol di bawah membuka aplikasi email Anda dengan subjek yang sudah diisi. Anda dapat meninjau isi pesan sebelum mengirim.</p>
      <a className="action-primary inline-flex min-h-11 items-center" href={`mailto:${supportEmail}?subject=Masukan%20prototipe%20Global%20Trade%20Intelligence`}>Tulis masukan lewat email</a>
      <p className="text-sm text-secondary">Hindari mengirim kata sandi, OTP, nomor kartu, atau dokumen identitas. Baca <Link className="underline" href="/privasi">Kebijakan Privasi</Link> untuk mengetahui bagaimana pesan Anda digunakan.</p>
    </section>
  </>;
}
