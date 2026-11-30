import zipfile, xml.etree.ElementTree as ET

with zipfile.ZipFile('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx', 'r') as z:
    xml_str = z.read('word/numbering.xml').decode('utf-8')
    root = ET.fromstring(xml_str)
    ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    for num in root.findall('w:num', ns):
        nId = num.attrib.get(f"{{{ns['w']}}}numId")
        absId = num.find('w:abstractNumId', ns).attrib.get(f"{{{ns['w']}}}val")
        for ab in root.findall('w:abstractNum', ns):
            if ab.attrib.get(f"{{{ns['w']}}}abstractNumId") == absId:
                lvl0 = ab.find('w:lvl[@w:ilvl="0"]', ns)
                lvl1 = ab.find('w:lvl[@w:ilvl="1"]', ns)
                fmt0 = lvl0.find('w:numFmt', ns).attrib.get(f"{{{ns['w']}}}val") if lvl0 is not None and lvl0.find('w:numFmt', ns) is not None else 'none'
                txt0 = lvl0.find('w:lvlText', ns).attrib.get(f"{{{ns['w']}}}val") if lvl0 is not None and lvl0.find('w:lvlText', ns) is not None else 'none'
                fmt1 = lvl1.find('w:numFmt', ns).attrib.get(f"{{{ns['w']}}}val") if lvl1 is not None and lvl1.find('w:numFmt', ns) is not None else 'none'
                txt1 = lvl1.find('w:lvlText', ns).attrib.get(f"{{{ns['w']}}}val") if lvl1 is not None and lvl1.find('w:lvlText', ns) is not None else 'none'
                print(f"numId {nId} -> abs {absId} | lvl0: {fmt0} ({txt0}) | lvl1: {fmt1} ({txt1})")
