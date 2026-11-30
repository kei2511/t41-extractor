const fs = require('fs');
const JSZip = require('../libs/jszip.min.js');

async function testFullPopupInjection() {
  const buf = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak');
  const zip = await JSZip.loadAsync(buf);

  let numXmlStr = await zip.file("word/numbering.xml").async("text");
  
  // 1. Outline 3.1
  const absMatches = Array.from(numXmlStr.matchAll(/<w:abstractNum\s+[^>]*w:abstractNumId="([^"]+)"[\s\S]*?<\/w:abstractNum>/g));
  const validAbsIds = new Set();
  let dashAbsId = null;

  for (const m of absMatches) {
    const absXml = m[0];
    const absId = m[1];
    const hasLvl0Dec = /<w:lvl\s+[^>]*w:ilvl="0"[\s\S]*?<w:numFmt\s+[^>]*w:val="decimal"/i.test(absXml);
    const hasLvl1Letter = /<w:lvl\s+[^>]*w:ilvl="1"[\s\S]*?<w:numFmt\s+[^>]*w:val="lowerLetter"/i.test(absXml);
    if (hasLvl0Dec && hasLvl1Letter) {
      validAbsIds.add(absId);
    }

    const lvl0Match = absXml.match(/<w:lvl\s+[^>]*w:ilvl="0"[\s\S]*?<\/w:lvl>/i);
    if (lvl0Match) {
      const lvl0Xml = lvl0Match[0];
      const isBullet = /<w:numFmt\s+[^>]*w:val="bullet"/i.test(lvl0Xml);
      const hasDash = /<w:lvlText\s+[^>]*w:val="-"/i.test(lvl0Xml);
      if (isBullet && hasDash && !dashAbsId) {
        dashAbsId = absId;
      }
    }
  }

  const numMatches = Array.from(numXmlStr.matchAll(/<w:num\s+[^>]*w:numId="([^"]+)"[\s\S]*?<w:abstractNumId\s+[^>]*w:val="([^"]+)"/g));
  let numId31 = null;
  let numIdBulletDash = null;

  for (const m of numMatches) {
    const nId = m[1];
    const absRef = m[2];
    if (validAbsIds.has(absRef) && !numId31) {
      numId31 = nId;
    }
    if (dashAbsId && absRef === dashAbsId && !numIdBulletDash) {
      numIdBulletDash = nId;
    }
  }

  console.log("numId 3.1:", numId31, "| numId 3.2 (Bullet Dash):", numIdBulletDash);

  let docXmlStr = await zip.file("word/document.xml").async("text");

  // Injeksi Cell 3.2
  const items32 = [
    "Pengenaan sanksi keterlambatan pelaporan;",
    "Permohonan Hak Akses ARO APOLO;",
    "Fungsi existing yang tidak terdampak tidak diuji; dan",
    "Validitas data akan diuji pada User Acceptance Test (UAT)."
  ];

  const cell32Match = docXmlStr.match(/<w:tc>[\s\S]*?tidak diuji[\s\S]*?<\/w:tc>\s*<w:tc>([\s\S]*?)<\/w:tc>/);
  if (cell32Match) {
    let new32 = '<w:tcPr><w:tcW w:w="6885" w:type="dxa"/></w:tcPr>';
    for (const it of items32) {
      new32 += `<w:p><w:pPr><w:pStyle w:val="TableParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numIdBulletDash}"/></w:numPr><w:ind w:left="360" w:hanging="360"/><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>${it}</w:t></w:r></w:p>`;
    }
    const old32 = `<w:tc>${cell32Match[1]}</w:tc>`;
    docXmlStr = docXmlStr.replace(old32, `<w:tc>${new32}</w:tc>`);
  }

  zip.file("word/document.xml", docXmlStr);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync('tests/test_popup_autolist_verified.docx', outBuf);
  console.log("Generated tests/test_popup_autolist_verified.docx!");
}

testFullPopupInjection();
