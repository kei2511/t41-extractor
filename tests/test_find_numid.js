const fs = require('fs');
const JSZip = require('../libs/jszip.min.js');

async function test() {
  const buf = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak');
  const zip = await JSZip.loadAsync(buf);
  const numXmlStr = await zip.file('word/numbering.xml').async('text');
  
  const absMatches = Array.from(numXmlStr.matchAll(/<w:abstractNum\s+[^>]*w:abstractNumId="([^"]+)"[\s\S]*?<\/w:abstractNum>/g));
  const validAbsIds = new Set();
  for (const m of absMatches) {
    const absXml = m[0];
    const absId = m[1];
    const hasLvl0Dec = /<w:lvl\s+[^>]*w:ilvl="0"[\s\S]*?<w:numFmt\s+[^>]*w:val="decimal"/i.test(absXml);
    const hasLvl1Letter = /<w:lvl\s+[^>]*w:ilvl="1"[\s\S]*?<w:numFmt\s+[^>]*w:val="lowerLetter"/i.test(absXml);
    if (hasLvl0Dec && hasLvl1Letter) {
      validAbsIds.add(absId);
    }
  }
  console.log('Valid abstractNum IDs (decimal + lowerLetter):', Array.from(validAbsIds));

  let numId = null;
  const numMatches = Array.from(numXmlStr.matchAll(/<w:num\s+[^>]*w:numId="([^"]+)"[\s\S]*?<w:abstractNumId\s+[^>]*w:val="([^"]+)"/g));
  for (const m of numMatches) {
    const nId = m[1];
    const absRef = m[2];
    if (validAbsIds.has(absRef)) {
      numId = nId;
      console.log(`Found valid numId: ${nId} pointing to absId: ${absRef}`);
      break;
    }
  }
}
test();
