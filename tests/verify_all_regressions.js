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

const fn = new Function('currentActiveTab', 'xmlDoc', 'btnInjectDocx', block + '\nreturn { parseScopeTokensRich, applyStandardizedPunctuation, applyPuebiAndForeignFormatting, convertParagraphsToNativeWordHtml, injectParagraphsToCell };');
const api = fn('31', mockDoc, null);

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function runCellInject(paragraphs, is32 = false) {
  const cell = mockDoc.createElementNS(W_NS, 'w:tc');
  api.injectParagraphsToCell(mockDoc, W_NS, cell, paragraphs, is32 ? '998' : '999', is32);
  return cell.children.map(p => {
    const pPr = p.children.find(c => c.tagName === 'w:pPr');
    const numPr = pPr.children.find(c => c.tagName === 'w:numPr');
    const ind = pPr.children.find(c => c.tagName === 'w:ind');
    const spc = pPr.children.find(c => c.tagName === 'w:spacing');
    const runs = p.children.filter(c => c.tagName === 'w:r').map(r => {
      const t = r.children.find(c => c.tagName === 'w:t');
      return t ? t.textContent : '';
    }).join('');
    return {
      text: runs,
      numId: numPr ? numPr.children.find(c => c.tagName === 'w:numId').attrs['w:val'] : null,
      ilvl: numPr ? numPr.children.find(c => c.tagName === 'w:ilvl').attrs['w:val'] : null,
      left: ind ? ind.attrs['w:left'] : null,
      hanging: ind ? ind.attrs['w:hanging'] : null,
      line: spc ? spc.attrs['w:line'] : null,
      before: spc ? spc.attrs['w:before'] : null,
      after: spc ? spc.attrs['w:after'] : null
    };
  });
}

// 1. APOLO regression
const apoloParas = [
  { runs: [{ text: '1. Fungsi Input', bold: false, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: 'a. Unggah file pelaporan;', bold: false, italic: false }], level: 1 },
  { runs: [{ text: 'b. Konfigurasi default batas waktu.', bold: false, italic: false }], level: 1 },
  { runs: [{ text: '2. Fungsi Proses', bold: false, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: 'a. Cek dan unggah file.', bold: false, italic: false }], level: 1 }
];
const apoloRes = runCellInject(apoloParas);
assert.strictEqual(apoloRes[0].numId, '999');
assert.strictEqual(apoloRes[0].ilvl, '0');
assert.strictEqual(apoloRes[0].left, '360');
assert.strictEqual(apoloRes[1].ilvl, '1');
assert.strictEqual(apoloRes[1].left, '720');
assert.strictEqual(apoloRes[3].numId, '999');
assert.strictEqual(apoloRes[3].ilvl, '0');
assert.strictEqual(apoloRes[0].line, '276');
assert.strictEqual(apoloRes[0].before, '0');
assert.strictEqual(apoloRes[0].after, '0');
console.log('1. APOLO regression PASSED');

// 2. SIGAP regression (unnumbered categories + numbered items restarting at 1.)
const sigapParas = [
  { runs: [{ text: 'Input:', bold: false, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: '1. Input data A;', bold: false, italic: false }], level: 0 },
  { runs: [{ text: '2. Input data B.', bold: false, italic: false }], level: 0 },
  { runs: [{ text: 'Proses:', bold: false, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: '1. Proses A.', bold: false, italic: false }], level: 0 }
];
const sigapRes = runCellInject(sigapParas);
assert.strictEqual(sigapRes[0].numId, null, 'SIGAP Input: must have no numPr');
assert.strictEqual(sigapRes[1].numId, '999');
assert.strictEqual(sigapRes[3].numId, null, 'SIGAP Proses: must have no numPr');
assert.strictEqual(sigapRes[4].numId, '997', 'SIGAP Proses items must restart with new numId');
console.log('2. SIGAP regression PASSED');

// 3. SIPBU regression (1. Pengelolaan..., Input: + bullets, 2. Pengelolaan..., 3. Pengelolaan...)
const sipbuParas = [
  { runs: [{ text: '1. Pengelolaan Tindak Lanjut Laporan', bold: true, italic: false }], level: 0 },
  { runs: [{ text: 'Input:', bold: true, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: '• Tarik data daftar;', bold: false, italic: false }], level: 1 },
  { runs: [{ text: '• Tarik file laporan.', bold: false, italic: false }], level: 1 },
  { runs: [{ text: '2. Pengelolaan Master Data Laporan', bold: true, italic: false }], level: 0 },
  { runs: [{ text: 'Input:', bold: true, italic: false }], level: 0, isCategory: true },
  { runs: [{ text: '• Tarik master.', bold: false, italic: false }], level: 1 },
  { runs: [{ text: '3. Pengelolaan Master Data Indikator Peringatan Dini', bold: true, italic: false }], level: 0 }
];
const sipbuRes = runCellInject(sipbuParas);
assert.strictEqual(sipbuRes[0].numId, '999');
assert.strictEqual(sipbuRes[1].numId, null, 'SIPBU Input: must have no numPr');
assert.strictEqual(sipbuRes[2].numId, '989', 'SIPBU bullet must use bullet numId 989');
assert.strictEqual(sipbuRes[4].numId, '999', 'SIPBU 2. must stay on numId 999');
assert.strictEqual(sipbuRes[7].numId, '999', 'SIPBU 3. must stay on numId 999 (NOT reset to 1.!)');
console.log('3. SIPBU regression PASSED');

// 4. Section 3.2 regression (dash bullet numId 998, left 360 hanging 360)
const sec32Paras = [
  { runs: [{ text: '- Fungsi existing yang tidak terdampak tidak diuji; dan', bold: false, italic: false }], level: 0, isSection32: true },
  { runs: [{ text: '- Validitas data akan diuji pada User Acceptance Test (UAT).', bold: false, italic: false }], level: 0, isSection32: true }
];
const sec32Res = runCellInject(sec32Paras, true);
assert.strictEqual(sec32Res[0].numId, '998');
assert.strictEqual(sec32Res[0].left, '360');
assert.strictEqual(sec32Res[0].hanging, '360');
console.log('4. Section 3.2 regression PASSED');

console.log('ALL 4 DOCUMENT TYPE REGRESSIONS PASSED!');
