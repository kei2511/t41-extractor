# Rangkuman fitur web T.4.1

Modul ini mengambil ruang lingkup pengujian dari Rencana SIT (T.4.1) dan mengisikannya ke template Laporan SIT (T.4.2). Versi web di branch `eksperimen` bisa dibuka tanpa memasang ekstensi.

## Dari dokumen sumber ke laporan

1. Unggah PDF atau DOCX T.4.1. Browser mengambil daftar fungsi yang diuji (3.1) dan fungsi yang tidak diuji (3.2). Untuk PDF, aplikasi memakai posisi teks dan informasi font untuk memperkirakan susunan daftar dan format tulisan.
2. Buka tab 3.1, 3.2, atau Semua untuk memeriksa dan mengedit hasil. Tersedia salin dengan format, unduh TXT, dan cetak ke PDF.
3. Untuk membuat laporan Word, pilih template DOCX T.4.2. Pilih **Penomoran otomatis** jika daftar akan diedit lagi di Word, atau **Penomoran asli** untuk mempertahankan label yang terbaca dari sumber. Pada daftar otomatis, pergantian format subpoin menjaga urutan nomor induknya.

Tampilan web memakai React dan mendukung layar kecil serta tema terang dan gelap. Hasil sesi tersimpan di browser dan bisa dibersihkan lewat tombol Reset. Modul menyediakan ekspor dan impor JSON melalui `T42ScopeBridge`. [Panduan JSON](GUIDE.md)

## Pemeriksaan teks dengan Ollama

1. Buka **Periksa dengan AI**, isi alamat komputer Ollama, lalu klik **Hubungkan**. Untuk koneksi langsung, komputer tersebut harus bisa dijangkau dari browser dan mengizinkan akses dari alamat web. Model pertama otomatis dipilih dan bisa diganti.
2. Klik **Periksa teks**. Ollama menerima teks yang sedang tampil di tab aktif, termasuk editan pengguna, dan memeriksa salah ketik serta spasi.
3. Web menampilkan kutipan dan usulan perbaikannya. Pengguna dapat mengedit teks di editor setelah membaca saran.

Alamat Ollama juga bisa diatur di backend PHP. Dengan cara ini, kolom alamat di web dikosongkan dan PHP yang menghubungi model. [Petunjuk menjalankan web dan backend](frontend/README.md)

## Status percobaan

- Pemeriksaan AI saat ini mencakup teks editor. Perbandingan gambar halaman PDF dengan JSON serta pemeriksaan format Word oleh AI masih berupa ide.
- Alur koneksi, pemilihan model, dan tampilan saran sudah diuji dengan respons Ollama simulasi. Pengujian dengan model Qwen pada perangkat pengguna masih perlu dilakukan.
- Modul web masih berdiri sendiri. Integrasi login dan database SIMATA belum diterapkan.
