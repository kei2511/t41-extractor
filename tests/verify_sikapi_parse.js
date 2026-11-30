const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('// ---------------------------------------------------------------------------\r\n// 3. COPY TO CLIPBOARD');
const e1Alt = e1 !== -1 ? e1 : popupCode.indexOf('// 3. COPY TO CLIPBOARD');
const block = popupCode.slice(s1, e1Alt);

const fn = new Function(block + '\nreturn { parseScopeTokensRich };');
const { parseScopeTokensRich } = fn();

// Simulate PDF tokens matching SikapiUangmu T.4.1
const mockTokens = [
  { str: '1.1.', x: 50, y: 700, bold: false, italic: false },
  { str: 'Fungsi-fungsi yang diuji', x: 50, y: 685, bold: false, italic: false },
  { str: '1.', x: 100, y: 670, bold: false, italic: false },
  { str: 'Pengembangan antarmuka dengan desain yang responsive dan', x: 115, y: 670, bold: false, italic: false },
  { str: 'user', x: 115, y: 655, bold: false, italic: false },
  { str: '-', x: 135, y: 655, bold: false, italic: false },
  { str: 'friendly', x: 140, y: 655, bold: false, italic: false },
  { str: 'untuk akses dari berbagai perangkat.', x: 180, y: 655, bold: false, italic: false },
  { str: '2.', x: 100, y: 640, bold: false, italic: false },
  { str: 'Penyesuaian menu navigasi pada beranda menjadi 5 (lima) menu', x: 115, y: 640, bold: false, italic: false },
  { str: 'yaitu:', x: 115, y: 625, bold: false, italic: false },
  { str: '"Beranda", "SikapiPedia", "Alat Keuangan", "Duta Literasi Keuangan", dan "Masuk".', x: 150, y: 625, bold: false, italic: false },
  { str: '3.', x: 100, y: 610, bold: false, italic: false },
  { str: 'Penyediaan halaman login dalam satu sistem (', x: 115, y: 610, bold: false, italic: false },
  { str: 'single', x: 300, y: 610, bold: false, italic: false },
  { str: 'sign', x: 330, y: 610, bold: false, italic: false },
  { str: '-', x: 350, y: 610, bold: false, italic: false },
  { str: 'on', x: 355, y: 610, bold: false, italic: false },
  { str: ').', x: 370, y: 610, bold: false, italic: false },
  { str: '6.', x: 100, y: 595, bold: false, italic: false },
  { str: 'Penyediaan', x: 115, y: 595, bold: false, italic: false },
  { str: 'fitur', x: 170, y: 595, bold: false, italic: false },
  { str: 'kuis dalam bentuk formulir isian dengan hasil real-time.', x: 195, y: 595, bold: false, italic: false },
  { str: '1.2.', x: 50, y: 580, bold: false, italic: false },
  { str: 'Fungsi-fungsi yang tidak diuji', x: 50, y: 565, bold: false, italic: false },
  { str: 'Menu lain yang tidak disebutkan pada poin 1.1 Fungsi-', x: 100, y: 565, bold: false, italic: false },
  { str: 'fungsi yang diuji', x: 100, y: 550, bold: false, italic: false },
  { str: '2. Aspek Pendukung Pengujian', x: 50, y: 500, bold: true, italic: false }
];

const res = parseScopeTokensRich(mockTokens);
console.log('=== 3.1 Count:', res.scope31.length, '===');
res.scope31.forEach((p, idx) => console.log(idx, p.runs.map(r => r.italic ? `<i>${r.text}</i>` : r.text).join('')));

console.log('=== 3.2 Count:', res.scope32.length, '===');
res.scope32.forEach((p, idx) => console.log(idx, p.runs.map(r => r.italic ? `<i>${r.text}</i>` : r.text).join('')));

assert.strictEqual(res.scope31.length, 4, 'Section 3.1 must have exactly 4 items (yaitu: and fitur must NOT split!)');
assert.strictEqual(res.scope32.length, 3, 'Section 3.2 must have 1 T.4.1 item + 2 defaults = 3 items (Fungsi-fungsi must NOT split!)');
assert(res.scope32[0].runs.map(r => r.text).join('').includes('Fungsi-fungsi yang diuji'), 'Fungsi-fungsi must stay joined');
console.log('PARSE SCOPE TOKENS RICH PASSED!');
