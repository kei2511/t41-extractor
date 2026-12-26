# Modul web T.4.1

Jalankan dari folder frontend dengan Node.js 22.12+ dan npm.

- Instal dependensi dengan `npm ci`.
- Jalankan `npm run dev` untuk pengembangan.
- Jalankan `npm run build` lalu salin isi `dist/` ke direktori web PHP, misalnya `/sit/t41/`. Buka melalui HTTP atau HTTPS. Gunakan HTTPS untuk clipboard di luar localhost.
- Untuk pengujian jalankan `npm run preview`, lalu `npm test` pada terminal kedua. Tes membutuhkan Chrome, PDF ND-846 dan template Laporan T.4.2 di folder induk.

Konfigurasi Vite menyalin popup.js dan pustaka dari folder induk saat mulai. Mulai ulang Vite setelah mengubah mesin ekstraksi. Hasil sesi disimpan dalam localStorage pada origin yang sama. Gunakan Reset setelah memakai perangkat bersama. Halaman ini belum terhubung dengan autentikasi atau database SIMATA.

## Pemeriksaan AI lokal

Dari folder utama, atur OLLAMA_MODEL ke nama model lokal lalu jalankan `php -S 127.0.0.1:8081 -t backend` dengan PHP 8.1+. Mulai ulang Vite untuk memuat proxy /api. Ollama diakses di http://127.0.0.1:11434, atau melalui OLLAMA_BASE_URL. Untuk pemasangan di SIMATA, letakkan endpoint api/review.php di bawah URL modul dan gunakan sesi login SIMATA.
