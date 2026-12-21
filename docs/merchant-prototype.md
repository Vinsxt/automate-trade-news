# Prototipe publik untuk peninjauan Midtrans

## Cakupan

Branch `codex/merchant-public-prototype` sudah disinkronkan dengan kandidat
produk #30 pada `1226767`. Gunakan branch ini khusus untuk prototipe. Branch dan PR produk
tetap terpisah.

Prototipe menampilkan katalog 12 produk, statistik dan peringkat ekspor BPS,
metodologi, paket Free dan rencana Pro, halaman tentang kami, email dukungan,
serta ketentuan, privasi, dan pengembalian dana. Pengunjung dapat membuka
halaman tersebut tanpa akun. Harga Pro dibaca dari tabel harga publik
Supabase. Jika periode berjalan belum ditetapkan, situs memberi label pada
harga terakhir yang terverifikasi. Jika belum ada harga, situs menampilkan
status belum tersedia. Harga final Desember 2026 adalah Rp92.000 per 30 hari.

Secara bawaan, server memblokir riset, autentikasi akun, API AI, administrasi
dan dokumen privat. Pembayaran dan pembaruan harga otomatis tetap nonaktif.
Jika disetujui dan diaktifkan secara terpisah, [uji coba regulasi](regulations/prototype-trial.md)
hanya membuka halaman riset, pemeriksaan sesi tamu dan pengajuan pertanyaan.
Preview tetap diblokir. Turnstile memverifikasi tamu. Semua tamu berbagi
lima pertanyaan per hari dengan reset pukul 00.00 WIB. Satu tamu boleh
memakai semuanya. Tidak ada kuota jawaban per orang. Hasil sebagian dan
kegagalan tetap dihitung. Pencarian sumber tidak memerlukan Gemini.

## Pemeriksaan merchant

| Pokok pemeriksaan | Persiapan dan tindak lanjut |
| --- | --- |
| Situs aktif dan dapat diakses | Berikan URL HTTPS publik yang dapat dibuka tanpa login atau proteksi deployment. Pilih kategori di Midtrans yang benar-benar menggambarkan layanan riset digital berlangganan. |
| Informasi layanan lengkap | Beranda, Tentang Kami, dan Paket dan Harga menjelaskan manfaat, batas fitur, masa akses 30 hari, dan perpanjangan manual. Pro, pembayaran, dan aktivasi akses berbayar masih dalam persiapan. Konfirmasikan melalui Midtrans apakah situs tahap ini cukup untuk verifikasi kategori dan kanal pembayaran yang dipilih. |
| Harga dalam rupiah | Paket dan Harga menampilkan Free Rp0 dan harga Pro terverifikasi dari database publik. |
| Aktivasi akun | Pemilik menyelesaikan pendaftaran, verifikasi email, dan Passport di dasbor Midtrans. Siapkan nama usaha, nama lengkap penanggung jawab, email dan telepon bisnis aktif, rekening pencairan yang memenuhi pemeriksaan nama, dan dokumen sesuai bentuk usaha. |
| Legalitas dan dukungan | Halaman kebijakan menggunakan Bahasa Indonesia. Email dukungan yang disediakan pemilik adalah `customersupportgti@gmail.com`. Tombol masukan membuka draf email. |

[Persyaratan situs Midtrans](https://docs.midtrans.com/docs/what-are-the-website-or-application-criterias-for-registering-a-midtrans-account) ·
[Pendaftaran merchant](https://docs.midtrans.com/docs/bagaimana-cara-mendaftar-menjadi-merchant-midtrans) ·
[Pemeriksaan aktivasi](https://docs.midtrans.com/docs/hal-yang-perlu-diperhatikan-untuk-menghindari-kendala-saat-proses-aktivasi-akun)

Vincent Hartono telah menyetujui kebijakan prototipe dan informasi publik
sebagai operator perorangan independen. Global Trade Intelligence menyediakan
layanan informasi digital untuk riset pasar ekspor dan merencanakan pencarian
regulasi ekspor publik serta layanan berlangganan. Dukungan tersedia di
`customersupportgti@gmail.com`.

Untuk registrasi perorangan domestik, siapkan KTP, NPWP, kontak bisnis dan
rekening pencairan sesuai permintaan di Passport. Masukkan data identitas dan
rekening langsung di dasbor Midtrans. Sebelum penjualan dibuka, tetapkan
kelayakan pengembalian dana, waktu penanganan pengaduan dan refund, kebijakan
pembatalan, serta informasi transaksi yang harus diberikan kepada konsumen.

[Dokumen legalitas Midtrans](https://docs.midtrans.com/docs/apa-saja-dokumen-legalitas-yang-diperlukan-untuk-registrasi-akun-midtrans) ·
[UU Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022) ·
[PP Perdagangan Melalui Sistem Elektronik](https://peraturan.bpk.go.id/Details/126143/pp-no-80-tahun-2019)

## Kebutuhan produk komersial

- Pertahankan Bahasa Indonesia pada prototipe. Untuk produk komersial, sediakan
  pemilih Bahasa Indonesia dan Inggris, simpan preferensi bahasa secara
  konsisten di seluruh situs, serta terbitkan versi dwibahasa untuk Syarat dan
  Ketentuan, Kebijakan Privasi, dan Kebijakan Pengembalian Dana dan Pembatalan.
- Pertahankan perpanjangan manual 30 hari. Tambahkan pilihan perpanjangan
  otomatis secara sukarela setelah metode pembayaran disetujui. Subscription API
  membuat tagihan IDR terjadwal dengan kartu atau GoPay yang telah ditokenisasi.
  Jadwal mendukung hari, minggu, atau bulan. Pembedaan 30 hari dan satu bulan
  kalender harus dinyatakan saat pelanggan memilih jadwal.
  [Create Subscription](https://docs.midtrans.com/reference/create-subscription) ·
  [Schedule](https://docs.midtrans.com/reference/create-subscription-schedule-object)
- Midtrans mencantumkan kartu dan GoPay untuk merchant perorangan. Konfirmasikan
  secara terpisah kelayakan model SaaS ini untuk recurring card dan GoPay
  Tokenization. Kartu berulang memerlukan persetujuan dan perjanjian tambahan
  dari bank pengakuisisi serta recurring MID. Selesaikan transaksi pertama dengan
  3DS dan gunakan token tersimpan untuk tagihan berikutnya. Untuk GoPay,
  pelanggan menautkan akun dan Midtrans harus mengaktifkan Tokenization untuk
  Sandbox dan Production melalui tim dukungan atau PIC penjualan.
  [Metode pembayaran merchant perorangan](https://docs.midtrans.com/docs/perbedaan-metode-pembayaran-yang-tersedia-antara-perorangan-dan-badan-usaha) ·
  [Aktivasi kartu berulang](https://docs.midtrans.com/docs/one-click-two-clicks-and-recurring-transaction) ·
  [GoPay Tokenization](https://docs.midtrans.com/reference/gopay-tokenization)
- Midtrans menjadwalkan hingga tiga percobaan ulang setiap satu jam secara
  bawaan. Gunakan notifikasi langganan dan konfirmasi status pembayaran sebelum
  memperpanjang akses. Pada pembatalan pelanggan, gunakan Cancel untuk
  menghentikan tagihan mendatang dan percobaan ulang tertunda. Disable hanya
  menghentikan jadwal tagihan mendatang. Pisahkan pembatalan tagihan dari masa
  akses yang sudah dibayar.
  [Notifikasi langganan](https://docs.midtrans.com/reference/http-notification) ·
  [Cancel](https://docs.midtrans.com/reference/cancel-subscription) ·
  [Disable](https://docs.midtrans.com/reference/disable-subscription)
- Update Subscription mendukung perubahan nominal. Untuk GTI, tampilkan
  nominal, frekuensi dan prosedur pembatalan saat pelanggan menyetujui
  perpanjangan otomatis. Beri tahu perubahan harga sebelum tagihan dan simpan
  persetujuan baru sebelum menerapkan kenaikan atau menawarkan perpanjangan
  manual. Jangan menyalin harga bulanan baru ke tagihan aktif secara otomatis.
  Konfirmasikan tenggat pemberitahuan dan ketentuan persetujuan dengan Midtrans
  dan bank sesuai kanal yang disetujui.
  [Update Subscription](https://docs.midtrans.com/reference/update-subscription) ·
  [Transaksi kartu yang diprakarsai merchant](https://docs.midtrans.com/reference/card-feature-one-click)

## Panduan Vercel

Proyek [global-trade-intelligence](https://vercel.com/vins6/global-trade-intelligence)
di tim `vins6` menggunakan Next.js, Node.js 22, `npm ci`, dan `npm run build`.
Domain Production yang terverifikasi adalah `gti-preview.vercel.app`.

1. Di pengaturan Git, gunakan repositori `Vinsxt/automate-trade-news` dan
   pilih `codex/merchant-public-prototype` sebagai branch Production. Pertahankan
   pengaturan **Don't build anything** serta `git.deploymentEnabled: false`
   di `vercel.json` agar Git tidak memicu deployment otomatis.
2. Untuk katalog tanpa uji coba, di [Environment Variables](https://vercel.com/vins6/global-trade-intelligence/settings/environment-variables),
   pilih lingkungan Production lalu isi hanya `NEXT_PUBLIC_SUPABASE_URL` dan
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari proyek yang memiliki snapshot BPS
   publik serta harga Pro terverifikasi. Gunakan kunci publik/publishable
   Supabase. Abaikan seluruh kredensial operator, layanan AI, autentikasi,
   indeks vektor, pembayaran, dan ingest. Situs membaca snapshot yang sudah
   dipublikasikan melalui Supabase dan tidak memanggil BPS langsung.
3. Pemilik telah menyetujui informasi usaha dan kebijakan. Rencana untuk
   memakai Hobby sebagai etalase gratis bagi peninjauan merchant masih
   memerlukan konfirmasi Vercel. Ketentuan Hobby membatasi penggunaan pribadi
   atau nonkomersial dan tidak menyebut pengecualian untuk peninjauan calon
   merchant. Setelah kelayakan dikonfirmasi dan pemilik mengizinkan publikasi,
   lakukan deployment Production secara manual dari commit prototipe yang
   disetujui. Gunakan domain Production untuk peninjauan merchant. Standard
   Protection tetap melindungi URL preview dan URL deployment individual.
4. Setelah deployment yang diotorisasi, periksa dari sesi tanpa akun bahwa
   URL, katalog, peringkat, harga dan kebijakan dapat dibuka. Gunakan satu
   produk untuk mengecek periode, nilai FOB, berat, peringkat dan sumber.
   Cek tautan email dukungan, lalu pastikan rute AI dan admin tetap
   mengembalikan HTTP 404. Minta persetujuan pemilik sebelum mengirim URL ke Midtrans.

[Vercel Next.js](https://vercel.com/docs/frameworks/full-stack/nextjs) ·
[Pengaturan deployment Git](https://vercel.com/docs/project-configuration/git-configuration) ·
[Ketentuan layanan Vercel, bagian 4](https://vercel.com/legal/terms#4-hobby-plan) ·
[Paket Vercel Hobby](https://vercel.com/docs/plans/hobby)
