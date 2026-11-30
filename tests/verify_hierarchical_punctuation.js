const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('// 3. COPY TO CLIPBOARD');
const block = popupCode.slice(s1, e1);

const fn = new Function(block + '\nreturn { applyStandardizedPunctuation, parseScopeTokensRich };');
const { applyStandardizedPunctuation, parseScopeTokensRich } = fn();

// Case 1: Point 11 with children a, b, c, d followed by 12, 13, 14
const items = [
  { runs: [{ text: '11. Penyediaan fitur “Materi dan Informasi Terkini” pada halaman beranda berupa thumbnail gambar yang menampilkan konten terkini', bold: false, italic: false }], level: 0 },
  { runs: [{ text: 'a. Konten “Artikel”', bold: false, italic: false }], level: 1 },
  { runs: [{ text: 'b. Konten “Kegiatan Edukasi”', bold: false, italic: false }], level: 1 },
  { runs: [{ text: 'c. Konten “Majalah Edukasi Konsumen”', bold: false, italic: false }], level: 1 },
  { runs: [{ text: 'd. Konten “Media Sosial”', bold: false, italic: false }], level: 1 },
  { runs: [{ text: '12. Penyesuaian sub menu dan tampilan e-learning materi literasi keuangan segmen Sekolah Dasar (SD) dan Sekolah Menengah Pertama (SMP)', bold: false, italic: false }], level: 0 },
  { runs: [{ text: '13. Penyediaan menu yang mengintegrasikan akses langsung menuju halaman platform edukasi digital OJK', bold: false, italic: false }], level: 0 },
  { runs: [{ text: '14. Penyediaan tombol menuju halaman profil akun media sosial SikapiUangmu', bold: false, italic: false }], level: 0 }
];

applyStandardizedPunctuation(items);
const out = items.map(p => p.runs.map(r => r.text).join(''));
out.forEach((line, i) => console.log(i, line));

assert(out[0].endsWith(':'), 'Point 11 (has children) must end with colon ":"');
assert(out[1].endsWith(';'), 'Child a must end with ";"');
assert(out[2].endsWith(';'), 'Child b must end with ";"');
assert(out[3].endsWith('; dan'), 'Child c (second to last child) must end with "; dan"');
assert(out[4].endsWith('.'), 'Child d (last child) must end with "."');
assert(out[5].endsWith(';'), 'Point 12 must end with ";"');
assert(out[6].endsWith('; dan'), 'Point 13 (second to last parent) must end with "; dan"');
assert(out[7].endsWith('.'), 'Point 14 (last parent) must end with "."');

// Case 2: PDF token test for "Konten “M" + "edia Sosial”"
const mockMediaTokens = [
  { str: '1.1.', x: 50, y: 700, bold: false, italic: false },
  { str: '1.', x: 100, y: 680, bold: false, italic: false },
  { str: 'Penyediaan fitur:', x: 115, y: 680, bold: false, italic: false },
  { str: 'a.', x: 120, y: 660, bold: false, italic: false },
  { str: 'Konten “M', x: 135, y: 660, bold: false, italic: false },
  { str: 'edia Sosial”.', x: 190, y: 660, bold: false, italic: false }
];
const parsedMedia = parseScopeTokensRich(mockMediaTokens);
const mediaText = parsedMedia.scope31[1].runs.map(r => r.text).join('');
console.log('Media check:', mediaText);
assert(mediaText.includes('Media Sosial'), 'Must not split "M edia Sosial"');

console.log('ALL HIERARCHICAL PUNCTUATION TESTS PASSED!');
