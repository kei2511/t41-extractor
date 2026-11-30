const fs = require('fs');
const assert = require('assert');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const sHtml = popupCode.indexOf('function stripLeadingPrefixFromRuns(');
const eHtml = popupCode.indexOf('btnCopy.addEventListener');
const blockHtml = 'function escapeHtml(t) { return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }\n' + popupCode.slice(sHtml, eHtml);

const fn = new Function('currentActiveTab', blockHtml + '\nreturn { convertParagraphsToNativeWordHtml };');
const { convertParagraphsToNativeWordHtml } = fn('31');

const sigapParagraphs = [
  { runs: [{ text: 'Input:', bold: false, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: '1. Input data terkait joint audit;', bold: false, italic: false }], level: 0 },
  { runs: [{ text: '2. Input data pada Modul Hasil.', bold: false, italic: false }], level: 0 },
  { runs: [{ text: 'Proses:', bold: false, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: '1. Penarikan data dari MDM;', bold: false, italic: false }], level: 0 },
  { runs: [{ text: '2. Validasi minimal pengisian.', bold: false, italic: false }], level: 0 }
];

const htmlOut = convertParagraphsToNativeWordHtml(sigapParagraphs);
console.log(htmlOut);

assert(htmlOut.includes('<p style=') && htmlOut.includes('>Input:</span></p>'), 'Input: must be outside <ol> as <p>');
assert(htmlOut.includes('>Proses:</span></p>'), 'Proses: must be outside <ol> as <p>');
assert(htmlOut.split('<ol ').length === 3, 'There must be 2 separate <ol> blocks (one under Input:, one under Proses:)');
console.log('SIGAP UNNUMBERED CATEGORY HTML TEST PASSED!');
