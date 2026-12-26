const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('btnCopy.addEventListener');
const s2 = popupCode.indexOf('function injectParagraphsToCell(');
const e2 = popupCode.indexOf('if (btnInjectDocx)');

function extractFunc(code, fnName) {
  const start = code.indexOf('function ' + fnName + '(');
  if (start === -1) throw new Error('Missing ' + fnName);
  const openBrace = code.indexOf('{', start);
  let depth = 0;
  for (let i = openBrace; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') {
      depth--;
      if (depth === 0) return code.slice(start, i + 1);
    }
  }
  throw new Error('Unclosed ' + fnName);
}

const getEdCode = extractFunc(popupCode, 'getParagraphsFromEditor');
const renEdCode = extractFunc(popupCode, 'renderParagraphsToEditor');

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

function parseMiniEditorHtml(html) {
  const items = [];
  const divRe = /<div([^>]*)>([\s\S]*?)<\/div>/g;
  let m;
  while ((m = divRe.exec(html)) !== null) {
    const attrStr = m[1];
    const inner = m[2];
    const getAttr = (k) => {
      const am = attrStr.match(new RegExp(k + '="([^"]*)"'));
      return am ? am[1] : null;
    };
    const cls = getAttr('class') || '';
    const style = getAttr('style') || '';
    const padMatch = style.match(/padding-left:\s*([^;]+)/);
    const makeTextNode = (txt) => ({ nodeType: 3, textContent: txt });
    const parseNodes = (s) => {
      const nodes = [];
      const tagRe = /<(b|strong|i|em|u|span)[^>]*>([\s\S]*?)<\/\1>/gi;
      let last = 0;
      let tm;
      while ((tm = tagRe.exec(s)) !== null) {
        if (tm.index > last) nodes.push(makeTextNode(s.slice(last, tm.index)));
        nodes.push({ nodeType: 1, tagName: tm[1].toUpperCase(), style: {}, childNodes: parseNodes(tm[2]) });
        last = tm.index + tm[0].length;
      }
      if (last < s.length) nodes.push(makeTextNode(s.slice(last)));
      return nodes;
    };
    const decodedInner = inner.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const clsList = cls.split(/\s+/).filter(Boolean);
    clsList.contains = (c) => clsList.includes(c);
    items.push({
      nodeType: 1,
      tagName: 'DIV',
      className: cls,
      classList: clsList,
      getAttribute: (k) => getAttr(k),
      style: { paddingLeft: padMatch ? padMatch[1] : '', marginLeft: '' },
      childNodes: parseNodes(decodedInner),
      innerText: decodedInner.replace(/<[^>]+>/g, ''),
      textContent: decodedInner.replace(/<[^>]+>/g, '')
    });
  }
  return items;
}

const mockEditorDiv = {
  _html: '',
  set innerHTML(val) { this._html = val; },
  get innerHTML() { return this._html; },
  get children() { return parseMiniEditorHtml(this._html); },
  querySelectorAll: (sel) => sel.includes('.p-item') ? parseMiniEditorHtml(mockEditorDiv._html) : []
};

const block =
  'function escapeHtml(t) { return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }\n' +
  'function updateItemCountDisplay() {}\n' +
  getEdCode + '\n' +
  renEdCode + '\n' +
  popupCode.slice(s1, e1) + '\n' +
  popupCode.slice(s2, e2);

const fn = new Function('currentActiveTab', 'xmlDoc', 'resultEditor', 'Node', block + '\nreturn { parseScopeTokensRich, applyStandardizedPunctuation, applyPuebiAndForeignFormatting, convertParagraphsToNativeWordHtml, injectParagraphsToCell, renderParagraphsToEditor, getParagraphsFromEditor };');
const api = fn('31', mockDoc, mockEditorDiv, { TEXT_NODE: 3, ELEMENT_NODE: 1 });
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function runCellInject(paragraphs, is32 = false) {
  const cell = mockDoc.createElementNS(W_NS, 'w:tc');
  api.injectParagraphsToCell(mockDoc, W_NS, cell, paragraphs, is32 ? '998' : '999', is32);
  return cell.children.map(p => {
    const pPr = p.children.find(c => c.tagName === 'w:pPr');
    const numPr = pPr.children.find(c => c.tagName === 'w:numPr');
    const tabs = pPr.children.find(c => c.tagName === 'w:tabs');
    const ind = pPr.children.find(c => c.tagName === 'w:ind');
    const jc = pPr.children.find(c => c.tagName === 'w:jc');
    const spc = pPr.children.find(c => c.tagName === 'w:spacing');
    let text = '';
    for (const r of p.children.filter(c => c.tagName === 'w:r')) {
      for (const ch of r.children) {
        if (ch.tagName === 'w:t') text += ch.textContent;
        if (ch.tagName === 'w:tab') text += '\t';
      }
    }
    return {
      text,
      hasNumPr: !!numPr,
      numId: numPr ? numPr.children.find(c => c.tagName === 'w:numId').attrs['w:val'] : null,
      tabPos: tabs ? tabs.children[0].attrs['w:pos'] : null,
      left: ind ? ind.attrs['w:left'] : null,
      hanging: ind ? ind.attrs['w:hanging'] : null,
      jc: jc ? jc.attrs['w:val'] : null,
      line: spc ? spc.attrs['w:line'] : null,
      before: spc ? spc.attrs['w:before'] : null,
      after: spc ? spc.attrs['w:after'] : null
    };
  });
}

// === Test 1: WBS 4-Level Mixed Hierarchy ===
const mockWbs = [
  { str: '1.1.', x: 50, y: 780 },
  { str: 'Pada Pengembangan Whistleblowing System...', x: 110, y: 780 },
  { str: '1.', x: 110, y: 750 },
  { str: 'Pembaharuan framework pada halaman:', x: 125, y: 750 },
  { str: 'a.', x: 128, y: 735 },
  { str: 'Beranda', x: 145, y: 735 },
  { str: 'f.', x: 128, y: 720 },
  { str: 'Administrasi (tampilan pengelola WBS)', x: 145, y: 720 },
  { str: '•', x: 146, y: 705 },
  { str: 'Parameter', x: 160, y: 705 },
  { str: 'h.', x: 128, y: 690 },
  { str: 'Pengaduan (tampilan pengelola WBS)', x: 145, y: 690 },
  { str: '•', x: 146, y: 675 },
  { str: 'Tindak lanjut', x: 160, y: 675 },
  { str: '•', x: 146, y: 660 },
  { str: 'Laporan', x: 160, y: 660 },
  { str: 'a.', x: 164, y: 645 },
  { str: 'Status', x: 180, y: 645 },
  { str: 'b.', x: 164, y: 630 },
  { str: 'Feedback', x: 180, y: 630 },
  { str: 'i.', x: 128, y: 615 },
  { str: 'Statistik', x: 145, y: 615 },
  { str: '4.', x: 110, y: 590 },
  { str: 'Menu Konsultan Eksternal', x: 125, y: 590 },
  { str: 'a.', x: 128, y: 575 },
  { str: 'Pengaduan', x: 145, y: 575 },
  { str: '1.', x: 146, y: 560 },
  { str: 'Analisa', x: 160, y: 560 },
  { str: '2.', x: 146, y: 545 },
  { str: 'Tindak Lanjut', x: 160, y: 545 },
  { str: 'b.', x: 128, y: 530 },
  { str: 'Statistik Laporan', x: 145, y: 530 },
  { str: '5.', x: 110, y: 515 },
  { str: 'Menu Pengelola WBS', x: 125, y: 515 },
  { str: 'a.', x: 128, y: 500 },
  { str: 'Beranda', x: 145, y: 500 },
  { str: '1.', x: 146, y: 485 },
  { str: 'Quick Action', x: 160, y: 485 },
  { str: 'b.', x: 128, y: 470 },
  { str: 'Administrasi', x: 145, y: 470 },
  { str: 'a.', x: 146, y: 455 },
  { str: 'parameter', x: 160, y: 455 }
];

// Same item, a short heading, then a description wider than the heading.
for (const width of [40, 180]) {
  const tokens = mockWbs.map(t => ({ ...t }));
  const pos = tokens.findIndex(t => t.str === 'Statistik Laporan');
  tokens.splice(pos, 1,
    { str: 'Hasil Uji', x: 145, y: 530, w: width },
    { str: 'Informasi tambahan untuk pengguna', x: 145, y: 522, w: 185 });
  const parsed = api.parseScopeTokensRich(tokens);
  const content = parsed.scope31[14].runs.map(r => r.text).join('');
  assert(content.includes(width === 40 ? 'Hasil Uji\nInformasi' : 'Hasil Uji Informasi'), content);
}

const wbsParsed = api.parseScopeTokensRich(mockWbs);
const wbsInjected = runCellInject(wbsParsed.scope31, false);
console.log('=== WBS INJECTED ===');
wbsInjected.forEach((it, i) => console.log(i, `[L=${it.left}/H=${it.hanging}/T=${it.tabPos}/num=${it.hasNumPr}]`, it.text));

assert.strictEqual(wbsInjected[0].hasNumPr, false, '3.1 must NOT use numPr');
assert.strictEqual(wbsInjected[0].left, '360');
assert.strictEqual(wbsInjected[0].text, '1.\tPembaharuan framework pada halaman:');
assert.strictEqual(wbsInjected[2].text, 'f.\tAdministrasi (tampilan pengelola WBS):');
assert.strictEqual(wbsInjected[3].left, '1080', '• Parameter under f. must be level 2 (1080)');
assert.strictEqual(wbsInjected[3].text, '•\tParameter.');
assert.strictEqual(wbsInjected[6].text, '•\tLaporan:');
assert.strictEqual(wbsInjected[7].left, '1440', 'a. Status under • Laporan must be level 3 (1440)');
assert.strictEqual(wbsInjected[7].text, 'a.\tStatus; dan');
assert.strictEqual(wbsInjected[8].text, 'b.\tFeedback.');
assert.strictEqual(wbsInjected[9].left, '720', 'i. Statistik must return to level 1 (720)');
assert.strictEqual(wbsInjected[9].text, 'i.\tStatistik.');
assert.strictEqual(wbsInjected[10].left, '360', '4. Menu Konsultan must stay 4. at level 0 (360)');
assert.strictEqual(wbsInjected[10].text, '4.\tMenu Konsultan Eksternal:');
assert.strictEqual(wbsInjected[12].left, '1080', '1. Analisa under a. Pengaduan must stay 1. at level 2 (1080)');
assert.strictEqual(wbsInjected[12].text, '1.\tAnalisa; dan');
assert.strictEqual(wbsInjected[14].left, '720', 'b. Statistik Laporan returns to level 1 (720)');
assert.strictEqual(wbsInjected[15].left, '360', '5. Menu Pengelola WBS stays 5. at level 0 (360)');
assert.strictEqual(wbsInjected[19].left, '1080', 'a. parameter under b. Administrasi stays a. at level 2 (1080)');
assert.strictEqual(wbsInjected[0].jc, 'both');
assert.strictEqual(wbsInjected[0].line, '276');

// Check Copy with Formatting HTML for WBS
const wbsHtml = api.convertParagraphsToNativeWordHtml(wbsParsed.scope31);
assert(wbsHtml.includes('margin-left: 72pt; text-indent: -18pt;') && wbsHtml.includes('>a.</span><span style="mso-tab-count:1;">'), 'Copy HTML must preserve level 3 indent and exact a. prefix');

// === Test 2: SIGAP (Input: flush left, 1., 2. at 360) ===
const mockSigap = [
  { str: '1.1.', x: 50, y: 780 },
  { str: 'Input:', x: 100, y: 760 },
  { str: '1.', x: 118, y: 745 },
  { str: 'Input data A', x: 135, y: 745 },
  { str: '2.', x: 118, y: 730 },
  { str: 'Input data B', x: 135, y: 730 },
  { str: 'Proses:', x: 100, y: 710 },
  { str: '1.', x: 118, y: 695 },
  { str: 'Proses X', x: 135, y: 695 }
];
const sigapParsed = api.parseScopeTokensRich(mockSigap);
const sigapInjected = runCellInject(sigapParsed.scope31, false);
console.log('=== SIGAP INJECTED ===');
sigapInjected.forEach((it, i) => console.log(i, `[L=${it.left}/H=${it.hanging}]`, it.text));
assert.strictEqual(sigapInjected[0].left, '0', 'SIGAP Input: flush left 0');
assert.strictEqual(sigapInjected[1].text, '1.\tInput data A; dan');
assert.strictEqual(sigapInjected[3].left, '0', 'SIGAP Proses: flush left 0');
assert.strictEqual(sigapInjected[4].text, '1.\tProses X.');

// === Test 3: Section 3.2 still uses Native Word Bullet Dash Auto-List numId 998 ===
const sec32Res = runCellInject(wbsParsed.scope32, true);
assert.strictEqual(sec32Res[0].hasNumPr, true, '3.2 MUST still use Native Auto-List dash');
assert.strictEqual(sec32Res[0].numId, '998');
assert.strictEqual(sec32Res[0].left, '360');
assert.strictEqual(sec32Res[0].hanging, '360');

// === Test 4: Editor Render + Read Round-Trip preserves data-level (-1..3) and level 0 lettered items ===
const roundTripInput = [
  { runs: [{ text: 'Input:', bold: false, italic: false }], level: -1, isCategory: true },
  { runs: [{ text: 'A. Fungsi ', bold: false, italic: false }, { text: 'Input', bold: false, italic: true }], level: 0, isCategory: true },
  { runs: [{ text: 'a. Fitur SIPM tingkat akar', bold: false, italic: false }], level: 0, isCategory: false },
  { runs: [{ text: '1. Item level 1', bold: false, italic: false }], level: 1, isCategory: false },
  { runs: [{ text: '• Item level 2', bold: false, italic: false }], level: 2, isCategory: false },
  { runs: [{ text: 'a. Status level 3', bold: false, italic: false }], level: 3, isCategory: false }
];
api.renderParagraphsToEditor(roundTripInput);
const roundTripOut = api.getParagraphsFromEditor();
assert.deepStrictEqual(roundTripOut.map(p => p.level), [-1, 0, 0, 1, 2, 3], 'Editor round-trip must preserve exact levels -1, 0, 0, 1, 2, 3');
assert.strictEqual(roundTripOut[1].isCategory, true);
assert.strictEqual(roundTripOut[5].runs.map(r => r.text).join(''), 'a. Status level 3');

// === Test 5: LMSKU Multi-Level (A. Fungsi Input -> 1..2 -> a..b, B. Fungsi Proses -> 1..2) ===
const mockLmsku = [
  { str: '1.1.', x: 50, y: 780 },
  { str: 'A.', x: 110, y: 760 },
  { str: 'Fungsi Input', x: 128, y: 760 },
  { str: '1.', x: 126, y: 745 },
  { str: 'Fitur Survei Kepuasan User', x: 142, y: 745 },
  { str: '2.', x: 126, y: 730 },
  { str: 'Penyesuaian fungsi input', x: 142, y: 730 },
  { str: 'a.', x: 144, y: 715 },
  { str: 'Penyesuaian fungsi input menu', x: 160, y: 715 },
  { str: 'b.', x: 144, y: 700 },
  { str: 'Master data merchandise', x: 160, y: 700 },
  { str: 'B.', x: 110, y: 680 },
  { str: 'Fungsi Proses', x: 128, y: 680 },
  { str: '1.', x: 126, y: 665 },
  { str: 'Fitur Non Aktivasi User', x: 142, y: 665 },
  { str: '2.', x: 126, y: 650 },
  { str: 'Penambahan Fitur Unggah', x: 142, y: 650 }
];
const lmskuParsed = api.parseScopeTokensRich(mockLmsku);
const lmskuInjected = runCellInject(lmskuParsed.scope31, false);
console.log('=== LMSKU INJECTED ===');
lmskuInjected.forEach((it, i) => console.log(i, `[L=${it.left}/H=${it.hanging}/T=${it.tabPos}/num=${it.hasNumPr}]`, it.text));
assert.strictEqual(lmskuInjected[0].hasNumPr, false);
assert.strictEqual(lmskuInjected[0].left, '360');
assert.strictEqual(lmskuInjected[0].text, 'A.\tFungsi Input');
assert.strictEqual(lmskuInjected[1].left, '720');
assert.strictEqual(lmskuInjected[1].text, '1.\tFitur Survei Kepuasan User; dan');
assert.strictEqual(lmskuInjected[2].text, '2.\tPenyesuaian fungsi input:');
assert.strictEqual(lmskuInjected[3].left, '1080');
assert.strictEqual(lmskuInjected[3].text, 'a.\tPenyesuaian fungsi input menu; dan');
assert.strictEqual(lmskuInjected[4].text, 'b.\tMaster data merchandise.');
assert.strictEqual(lmskuInjected[5].left, '360');
assert.strictEqual(lmskuInjected[5].text, 'B.\tFungsi Proses');
assert.strictEqual(lmskuInjected[6].left, '720');
assert.strictEqual(lmskuInjected[6].text, '1.\tFitur Non Aktivasi User; dan');
assert.strictEqual(lmskuInjected[7].text, '2.\tPenambahan Fitur Unggah.');

// === Test 6: APOLO (1. Fungsi Input -> a., b.) ===
const mockApolo = [
  { str: '1.1.', x: 50, y: 780 },
  { str: '1.', x: 110, y: 760 },
  { str: 'Fungsi Input', x: 128, y: 760 },
  { str: 'a.', x: 128, y: 745 },
  { str: 'Sub menu laporan', x: 144, y: 745 },
  { str: 'b.', x: 128, y: 730 },
  { str: 'Validasi data', x: 144, y: 730 }
];
const apoloParsed = api.parseScopeTokensRich(mockApolo);
const apoloInjected = runCellInject(apoloParsed.scope31, false);
console.log('=== APOLO INJECTED ===');
apoloInjected.forEach((it, i) => console.log(i, `[L=${it.left}/H=${it.hanging}]`, it.text));
assert.strictEqual(apoloInjected[0].hasNumPr, false);
assert.strictEqual(apoloInjected[0].left, '360');
assert.strictEqual(apoloInjected[0].text, '1.\tFungsi Input');
assert.strictEqual(apoloInjected[1].left, '720');
assert.strictEqual(apoloInjected[1].text, 'a.\tSub menu laporan; dan');
assert.strictEqual(apoloInjected[2].text, 'b.\tValidasi data.');

// === Test 7: SiPINA 3.1 hollow 'o' bullets + SiPINA 3.2 page-break col-1 header + bullets ===
const mockSipina = [
  { str: '1.1.', x: 50, y: 780 },
  { str: '2.', x: 180, y: 760 },
  { str: 'Kebutuhan terkait pembaruan layanan:', x: 196, y: 760 },
  { str: 'a.', x: 198, y: 745 },
  { str: 'penyediaan saluran penyampaian laporan', x: 214, y: 745 },
  { str: 'd.', x: 198, y: 730 },
  { str: 'pembaruan lainnya, terdiri dari:', x: 214, y: 730 },
  { str: 'o', x: 216, y: 715 },
  { str: 'penyesuaian proses validasi laporan', x: 232, y: 715 },
  { str: 'o', x: 216, y: 700 },
  { str: 'penyesuaian garis waktu', x: 232, y: 700 },
  { str: 'o', x: 216, y: 685 },
  { str: 'perluasan validasi TIN', x: 232, y: 685 },
  { str: '1.2.', x: 50, y: 660 },
  { str: '1.', x: 180, y: 660 },
  { str: 'Fungsi Beranda', x: 196, y: 660 },
  { str: '3.', x: 180, y: 652 },
  { str: 'Fungsi Upload CRS', x: 196, y: 652 },
  // Repeated table column-1 header + split T.4.1 page header + stray number + PUA/bullet sub-items
  { str: 'T.4.', x: 480, y: 650 },
  { str: '1', x: 495, y: 650 },
  { str: 'Fungsi-fungsi', x: 50, y: 640 },
  { str: 'yang tidak diuji', x: 50, y: 628 },
  { str: '•', x: 196, y: 640 },
  { str: 'Laporan Nihil (LJK Non-MI)', x: 210, y: 640 },
  { str: '•', x: 196, y: 625 },
  { str: 'Log Validasi (LJK MI)', x: 210, y: 625 },
  { str: '4.', x: 180, y: 610 },
  { str: 'Fungsi Absensi', x: 196, y: 610 },
  { str: '●', x: 196, y: 595 },
  { str: 'Laporan FATCA', x: 210, y: 595 }
];
const sipinaParsed = api.parseScopeTokensRich(mockSipina);
const sipina31 = runCellInject(sipinaParsed.scope31, false);
console.log('=== SIPINA 3.1 INJECTED ===');
sipina31.forEach((it, i) => console.log(i, `[L=${it.left}/H=${it.hanging}]`, it.text));
assert.strictEqual(sipina31[2].text, 'd.\tpembaruan lainnya, terdiri dari:');
assert.strictEqual(sipina31[3].left, '1080', "Hollow 'o' bullet must be level 2 (1080)");
assert.strictEqual(sipina31[3].text, 'o\tpenyesuaian proses validasi laporan;');
assert.strictEqual(sipina31[4].text, 'o\tpenyesuaian garis waktu; dan');
assert.strictEqual(sipina31[5].text, 'o\tperluasan validasi TIN.');

const sipina32 = runCellInject(sipinaParsed.scope32, true);
console.log('=== SIPINA 3.2 INJECTED ===');
sipina32.forEach((it, i) => console.log(i, `[L=${it.left}]`, it.text));
assert(sipina32.every(it => !/fungsi\s*-?\s*fungsi\s+yang\s+tidak/i.test(it.text)), 'Repeated col-1 header must not leak into 3.2');
assert(sipina32.every(it => !/T\.4\.1/i.test(it.text)), 'Split T.4.1 must not leak into 3.2');
assert.strictEqual(sipina32[0].left, '360');
assert.strictEqual(sipina32[0].text, 'Fungsi Beranda;');
assert.strictEqual(sipina32[1].left, '360');
assert.strictEqual(sipina32[1].text, 'Fungsi Upload CRS:');
assert.strictEqual(sipina32[2].left, '720', '3.2 sub-bullet must be level 1 (720)');
assert.strictEqual(sipina32[2].text, 'Laporan Nihil (LJK Non-MI);');
assert.strictEqual(sipina32[3].left, '720');
assert.strictEqual(sipina32[3].text, 'Log Validasi (LJK MI);');
assert.strictEqual(sipina32[4].left, '360');
assert.strictEqual(sipina32[4].text, 'Fungsi Absensi:');
assert.strictEqual(sipina32[5].left, '720');
assert.strictEqual(sipina32[5].text, 'Laporan FATCA;');

// === Test 8: WBS 3.2 split 'fungsi yang tidak' header ===
const mockWbs32Split = [
  { str: '1.1.', x: 50, y: 780 },
  { str: '1.', x: 110, y: 760 },
  { str: 'Menu A', x: 125, y: 760 },
  { str: '1.2.', x: 50, y: 730 },
  { str: 'Fungsi-', x: 50, y: 718 },
  { str: 'fungsi yang tidak', x: 50, y: 706 },
  { str: 'diuji', x: 50, y: 694 },
  { str: 'Validitas Data', x: 110, y: 730 },
  { str: 'Alasan: Validitas data akan diuji pada tahap User Acceptance Tes.', x: 110, y: 718 }
];
const wbs32Parsed = api.parseScopeTokensRich(mockWbs32Split);
const wbs32Inj = runCellInject(wbs32Parsed.scope32, true);
assert(!/fungsi\s+yang\s+tidak/i.test(wbs32Inj[0].text), 'WBS 3.2 must strip split "fungsi yang tidak diuji" header');
assert(wbs32Inj[0].text.startsWith('Validitas Data Alasan:'));

// === Test 9: '1. Aspek Pendukung Pengujian' stops 1.2 + 'tahun 2026.' split digit preserved ===
const mockAspekAndYear = [
  { str: '1.1.', x: 50, y: 780 },
  { str: '1.', x: 110, y: 760 },
  { str: 'Menu A', x: 125, y: 760 },
  { str: '1.2.', x: 50, y: 730 },
  { str: 'Fungsi-fungsi yang tidak diuji', x: 50, y: 718 },
  { str: '1.', x: 110, y: 730 },
  { str: 'Validitas data.', x: 125, y: 730 },
  { str: '2.', x: 110, y: 715 },
  { str: 'Pengembangan PERISKOP tahun', x: 125, y: 715 },
  { str: '202', x: 260, y: 715 },
  { str: '6', x: 278, y: 715 },
  { str: '.', x: 284, y: 715 },
  { str: '1. Aspek Pendukung Pengujian', x: 50, y: 680 },
  { str: 'Akses server Development melalui VPN OJK', x: 50, y: 665 },
  { str: '2. Tugas dan Tanggung Jawab', x: 50, y: 640 }
];
const aspekParsed = api.parseScopeTokensRich(mockAspekAndYear);
const aspek32 = runCellInject(aspekParsed.scope32, true);
console.log('=== ASPEK 32 ===', aspek32.map(x => x.text));
assert(aspek32.every(it => !/Aspek Pendukung|VPN OJK|Tugas dan Tanggung/i.test(it.text)), '1. Aspek Pendukung must stop 1.2');
assert(aspek32.some(it => it.text.includes('tahun 2026')), 'Split year 202+6 on same line must stay 2026');

// === Test 10: SIKePO '1), 2)' + APOLO ETL 'A. Fungsi Input -> Pengelolaan Metadata' + 'i., ii., iii.' ===
const mockSikepoAndRoman = [
  { str: '1.1.', x: 50, y: 780 },
  { str: 'A.', x: 110, y: 760 },
  { str: 'Fungsi Input', x: 125, y: 760 },
  { str: 'Pengelolaan Metadata', x: 125, y: 745 },
  { str: 'C.', x: 110, y: 725 },
  { str: 'Fungsi Output', x: 125, y: 725 },
  { str: '1.', x: 125, y: 710 },
  { str: 'Overview (7 output)', x: 140, y: 710 },
  { str: '2.', x: 125, y: 695 },
  { str: 'Analytics', x: 140, y: 695 },
  { str: 'i.', x: 142, y: 680 },
  { str: 'Parameter Ratio Individu', x: 156, y: 680 },
  { str: 'ii.', x: 142, y: 665 },
  { str: 'Parameter Ratio Industri', x: 156, y: 665 },
  { str: 'iii.', x: 142, y: 650 },
  { str: 'Perbandingan Kinerja', x: 156, y: 650 },
  { str: '1)', x: 142, y: 635 },
  { str: 'Beranda', x: 156, y: 635 },
  { str: '2)', x: 142, y: 620 },
  { str: 'Cari', x: 156, y: 620 }
];
const romanParsed = api.parseScopeTokensRich(mockSikepoAndRoman);
const roman31 = runCellInject(romanParsed.scope31, false);
console.log('=== ROMAN + PAREN INJECTED ===');
roman31.forEach((it, i) => console.log(i, `[L=${it.left}]`, it.text));
assert.strictEqual(roman31[0].text, 'A.\tFungsi Input');
assert.strictEqual(roman31[1].text, 'Pengelolaan Metadata.');
assert.strictEqual(roman31[5].text, 'i.\tParameter Ratio Individu;');
assert.strictEqual(roman31[6].text, 'ii.\tParameter Ratio Industri;');
assert.strictEqual(roman31[7].text, 'iii.\tPerbandingan Kinerja;');
assert.strictEqual(roman31[8].text, '1)\tBeranda; dan');
assert.strictEqual(roman31[9].text, '2)\tCari.');

// === Test 11: Persuratan '1.1.', '1.2. Forward', '·Perbaikan' must NOT trigger 1.2 stop anchor ===
const mockPersuratan = [
  { str: '1.1.', x: 50, y: 780 },
  { str: '1.', x: 110, y: 760 },
  { str: 'Persuratan | BE', x: 125, y: 760 },
  { str: '1.1.', x: 110, y: 745 },
  { str: 'Akuisisi Naskah Dinas', x: 132, y: 745 },
  { str: '·Perbaikan UI pagination', x: 110, y: 730 },
  { str: '1.2.', x: 110, y: 715 },
  { str: 'Forward', x: 132, y: 715 },
  { str: '·Penyesuaian fitur forward', x: 110, y: 700 },
  { str: '1.3.', x: 110, y: 685 },
  { str: 'Forward Lanjutan', x: 132, y: 685 }
];
const persParsed = api.parseScopeTokensRich(mockPersuratan);
const pers31 = runCellInject(persParsed.scope31, false);
console.log('=== PERSURATAN INJECTED ===');
pers31.forEach((it, i) => console.log(i, `[L=${it.left}]`, it.text));
assert(pers31.some(it => it.text.startsWith('1.2.\tForward')), '1.2. Forward in content must stay in 3.1');
assert(pers31.some(it => it.text.startsWith('1.3.\tForward Lanjutan')), '1.3. must stay in 3.1');
assert(pers31.some(it => it.text.startsWith('·\tPerbaikan UI pagination')), 'Middle-dot · bullet must split cleanly');
assert.strictEqual(persParsed.scope32.length, 2, 'Persuratan without real 1.2 must only have 2 default 3.2 items');

// === Test 12: Empty 1.2 with Unicode minus '−' and wrapped 'diuji' must only yield 2 default 3.2 items ===
const mockEmpty32Diuji = [
  { str: '1.1.', x: 50, y: 780 },
  { str: '1.', x: 110, y: 760 },
  { str: 'Menu A', x: 125, y: 760 },
  { str: '1.2.', x: 50, y: 720 },
  { str: '−', x: 110, y: 720 },
  { str: 'Fungsi-fungsi', x: 50, y: 708 },
  { str: 'yang tidak', x: 50, y: 696 },
  { str: 'diuji', x: 50, y: 684 },
  { str: '2. Aspek Pendukung Pengujian', x: 50, y: 650 }
];
const empty32Res = api.parseScopeTokensRich(mockEmpty32Diuji);
assert.strictEqual(empty32Res.scope32.length, 2, 'Empty 1.2 with − and wrapped diuji must not leak diuji into 3.2');

console.log('ALL WBS + NON-AUTOLIST TESTS PASSED!');
