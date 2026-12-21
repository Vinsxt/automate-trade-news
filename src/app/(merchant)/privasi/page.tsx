import { merchantTrialEnabled, supportEmail } from "@/lib/merchant-prototype";

export default function PrivacyPage() {
  return <>
    <h1 className="page-title">Kebijakan Privasi</h1>
    <p className="text-secondary">Vincent Hartono mengelola Global Trade Intelligence secara independen sebagai operator perorangan. Kebijakan ini menjelaskan penggunaan data saat Anda mengunjungi prototipe atau menghubungi layanan dukungan.</p>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Data kunjungan</h2>
      <p>Statistik dapat ditelusuri tanpa akun. Permintaan halaman dapat dicatat oleh layanan hosting untuk penyampaian halaman, keamanan, dan penanganan gangguan. Log teknis dapat memuat alamat IP, waktu akses, dan halaman yang diminta. Penyedia hosting dan basis data membantu menyajikan situs dan data publik.</p>
      {merchantTrialEnabled() && <p>Uji coba menggunakan Cloudflare Turnstile untuk verifikasi manusia dan cookie sesi tamu. Untuk menegakkan batas penggunaan, aplikasi menyimpan pengenal sesi dan hash alamat jaringan dengan kunci rahasia selama uji coba. Pertanyaan dan kutipan regulasi dapat diproses oleh Gemini, dan teks pencarian dapat diproses oleh Pinecone. Hindari memasukkan data pribadi atau informasi usaha rahasia ke kolom pertanyaan.</p>}
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Data saat menghubungi kami</h2>
      <p>Jika Anda mengirim email, kami menerima alamat pengirim, isi pesan, dan lampiran yang Anda pilih. Informasi itu digunakan untuk menjawab pertanyaan, menangani pengaduan, atau menilai masukan mengenai layanan. Pesan diproses melalui penyedia email dan disimpan selama diperlukan untuk penanganan serta kewajiban yang berlaku.</p>
      <p>Pembayaran belum tersedia pada prototipe. Hindari mengirim data pembayaran, dokumen identitas, atau informasi pribadi yang tidak dibutuhkan melalui email.</p>
    </section>
    <section className="surface space-y-3 p-5">
      <h2 className="section-title">Pertanyaan dan hak privasi</h2>
      <p>Hubungi <a href={`mailto:${supportEmail}`} className="break-all underline">{supportEmail}</a> untuk bertanya tentang penggunaan data atau meminta akses, koreksi, atau penghapusan data yang Anda kirim, sesuai ketentuan yang berlaku.</p>
    </section>
  </>;
}
