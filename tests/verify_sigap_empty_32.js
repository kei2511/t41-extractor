const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('// 3. COPY TO CLIPBOARD');
const block = popupCode.slice(s1, e1);

const fn = new Function(block + '\nreturn { parseScopeTokensRich };');
const { parseScopeTokensRich } = fn();

const mockSigapEmpty32 = [
  { str: '1.1. Fungsi-fungsi yang diuji', x: 50, y: 700, bold: false, italic: false },
  { str: 'Input:', x: 100, y: 690, bold: false, italic: false },
  { str: '1.', x: 110, y: 675, bold: false, italic: false },
  { str: 'Input data A.', x: 125, y: 675, bold: false, italic: false },
  { str: '1.2. Fungsi-', x: 50, y: 600, bold: false, italic: false },
  { str: 'fungsi', x: 100, y: 600, bold: false, italic: false },
  { str: 'yang tidak diuji', x: 50, y: 585, bold: false, italic: false },
  { str: '-', x: 150, y: 600, bold: false, italic: false },
  { str: '2. Aspek Pendukung Pengujian', x: 50, y: 500, bold: true, italic: false }
];

const res = parseScopeTokensRich(mockSigapEmpty32);
console.log('=== 3.2 Count:', res.scope32.length, '===');
res.scope32.forEach((p, i) => console.log(i, p.runs.map(r => r.text).join('')));

assert.strictEqual(res.scope32.length, 2, 'Empty "-" 1.2 must ONLY emit the 2 default T.4.2 items');
assert(!res.scope32[0].runs.map(r => r.text).join('').includes('Fungsi-'), 'Must not include "Fungsi- fungsi yang tidak diuji"');
console.log('EMPTY 3.2 DASH FILTER TEST PASSED!');
