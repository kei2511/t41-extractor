const fs = require('fs');
const { convertParagraphsToNativeWordHtml } = require('./test_auto_list.js');

// 1. User screenshot
const userDoc = [
  { runs: [{ text: "3.1. Fungsi-fungsi yang diuji", bold: true, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: "1. Fungsi ", bold: false }, { text: "Input", italic: true }], level: 0 },
  { runs: [{ text: "a. Unggah ", bold: false }, { text: "file", italic: true }, { text: " pelaporan;", bold: false }], level: 1 },
  { runs: [{ text: "b. Konfigurasi ", bold: false }, { text: "default", italic: true }, { text: " batas waktu;", bold: false }], level: 1 },
  { runs: [{ text: "c. Konfigurasi Parameter Absensi; dan", bold: false }], level: 1 },
  { runs: [{ text: "d. ", bold: false }, { text: "Input", italic: true }, { text: " nomor surat/referensi.", bold: false }], level: 1 },
  { runs: [{ text: "2. Fungsi Proses", bold: false }], level: 0 },
  { runs: [{ text: "a. Cek dan unggah ", bold: false }, { text: "file", italic: true }, { text: ";", bold: false }], level: 1 },
  { runs: [{ text: "b. Unduh aplikasi ", bold: false }, { text: "client", italic: true }, { text: ";", bold: false }], level: 1 },
  { runs: [{ text: "c. Validasi Laporan; dan", bold: false }], level: 1 },
  { runs: [{ text: "d. Sistem ", bold: false }, { text: "Storage", italic: true }, { text: ".", bold: false }], level: 1 },
  { runs: [{ text: "3.2. Fungsi-fungsi yang tidak diuji", bold: true, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: "- Pengenaan sanksi keterlambatan pelaporan;", bold: false }], level: 0 },
  { runs: [{ text: "- Permohonan Hak Akses ARO APOLO;", bold: false }], level: 0 },
  { runs: [{ text: "- Fungsi ", bold: false }, { text: "existing", italic: true }, { text: " yang tidak terdampak tidak diuji; dan", bold: false }], level: 0 },
  { runs: [{ text: "- Validitas data akan diuji pada ", bold: false }, { text: "User Acceptance Test", italic: true }, { text: " (UAT).", bold: false }], level: 0 }
];

// 2. SIGAP
const sigapDoc = [
  { runs: [{ text: "Input:", italic: true }], level: 0, isCategory: true },
  { runs: [{ text: "• 1. Input data terkait ", bold: false }, { text: "joint audit", italic: true }, { text: " pada menu Hasil Pengawasan;", bold: false }], level: 1 },
  { runs: [{ text: "• 2. Input data pada Modul Hasil Pengawasan...", bold: false }], level: 1 },
  { runs: [{ text: "Proses:", bold: false }], level: 0, isCategory: true },
  { runs: [{ text: "• 1. Penarikan data dari MDM ke SIGAP...", bold: false }], level: 1 },
  { runs: [{ text: "• 2. Validasi minimal pengisian angka...", bold: false }], level: 1 },
  { runs: [{ text: "Output:", italic: true }], level: 0, isCategory: true },
  { runs: [{ text: "• 1. Output berupa data perizinan...", bold: false }], level: 1 }
];

// 3. SikapiUangmu
const sikapiDoc = [
  { runs: [{ text: "1. Pengembangan antarmuka dengan desain yang responsive dan user-friendly...", bold: false }], level: 0 },
  { runs: [{ text: "2. Penyesuaian menu navigasi pada beranda...", bold: false }], level: 0 },
  { runs: [{ text: "3. Penyediaan halaman login...", bold: false }], level: 0 },
  { runs: [{ text: "4. Penyempurnaan fitur “Materi Keuangan” antara lain;", bold: false }], level: 0 },
  { runs: [{ text: "a. Penyesuaian nama menu “Materi Keuangan” menjadi “SikapiPedia”;", bold: false }], level: 1 },
  { runs: [{ text: "b. Penyempurnaan fitur kurasi materi literasi keuangan;", bold: false }], level: 1 }
];

function wrapHtml(body) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`;
}

fs.writeFileSync('tests/out_user.html', wrapHtml(convertParagraphsToNativeWordHtml(userDoc)), 'utf8');
fs.writeFileSync('tests/out_sigap.html', wrapHtml(convertParagraphsToNativeWordHtml(sigapDoc)), 'utf8');
fs.writeFileSync('tests/out_sikapi.html', wrapHtml(convertParagraphsToNativeWordHtml(sikapiDoc)), 'utf8');
console.log("All sample HTML files written successfully.");
