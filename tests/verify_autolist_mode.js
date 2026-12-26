const fs = require('fs');
const assert = require('assert');

const popupCode = fs.readFileSync('popup.js', 'utf-8');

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

const neededFns = [
  'stripLeadingPrefixFromRuns',
  'romanToIntSimple',
  'classifyPrefixForAutoList',
  'buildAutoListPlanForScope',
  'injectParagraphsToCell'
];

const fnBundle = neededFns.map(fn => extractFunc(popupCode, fn)).join('\n\n');
const exported = new Function(`${fnBundle}\nreturn { ${neededFns.join(', ')} };`)();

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

function makeItem(text, level, isCategory = false) {
  return { runs: [{ text, bold: false, italic: false }], level, isCategory };
}

function inspectCell(cell) {
  return cell.children
    .filter(c => c.tagName === 'w:p')
    .map(p => {
      const pPr = p.children.find(c => c.tagName === 'w:pPr');
      const numPr = pPr ? pPr.children.find(c => c.tagName === 'w:numPr') : null;
      const ilvl = numPr ? numPr.children.find(c => c.tagName === 'w:ilvl').attrs['w:val'] : null;
      const numId = numPr ? numPr.children.find(c => c.tagName === 'w:numId').attrs['w:val'] : null;
      const text = p.children
        .filter(c => c.tagName === 'w:r')
        .map(r => r.children.filter(rc => rc.tagName === 'w:t').map(t => t.textContent || '').join(''))
        .join('');
      return { ilvl, numId, text };
    });
}

// 1. SIGAP: Unnumbered headers ("Input:", "Proses:") should NOT get numPr and should restart numbered lists
{
  const sigap = [
    makeItem('Input:', -1, true),
    makeItem('1. Input data A; dan', 0),
    makeItem('2. Input data B.', 0),
    makeItem('Proses:', -1, true),
    makeItem('1. Proses X.', 0)
  ];
  const plan = exported.buildAutoListPlanForScope(sigap);
  const cell = mockDoc.createElementNS('', 'w:tc');
  exported.injectParagraphsToCell(mockDoc, 'W_NS', cell, sigap, '999', false, true, plan);
  const rows = inspectCell(cell);
  assert.strictEqual(rows[0].numId, null);
  assert.strictEqual(rows[0].text, 'Input:');
  assert.strictEqual(rows[1].ilvl, '0');
  assert.strictEqual(rows[1].text, 'Input data A; dan');
  assert.strictEqual(rows[2].numId, rows[1].numId);
  assert.strictEqual(rows[3].numId, null);
  assert.strictEqual(rows[3].text, 'Proses:');
  assert.notStrictEqual(rows[4].numId, rows[1].numId, 'Proses list should get new numId to restart at 1');
  assert.strictEqual(rows[4].text, 'Proses X.');
}

// 2. WBS 4-level mixed: i. after h. stays lowerLetter; level 2 switches from bullet • to decimal 1. cleanly
{
  const wbs = [
    makeItem('1. Pembaharuan framework:', 0),
    makeItem('a. Beranda;', 1),
    makeItem('f. Administrasi:', 1),
    makeItem('• Parameter.', 2),
    makeItem('h. Pengaduan:', 1),
    makeItem('• Tindak lanjut; dan', 2),
    makeItem('• Laporan:', 2),
    makeItem('a. Status; dan', 3),
    makeItem('b. Feedback.', 3),
    makeItem('i. Statistik.', 1),
    makeItem('4. Menu Konsultan Eksternal:', 0),
    makeItem('a. Pengaduan:', 1),
    makeItem('1. Analisa; dan', 2),
    makeItem('2. Tindak Lanjut.', 2),
    makeItem('5. Menu Pengelola WBS:', 0),
    makeItem('a. Beranda:', 1),
    makeItem('1. Quick Action.', 2),
    makeItem('b. Administrasi:', 1),
    makeItem('a. parameter.', 2)
  ];
  const plan = exported.buildAutoListPlanForScope(wbs);
  const cell = mockDoc.createElementNS('', 'w:tc');
  exported.injectParagraphsToCell(mockDoc, 'W_NS', cell, wbs, '999', false, true, plan);
  const rows = inspectCell(cell);
  assert.strictEqual(rows[0].ilvl, '0');
  assert.strictEqual(rows[0].text, 'Pembaharuan framework:');
  assert.strictEqual(rows[3].ilvl, '2');
  assert.strictEqual(rows[3].text, 'Parameter.');
  assert.strictEqual(rows[7].ilvl, '3');
  assert.strictEqual(rows[9].ilvl, '1');
  assert.strictEqual(rows[9].text, 'Statistik.');
  // Format conflict at level 2 (bullet -> decimal -> lowerLetter) should create distinct numIds
  assert.notStrictEqual(rows[12].numId, rows[3].numId);
  assert.notStrictEqual(rows[18].numId, rows[12].numId);
  assert(plan.abstractsXml.includes('w:numFmt w:val="bullet"'));
  assert(plan.abstractsXml.includes('w:numFmt w:val="decimal"'));
  assert(plan.abstractsXml.includes('w:numFmt w:val="lowerLetter"'));
}

// 3. ROMAN + PAREN: i., ii., iii. detected as lowerRoman, and 1), 2) detected as dec_paren
{
  const romanParen = [
    makeItem('A. Fungsi Input', 0),
    makeItem('C. Fungsi Output', 0),
    makeItem('1. Overview;', 1),
    makeItem('2. Analytics:', 1),
    makeItem('i. Ratio Individu;', 2),
    makeItem('ii. Ratio Industri;', 2),
    makeItem('iii. Perbandingan Kinerja;', 2),
    makeItem('1) Beranda; dan', 2),
    makeItem('2) Cari.', 2)
  ];
  const plan = exported.buildAutoListPlanForScope(romanParen);
  assert(plan.abstractsXml.includes('w:numFmt w:val="upperLetter"'));
  assert(plan.abstractsXml.includes('w:numFmt w:val="lowerRoman"'));
  assert(plan.abstractsXml.includes('w:lvlText w:val="%3)"'));
}

// 4. PERSURATAN: multi-segment 1.1. keeps prefix as plain text (no numPr), while 1. uses numPr
{
  const persuratan = [
    makeItem('1. Persuratan | BE;', 0),
    makeItem('1.1. Akuisisi Naskah Dinas;', 0),
    makeItem('· Perbaikan UI pagination;', 0)
  ];
  const plan = exported.buildAutoListPlanForScope(persuratan);
  const cell = mockDoc.createElementNS('', 'w:tc');
  exported.injectParagraphsToCell(mockDoc, 'W_NS', cell, persuratan, '999', false, true, plan);
  const rows = inspectCell(cell);
  assert.strictEqual(rows[0].ilvl, '0');
  assert.strictEqual(rows[1].numId, null, '1.1. should stay non-autolist to preserve multi-segment numbering');
  assert.strictEqual(rows[1].text, '1.1.\tAkuisisi Naskah Dinas;'.replace('\t', ''));
  assert.strictEqual(rows[2].ilvl, '0');
}

// A child format change must not consume a parent number in Word.
{
  const items = [
    ['1. Group', 0], ['a. Entry', 1], ['• Detail', 2],
    ['2. Group', 0], ['a. Entry', 1], ['1. Detail', 2],
    ['2. Detail', 2], ['b. Summary', 1], ['3. Group', 0],
    ['a. Entry', 1], ['1. Detail', 2], ['b. Summary', 1]
  ].map(([text, level]) => makeItem(text, level));
  const plan = exported.buildAutoListPlanForScope(items);
  const id = i => plan.itemAssignments.get(i).numId;
  for (const i of [1, 3, 4, 7, 8, 9, 11]) assert.strictEqual(id(i), id(0));
  assert.notStrictEqual(id(5), id(2));
  assert.strictEqual(id(5), id(6));
  assert.notStrictEqual(id(5), id(10));
}

console.log('ALL AUTOLIST MODE TESTS PASSED!');

