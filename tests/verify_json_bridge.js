const fs = require('fs');
const assert = require('assert');

require('../libs/dictionary.js');

const popupCode = fs.readFileSync('popup.js', 'utf-8');
const s1 = popupCode.indexOf('function parseScopeTokensRich(');
const e1 = popupCode.indexOf('btnCopy.addEventListener');
const sBridge = popupCode.indexOf('function serializeParagraphsForJson(');
const eBridge = popupCode.indexOf('globalThis.T42ScopeBridge =');

const block =
  'let currentInputFile = { name: "T41_Sample.pdf" };\n' +
  'let currentFileType = "pdf";\n' +
  'let currentDocxFile = null;\n' +
  'let currentScope31 = [];\n' +
  'let currentScope32 = [];\n' +
  'let currentRawExtraction = { section11Text: "", section12Text: "" };\n' +
  'let currentActiveTab = "31";\n' +
  'let currentParagraphsData = [];\n' +
  'let resultEditor = null;\n' +
  'function escapeHtml(t) { return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }\n' +
  popupCode.slice(s1, e1) + '\n' +
  popupCode.slice(sBridge, eBridge);

const fn = new Function(
  block +
  '\nreturn { parseScopeTokensRich, exportScopeToJson, importScopeFromJson, buildScopeJsonPayload, setState: (r) => { currentScope31 = r.scope31; currentScope32 = r.scope32; currentRawExtraction = r.raw; }, getState: () => ({ currentScope31, currentScope32, currentRawExtraction }) };'
);
const api = fn();

const parsed = api.parseScopeTokensRich([
  { str: '1.1.', x: 50, y: 780 },
  { str: '1.', x: 110, y: 760 },
  { str: 'Pengujian framework', x: 125, y: 760 },
  { str: 'a.', x: 128, y: 745 },
  { str: 'Menu Beranda', x: 145, y: 745 },
  { str: '1.2.', x: 50, y: 720 },
  { str: '1.', x: 110, y: 720 },
  { str: 'Validitas data', x: 125, y: 720 }
]);
api.setState(parsed);

const jsonStr = api.exportScopeToJson();
const payload = JSON.parse(jsonStr);
assert.strictEqual(payload.schemaVersion, '1.0');
assert.strictEqual(payload.source.fileName, 'T41_Sample.pdf');
assert(payload.raw.section11Text.includes('Pengujian framework'));
assert(payload.raw.section12Text.includes('Validitas data'));
assert.strictEqual(payload.scope31.length, 2);
assert.strictEqual(payload.scope32.length, 3);

// Simulate AI returning simplified text-only correction with applyFormatting: true
const aiCorrected = {
  scope31: [
    { level: 0, isCategory: false, text: '1. Pengujian framework dan login' },
    { level: 1, isCategory: false, text: 'a. Menu Beranda' }
  ],
  scope32: [
    { level: 0, isCategory: false, text: '- Validitas data' }
  ]
};
const imported = api.importScopeFromJson(JSON.stringify(aiCorrected), { applyFormatting: true, render: false });
assert.strictEqual(imported.scope31[0].runs.map(r => r.text).join(''), '1. Pengujian framework dan login:');
assert(imported.scope31[0].runs.some(r => r.italic && r.text === 'framework'), 'applyFormatting should italicize framework');
assert.strictEqual(imported.scope31[1].runs.map(r => r.text).join(''), 'a. Menu Beranda.');
assert.strictEqual(imported.scope32[0].isSection32, true);

console.log('JSON BRIDGE TESTS PASSED!');
