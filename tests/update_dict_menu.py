import json

for path in ['libs/dictionary.json', 'extension/libs/dictionary.json']:
    with open(path, 'r', encoding='utf-8') as f:
        d = json.load(f)
    if 'menu' not in d['ID_STOPWORDS']:
        d['ID_STOPWORDS'].append('menu')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False)

for path in ['libs/dictionary.js', 'extension/libs/dictionary.js']:
    with open(path, 'r', encoding='utf-8') as f:
        txt = f.read()
    target = '"ID_STOPWORDS": ['
    if target in txt and '"menu"' not in txt.split(target, 1)[1]:
        txt = txt.replace(target, target + '"menu", ', 1)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(txt)

print('Successfully added menu to ID_STOPWORDS in all 4 dictionary files')
