const fs = require('fs');
const JSZip = require('./libs/jszip.min.js');

async function testJsZip() {
  const buf = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx');
  const zip = await JSZip.loadAsync(buf);

  // Read numbering.xml to find numId
  const numXmlStr = await zip.file("word/numbering.xml").async("text");
  console.log("numbering.xml size:", numXmlStr.length);

  // Read document.xml
  let docXml = await zip.file("word/document.xml").async("text");
  
  // Test injection of numPr into the first paragraph of row 3.1
  // We can verify XML schema order: in <w:pPr>, <w:numPr> must be placed after <w:pStyle> and before <w:ind> or <w:rPr>!
  console.log("JSZip read docXml successfully");
}

testJsZip();
