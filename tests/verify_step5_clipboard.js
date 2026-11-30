const assert = require('assert');

// Mock data
const mockScope31 = [
  { runs: [{ text: "Fungsi Input", bold: true, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: "Unggah ", bold: false, italic: false }, { text: "File", bold: false, italic: true }, { text: " Laporan;", bold: false, italic: false }], level: 1 },
  { runs: [{ text: "Konfigurasi ", bold: false, italic: false }, { text: "default", bold: false, italic: true }, { text: " batas waktu; dan", bold: false, italic: false }], level: 1 },
  { runs: [{ text: "Konfigurasi Parameter Absensi.", bold: false, italic: false }], level: 1 }
];

const mockScope32 = [
  { runs: [{ text: "- Pengenaan sanksi keterlambatan pelaporan;", bold: false, italic: false }], level: 0, isSection32: true },
  { runs: [{ text: "- Permohonan Hak Akses ARO APOLO;", bold: false, italic: false }], level: 0, isSection32: true },
  { runs: [{ text: "- Fungsi ", bold: false, italic: false }, { text: "existing", bold: false, italic: true }, { text: " yang tidak terdampak tidak diuji; dan", bold: false, italic: false }], level: 0, isSection32: true },
  { runs: [{ text: "- Validitas data akan diuji pada ", bold: false, italic: false }, { text: "User Acceptance Test", bold: false, italic: true }, { text: " (UAT).", bold: false, italic: false }], level: 0, isSection32: true }
];

// Impor fungsi konversi dari popup.js
const fs = require('fs');
const popupCode = fs.readFileSync('popup.js', 'utf8');

// Mock DOM
global.document = {
  getElementById: () => ({ addEventListener: () => {} }),
  createElement: () => ({ style: {} }),
  body: { appendChild: () => {}, removeChild: () => {} }
};
global.window = {
  getSelection: () => ({ removeAllRanges: () => {}, addRange: () => {} })
};
global.tab31 = null;
global.tab32 = null;
global.tabAll = null;
global.escapeHtml = str => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Ekstrak fungsi-fungsi helper
const context = {};
const fnCode = `
${popupCode.substring(popupCode.indexOf('function stripLeadingPrefixFromRuns'), popupCode.indexOf('btnCopy.addEventListener'))}
global.convertParagraphsToNativeWordHtml = convertParagraphsToNativeWordHtml;
global.renderRunsToHtml = renderRunsToHtml;
global.stripLeadingPrefixFromRuns = stripLeadingPrefixFromRuns;
`;
eval(fnCode);

console.log("=== 1. TEST CLIPBOARD TAB 3.1 ===");
global.currentActiveTab = '31';
const html31 = global.convertParagraphsToNativeWordHtml(mockScope31);
console.log(html31);
assert(html31.includes('<ol'), "Tab 3.1 harus berisi tag <ol>");
assert(html31.includes('type="a"'), "Tab 3.1 harus berisi sub-ol type='a'");
assert(html31.includes('<i>File</i>'), "Istilah asing harus miring di 3.1");
assert(html31.includes('Bookman Old Style'), "Font harus Bookman Old Style");
console.log("-> Tab 3.1 Valid!");

console.log("\n=== 2. TEST CLIPBOARD TAB 3.2 ===");
global.currentActiveTab = '32';
const html32 = global.convertParagraphsToNativeWordHtml(mockScope32);
console.log(html32);
assert(!html32.includes('<ol'), "Tab 3.2 TIDAK BOLEH mengandung <ol>");
assert(html32.includes('- &nbsp;'), "Tab 3.2 harus diawali '- &nbsp;'");
assert(html32.includes('margin-left: 18pt; text-indent: -18pt;'), "Tab 3.2 harus memiliki hanging indent");
assert(html32.includes('<i>existing</i>'), "Istilah asing harus miring di 3.2");
console.log("-> Tab 3.2 Valid!");

console.log("\n=== 3. TEST CLIPBOARD TAB SEMUA ===");
global.currentActiveTab = 'all';
const combined = [
  { runs: [{ text: '3.1. Fungsi-fungsi yang diuji', bold: true, italic: false }], level: 0, isCategory: true },
  ...mockScope31,
  { runs: [{ text: '3.2. Fungsi-fungsi yang tidak diuji', bold: true, italic: false }], level: 0, isCategory: true },
  ...mockScope32
];
const htmlAll = global.convertParagraphsToNativeWordHtml(combined);
console.log(htmlAll);
assert(htmlAll.includes('3.1. Fungsi-fungsi yang diuji'), "Harus ada header 3.1");
assert(htmlAll.includes('3.2. Fungsi-fungsi yang tidak diuji'), "Harus ada header 3.2");
assert(htmlAll.includes('<ol'), "Bagian 3.1 di tab Semua harus ber-ol");
assert(htmlAll.includes('- &nbsp; Pengenaan sanksi'), "Bagian 3.2 di tab Semua harus ber-dash list");
console.log("-> Tab Semua Valid!");

console.log("\nALL STEP 5 CLIPBOARD TESTS PASSED SUCCESSFULLY! 🎉");
