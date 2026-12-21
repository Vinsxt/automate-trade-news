# GTI • Task implementasi prototipe RAG

Urutan kerja untuk branch `codex/merchant-public-prototype`. Setelah konsolidasi, lanjutkan 14.9B.9A.
Gunakan [runbook trial](prototype-trial.md) untuk konfigurasi dan prosedur rilis.

## Aturan pengujian

- Codex memakai fixture lokal, database sementara, dan respons provider tiruan. Jangan panggil Gemini atau Pinecone live untuk tes otomatis. Blokir koneksi keluar dari fixture dan gagalkan tes jika muncul permintaan tak terduga.
- Jalankan tes terkait setiap perubahan. Gabungkan lint, typecheck, build, dan regresi lintas fitur di akhir batch. Laporkan hasil, kasus yang belum teruji, dan jumlah panggilan live.
- Vincent menjalankan tes live secara manual. Mulai tanpa kunci Gemini. Jangan menyimpan pertanyaan pribadi, token atau kunci dalam laporan.
- Lima pertanyaan dipakai bersama setiap hari. Satu tamu boleh memakai semuanya. Batas ini terpisah dari anggaran provider. Halaman publik dan pemeriksaan sesi tidak menghabiskan jatah.

## Batch A • Kualitas jawaban tanpa Gemini

- [x] **14.9B.8 | Kuota global.** Implementasi dan tes lokal selesai. Migrasi hosted masih menunggu. Pertanyaan keenam berhenti sebelum retrieval. Reset pukul 00.00 WIB. Pertanyaan yang sudah diproses tetap dihitung, termasuk hasil parsial dan kegagalan. Permintaan dengan format tidak valid dikembalikan setelah validasi.
- [ ] **14.9B.9A | Baseline offline.** Jalankan sembilan kasus di `src/lib/regulations/answers/research.test.ts`. Bekukan ID bukti, pertanyaan dan ekspektasi. Pisahkan dokumen yang gagal ditemukan, dasar hukum yang tidak memadai, dan kegagalan pemilihan kutipan. Catat baseline tanpa kunci berupa 2/9 jawaban lengkap dan 0 klaim lengkap yang keliru.
- [ ] **14.9B.9B | Pencarian rujukan pasal.** Normalisasi variasi PMK, nomor, tahun, Pasal dan Article di parser serta ranking. Cocokkan identitas peraturan dan pasal sebelum memilih kutipan. Tambah kontrol dengan nomor, tahun dan pasal berbeda. Targetkan kasus Pasal 12 pada fixture menjadi lengkap tanpa Gemini jika semua bukti tersedia.
- [ ] **14.9B.9C | Cakupan dan sumber.** Uji PEB, dokumen pelengkap, izin komoditas, pertanyaan negara tujuan, aturan yang berubah dan sumber bertentangan. Pertahankan tanggal berlaku, pengecualian, halaman, tautan dan ID bukti. Jika bukti kurang, tampilkan kutipan yang relevan atau minta klarifikasi. Jangan menganggap aturan Indonesia menjawab aturan negara lain.
- [ ] **14.9B.9D | Evaluasi batch.** Bandingkan sembilan kasus yang sama sebelum dan sesudah perubahan. Target minimal 3/9 lengkap dengan bukti, nol klasifikasi lengkap yang salah, semua kutipan terlacak dan nol panggilan live. Laporkan kegagalan tanpa melonggarkan kriteria. Uji juga provider tiruan 429, timeout, batas habis dan kegagalan pencatatan.

## Batch B • Akses privat dan data

- [ ] **14.9B.10 | Persiapan hosted.** Cocokkan riwayat migrasi dengan SQL terbaru. Jika migrasi lama sudah diterapkan, buat migrasi lanjutan. Uji izin role, isolasi data dan kuota pada salinan sementara. Tinjau manifest 74 ekstraksi dan pengecualian per dokumen. Minta persetujuan terpisah untuk migrasi, lingkup kunci Pinecone dan publikasi. Verifikasi jumlah aktual serta ID bukti setelah setiap langkah.
- [ ] **14.9B.11 | Demo privat.** Pertahankan blokir umum pada Vercel Preview. Siapkan deployment terproteksi dengan pembatasan akses pada halaman dan API. URL yang tidak dibagikan saja tidak menjamin privasi. Verifikasi Turnstile, domain, cookie, tokenizer, status publikasi dan sakelar penonaktifan. Uji bahwa akses tanpa izin berhenti sebelum provider. Jangan aktifkan checkout atau Gemini.
- [ ] **14.9B.12 | Uji pemilik.** Jalankan tabel berikut setelah deployment terproteksi tersedia. Hentikan jika sumber tidak termuat atau anggaran habis. Catat hasil aktual, sumber, sisa kuota dan masalah. Gunakan fixture untuk menguji batas keenam.

| Urutan | Pertanyaan untuk Vincent | Kriteria lulus |
| --- | --- | --- |
| 1 | Dokumen apa saja yang diperlukan untuk ekspor? | Kutipan resmi dapat dibuka dan mendukung daftar yang ditampilkan. |
| 2 | Which documents does PMK 155/PMK.04/2022 list in Article 12? | Nomor, tahun dan pasal tepat. Jika bukti tidak cukup, tidak ada klaim lengkap. |
| 3 | Apa itu PEB dan kapan saya membutuhkannya? | Definisi dan kondisi penggunaan dibedakan. Batas bukti terlihat. |
| 4 | Apa izin ekspor kopi hijau yang wajib saya urus? | Tidak menyimpulkan izin khusus dari aturan umum. |
| 5 | What documents are needed to export to Japan? | Persyaratan Indonesia dan Jepang dibedakan. Kekurangan sumber dijelaskan. |

## Batch C • Midtrans dan pembayaran

- [ ] **14.9B.13 | Situs merchant.** Konfirmasi kelayakan hosting dan persetujuan publikasi. Pisahkan katalog publik dari demo privat. Periksa harga IDR terkini, periode akses, kebijakan, dukungan dan status checkout tanpa login. Pastikan API privat tetap terlindungi.
- [ ] **14.9B.14 | Verifikasi merchant.** Vincent memeriksa status Passport, identitas, rekening dan persyaratan kategori di dashboard. Konfirmasi cara reviewer dapat menilai demo privat. Kirim URL hanya setelah persetujuan pemilik. Catat respons aktual.
- [ ] **15.1 | Snap Sandbox.** Kerjakan di branch produk. Buat order server-side dari harga resmi dengan ID unik. Uji pembatalan, kedaluwarsa, pending dan pembayaran sukses menggunakan sandbox yang disetujui. Redirect pengguna tidak mengaktifkan Pro.
- [ ] **15.2 | Notifikasi dan akses Pro.** Verifikasi notifikasi dan status transaksi di server, cocokkan nominal serta order, lalu aktifkan akses 30 hari secara atomik. Uji notifikasi ganda dan tidak berurutan, refund, kegagalan dan rekonsiliasi. Pembayaran produksi tetap nonaktif selama pengujian.
