# Task Tracker: Revisi Ekstraktor T.4.1 ke T.4.2

Daftar feedback & revisi dari user untuk diselesaikan secara bertahap:

- [x] **Task 1: Standarisasi Tanda Baca Akhir Poin (Titik Koma ";", Kata "dan", dan Titik ".")**
  - Pada setiap grup sub-poin (misal poin `a`, `b`, `c`, `d` di bawah `1. Fungsi Input` atau `3.2`):
    - Sub-poin ke-1 s.d. sebelum kedua terakhir: berakhiran tanda titik koma (`;`). Contoh: `a. Unggah file pelaporan;`
    - Sub-poin kedua dari terakhir: berakhiran `; dan`. Contoh: `c. Konfigurasi Parameter Absensi; dan`
    - Sub-poin terakhir: berakhiran tanda titik (`.`). Contoh: `d. Input nomor surat/referensi.`
  - Aturan ini juga berlaku untuk baris 3.2 ("Fungsi-fungsi yang tidak diuji").
  - Menghapus tanda baca lama di ujung kalimat sebelum menerapkan format baku ini agar tidak terjadi `;.` atau `;;`.
  - Status: Selesai diimplementasikan dan diverifikasi pada PDF & DOCX.

- [ ] **Task 2: Penyempurnaan "Copy with Formatting" (Konversi ke Native Word Auto-List)**
  - Mengubah struktur clipboard HTML dari div biasa menjadi nested list standar Word (`<ol type="1">`, `<ol type="a">`, `<li>`).
  - Menghilangkan prefix string nomor/huruf manual (misal `1. `, `a. `) dari body teks agar penomoran di-handle resmi oleh Word.
  - Hasil di Word: baris kedua otomatis hanging indent rapi, terhubung ke toolbar Numbering Word, dan jika ditekan Enter otomatis melanjutkan nomor/huruf berikutnya.
  - Fokus utama: Input PDF wajib menghasilkan struktur list ini.
  - Status: Disepakati, antrean Task 2.

- [ ] **Task 3: Formatting Teks (Bold, Italic, Underline) Terutama Istilah Bahasa Inggris**
  - Menggunakan kamus istilah asing/Inggris komprehensif (< 500 KB) berbasis Set/Trie lookup.
  - Dilengkapi filter kata bahasa Indonesia agar kata serapan/homonim (seperti `ke`, `dan`, `air`, `in`) tidak salah termiringkan.
  - Menangani aturan akhiran kata kerja/benda asing (`-ing`, `-tion`, `-ment`, `-ed`).
  - Mendukung deteksi underline asli dan menjaga bold/italic yang sudah ada dari dokumen asli.
  - Status: Disepakati, antrean Task 3.

- [ ] **Task 4: Penanganan Poin 3.2 ("Fungsi-fungsi yang tidak diuji")**
  - Mengekstrak subbab 1.2 ("Fungsi-fungsi yang tidak diuji") dari dokumen T.4.1 (PDF).
  - Menggabungkan ke baris 3.2 tabel T.4.2: urutan atas adalah hasil ekstraksi T.4.1, diikuti teks default bawaan T.4.2 di bawahnya.
  - Tanpa garis pembatas/separator buatan; format font, bullet/numbering, dan indentasi diselaraskan menyatu.
  - UI Web/Ekstensi menampilkan area preview/tab untuk Poin 3.1 dan Poin 3.2.
  - Status: Disepakati, antrean Task 4.

- [ ] **Task 5: Format Hasil Ekspor Berupa File PDF (Laporan T.4.2 Utuh) & Rich Text Clipboard Paripurna**
  - Ekspor PDF (Opsi B): Menghasilkan dokumen Laporan T.4.2 utuh hasil injeksi dalam format PDF.
  - Sisi Clipboard ("Copy with Formatting"): Output clipboard berupa Rich Text 100% identik dengan hasil injeksi DOCX (font Bookman Old Style, 10pt, line-spacing, indentasi menjorok, dan auto-numbering).
  - Status: Disepakati, antrean Task 5.

- [x] ~~**Task 6 (Eks Poin 5): Format Penomoran Sesuai Poin & Sub-poin / Paragraf**~~ *(Di-skip: sudah teratasi pada perbaikan numbering resolver DOCX sebelumnya)*

- [ ] **Task 7: Standarisasi Tanda Hubung & Ejaan Kata Imbuhan + Asing (Sesuai PUEBI/EYD)**
  - Normalisasi kata campuran Indonesia-Inggris (misal: `diupload`, `di upload`, `menginput`) menjadi bentuk baku bertanda hubung strip (`-`).
  - Contoh: `di-upload`, `meng-input`, `di-download`, `di-approve`, `di-reject`.
  - Kata asingnya dicetak miring (*italic*): `di-`*upload*, `meng-`*input*.
  - Status: Disepakati, antrean Task 7.

---
*Status: Task 1 selesai & terverifikasi. Siap eksekusi Task 2.*
