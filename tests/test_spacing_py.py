import zipfile, xml.etree.ElementTree as ET

doc_path = 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx'
out_path = 'tests/test_spacing_out.docx'

with zipfile.ZipFile(doc_path, 'r') as zin:
    with zipfile.ZipFile(out_path, 'w') as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == 'word/document.xml':
                xml_str = data.decode('utf-8')
                root = ET.fromstring(xml_str)
                ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
                # find first cell in table row 2
                tables = root.findall('.//w:tbl', ns)
                if tables:
                    rows = tables[0].findall('./w:tr', ns)
                    if len(rows) > 2:
                        cell = rows[2].findall('./w:tc', ns)[1]
                        # remove all p
                        for p in cell.findall('./w:p', ns):
                            cell.remove(p)
                        new_p = ET.SubElement(cell, f"{{{ns['w']}}}p")
                        pPr = ET.SubElement(new_p, f"{{{ns['w']}}}pPr")
                        ind = ET.SubElement(pPr, f"{{{ns['w']}}}ind")
                        ind.set(f"{{{ns['w']}}}left", "360")
                        ind.set(f"{{{ns['w']}}}hanging", "360")
                        spc = ET.SubElement(pPr, f"{{{ns['w']}}}spacing")
                        spc.set(f"{{{ns['w']}}}line", "276")
                        spc.set(f"{{{ns['w']}}}lineRule", "auto")
                        spc.set(f"{{{ns['w']}}}before", "0")
                        spc.set(f"{{{ns['w']}}}after", "0")
                        r = ET.SubElement(new_p, f"{{{ns['w']}}}r")
                        t = ET.SubElement(r, f"{{{ns['w']}}}t")
                        t.text = "1. Fungsi Input Spacing 1.15"
                ET.register_namespace('w', ns['w'])
                data = ET.tostring(root, encoding='utf-8')
            zout.writestr(item, data)

print("Saved", out_path)
