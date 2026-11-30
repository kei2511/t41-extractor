const fs = require('fs');
const JSZip = require('./libs/jszip.min.js');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');

async function test() {
  const content = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx');
  const zip = await JSZip.loadAsync(content);
  const docXml = await zip.file('word/document.xml').async('text');
  const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  // Find table
  const tables = xmlDoc.getElementsByTagNameNS(W_NS, 'tbl');
  const targetTable = tables[0];
  const rows = targetTable.getElementsByTagNameNS(W_NS, 'tr');
  // Row 2 is 3.1
  const row31 = rows[2];
  const cells = row31.getElementsByTagNameNS(W_NS, 'tc');
  const targetCell = cells[1];

  // Remove existing p
  const oldPs = [];
  for (let i = 0; i < targetCell.childNodes.length; i++) {
    const node = targetCell.childNodes[i];
    if (node.nodeType === 1 && node.localName === 'p') {
      oldPs.push(node);
    }
  }
  for (const oldP of oldPs) {
    targetCell.removeChild(oldP);
  }

  // Create paragraph with w:spacing line="276" lineRule="auto"
  const p = xmlDoc.createElementNS(W_NS, 'w:p');
  const pPr = xmlDoc.createElementNS(W_NS, 'w:pPr');
  const ind = xmlDoc.createElementNS(W_NS, 'w:ind');
  ind.setAttributeNS(W_NS, 'w:left', '360');
  ind.setAttributeNS(W_NS, 'w:hanging', '360');
  pPr.appendChild(ind);

  const spc = xmlDoc.createElementNS(W_NS, 'w:spacing');
  spc.setAttributeNS(W_NS, 'w:line', '276');
  spc.setAttributeNS(W_NS, 'w:lineRule', 'auto');
  spc.setAttributeNS(W_NS, 'w:before', '0');
  spc.setAttributeNS(W_NS, 'w:after', '0');
  pPr.appendChild(spc);

  const r = xmlDoc.createElementNS(W_NS, 'w:r');
  const t = xmlDoc.createElementNS(W_NS, 'w:t');
  t.textContent = '1. Fungsi Input';
  r.appendChild(t);
  p.appendChild(pPr);
  p.appendChild(r);
  targetCell.appendChild(p);

  const newXml = new XMLSerializer().serializeToString(xmlDoc);
  zip.file('word/document.xml', newXml);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync('tests/test_spacing_out.docx', outBuf);
  console.log('Saved tests/test_spacing_out.docx');
}
test();
