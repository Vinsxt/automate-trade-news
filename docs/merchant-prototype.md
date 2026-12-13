# Prototipe publik untuk peninjauan Midtrans

## Cakupan

Branch `codex/merchant-public-prototype` berasal dari commit pricing
`efff8b2`. Gunakan branch ini khusus untuk prototipe. Branch dan PR produk
tetap terpisah.

Prototipe menampilkan katalog 12 produk, statistik dan peringkat ekspor BPS,
metodologi, paket Free dan rencana Pro, halaman tentang kami, email dukungan,
serta ketentuan, privasi, dan pengembalian dana. Pengunjung dapat membuka
halaman tersebut tanpa akun. Harga Pro dibaca dari tabel harga publik
Supabase. Jika periode berjalan belum ditetapkan, situs memberi label pada
harga terakhir yang terverifikasi. Jika belum ada harga, situs menampilkan
status belum tersedia. Harga final Desember 2026 adalah Rp92.000 per 30 hari.

Daftar rute yang diizinkan ditetapkan di server untuk branch ini. API AI,
riset regulasi, autentikasi, API administrasi, dan dokumen privat berada di
luar daftar. Koleksi data dan layanan pembayaran tidak dijalankan. Tidak ada
jadwal baru atau perubahan basis data untuk prototipe.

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

**Informasi yang perlu dikonfirmasi pemilik sebelum publikasi dan pengajuan**

- Nama dan bentuk usaha yang sebenarnya, nama operator yang boleh
  dicantumkan di situs, alamat dan kontak bisnis yang perlu dipublikasikan,
  serta URL publik yang akan diajukan.
- Email dan nomor telepon bisnis untuk registrasi, penanggung jawab, dan
  informasi rekening pencairan. Masukkan data identitas dan rekening langsung
  di dasbor Midtrans.
- Untuk individu domestik, daftar resmi menyebut KTP dan NPWP. Untuk PT, CV,
  atau PMA domestik, daftar mencakup akta terbaru, SK, dokumen dan NPWP
  direktur, NPWP perusahaan, serta NIB/SIUP/TDP dan izin yang relevan. Cocokkan
  daftar terbaru di Passport dengan bentuk usaha dan kanal pembayaran.
- Tinjau ketentuan prototipe dan Kebijakan Privasi dengan nama pengelola,
  praktik retensi log dan email yang sebenarnya, serta pengaturan penyedia.
  Sebelum penjualan dibuka, tetapkan kelayakan pengembalian dana, waktu
  penanganan pengaduan dan refund, kebijakan pembatalan, serta informasi
  transaksi yang harus diberikan kepada konsumen.

[Dokumen legalitas Midtrans](https://docs.midtrans.com/docs/apa-saja-dokumen-legalitas-yang-diperlukan-untuk-registrasi-akun-midtrans) ·
[UU Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022) ·
[PP Perdagangan Melalui Sistem Elektronik](https://peraturan.bpk.go.id/Details/126143/pp-no-80-tahun-2019)

## Panduan Vercel

Proyek [global-trade-intelligence](https://vercel.com/vins6/global-trade-intelligence)
di tim `vins6` menggunakan Next.js, Node.js 22, `npm ci`, dan `npm run build`.
Domain bawaan yang dialokasikan adalah `global-trade-intelligence-hazel.vercel.app`.

1. Di pengaturan Git, gunakan repositori `Vinsxt/automate-trade-news` dan
   pilih `codex/merchant-public-prototype` sebagai branch Production. Pertahankan
   pengaturan **Don't build anything** serta `git.deploymentEnabled: false`
   di `vercel.json` agar Git tidak memicu deployment otomatis.
2. Di [Environment Variables](https://vercel.com/vins6/global-trade-intelligence/settings/environment-variables),
   pilih lingkungan Production lalu isi hanya `NEXT_PUBLIC_SUPABASE_URL` dan
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari proyek yang memiliki snapshot BPS
   publik serta harga Pro terverifikasi. Gunakan kunci publik/publishable
   Supabase. Abaikan seluruh kredensial operator, layanan AI, autentikasi,
   indeks vektor, pembayaran, dan ingest. Situs membaca snapshot yang sudah
   dipublikasikan melalui Supabase dan tidak memanggil BPS langsung.
3. Sebelum menerbitkan, pemilik perlu menyetujui informasi usaha dan kebijakan,
   serta memastikan paket Vercel sesuai dengan penggunaan merchant. Vercel
   membatasi Hobby ke penggunaan pribadi nonkomersial. Setelah persetujuan,
   lakukan deployment Production secara manual dari commit prototipe yang
   disetujui. Gunakan domain Production untuk peninjauan merchant. Standard
   Protection tetap melindungi URL preview dan URL deployment individual.
4. Setelah deployment yang diotorisasi, periksa dari sesi tanpa akun bahwa
   URL, katalog, peringkat, harga dan kebijakan dapat dibuka. Gunakan satu
   produk untuk mengecek periode, nilai FOB, berat, peringkat dan sumber.
   Cek tautan email dukungan, lalu pastikan rute AI dan admin tetap
   mengembalikan HTTP 404. Kirim URL publik kepada Midtrans setelah cek ini.

[Vercel Next.js](https://vercel.com/docs/frameworks/full-stack/nextjs) ·
[Pengaturan deployment Git](https://vercel.com/docs/project-configuration/git-configuration) ·
[Ketentuan penggunaan komersial](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage)
