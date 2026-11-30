const fs = require('fs');
const JSZip = require('../libs/jszip.min.js');

async function testOpenXmlBullet() {
  const buf = fs.readFileSync('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak');
  const zip = await JSZip.loadAsync(buf);

  let numXmlStr = await zip.file("word/numbering.xml").async("text");
  
  // 1. Cari abstractNumId yang punya bullet dash '-' khusus di ilvl 0
  const absMatches = Array.from(numXmlStr.matchAll(/<w:abstractNum\s+[^>]*w:abstractNumId="([^"]+)"[\s\S]*?<\/w:abstractNum>/g));
  let dashAbsId = null;
  for (const m of absMatches) {
    const absXml = m[0];
    const absId = m[1];
    const lvl0Match = absXml.match(/<w:lvl\s+[^>]*w:ilvl="0"[\s\S]*?<\/w:lvl>/i);
    if (lvl0Match) {
      const lvl0Xml = lvl0Match[0];
      const isBullet = /<w:numFmt\s+[^>]*w:val="bullet"/i.test(lvl0Xml);
      const hasDash = /<w:lvlText\s+[^>]*w:val="-"/i.test(lvl0Xml);
      if (isBullet && hasDash) {
        dashAbsId = absId;
        break;
      }
    }
  }

  let numIdBulletDash = null;
  if (dashAbsId) {
    const numMatches = Array.from(numXmlStr.matchAll(/<w:num\s+[^>]*w:numId="([^"]+)"[\s\S]*?<w:abstractNumId\s+[^>]*w:val="([^"]+)"/g));
    for (const m of numMatches) {
      if (m[2] === dashAbsId) {
        numIdBulletDash = m[1];
        break;
      }
    }
  }

  console.log("Found dashAbsId:", dashAbsId, "| numIdBulletDash:", numIdBulletDash);

  // Jika tidak ditemukan, fallback buat abstractNum 9998
  if (!numIdBulletDash) {
    numIdBulletDash = "9998";
    const newAbstractXml = `<w:abstractNum w:abstractNumId="9998"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>`;
    const newNumXml = `<w:num w:numId="9998"><w:abstractNumId w:val="9998"/></w:num>`;
    if (numXmlStr.includes("<w:num ")) {
      numXmlStr = numXmlStr.replace("<w:num ", newAbstractXml + "<w:num ");
      numXmlStr = numXmlStr.replace("</w:numbering>", newNumXml + "</w:numbering>");
    } else {
      numXmlStr = numXmlStr.replace("</w:numbering>", newAbstractXml + newNumXml + "</w:numbering>");
    }
    zip.file("word/numbering.xml", numXmlStr);
  }

  // Baca document.xml
  let docXmlStr = await zip.file("word/document.xml").async("text");
  
  // Cari tabel 3 baris 2 (cell 3.2)
  // Di cell 3.2, ganti semua paragraf dengan paragraf ber-numPr numId=5 / numIdBulletDash
  const cellMatch = docXmlStr.match(/<w:tc>[\s\S]*?tidak diuji[\s\S]*?<\/w:tc>\s*<w:tc>([\s\S]*?)<\/w:tc>/);
  if (!cellMatch) {
    console.error("Target cell 3.2 not found!");
    return;
  }

  const items = [
    "Pengenaan sanksi keterlambatan pelaporan;",
    "Permohonan Hak Akses ARO APOLO;",
    "Fungsi existing yang tidak terdampak tidak diuji; dan",
    "Validitas data akan diuji pada User Acceptance Test (UAT)."
  ];

  let newCellContent = '<w:tcPr><w:tcW w:w="6885" w:type="dxa"/></w:tcPr>';
  for (const it of items) {
    newCellContent += `<w:p><w:pPr><w:pStyle w:val="TableParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numIdBulletDash}"/></w:numPr><w:ind w:left="360" w:hanging="360"/><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>${it}</w:t></w:r></w:p>`;
  }

  const oldCellFull = `<w:tc>${cellMatch[1]}</w:tc>`;
  const newCellFull = `<w:tc>${newCellContent}</w:tc>`;
  docXmlStr = docXmlStr.replace(oldCellFull, newCellFull);
  zip.file("word/document.xml", docXmlStr);

  const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync('tests/test_js_bullet_dash.docx', outBuf);
  console.log("Written tests/test_js_bullet_dash.docx successfully!");
}

testOpenXmlBullet();
