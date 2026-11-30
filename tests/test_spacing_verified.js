const fs = require('fs');
const path = require('path');
const JSZip = require(path.resolve('./libs/jszip.min.js'));
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');

// Load popup.js functions in isolated context or read document.xml
async function runTest() {
  const t42Content = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx');
  const zip = await JSZip.loadAsync(t42Content);
  const docXml = await zip.file('word/document.xml').async('text');
  const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  const tables = xmlDoc.getElementsByTagNameNS(W_NS, 'tbl');
  const row31 = tables[0].getElementsByTagNameNS(W_NS, 'tr')[2];
  const targetCell = row31.getElementsByTagNameNS(W_NS, 'tc')[1];

  // Remove existing paragraphs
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

  // Create paragraph exactly as popup.js does
  const p = xmlDoc.createElementNS(W_NS, 'w:p');
  const pPr = xmlDoc.createElementNS(W_NS, 'w:pPr');
  const pStyle = xmlDoc.createElementNS(W_NS, 'w:pStyle');
  pStyle.setAttributeNS(W_NS, 'w:val', 'TableParagraph');
  pPr.appendChild(pStyle);

  const ind = xmlDoc.createElementNS(W_NS, 'w:ind');
  ind.setAttributeNS(W_NS, 'w:left', '360');
  ind.setAttributeNS(W_NS, 'w:hanging', '360');
  pPr.appendChild(ind);

  const spacing = xmlDoc.createElementNS(W_NS, 'w:spacing');
  spacing.setAttributeNS(W_NS, 'w:line', '276');
  spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
  spacing.setAttributeNS(W_NS, 'w:before', '0');
  spacing.setAttributeNS(W_NS, 'w:after', '0');
  pPr.appendChild(spacing);

  const pRPr = xmlDoc.createElementNS(W_NS, 'w:rPr');
  const rFontsP = xmlDoc.createElementNS(W_NS, 'w:rFonts');
  rFontsP.setAttributeNS(W_NS, 'w:ascii', 'Bookman Old Style');
  rFontsP.setAttributeNS(W_NS, 'w:hAnsi', 'Bookman Old Style');
  rFontsP.setAttributeNS(W_NS, 'w:cs', 'Bookman Old Style');
  pRPr.appendChild(rFontsP);
  const szP = xmlDoc.createElementNS(W_NS, 'w:sz');
  szP.setAttributeNS(W_NS, 'w:val', '20');
  pRPr.appendChild(szP);
  pPr.appendChild(pRPr);
  p.appendChild(pPr);

  const r = xmlDoc.createElementNS(W_NS, 'w:r');
  const t = xmlDoc.createElementNS(W_NS, 'w:t');
  t.textContent = '1. Fungsi Input';
  r.appendChild(t);
  p.appendChild(r);
  targetCell.appendChild(p);

  const newXml = new XMLSerializer().serializeToString(xmlDoc);
  zip.file('word/document.xml', newXml);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync('tests/test_spacing_verified.docx', outBuf);
  console.log('Saved tests/test_spacing_verified.docx');
}

runTest();
