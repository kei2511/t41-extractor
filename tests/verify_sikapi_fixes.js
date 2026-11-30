const fs = require('fs');
const assert = require('assert');

// Load dictionary
require('../libs/dictionary.js');
const DICT = globalThis.T42_DICT;

// Verify 'menu' is in ID_STOPWORDS
assert(DICT.ID_STOPWORDS.has('menu'), 'menu must be in ID_STOPWORDS');
assert(DICT.FOREIGN_PHRASES.includes('user-friendly'), 'user-friendly must be in FOREIGN_PHRASES');
assert(DICT.FOREIGN_PHRASES.includes('single sign-on'), 'single sign-on must be in FOREIGN_PHRASES');

// Extract formatPuebiAndForeignText & applyPuebiAndForeignFormatting from popup.js
const popupCode = fs.readFileSync('popup.js', 'utf-8');
const startIdx = popupCode.indexOf('const FOREIGN_PHRASES');
const endIdx = popupCode.indexOf('// 3. COPY TO CLIPBOARD');
const formatModuleCode = popupCode.slice(startIdx, endIdx);

const fn = new Function('T42_DICT_DATA_UNUSED', formatModuleCode + '\nreturn { formatPuebiAndForeignText, applyPuebiAndForeignFormatting };');
const { formatPuebiAndForeignText, applyPuebiAndForeignFormatting } = fn();

// Test 1: Split PDF runs for user-friendly & single sign-on & menu
const testParagraphs = [
  {
    runs: [
      { text: '1. Pengembangan antarmuka dengan desain yang ', bold: false, italic: false },
      { text: 'responsive', bold: false, italic: false },
      { text: ' dan ', bold: false, italic: false },
      { text: 'user', bold: false, italic: false },
      { text: '-', bold: false, italic: false },
      { text: 'friendly', bold: false, italic: false },
      { text: ' untuk akses dari berbagai perangkat;', bold: false, italic: false }
    ],
    level: 0
  },
  {
    runs: [
      { text: '2. Penyesuaian menu navigasi pada beranda menjadi 5 (lima) menu ', bold: false, italic: false },
      { text: 'yaitu:', bold: false, italic: false },
      { text: ' "Beranda", "SikapiPedia", "Alat Keuangan", "Duta Literasi Keuangan", dan "Masuk".', bold: false, italic: false }
    ],
    level: 0
  },
  {
    runs: [
      { text: '3. Penyediaan halaman login OJK Peduli dan SikapiUangmu dalam satu sistem autentikasi terpadu (', bold: false, italic: false },
      { text: 'single', bold: false, italic: false },
      { text: ' sign', bold: false, italic: false },
      { text: '-', bold: false, italic: false },
      { text: 'on', bold: false, italic: false },
      { text: ').', bold: false, italic: false }
    ],
    level: 0
  },
  {
    runs: [
      { text: '- Menu lain yang tidak disebutkan pada poin 1.1 Fungsi-fungsi yang diuji;', bold: false, italic: false }
    ],
    level: 0,
    isSection32: true
  }
];

applyPuebiAndForeignFormatting(testParagraphs);

function runsToDebugStr(runs) {
  return runs.map(r => r.italic ? `<i>${r.text}</i>` : r.text).join('');
}

const out1 = runsToDebugStr(testParagraphs[0].runs);
const out2 = runsToDebugStr(testParagraphs[1].runs);
const out3 = runsToDebugStr(testParagraphs[2].runs);
const out4 = runsToDebugStr(testParagraphs[3].runs);

console.log('Out 1:', out1);
console.log('Out 2:', out2);
console.log('Out 3:', out3);
console.log('Out 4:', out4);

assert(out1.includes('<i>user-friendly</i>'), 'user-friendly must be fully italic');
assert(out1.includes('<i>responsive</i>'), 'responsive must be italic');
assert(!out2.includes('<i>menu</i>'), 'menu must NOT be italic');
assert(out3.includes('<i>single sign-on</i>'), 'single sign-on must be fully italic');
assert(out3.includes('<i>login</i>'), 'login must be italic');
assert(!out4.includes('<i>Menu</i>'), 'Menu in 3.2 must NOT be italic');
console.log('ALL ASSERTIONS PASSED!');
