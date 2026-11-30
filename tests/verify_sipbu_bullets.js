const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('// 3. COPY TO CLIPBOARD');
const block = popupCode.slice(s1, e1);

const fn = new Function(block + '\nreturn { parseScopeTokensRich };');
const { parseScopeTokensRich } = fn();

const mockSipbu = [
  { str: '1.1 Fungsi-fungsi yang akan diuji', x: 50, y: 750, bold: false, italic: false },
  { str: '1. Pengelolaan Tindak Lanjut Laporan', x: 100, y: 730, bold: true, italic: false },
  { str: 'Input:', x: 100, y: 710, bold: true, italic: false },
  { str: '•', x: 110, y: 695, bold: false, italic: false },
  { str: 'Tarik data daftar laporan berdasarkan periode.', x: 125, y: 695, bold: false, italic: false },
  { str: '•', x: 110, y: 680, bold: false, italic: false },
  { str: 'Tarik data informasi laporan berupa Kode Form.', x: 125, y: 680, bold: false, italic: false },
  { str: '•', x: 110, y: 665, bold: false, italic: false },
  { str: 'Tarik file laporan dari APOLO.', x: 125, y: 665, bold: false, italic: false },
  { str: 'Proses:', x: 100, y: 645, bold: true, italic: false },
  { str: '•', x: 110, y: 630, bold: false, italic: false },
  { str: 'Melakukan penarikan data absensi.', x: 125, y: 630, bold: false, italic: false },
  { str: '•', x: 110, y: 615, bold: false, italic: false },
  { str: 'Melakukan penarikan file laporan.', x: 125, y: 615, bold: false, italic: false }
];

const res = parseScopeTokensRich(mockSipbu);
console.log('=== SIPBU 3.1 Count:', res.scope31.length, '===');
res.scope31.forEach((p, i) => console.log(i, `[L${p.level}${p.isCategory ? ' CAT' : ''}]`, p.runs.map(r => r.text).join('')));

assert.strictEqual(res.scope31.length, 8, 'Must split every bullet into its own item (1 header + Input: + 3 bullets + Proses: + 2 bullets = 8)');
assert.strictEqual(res.scope31[2].level, 1, 'Bullet 1 must be level 1');
assert(res.scope31[3].runs.map(r => r.text).join('').endsWith('; dan'), 'Bullet 2 of 3 must end with ; dan');
assert(res.scope31[4].runs.map(r => r.text).join('').endsWith('.'), 'Bullet 3 of 3 must end with .');
assert(res.scope31[6].runs.map(r => r.text).join('').endsWith('; dan'), 'Bullet 1 of 2 under Proses must end with ; dan');
assert(res.scope31[7].runs.map(r => r.text).join('').endsWith('.'), 'Bullet 2 of 2 under Proses must end with .');
console.log('SIPBU BULLET PARSING TEST PASSED!');
