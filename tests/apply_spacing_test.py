import zipfile, os, re

in_path = 'tests/test_apolo_final.docx'
out_path = 'tests/test_spacing_applied.docx'

with zipfile.ZipFile(in_path, 'r') as zin:
    with zipfile.ZipFile(out_path, 'w') as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == 'word/document.xml':
                xml = data.decode('utf-8')
                # inject <w:spacing w:before="0" w:after="0" w:line="276" w:lineRule="auto"/> into each <w:pPr> that doesn't have spacing
                def repl_ppr(match):
                    ppr = match.group(0)
                    if '<w:spacing' not in ppr:
                        # insert right before </w:pPr>
                        return ppr[:-8] + '<w:spacing w:before="0" w:after="0" w:line="276" w:lineRule="auto"/></w:pPr>'
                    else:
                        # replace existing spacing
                        return re.sub(r'<w:spacing[^>]*/>', '<w:spacing w:before="0" w:after="0" w:line="276" w:lineRule="auto"/>', ppr)
                xml = re.sub(r'<w:pPr>.*?</w:pPr>', repl_ppr, xml, flags=re.DOTALL)
                data = xml.encode('utf-8')
            zout.writestr(item, data)
print("Done creating test_spacing_applied.docx")
