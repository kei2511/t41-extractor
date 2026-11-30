import zipfile, re

doc_path = 'tests/test_line_115_clean.docx'
out_path = 'tests/test_spacing_160.docx'

with zipfile.ZipFile(doc_path, 'r') as zin:
    with zipfile.ZipFile(out_path, 'w') as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == 'word/document.xml':
                xml = data.decode('utf-8')
                # replace w:spacing with w:after="160" w:line="276" w:lineRule="auto"
                xml = re.sub(r'<w:spacing[^>]*/>', '<w:spacing w:after="160" w:line="276" w:lineRule="auto"/>', xml)
                data = xml.encode('utf-8')
            zout.writestr(item, data)

print("Saved", out_path)
