# Task Tracker: Revisi Ekstraktor T.4.1 ke T.4.2

Daftar urutan revisi yang dieksekusi bertahap (Alur Efisien: Data -> Teks -> Output):

- [x] **Step 1 (Eks Task 1): Standarisasi Tanda Baca Akhir Poin (Titik Koma ";", Kata "dan", dan Titik ".")**
  - Sub-poin ke-1 s.d. sebelum kedua terakhir: berakhiran tanda titik koma (`;`).
  - Sub-poin kedua dari terakhir: berakhiran `; dan`.
  - Sub-poin terakhir: berakhiran tanda titik (`.`).
  - Status: Selesai diimplementasikan dan diverifikasi pada PDF & DOCX.

- [x] **Step 2 (Eks Task 4): Penanganan Poin 3.2 ("Fungsi-fungsi yang tidak diuji")**
  - Mengekstrak subbab 1.2 ("Fungsi-fungsi yang tidak diuji") dari dokumen T.4.1 (PDF & DOCX).
  - Menggabungkan ke baris 3.2 tabel T.4.2: urutan atas adalah hasil ekstraksi T.4.1, diikuti teks default bawaan T.4.2 di bawahnya.
  - Tanpa garis pembatas/separator buatan; format font, bullet/numbering, dan indentasi diselaraskan menyatu.
  - UI Web/Ekstensi menampilkan area preview/tab untuk Poin 3.1, Poin 3.2, dan Semua (3.1 & 3.2).
  - Status: Selesai diimplementasikan dan diverifikasi pada PDF & DOCX.

- [x] **Step 3 (Eks Task 7 + Task 3): Normalisasi Ejaan PUEBI & Cetak Miring Istilah Asing**
  - Normalisasi kata campuran Indonesia-Inggris (misal: `diupload` -> `di-`*upload*, `menginput` -> `meng-`*input*, `penginputan` -> `peng-`*input*-*an*).
  - Kata serapan baku Indonesia (`diunggah`, `diunduh`) tetap tegak dan tanpa tanda strip.
  - Menggunakan kamus istilah asing/Inggris komprehensif berbasis Set lookup.
  - Frasa asing multi-word (*User Acceptance Test*, *System Integration Testing*, *single sign-on*, *joint audit*, *exit meeting*, *Learning Management System*, dll.) dicetak miring utuh.
  - Filter stopwords bahasa Indonesia (`proses`, `fungsi`, `sistem`, `aplikasi`, `validasi`, `parameter`, `media`, `laporan`, `absensi`, `monitoring`, dll.) tetap tegak.
  - Akronim kapital (all-caps) 2 huruf atau lebih (`UAT`, `SIT`, `OJK`, `ARO`, `APOLO`, `PMV`, `TKT`, `PPATK`, dll.) tetap tegak.
  - Terintegrasi penuh pada Python OpenXML Engine, Web Popup UI, Chrome Extension, dan fungsi Copy with Formatting (HTML/Word).
  - Status: Selesai diimplementasikan dan diverifikasi pada PDF & DOCX.

- [x] **Step 4 (Eks Task 2): Penyempurnaan "Copy with Formatting" (Konversi ke Native Word Auto-List)**
  - Mengubah struktur clipboard HTML menjadi nested list standar Word (`<ol>`, `<ol type="a">`, `<li>`).
  - Menghilangkan prefix string nomor/huruf manual (misal `1. `, `• 1. `, `a. `, `- `) dari body teks agar penomoran di-handle resmi oleh Word (menghindari double numbering).
  - Hasil di Word: baris kedua otomatis hanging indent rapi, terhubung ke toolbar Numbering Word, dan jika ditekan Enter otomatis melanjutkan nomor/huruf berikutnya.
  - Untuk Section 3.2: diformat dengan tanda strip (`- `) dan native hanging indent Word (`margin-left: 18pt; text-indent: -18pt;`).
  - Diverifikasi langsung melalui Microsoft Word COM Object pada 3 tipe dokumen (Hierarki Poin, Kategori SIGAP, dan Flat SikapiUangmu).
  - Status: Selesai diimplementasikan dan diverifikasi pada PDF & DOCX.

- [ ] **Step 5 (Eks Task 5): Format Hasil Ekspor Berupa File PDF & Rich Text Clipboard Paripurna**
  - Ekspor PDF (Opsi B): Menghasilkan dokumen Laporan T.4.2 utuh hasil injeksi dalam format PDF.
  - Sisi Clipboard ("Copy with Formatting"): Output clipboard berupa Rich Text 100% identik dengan hasil injeksi DOCX.
  - Status: Antrean final.

---
*Status: Step 4 selesai & terverifikasi. Siap lanjut ke Step 5 (Format Hasil Ekspor Laporan T.4.2 ke File PDF & Clipboard Paripurna).*
