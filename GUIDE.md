# Panduan Integrasi Backend JSON & AI (`T42ScopeBridge`)

Dokumen ini menjelaskan cara mengambil data hasil ekstraksi PDF/DOCX dalam format **JSON**, mengirimkannya ke AI untuk diaudit/diperbaiki, lalu mengembalikan hasilnya ke generator `.docx` T.4.2 **tanpa mengubah tampilan UI**.

Seluruh API backend tersedia di [popup.js](popup.js) dan [extension/popup.js](extension/popup.js) melalui objek global `window.T42ScopeBridge` (serta fungsi `exportScopeToJson`, `importScopeFromJson`, `buildScopeJsonPayload`, dan `generateInjectedDocx`).

---

## 1. Alur Kerja Integrasi

```text
[Upload PDF/DOCX T.4.1]
        │
        ▼
Parser JS (pdf.js / JSZip)
        │
        ▼
T42ScopeBridge.exportJson()  ──► Kirim JSON ke AI (Audit / Koreksi)
                                        │
                                        ▼
T42ScopeBridge.importJson(aiResultJson) ◄── JSON hasil perbaikan AI
        │
        ▼
T42ScopeBridge.generateDocx(useAutoList) ──► File .docx T.4.2 siap unduh
```

---

## 2. Daftar API Backend (`window.T42ScopeBridge`)

| Method | Parameter | Kegunaan |
| :--- | :--- | :--- |
| `exportPayload()` | — | Mengembalikan objek JS siap pakai (`{ schemaVersion, source, raw, scope31, scope32 }`). |
| `exportJson(options)` | `{ pretty?: boolean }` (default `true`) | Mengembalikan string JSON hasil ekstraksi saat ini (otomatis menyertakan editan terbaru di editor). |
| `importJson(jsonOrObject, options)` | `jsonOrObject`: string JSON / objek<br>`options`: `{ applyFormatting?: boolean, render?: boolean }` | Memasukkan JSON hasil AI kembali ke state `currentScope31` & `currentScope32` (otomatis sinkron ke editor jika `render !== false`). |
| `generateDocx(useAutoList)` | `useAutoList?: boolean` (default `false`) | Menginjeksi `currentScope31` & `currentScope32` ke template `.docx` T.4.2 dan mengembalikan `{ blob, arrayBuffer, fileName }`. |
| `getState()` | — | Membaca state mentah di memori (`scope31`, `scope32`, `raw`, `activeTab`). |

### Opsi pada `importJson(..., options)`
- **`applyFormatting: true`** — Jalankan ulang standarisasi tanda baca (`:`, `;`, `; dan`, `.`) dan *auto-italic* istilah asing/PUEBI setelah JSON di-import. Cocok jika AI hanya memperbaiki struktur/kalimat dan ingin tanda baca + *italic* dirapikan oleh kode.
- **`applyFormatting: false` (default)** — Memakai isi `runs` / `text` persis seperti output AI tanpa diubah ulang.
- **`render: true` (default)** — Memperbarui tampilan editor HTML di popup secara otomatis. Set `false` jika berjalan *headless* atau langsung memanggil `generateDocx()`.

---

## 3. Struktur Schema JSON (`schemaVersion: "1.0"`)

```json
{
  "schemaVersion": "1.0",
  "generatedAt": "2026-12-26T09:59:34.000Z",
  "source": {
    "fileName": "T41_WBS.pdf",
    "fileType": "pdf"
  },
  "raw": {
    "section11Text": "1. Pembaharuan framework ...",
    "section12Text": "Fungsi Beranda\nFungsi Upload CRS"
  },
  "scope31": [
    {
      "level": 0,
      "isCategory": false,
      "isSection32": false,
      "text": "1. Pembaharuan framework pada halaman:",
      "runs": [
        { "text": "1. Pembaharuan ", "bold": false, "italic": false },
        { "text": "framework", "bold": false, "italic": true },
        { "text": " pada halaman:", "bold": false, "italic": false }
      ]
    },
    {
      "level": 1,
      "isCategory": false,
      "isSection32": false,
      "text": "a. Beranda;",
      "runs": [
        { "text": "a. Beranda;", "bold": false, "italic": false }
      ]
    }
  ],
  "scope32": [
    {
      "level": 0,
      "isCategory": false,
      "isSection32": true,
      "text": "- Fungsi existing yang tidak terdampak tidak diuji; dan",
      "runs": [
        { "text": "- Fungsi ", "bold": false, "italic": false },
        { "text": "existing", "bold": false, "italic": true },
        { "text": " yang tidak terdampak tidak diuji; dan", "bold": false, "italic": false }
      ]
    }
  ]
}
```

### Penjelasan Field Item (`scope31` & `scope32`)
- **`level`** (`number`): Kedalaman indentasi:
  - `-1` = Header rata kiri tanpa nomor (misal `Input:`, `Proses:` pada SIGAP)
  - `0` = Tingkat utama (`1.`, `A.`, atau `- ` di 3.2)
  - `1` = Sub-poin tingkat 1 (`a.`, `•`, atau `▪ ` di 3.2)
  - `2`, `3`, ... = Sub-poin lebih dalam (`•`, `1.`, `a.`)
- **`isCategory`** (`boolean`): `true` jika baris adalah judul kategori (misal `A. Fungsi Input`, `Input:`, `Proses:`).
- **`isSection32`** (`boolean`): `false` untuk 3.1, `true` untuk 3.2.
- **`text`** (`string`): Teks gabungan dari `runs`.
- **`runs`** (`Array<{ text, bold, italic }>`): Potongan format huruf per kata/frasa.
  > **Catatan penting untuk integrasi AI:** Saat mengembalikan JSON ke `importJson(...)`, jika AI hanya mengubah `text` (dan menghapus/mengosongkan `runs`), `importJson` **otomatis membuatkan `runs`** dari `text` tersebut! Jika ingin *italic* & tanda baca tetap rapi otomatis saat AI hanya mengirim `text`, cukup panggil `importJson(aiResult, { applyFormatting: true })`.

---

## 4. Contoh Pemakaian di Script / Integrasi AI

```javascript
// 1. Ambil JSON hasil ekstrak PDF/DOCX
const exportedJson = window.T42ScopeBridge.exportJson();

// 2. Kirim ke backend AI lokal (misal endpoint Ollama / API internal)
const response = await fetch('http://127.0.0.1:8000/api/audit-scope', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: exportedJson
});
const aiCorrectedJson = await response.json();

// 3. Masukkan hasil AI kembali ke state aplikasi
// Gunakan applyFormatting: true jika AI hanya mengembalikan field "text" & "level"
window.T42ScopeBridge.importJson(aiCorrectedJson, {
  applyFormatting: true,
  render: true
});

// 4. (Opsional) Langsung generate file .docx T.4.2 jika template sudah di-upload
// useAutoList = false (non-autolist presisi) | true (autolist)
const { blob, fileName } = await window.T42ScopeBridge.generateDocx(false);
```

---

## 5. Saran Prompt Minimal untuk AI Auditor

Agar AI tidak mengubah kalimat asli T.4.1 (mencegah halusinasi):
1. Bandingkan `raw.section11Text` dengan `scope31`, serta `raw.section12Text` dengan `scope32`.
2. Periksa hanya:
   - apakah ada poin/angka dari `raw` yang terpotong atau hilang,
   - apakah ada teks header/footer halaman (misal `T.4.1`, `diuji`, nomor halaman) atau bab selanjutnya (`Aspek Pendukung`) yang bocor,
   - apakah `level` indentasi sudah sesuai hierarki dokumen.
3. Kembalikan JSON dengan key `scope31` dan `scope32` berformat array objek `{ level, isCategory, text }` (atau sertakan `runs` jika ingin mempertahankan bold/italic manual).
