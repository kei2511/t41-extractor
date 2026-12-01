const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('// 3. COPY TO CLIPBOARD');
const block = popupCode.slice(s1, e1);

const fn = new Function(block + '\nreturn { parseScopeTokensRich };');
const { parseScopeTokensRich } = fn();

const mockSipm = [
  { str: '1. Cakupan', x: 50, y: 780, bold: true, italic: false },
  { str: '1.1.', x: 50, y: 750, bold: false, italic: false },
  { str: 'Fungsi-fungsi yang diuji', x: 50, y: 735, bold: false, italic: false },
  { str: 'Secara umum, ruang lingkup modul meliputi:', x: 100, y: 750, bold: false, italic: false },
  { str: 'a.', x: 110, y: 730, bold: false, italic: false },
  { str: 'Enhancement Modul Penelaahan LT pada SIPM.', x: 125, y: 730, bold: false, italic: false },
  { str: 'b.', x: 110, y: 710, bold: false, italic: false },
  { str: 'SIPM melakukan penghitungan pemenuhan kepatuhan.', x: 125, y: 710, bold: false, italic: false },
  { str: 'c.', x: 110, y: 690, bold: false, italic: false },
  { str: 'Penyediaan fitur export to document (excel, word dan pdf)', x: 125, y: 690, bold: false, italic: false },
  { str: '1.2.', x: 50, y: 650, bold: false, italic: false },
  { str: 'Fungsi-fungsi', x: 50, y: 635, bold: false, italic: false },
  { str: 'yang tidak di uji', x: 50, y: 620, bold: false, italic: false },
  { str: 'Fungsi eksisting diluar fungsi yang disebutkan pada butir 1.1, fungsi yang merupakan pengembangan SIPM sebelumnya dan validitas data diuji saat UAT', x: 100, y: 650, bold: false, italic: false },
  { str: '2. Aspek Pendukung Pengujian', x: 50, y: 580, bold: true, italic: false },
  { str: '1.', x: 50, y: 560, bold: false, italic: false },
  { str: 'Untuk mendukung kegiatan pengujian, telah dilakukan deployment aplikasi.', x: 70, y: 560, bold: false, italic: false }
];

const res = parseScopeTokensRich(mockSipm);
console.log('=== SIPM 3.1 Count:', res.scope31.length, '===');
res.scope31.forEach((p, i) => console.log(i, `[L${p.level}]`, p.runs.map(r => r.text).join('')));

console.log('=== SIPM 3.2 Count:', res.scope32.length, '===');
res.scope32.forEach((p, i) => console.log(i, p.runs.map(r => r.text).join('')));

assert.strictEqual(res.scope31.length, 3, 'Must extract a., b., c. from 1.1 (NOT Section 2!)');
assert(res.scope31[0].runs.map(r => r.text).join('').includes('Enhancement'), 'First item must be a. Enhancement...');
assert(!res.scope31.some(p => p.runs.map(r => r.text).join('').includes('deployment')), 'Must NOT include Section 2 deployment!');
assert(res.scope32[0].runs.map(r => r.text).join('').startsWith('- Fungsi eksisting'), '3.2 must NOT include "yang tidak di uji"!');
console.log('SIPM TEST PASSED!');
