# Notes Progress Update — Tool Ekstraktor T.4.1 ke T.4.2

## 1. Update Fitur Saat Ini (Sudah Selesai)
- **Tersedia 2 Opsi Output T.4.2 (`.docx`)**:
  1. **Download T.4.2 (Auto-List)**: Menggunakan *Native Word Auto-List*, sehingga jika dokumen diedit atau ditambah/dikurangi barisnya di Word, penomoran otomatis menyesuaikan.
  2. **Download T.4.2 (Tanpa Auto-List)**: Menjaga penomoran, huruf, dan simbol asli dari T.4.1 apa adanya (berguna sebagai cadangan jika ada dokumen dengan penomoran tidak berurutan atau format khusus seperti WBS bertingkat).
- **Akurasi Deteksi Tetap Terjaga**: Proses ekstraksi T.4.1 berjalan terpisah sebelum generate T.4.2, sehingga mengaktifkan kembali fitur Auto-List **tidak mengurangi akurasi deteksi ruang lingkup**.
- **Pembaruan Panduan UI**: Tampilan aplikasi sudah disesuaikan untuk mengutamakan input T.4.1 berformat **`.pdf`** (dengan `.docx` sebagai alternatif) serta menjelaskan perbedaan kedua tombol output.

---

## 2. Tanggapan Terkait Usulan Penambahan AI
- **Untuk Memilih Auto-List vs Tanpa Auto-List**:
  - **Tidak perlu menggunakan AI**, karena pengecekan apakah penomoran berurutan atau melompat/campuran bersifat aturan pasti (*rule-based*) yang bisa diputuskan sistem secara instan (<1 ms) tanpa membebani server.
- **Potensi Pemanfaatan AI Lokal (Opsional untuk Tahap Berikutnya)**:
  - AI akan jauh lebih bermanfaat jika dipakai untuk hal yang tidak bisa ditangani aturan statis, seperti:
    - Merapikan typo/spasi teks hasil ekstraksi PDF dan menyesuaikan gaya kalimat T.4.1 (rencana) menjadi kalimat laporan baku T.4.2.
    - Mendeteksi istilah asing (*italic*) baru yang belum terdaftar di kamus.
    - Menjadi *fallback* pembacaan jika ada dokumen T.4.1 dengan struktur format yang benar-benar baru/non-standar.
- **Kesiapan Infrastruktur & Keamanan Data**:
  - Direkomendasikan menggunakan **Ollama (AI Lokal)** yang berjalan **100% offline di server internal** — internet hanya diperlukan sekali saat instalasi/unduh model, sehingga **aman untuk kerahasiaan dokumen** dan tidak ada data yang dikirim ke luar.
  - Pada server **8 Core CPU (tanpa GPU)**:
    - **RAM 12 GB (shared)** cukup untuk model ultra-ringan (`1.5B`–`3B`), namun agak ketat untuk model lebih besar.
    - Disarankan **RAM 16 GB dedicated** jika fitur AI ingin diaktifkan di production agar stabil (mendukung model `3B` dengan respon ~5–10 detik, serta cukup lega jika ingin naik ke `7B`).

