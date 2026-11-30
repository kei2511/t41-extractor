const fs = require('fs');
const JSZip = require('./libs/jszip.min.js');

async function testNumbering() {
  const buf = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx');
  const zip = await JSZip.loadAsync(buf);
  const numFile = zip.file("word/numbering.xml");
  const numXmlStr = await numFile.async("text");

  // Test regex or check what numXmlStr looks like
  console.log("numXmlStr length:", numXmlStr.length);
  // Check how w:num and w:abstractNum are written
  const numMatches = numXmlStr.match(/<w:num\s+[^>]*w:numId="([^"]+)"/g);
  console.log("numMatches:", numMatches ? numMatches.slice(0, 5) : null);
}

testNumbering();
