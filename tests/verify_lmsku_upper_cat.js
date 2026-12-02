const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('btnCopy.addEventListener');
const s2 = popupCode.indexOf('function injectParagraphsToCell(');
const e2 = popupCode.indexOf('if (btnInjectDocx)');

const mockDoc = {
  createElementNS: (ns, tag) => {
    const attrs = {};
    const children = [];
    return {
      tagName: tag,
      attrs,
      children,
      setAttribute: (k, v) => { attrs[k] = v; },
      setAttributeNS: (n, k, v) => { attrs[k] = v; },
      appendChild: (c) => { children.push(c); },
      getElementsByTagNameNS: () => [],
      removeChild: () => {},
      firstChild: null
    };
  }
};

const block =
  'function escapeHtml(t) { return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }\n' +
  popupCode.slice(s1, e1) + '\n' +
  popupCode.slice(s2, e2);

const fn = new Function('currentActiveTab', 'xmlDoc', block + '\nreturn { parseScopeTokensRich, injectParagraphsToCell };');
const { parseScopeTokensRich, injectParagraphsToCell } = fn('31', mockDoc);

const mockLmsku = [
  { str: '1.1.', x: 50, y: 780 },
  { str: 'Daftar secara umum fungsi-fungsi bisnis yang harus diuji:', x: 100, y: 780 },
  { str: 'A.', x: 100, y: 760 },
  { str: 'Fungsi Input', x: 120, y: 760 },
  { str: '1.', x: 115, y: 740 },
  { str: 'Fitur Survei Kepuasan User', x: 130, y: 740 },
  { str: '10.Penyesuaian', x: 115, y: 720 },
  { str: 'fungsi input LMSKU', x: 200, y: 720 },
  { str: 'a.', x: 130, y: 700 },
  { str: 'Sub a', x: 145, y: 700 },
  { str: 'b.', x: 130, y: 685 },
  { str: 'Sub b', x: 145, y: 685 },
  { str: '11.Master', x: 115, y: 665 },
  { str: 'data merchandise', x: 180, y: 665 },
  { str: 'B.', x: 100, y: 645 },
  { str: 'Fungsi Proses', x: 120, y: 645 },
  { str: '1.', x: 115, y: 625 },
  { str: 'Fitur Non Aktivasi', x: 130, y: 625 },
  { str: 'C.', x: 100, y: 605 },
  { str: 'Fungsi Output', x: 120, y: 605 },
  { str: '1.', x: 115, y: 585 },
  { str: 'Survei Kepuasan', x: 130, y: 585 }
];

const res = parseScopeTokensRich(mockLmsku);
console.log('=== LMSKU 3.1 Count:', res.scope31.length, '===');

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const cell = mockDoc.createElementNS(W_NS, 'w:tc');
injectParagraphsToCell(mockDoc, W_NS, cell, res.scope31, '999', false);

const injected = cell.children.map(p => {
  const pPr = p.children.find(c => c.tagName === 'w:pPr');
  const numPr = pPr.children.find(c => c.tagName === 'w:numPr');
  const runs = p.children.filter(c => c.tagName === 'w:r').map(r => (r.children.find(c => c.tagName === 'w:t') || {}).textContent || '').join('');
  return {
    text: runs,
    numId: numPr ? numPr.children.find(c => c.tagName === 'w:numId').attrs['w:val'] : null,
    ilvl: numPr ? numPr.children.find(c => c.tagName === 'w:ilvl').attrs['w:val'] : null
  };
});

injected.forEach((it, i) => console.log(i, `[numId=${it.numId} ilvl=${it.ilvl}]`, it.text));

assert.strictEqual(injected[0].numId, '988');
assert.strictEqual(injected[0].ilvl, '0', 'A. Fungsi Input must be ilvl 0 (upperLetter)');
assert.strictEqual(injected[1].ilvl, '1', '1. Fitur Survei must be ilvl 1 (decimal)');
assert.strictEqual(injected[3].ilvl, '2', 'a. Sub a must be ilvl 2 (lowerLetter)');
assert.strictEqual(injected[6].ilvl, '0', 'B. Fungsi Proses must be ilvl 0 (upperLetter)');
assert.strictEqual(injected[7].ilvl, '1', '1. Fitur Non Aktivasi must be ilvl 1 (decimal)');
assert.strictEqual(injected[8].ilvl, '0', 'C. Fungsi Output must be ilvl 0 (upperLetter)');
console.log('LMSKU 3-LEVEL AUTO-LIST TEST PASSED!');
