function renderRunsToHtml(runs) {
  return runs.map(r => {
    let t = r.text;
    if (r.bold && r.italic) return `<b><i>${t}</i></b>`;
    if (r.bold) return `<b>${t}</b>`;
    if (r.italic) return `<i>${t}</i>`;
    return t;
  }).join('');
}

function stripLeadingPrefixFromRuns(runs) {
  if (!runs || runs.length === 0) return { runs: [], prefix: '' };
  const cloned = runs.map(r => ({ ...r }));
  const fullText = cloned.map(r => r.text).join('');
  const prefixRegex = /^(\s*(?:[•\-\*]\s*)?(?:\d+|[a-zA-Z]|\([a-zA-Z0-9]+\))[\.\)]\s*|\s*[•\-\*]\s+)/;
  const m = fullText.match(prefixRegex);
  if (!m) return { runs: cloned, prefix: '' };
  let charsToRemove = m[0].length;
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
  return { runs: cloned.filter(r => r.text.length > 0), prefix: m[0] };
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

  let inCategoryGroup = false;

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const rawRuns = p.runs || p;
    const fullText = (rawRuns || []).map(r => r.text).join('').trim();
    if (!fullText) continue;

    const cleanText = fullText.replace(/^[•\-\*]\s+/, '').trim();

    // 1. Judul Bagian Utama (misal: "3.1. Fungsi-fungsi yang diuji" atau "3.2. ...")
    if (p.isCategory && /^3\.[12]\./.test(cleanText)) {
      closeOl();
      inCategoryGroup = false;
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 6px 0 2px 0;">${renderRunsToHtml(rawRuns)}</p>\n`;
      continue;
    }

    // 2. Deteksi Header Kategori (misal: "Fungsi Input", "Fungsi Proses", "Input:", dst.)
    const isCategoryHeader = p.isCategory ||
      /^(?:[•\-\*]\s*)?(?:\d+\.\s*)?(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      (cleanText.endsWith(':') && cleanText.split(' ').length <= 3 && !/^\d+\./.test(cleanText));

    // 3. Deteksi Poin 3.2 dengan tanda strip / dash
    const isDashItem = /^[•\-\*]\s+/.test(fullText) && (p.level === 0 || /^3\.2/i.test(fullText)) && !isCategoryHeader;

    const hasExplicitNumber = /^(?:[•\-\*]\s*)?\d+[\.\)]\s+/.test(fullText);
    const hasExplicitLetter = /^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+/.test(fullText);

    if (isCategoryHeader) {
      closeSubOl();
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(rawRuns);
      html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}\n`;
      html += '    <ol type="a" style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
      inSubOl = true;
      inCategoryGroup = true;
      continue;
    }

    if (isDashItem && !inCategoryGroup && !hasExplicitNumber && !hasExplicitLetter) {
      closeOl();
      const stripped = stripLeadingPrefixFromRuns(rawRuns);
      const symbol = fullText.startsWith('•') ? '•' : '-';
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">${symbol} &nbsp; ${renderRunsToHtml(stripped.runs)}</p>\n`;
      continue;
    }

    if (inCategoryGroup || hasExplicitLetter || (p.level >= 1 && !hasExplicitNumber)) {
      // Sub-poin lettered di bawah kategori atau tingkat 1 (a., b., c.)
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      if (!inSubOl) {
        html += '    <ol type="a" style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inSubOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(rawRuns);
      html += `      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}</li>\n`;
    } else if (hasExplicitNumber || p.level === 0) {
      // Poin utama nomor (1., 2., 3.)
      closeSubOl();
      inCategoryGroup = false;
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(rawRuns);
      const nextP = paragraphs[i + 1];
      const nextFullText = nextP ? (nextP.runs || []).map(r => r.text).join('').trim() : '';
      const nextHasLetter = /^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+/.test(nextFullText);
      const nextHasNumber = /^(?:[•\-\*]\s*)?\d+[\.\)]\s+/.test(nextFullText);
      const nextIsSub = nextP && (nextHasLetter || (nextP.level >= 1 && !nextHasNumber && !nextP.isCategory));

      if (nextIsSub) {
        html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}\n`;
      } else {
        html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}</li>\n`;
      }
    } else {
      closeOl();
      inCategoryGroup = false;
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0;">${renderRunsToHtml(rawRuns)}</p>\n`;
    }
  }

  closeOl();
  html += '</div>';
  return html;
}

// Test with APOLO data
const apoloData = [
  { runs: [{ text: "Fungsi Input" }], isCategory: true, level: 0 },
  { runs: [{ text: "Unggah File Laporan;" }], level: 1 },
  { runs: [{ text: "Konfigurasi default batas waktu;" }], level: 1 },
  { runs: [{ text: "Konfigurasi Parameter Absensi." }], level: 1 },
  { runs: [{ text: "Fungsi Proses" }], isCategory: true, level: 0 },
  { runs: [{ text: "Cek dan unggah file;" }], level: 1 },
  { runs: [{ text: "Unduh aplikasi client;" }], level: 1 },
  { runs: [{ text: "Validasi Laporan;" }], level: 1 },
  { runs: [{ text: "Generate Absensi;" }], level: 1 },
  { runs: [{ text: "Sistem Storage; dan" }], level: 1 },
  { runs: [{ text: "Log Activity." }], level: 1 },
  { runs: [{ text: "Fungsi Output" }], isCategory: true, level: 0 },
  { runs: [{ text: "Unduh dokumen;" }], level: 1 },
  { runs: [{ text: "Tanda Terima Penyampaian Pelaporan;" }], level: 1 },
  { runs: [{ text: "Status Hasil Validasi pada Aplikasi Client;" }], level: 1 },
  { runs: [{ text: "Monitoring Absensi Pelaporan; dan" }], level: 1 },
  { runs: [{ text: "View / unduh laporan yang telah di-unggah untuk periode berjalan." }], level: 1 }
];

const res = convertParagraphsToNativeWordHtml(apoloData);
console.log(res);
