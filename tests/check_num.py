import zipfile
import xml.etree.ElementTree as ET

with zipfile.ZipFile("Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx", "r") as z:
    if "word/numbering.xml" in z.namelist():
        root = ET.fromstring(z.read("word/numbering.xml"))
        w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        for ab in root.findall(f".//{w}abstractNum"):
            ab_id = ab.attrib.get(f"{w}abstractNumId")
            print(f"AbstractNum {ab_id}")
            for lvl in ab.findall(f"{w}lvl"):
                ilvl = lvl.attrib.get(f"{w}ilvl")
                fmt = lvl.find(f"{w}numFmt")
                txt = lvl.find(f"{w}lvlText")
                f_val = fmt.attrib.get(f"{w}val") if fmt is not None else None
                t_val = txt.attrib.get(f"{w}val") if txt is not None else None
                print(f"  lvl {ilvl}: fmt={f_val}, txt={t_val}")
        for num in root.findall(f".//{w}num"):
            num_id = num.attrib.get(f"{w}numId")
            ab_ref = num.find(f"{w}abstractNumId")
            a_val = ab_ref.attrib.get(f"{w}val") if ab_ref is not None else None
            print(f"Num {num_id} -> abstractNum {a_val}")
    else:
        print("NO word/numbering.xml in document!")
