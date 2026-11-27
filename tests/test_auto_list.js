function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function stripLeadingPrefixFromRuns(runs) {
  if (!runs || runs.length === 0) return { runs: [], prefix: '' };
  const cloned = runs.map(r => ({ ...r }));
  const fullText = cloned.map(r => r.text).join('');

  const prefixRegex = /^(\s*(?:[•\-\*]\s*)?(?:\d+|[a-zA-Z]|\([a-zA-Z0-9]+\))[\.\)]\s*|\s*[•\-\*]\s+)/;
  const m = fullText.match(prefixRegex);
  if (!m) {
    return { runs: cloned, prefix: '' };
  }

  const prefixLen = m[0].length;
  const prefixStr = m[0];
  let charsToRemove = prefixLen;

  for (let i = 0; i < cloned.length && charsToRemove > 0; i++) {
    const r = cloned[i];
    if (r.text.length <= charsToRemove) {
      charsToRemove -= r.text.length;
      r.text = '';
    } else {
      r.text = r.text.substring(charsToRemove);
      charsToRemove = 0;
    }
  }

  const cleanRuns = cloned.filter(r => r.text.length > 0);
  return { runs: cleanRuns, prefix: prefixStr };
}

function renderRunsToHtml(runs) {
  let html = '';
  for (const r of runs) {
    let t = escapeHtml(r.text);
    if (r.bold && r.italic) t = `<b><i>${t}</i></b>`;
    else if (r.bold) t = `<b>${t}</b>`;
    else if (r.italic) t = `<i>${t}</i>`;
    html += t;
  }
  return html;
}

function convertParagraphsToNativeWordHtml(paragraphs) {
  if (!paragraphs || paragraphs.length === 0) return '';

  let html = '<div style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15;">\n';

  let inOl = false;
  let inSubOl = false;

  function closeSubOl() {
    if (inSubOl) {
      html += '    </ol>\n  </li>\n';
      inSubOl = false;
    }
  }

  function closeOl() {
    closeSubOl();
    if (inOl) {
      html += '</ol>\n';
      inOl = false;
    }
  }

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const fullText = (p.runs || []).map(r => r.text).join('').trim();
    if (!fullText) continue;

    // 1. Judul Bagian Utama (misal: "3.1. Fungsi-fungsi yang diuji" atau "3.2. ...")
    if (p.isCategory && /^3\.[12]\./.test(fullText)) {
      closeOl();
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 6px 0 2px 0;">${renderRunsToHtml(p.runs)}</p>\n`;
      continue;
    }

    // 2. Header Kategori tanpa nomor (misal: "Input:", "Proses:", "Output:")
    const isCategoryHeader = p.isCategory ||
      /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText));

    if (isCategoryHeader && !/^\d+\./.test(fullText)) {
      closeOl();
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 4px 0 2px 0;">${renderRunsToHtml(p.runs)}</p>\n`;
      continue;
    }

    // 3. Item Poin 3.2 dengan tanda strip / dash
    const isDashItem = /^[•\-\*]\s+/.test(fullText) && (p.level === 0 || /^3\.2/i.test(fullText));
    if (isDashItem && !/^[•\-\*]\s*\d+[\.\)]/.test(fullText) && !/^[•\-\*]\s*[a-zA-Z][\.\)]/.test(fullText)) {
      closeOl();
      const stripped = stripLeadingPrefixFromRuns(p.runs);
      const symbol = fullText.startsWith('•') ? '•' : '-';
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">${symbol} &nbsp; ${renderRunsToHtml(stripped.runs)}</p>\n`;
      continue;
    }

    // 4. Deteksi Level: Sub-poin (a., b., c.) vs Poin Utama (1., 2., 3.)
    const hasNumberPrefix = /^(?:[•\-\*]\s*)?\d+[\.\)]\s+/.test(fullText);
    const hasLetterPrefix = /^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+/.test(fullText);

    const isSubLetter = hasLetterPrefix || (p.level >= 1 && !hasNumberPrefix && !isCategoryHeader);
    const isNumberedItem = hasNumberPrefix || (!isSubLetter && !isCategoryHeader && p.level === 0);

    if (isSubLetter) {
      // Sub-poin lettered (a., b., c.)
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      if (!inSubOl) {
        html += '    <ol type="a" style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inSubOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(p.runs);
      html += `      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}</li>\n`;
    } else if (isNumberedItem) {
      // Poin utama nomor (1., 2., 3.)
      closeSubOl();
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(p.runs);

      // Cek apakah paragraf berikutnya adalah sub-poin dari item ini
      const nextP = paragraphs[i + 1];
      const nextFullText = nextP ? (nextP.runs || []).map(r => r.text).join('').trim() : '';
      const nextHasLetter = /^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+/.test(nextFullText);
      const nextHasNumber = /^(?:[•\-\*]\s*)?\d+[\.\)]\s+/.test(nextFullText);
      const nextIsSub = nextP && (nextHasLetter || (nextP.level >= 1 && !nextHasNumber && !nextP.isCategory));

      if (nextIsSub) {
        // Biarkan <li> tetap terbuka untuk menampung nested <ol type="a">
        html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}\n`;
      } else {
        html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}</li>\n`;
      }
    } else {
      // Paragraf biasa di luar list
      closeOl();
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0;">${renderRunsToHtml(p.runs)}</p>\n`;
    }
  }

  closeOl();
  html += '</div>';
  return html;
}

// Test cases
const testDoc = [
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

const generatedHtml = convertParagraphsToNativeWordHtml(testDoc);
console.log(generatedHtml);

const fullDocumentHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
</head>
<body>
${generatedHtml}
</body>
</html>`;

const fs = require('fs');
module.exports = {
  convertParagraphsToNativeWordHtml,
  stripLeadingPrefixFromRuns,
  renderRunsToHtml
};
