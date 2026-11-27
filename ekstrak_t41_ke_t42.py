"""
Tool Ekstraksi Ruang Lingkup (Fungsi-Fungsi yang Diuji) dari Dokumen T.4.1 ke T.4.2
==================================================================================
Mendukung input T.4.1 format DOCX (Disarankan, 100% presisi formatting) dan PDF.
Mengekstrak poin 1.1 (Fungsi-fungsi yang diuji) dari T.4.1 dan menginjeksi ke T.4.2.
"""

import os
import sys
import re
import zlib
import json
import shutil
import argparse
import subprocess
import zipfile
import xml.etree.ElementTree as ET

def parse_cmap(cmap_str):
    """Membaca CMap ToUnicode dari stream PDF untuk mendekode font custom/subset."""
    mapping = {}
    for block in re.finditer(r'beginbfchar(.*?)endbfchar', cmap_str, re.DOTALL):
        for m in re.finditer(r'<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>', block.group(1)):
            mapping[int(m.group(1), 16)] = chr(int(m.group(2), 16))
    for block in re.finditer(r'beginbfrange(.*?)endbfrange', cmap_str, re.DOTALL):
        for m in re.finditer(r'<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>', block.group(1)):
            start = int(m.group(1), 16)
            end = int(m.group(2), 16)
            dst_start = int(m.group(3), 16)
            for i in range(end - start + 1):
                mapping[start + i] = chr(dst_start + i)
    return mapping

def decode_token_fallback(token):
    """
    Mendekode token yang menggunakan encoding 16-bit subset tanpa CMap resmi
    (pola umum subset font BookmanOldStyle/Calibri pada PDF hasil ekspor Office).
    """
    if '\x00' in token:
        chars = []
        for i in range(0, len(token), 2):
            c = ord(token[i+1])
            if c == 0xb4:
                chars.append('“')
            elif c == 0xb5:
                chars.append('”')
            elif c == 0x0f:
                chars.append(',')
            elif c == 0x11:
                chars.append('.')
            elif c == 0x1d:
                chars.append(':')
            elif c == 0x03:
                chars.append(' ')
            else:
                chars.append(chr(c + 29))
        return ''.join(chars)
    return token

def extract_pdf_tokens(pdf_path):
    """Mengekstrak urutan teks dari PDF dengan resolusi font encoding & CMap."""
    with open(pdf_path, 'rb') as f:
        data = f.read()

    objs = {}
    streams = {}
    for m in re.finditer(rb'(\d+)\s+0\s+obj(.*?)endobj', data, re.DOTALL):
        oid = int(m.group(1))
        body = m.group(2)
        objs[oid] = body
        sm = re.search(rb'stream[\r\n]+(.*?)[\r\n]+endstream', body, re.DOTALL)
        if sm:
            streams[oid] = sm.group(1)

    cmaps = {}
    for oid, s_bytes in streams.items():
        try:
            decomp = zlib.decompress(s_bytes).decode('latin1', errors='ignore')
            if 'begincmap' in decomp:
                cmaps[oid] = parse_cmap(decomp)
        except Exception:
            pass

    font_tounicode = {}
    for oid, body_bytes in objs.items():
        body = body_bytes.decode('latin1', errors='ignore')
        if '/Type/Font' in body or '/Type /Font' in body:
            tu_m = re.search(r'\/ToUnicode\s+(\d+)\s+0\s+R', body)
            if tu_m:
                font_tounicode[oid] = int(tu_m.group(1))

    pages = []
    for oid, body_bytes in objs.items():
        body = body_bytes.decode('latin1', errors='ignore')
        if ('/Type/Page' in body or '/Type /Page' in body) and ('/Type/Pages' not in body and '/Type /Pages' not in body):
            fonts_dict = {}
            fonts_m = re.search(r'\/Font\s*<<([^>]*)>>', body)
            if fonts_m:
                for fm in re.finditer(r'\/([a-zA-Z0-9]+)\s+(\d+)\s+0\s+R', fonts_m.group(1)):
                    fname = fm.group(1)
                    fid = int(fm.group(2))
                    tu_id = font_tounicode.get(fid)
                    if tu_id and tu_id in cmaps:
                        fonts_dict[fname] = cmaps[tu_id]
            
            c_m = re.search(r'\/Contents\s+(\d+)\s+0\s+R', body)
            if c_m:
                pages.append({'page_id': oid, 'content_ids': [int(c_m.group(1))], 'fonts': fonts_dict})

    all_tokens = []
    for page in pages:
        page_decomp = b''
        for cid in page.get('content_ids', []):
            if cid in streams:
                try:
                    page_decomp += zlib.decompress(streams[cid]) + b'\n'
                except Exception:
                    pass
        
        p_str = page_decomp.decode('latin1', errors='ignore')
        bts = re.findall(r'BT\s*(.*?)\s*ET', p_str, re.DOTALL)
        for bt in bts:
            current_font = None
            tokens = re.split(r'(\/[a-zA-Z0-9]+\s+[\d\.]+\s+Tf|\[.*?\]\s*TJ|\(.*?\)\s*Tj|\(.*?\)\s*[\'|\"])', bt)
            block_text = []
            for token in tokens:
                token = token.strip()
                if not token:
                    continue
                fm = re.match(r'\/([a-zA-Z0-9]+)\s+[\d\.]+\s+Tf', token)
                if fm:
                    current_font = fm.group(1)
                    continue
                cmap = page['fonts'].get(current_font)
                if token.startswith('[') and token.endswith('TJ'):
                    inner = token[1:-2]
                    parts = re.findall(r'(<[0-9a-fA-F]+>|\(.*?\))', inner)
                    line = ''
                    for p in parts:
                        if p.startswith('<') and p.endswith('>'):
                            hex_str = p[1:-1]
                            if cmap:
                                for i in range(0, len(hex_str), 4):
                                    code = int(hex_str[i:i+4], 16)
                                    line += cmap.get(code, '')
                            else:
                                line += bytes.fromhex(hex_str).decode('latin1', errors='ignore')
                        elif p.startswith('(') and p.endswith(')'):
                            raw = p[1:-1].replace(r'\(', '(').replace(r'\)', ')')
                            line += raw
                    block_text.append(line)
                elif token.startswith('(') and (token.endswith('Tj') or token.endswith("'") or token.endswith('"')):
                    raw = token[1:token.rfind(')')].replace(r'\(', '(').replace(r'\)', ')')
                    block_text.append(raw)
            bt_res = ''.join(block_text).strip()
            if bt_res:
                decoded = decode_token_fallback(bt_res)
                all_tokens.append(decoded)
    return all_tokens

def parse_scope_from_tokens(tokens):
    """
    Mengidentifikasi batasan ruang lingkup (katalis start & stop) dan
    menyusun kembali teks apa adanya tanpa modifikasi atau bolding buatan.
    """
    start_idx = -1
    for i, t in enumerate(tokens):
        if re.search(r'1\.1\.?', t) or re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji', t, re.IGNORECASE):
            start_idx = i
            break
    if start_idx == -1:
        for i, t in enumerate(tokens):
            if re.search(r'1\.\s*Cakupan', t, re.IGNORECASE):
                start_idx = i
                break
    if start_idx == -1:
        start_idx = 0

    selected = []
    has_started = False
    for t in tokens[start_idx:]:
        clean_t = t.strip()
        if not clean_t:
            continue

        # Katalis Berhenti
        if has_started and (
            re.search(r'1\.2\.?', clean_t) or 
            re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji', clean_t, re.IGNORECASE) or
            re.search(r'^[2-9]\.\s+(Aspek|Lingkungan|Tugas)', clean_t, re.IGNORECASE)
        ):
            break

        # Deteksi awal item poin (misal 1.) atau header kategori (Input:, Modul...)
        if re.match(r'^\d+\.', clean_t) and not clean_t.startswith('1.1'):
            has_started = True
        elif clean_t in ['Input', 'Input:', 'Proses', 'Proses:', 'Output', 'Output:'] or clean_t.startswith('Modul '):
            has_started = True

        if re.match(r'^T\.4\.\d+$', clean_t):
            continue
        if re.match(r'^\d+$', clean_t) and not re.match(r'^\d+\.', clean_t):
            continue

        if not has_started:
            continue

        selected.append(clean_t)

    # Gabungkan colon ':' yang terpisah baris
    fixed_selected = []
    for t in selected:
        if t == ':' and fixed_selected:
            fixed_selected[-1] = fixed_selected[-1] + ':'
        else:
            fixed_selected.append(t)

    raw_items = []
    current_tokens = []
    category_headers = ['Input:', 'Proses:', 'Output:', 'General:', 'Fitur:']

    for t in fixed_selected:
        is_category = t in category_headers or (t.endswith(':') and len(t.split()) <= 2 and not t.startswith('1.1'))
        is_top_level = bool(re.match(r'^\d+\.', t)) and not t.startswith('1.1')
        is_sub_level = bool(re.match(r'^[a-z]\.', t))

        if is_category or is_top_level or is_sub_level:
            if current_tokens:
                raw_items.append(current_tokens)
                current_tokens = []
        current_tokens.append(t)

    if current_tokens:
        raw_items.append(current_tokens)

    polished_items = []
    for item_tokens in raw_items:
        merged = ""
        for idx, tok in enumerate(item_tokens):
            if idx == 0:
                merged = tok
            else:
                prev_tok = item_tokens[idx - 1]
                if (len(prev_tok) <= 2 and prev_tok.isalpha()) or prev_tok in ['Penyemp', 'Ko', 'Li', 'M']:
                    merged += tok
                elif tok.startswith('-') or merged.endswith('-'):
                    merged += tok
                else:
                    merged += " " + tok

        # Pembersihan escape standar tanpa manipulasi kurung buatan
        text = re.sub(r'(\w+)\s*-\s*(\w+)', r'\1-\2', merged)
        text = text.replace(r'\(', '(').replace(r'\)', ')').replace(r'\,', ',').replace(r'\.', '.')
        text = text.replace('(SD\\', '(SD)').replace('(SMP\\', '(SMP)').replace('(SMP.', '(SMP).')
        text = text.replace('(CIU\\', '(CIU)').replace('(TKT\\', '(TKT)')
        text = text.replace('(lima\\', '(lima)')
        text = text.replace('M edia', 'Media')
        text = re.sub(r'\s+([,.:;])', r'\1', text)
        text = re.sub(r'\s{2,}', ' ', text)

        cleaned_text = text.strip()
        if cleaned_text and not cleaned_text.startswith('1.1.'):
            polished_items.append(cleaned_text)

    return standardize_punctuation_items(polished_items)

DEFAULT_T42_ITEMS_32 = [
    "Fungsi existing yang tidak terdampak tidak diuji",
    "Validitas data akan diuji pada User Acceptance Test (UAT)"
]

FOREIGN_PHRASES = [
    'User Acceptance Test', 'System Integration Testing', 'Learning Management System',
    'single sign-on', 'user-friendly', 'joint audit', 'exit meeting',
    'server development', 'server production', 'server staging',
    'real-time', 'e-learning', 'unit test', 'smoke test', 'stress test',
    'load test', 'regression test', 'data warehouse', 'batch processing',
    'service level agreement', 'front-end', 'back-end', 'full-stack',
    'end-to-end', 'pull request', 'merge request', 'code review',
    'health check', 'high availability', 'load balancer', 'disaster recovery'
]

FOREIGN_WORDS = {
    'input', 'output', 'storage', 'client', 'server', 'existing', 'upload',
    'download', 'view', 'file', 'deploy', 'update', 'bugs', 'bug', 'review',
    'thumbnail', 'minisite', 'responsive', 'tools', 'tool', 'online', 'offline',
    'dashboard', 'query', 'database', 'staging', 'testing', 'tester', 'developer',
    'development', 'framework', 'error', 'field', 'dropdown', 'pop-up', 'popup',
    'login', 'logout', 'flag', 'default', 'header', 'footer',
    'cookie', 'session', 'cache', 'bypass', 'patch', 'commit', 'merge', 'branch',
    'master', 'endpoint', 'payload', 'token', 'request', 'response', 'log',
    'logging', 'audit', 'runner', 'script', 'syntax', 'render', 'mock', 'null',
    'string', 'boolean', 'integer', 'float', 'array', 'object', 'list', 'table',
    'record', 'row', 'column', 'card', 'badge', 'modal', 'tooltip', 'layout',
    'interface', 'gateway', 'router', 'network', 'traffic', 'engine', 'scheduler',
    'trigger', 'cron', 'job', 'queue', 'worker', 'daemon', 'memory', 'disk', 'cpu',
    'host', 'domain', 'url', 'cloud', 'cluster', 'node', 'instance', 'container',
    'docker', 'pod', 'pipeline', 'release', 'tag', 'issue', 'ticket', 'defect',
    'enhancement', 'feature', 'hotfix', 'rollback', 'revert', 'push', 'pull',
    'fetch', 'rebase', 'stash', 'diff', 'remote', 'local', 'repo', 'repository',
    'build', 'compile', 'debug', 'trace', 'profiling', 'benchmark', 'metric',
    'alert', 'monitor', 'uptime', 'downtime', 'failover', 'backup', 'restore',
    'firewall', 'vpn', 'ssl', 'tls', 'certificate', 'encryption', 'decryption',
    'hash', 'salt', 'auth', 'authentication', 'authorization', 'credential',
    'permission', 'role', 'user', 'admin', 'superadmin', 'guest', 'tenant',
    'workspace', 'account', 'profile', 'setting', 'config', 'configuration',
    'env', 'variable', 'secret', 'key', 'value', 'param', 'argument', 'option',
    'command', 'template', 'theme', 'style', 'font', 'icon', 'asset',
    'image', 'video', 'audio', 'attachment', 'folder', 'directory', 'path', 'link',
    'route', 'service', 'microservice', 'monolith', 'socket', 'packet', 'middleware',
    'interceptor', 'handler', 'controller', 'model', 'entity', 'schema', 'migration',
    'seed', 'factory', 'fixture', 'test', 'coverage', 'stub', 'spy', 'assertion',
    'expectation', 'artifact', 'sandbox', 'email', 'e-mail',
    'approve', 'approval', 'submit', 'submission', 'export', 'import', 'reset',
    'click', 'check', 'cancel', 'delete', 'generate', 'refresh', 'sync', 'synchronize',
    'filter', 'search', 'print', 'preview', 'scan', 'edit', 'connect', 'disconnect',
    'install', 'uninstall', 'setup', 'guide', 'manual'
}

ID_STOPWORDS = {
    'ke', 'di', 'dari', 'pada', 'untuk', 'dan', 'atau', 'serta', 'dengan',
    'oleh', 'ini', 'itu', 'yang', 'akan', 'telah', 'sudah', 'belum', 'tidak',
    'bukan', 'ada', 'bisa', 'dapat', 'harus', 'jika', 'bila', 'maka', 'karena',
    'sebab', 'seperti', 'sebagai', 'antara', 'lain', 'dalam', 'atas', 'bawah',
    'luar', 'ruang', 'lingkup', 'fungsi', 'rencana', 'laporan', 'pengujian',
    'sistem', 'aplikasi', 'modul', 'menu', 'halaman', 'fitur', 'proses', 'tahap',
    'langkah', 'catatan', 'nomor', 'surat', 'referensi', 'tanggal', 'waktu',
    'status', 'hasil', 'temuan', 'tindak', 'lanjut', 'kewajiban', 'pelaporan',
    'pengawasan', 'pemeriksaan', 'data', 'informasi', 'akumulasi', 'jumlah',
    'bukti', 'penyampaian', 'pembukaan', 'blokir', 'daftar', 'pihak',
    'terindikasi', 'pidana', 'asal', 'penarikan', 'perubahan', 'nama', 'izin',
    'usaha', 'validasi', 'minimal', 'pengisian', 'angka', 'sebesar', 'penolakan',
    'secara', 'berulang', 'perizinan', 'notifikasi', 'melalui', 'penyesuaian',
    'nomenklatur', 'menjadi', 'pelaksanaan', 'mengenai', 'gambaran', 'umum',
    'pengenaan', 'sanksi', 'keterlambatan', 'selain', 'tanda', 'terima',
    'monitoring', 'absensi', 'unggah', 'unduh', 'lihat', 'tampilan', 'mengacu',
    'lampiran', 'format', 'struktur', 'permohonan', 'hak', 'akses', 'terdampak',
    'validitas', 'orang', 'bagian', 'manajemen', 'program', 'kualitas',
    'personil', 'durasi', 'target', 'jaringan', 'tugas', 'tanggung', 'jawab',
    'satuan', 'kerja', 'koordinator', 'air', 'cat', 'buku', 'tali', 'pasar',
    'kantor', 'desa', 'kota', 'parameter', 'media', 'berkas'
}

def format_puebi_and_foreign_text(text):
    """
    1. Menstandarkan bentuk imbuhan PUEBI untuk kata serapan asing (di-upload, meng-input, dll.)
    2. Mencetak miring (tag <i></i>) istilah bahasa asing/Inggris.
    """
    # Normalisasi kata Indonesia yang salah ber-strip
    text = re.sub(r'\bdi[\s\-]+unggah\b', 'diunggah', text, flags=re.IGNORECASE)
    text = re.sub(r'\bdi[\s\-]+unduh\b', 'diunduh', text, flags=re.IGNORECASE)

    # Khusus penginputan -> peng-input-an
    text = re.sub(r'\bpenginputan\b', 'peng-<i>input</i>-an', text, flags=re.IGNORECASE)

    # Imbuhan PUEBI untuk kata asing
    puebi_roots = '|'.join(sorted(FOREIGN_WORDS, key=len, reverse=True))

    def repl_puebi(m):
        prefix = m.group(1)
        root = m.group(2)
        suffix = m.group(3) if m.group(3) else ''
        if suffix:
            return f'{prefix}-<i>{root}</i>-{suffix}'
        return f'{prefix}-<i>{root}</i>'

    prefixes = r'(?:di|meng|men|mem|menge|peng|pem|pen|penge|ter|ber)'
    pattern_nostrip = rf'\b({prefixes})({puebi_roots})(kan|i|an|nya)?\b'
    text = re.sub(pattern_nostrip, repl_puebi, text, flags=re.IGNORECASE)

    pattern_strip = rf'\b({prefixes})[\s\-]+({puebi_roots})(?:[\s\-]+(kan|i|an|nya))?\b'
    text = re.sub(pattern_strip, repl_puebi, text, flags=re.IGNORECASE)

    # Frasa asing multi-word
    for phrase in sorted(FOREIGN_PHRASES, key=len, reverse=True):
        pattern = rf'(?<!<i>)\b{re.escape(phrase)}\b(?!</i>)'
        text = re.sub(pattern, lambda m: f'<i>{m.group(0)}</i>', text, flags=re.IGNORECASE)

    # Kata asing tunggal di luar tag <i>
    def repl_word(m):
        word = m.group(0)
        low = word.lower()
        if word.isupper() and len(word) >= 2:
            return word
        if low in ID_STOPWORDS:
            return word
        if low in FOREIGN_WORDS:
            return f'<i>{word}</i>'
        return word

    parts = re.split(r'(<[^>]+>)', text)
    inside_i = False
    for idx, p in enumerate(parts):
        if p.lower() == '<i>':
            inside_i = True
        elif p.lower() == '</i>':
            inside_i = False
        elif not inside_i and not p.startswith('<'):
            parts[idx] = re.sub(r'\b[a-zA-Z0-9_\-]+\b', repl_word, p)

    res = ''.join(parts)
    res = re.sub(r'<i>\s*<i>', '<i>', res)
    res = re.sub(r'</i>\s*</i>', '</i>', res)
    return res

def html_to_runs(text, is_bold=False):
    """Mengubah string berisi tag <i>...</i> menjadi daftar run terstruktur."""
    runs = []
    parts = re.split(r'(</?i>)', text, flags=re.IGNORECASE)
    is_italic = False
    for p in parts:
        if p.lower() == '<i>':
            is_italic = True
        elif p.lower() == '</i>':
            is_italic = False
        elif p:
            runs.append({'text': p, 'bold': is_bold, 'italic': is_italic})
    return runs

def parse_scope_1_2_from_tokens(tokens):
    """
    Mengekstrak subbab 1.2 (Fungsi-fungsi yang tidak diuji) dari tokens PDF
    dan menggabungkannya dengan teks default bawaan T.4.2 tanpa pembatas/pemisah buatan.
    """
    start_idx = -1
    for i in range(len(tokens)):
        t = tokens[i].strip()
        if re.search(r'(^|\b)1\.2\.?', t) or re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji', t, re.IGNORECASE):
            start_idx = i
            break

    t41_items = []
    if start_idx != -1:
        content_start = -1
        for i in range(start_idx, min(len(tokens), start_idx + 15)):
            t = tokens[i].strip()
            if any(w in t.lower() for w in ['1.2', 'fungsi', 'tidak', 'diuji', 'uji']) or t in ['-', '–', '—', ':']:
                continue
            content_start = i
            break

        if content_start != -1:
            content_end = len(tokens)
            for j in range(content_start, len(tokens)):
                t = tokens[j].strip()
                if re.match(r'^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Jadwal)', t, re.IGNORECASE):
                    content_end = j
                    break
                if t in ['2', '2.', '3', '3.']:
                    combined_ahead = ' '.join(tokens[j:min(len(tokens), j+4)]).lower()
                    if 'aspek' in combined_ahead or 'pendukung' in combined_ahead:
                        content_end = j
                        break

            raw = tokens[content_start:content_end]
            filtered = []
            for tok in raw:
                clean = tok.strip()
                if re.match(r'^T\.4\.\d+$', clean) or re.match(r'^\d+$', clean):
                    continue
                filtered.append(clean)

            full_str = ' '.join(filtered).strip()
            full_str = full_str.replace(r'\(', '(').replace(r'\)', ')').replace(r'\,', ',').replace(r'\.', '.')
            if full_str and full_str.lower() not in ['-', '–', '—', 'tidak ada', 'nihil', '- -']:
                for line in full_str.splitlines():
                    clean_line = line.strip()
                    if clean_line:
                        clean_line = re.sub(r'^[•\-\*]\s+', '', clean_line)
                        if clean_line and clean_line not in ['-', '–', '—']:
                            t41_items.append(clean_line)
                if not t41_items and full_str:
                    t41_items.append(re.sub(r'^[•\-\*]\s+', '', full_str))

    cleaned_t41 = []
    for it in t41_items:
        c = re.sub(r'^[•\-\*]\s+', '', it.strip())
        if c and c.lower() not in ['-', '–', '—', 'tidak ada', 'nihil']:
            cleaned_t41.append(c)

    all_32 = cleaned_t41 + DEFAULT_T42_ITEMS_32
    punctuated_32 = standardize_punctuation_items(all_32)
    return ['- ' + it for it in punctuated_32]

def to_letters(num):
    s = ''
    while num > 0:
        rem = (num - 1) % 26
        s = chr(97 + rem) + s
        num = (num - 1) // 26
    return s

def to_roman(num):
    val_map = [
        (1000, 'm'), (900, 'cm'), (500, 'd'), (400, 'cd'),
        (100, 'c'), (90, 'xc'), (50, 'l'), (40, 'xl'),
        (10, 'x'), (9, 'ix'), (5, 'v'), (4, 'iv'), (1, 'i')
    ]
    res = ''
    for val, roman in val_map:
        while num >= val:
            res += roman
            num -= val
    return res

def format_level_number(val, fmt):
    if fmt == 'lowerLetter':
        return to_letters(val)
    elif fmt == 'upperLetter':
        return to_letters(val).upper()
    elif fmt == 'lowerRoman':
        return to_roman(val)
    elif fmt == 'upperRoman':
        return to_roman(val).upper()
    elif fmt == 'bullet':
        return '•'
    return str(val)

def parse_docx_numbering(num_xml_bytes):
    if not num_xml_bytes:
        return {}, {}
    root = ET.fromstring(num_xml_bytes)
    ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    abstract_num_map = {}
    for ab in root.findall('.//w:abstractNum', ns):
        ab_id = ab.get(f'{{{ns["w"]}}}abstractNumId')
        levels = {}
        for lvl in ab.findall('w:lvl', ns):
            ilvl = lvl.get(f'{{{ns["w"]}}}ilvl', '0')
            num_fmt = lvl.find('w:numFmt', ns)
            lvl_text = lvl.find('w:lvlText', ns)
            start = lvl.find('w:start', ns)
            levels[ilvl] = {
                'fmt': num_fmt.get(f'{{{ns["w"]}}}val', 'decimal') if num_fmt is not None else 'decimal',
                'lvlText': lvl_text.get(f'{{{ns["w"]}}}val', f'%{int(ilvl)+1}.') if lvl_text is not None else f'%{int(ilvl)+1}.',
                'start': int(start.get(f'{{{ns["w"]}}}val', '1')) if start is not None else 1
            }
        abstract_num_map[ab_id] = levels

    num_map = {}
    for n in root.findall('.//w:num', ns):
        num_id = n.get(f'{{{ns["w"]}}}numId')
        ab_ref = n.find('w:abstractNumId', ns)
        if num_id and ab_ref is not None:
            num_map[num_id] = ab_ref.get(f'{{{ns["w"]}}}val')

    return num_map, abstract_num_map

def extract_scope_from_docx(docx_path):
    """
    Mengekstrak ruang lingkup langsung dari file Word T.4.1 (.docx)
    mempertahankan 100% format teks, spasi, Word numbering (numPr), dan struktur aslinya.
    """
    with zipfile.ZipFile(docx_path) as z:
        xml_content = z.read('word/document.xml')
        num_xml_bytes = z.read('word/numbering.xml') if 'word/numbering.xml' in z.namelist() else None
    
    num_map, abstract_num_map = parse_docx_numbering(num_xml_bytes)
    list_counters = {}

    root = ET.fromstring(xml_content)
    ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    
    # Ambil semua paragraf
    all_p = []
    for p in root.findall('.//w:p', ns):
        prefix_text = ''
        pPr = p.find('w:pPr', ns)
        if pPr is not None:
            numPr = pPr.find('w:numPr', ns)
            if numPr is not None:
                num_id_el = numPr.find('w:numId', ns)
                ilvl_el = numPr.find('w:ilvl', ns)
                num_id = num_id_el.get(f'{{{ns["w"]}}}val') if num_id_el is not None else None
                ilvl = ilvl_el.get(f'{{{ns["w"]}}}val', '0') if ilvl_el is not None else '0'

                if num_id and num_id in num_map:
                    ab_id = num_map[num_id]
                    ab_def = abstract_num_map.get(ab_id, {})
                    lvl_def = ab_def.get(ilvl)
                    if lvl_def:
                        counter_key = f"{num_id}_{ilvl}"
                        if counter_key not in list_counters:
                            list_counters[counter_key] = lvl_def.get('start', 1)
                        else:
                            list_counters[counter_key] += 1
                        
                        curr_val = list_counters[counter_key]
                        fmt_str = lvl_def.get('lvlText', '%1.')

                        if lvl_def.get('fmt') == 'bullet':
                            prefix_text = '• '
                        else:
                            def repl(m):
                                t_lvl = str(int(m.group(1)) - 1)
                                v = curr_val if t_lvl == ilvl else list_counters.get(f"{num_id}_{t_lvl}", 1)
                                t_fmt = ab_def[t_lvl]['fmt'] if t_lvl in ab_def else lvl_def['fmt']
                                return format_level_number(v, t_fmt)

                            formatted_num = re.sub(r'%(\d+)', repl, fmt_str)
                            indent = '   ' if int(ilvl) > 0 else ''
                            prefix_text = f"{indent}{formatted_num} "
                    else:
                        prefix_text = '   • ' if int(ilvl) > 0 else '• '
                else:
                    prefix_text = '   • ' if int(ilvl) > 0 else '• '

        raw_text = ''.join(p.itertext()).strip()
        if raw_text:
            already_numbered = bool(re.match(r'^((\d+|[a-zA-Z])[\.\)]|•|\-)\s+', raw_text))
            if prefix_text and already_numbered:
                prefix_text = ''
            all_p.append((prefix_text + raw_text).strip())

    # Temukan batas start 1.1 dan stop 1.2
    start_idx = -1
    for i, t in enumerate(all_p):
        if re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji', t, re.IGNORECASE) or re.search(r'(^|\b)1\.1\.?', t):
            start_idx = i
            break
    if start_idx == -1:
        for i, t in enumerate(all_p):
            if re.search(r'(^|\b)1\.\s*Cakupan', t, re.IGNORECASE):
                start_idx = i
                break
    if start_idx == -1:
        start_idx = 0

    extracted = []
    has_started = False
    for t in all_p[start_idx:]:
        clean_t = t.strip()
        if not clean_t:
            continue

        if has_started and (
            re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji', clean_t, re.IGNORECASE) or
            re.search(r'(^|\b)\d+\.2\.?', clean_t) or
            re.search(r'^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Hasil|Jadwal)', clean_t, re.IGNORECASE)
        ):
            break

        # Lewati header subbab sendiri dan kalimat pengantar naratif sebelum item dimulai
        if re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji', clean_t, re.IGNORECASE) or \
           re.search(r'(^|\b)\d+\.\d+\.?\s*(Ruang\s+Lingkup)?$', clean_t, re.IGNORECASE) or \
           re.search(r'^(Ruang\s+Lingkup)$', clean_t, re.IGNORECASE):
            continue

        if not has_started:
            if re.search(r'sebagai\s+berikut\s*:?$', clean_t, re.IGNORECASE) or \
               re.search(r'adalah\s*:?$', clean_t, re.IGNORECASE) or \
               re.search(r'diuji\s+untuk', clean_t, re.IGNORECASE) or \
               re.search(r'telah\s+diuji', clean_t, re.IGNORECASE) or \
               re.search(r'akan\s+dibangun', clean_t, re.IGNORECASE) or \
               re.search(r'(adapun|berikut)\s+ini', clean_t, re.IGNORECASE):
                continue

            is_actual_first_item = bool(
                re.match(r'^\d+\.\s+', clean_t) or
                re.match(r'^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?', clean_t, re.IGNORECASE) or
                (clean_t.startswith('Modul ') and ':' in clean_t)
            )
            if not is_actual_first_item:
                continue

        has_started = True

        if re.match(r'^T\.4\.\d+$', clean_t):
            continue

        extracted.append(clean_t)

    result_items_31 = extracted if extracted else all_p
    items_31 = standardize_punctuation_items(result_items_31)
    items_32 = extract_scope_1_2_from_docx_paragraphs(all_p)
    return items_31, items_32

def extract_scope_1_2_from_docx_paragraphs(all_p):
    """
    Mengekstrak subbab 1.2 (Fungsi-fungsi yang tidak diuji) dari DOCX
    dan menggabungkan dengan teks default T.4.2.
    """
    start_idx = -1
    for i, t in enumerate(all_p):
        if re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji', t, re.IGNORECASE) or re.search(r'(^|\b)1\.2\.?', t):
            start_idx = i
            break

    t41_items = []
    if start_idx != -1:
        has_started = False
        for t in all_p[start_idx:]:
            clean_t = t.strip()
            if not clean_t:
                continue
            if has_started and (
                re.search(r'^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Hasil|Jadwal)', clean_t, re.IGNORECASE) or
                re.search(r'(^|\b)[2-9]\.1\.?', clean_t)
            ):
                break

            if re.search(r'Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji', clean_t, re.IGNORECASE) or \
               re.search(r'(^|\b)\d+\.2\.?\s*(Ruang\s+Lingkup)?$', clean_t, re.IGNORECASE):
                continue

            if not has_started:
                if re.search(r'sebagai\s+berikut\s*:?$', clean_t, re.IGNORECASE) or \
                   re.search(r'adalah\s*:?$', clean_t, re.IGNORECASE):
                    continue
            has_started = True

            if re.match(r'^T\.4\.\d+$', clean_t):
                continue

            c = re.sub(r'^[•\-\*]\s+', '', clean_t)
            if c and c.lower() not in ['-', '–', '—', 'tidak ada', 'nihil']:
                t41_items.append(c)

    all_32 = t41_items + DEFAULT_T42_ITEMS_32
    punctuated_32 = standardize_punctuation_items(all_32)
    return ['- ' + it for it in punctuated_32]

def standardize_punctuation_items(items):
    """
    Menstandarkan tanda baca akhir per grup sub-poin:
    - Poin 1 s.d. sebelum kedua terakhir -> ';'
    - Poin kedua dari terakhir -> '; dan'
    - Poin terakhir -> '.'
    """
    if not items:
        return items

    groups = []
    current_group = []

    for item in items:
        t = item.strip()
        # Deteksi apakah item adalah header kategori (misal: 'Input:', '1. Fungsi Input', 'Proses:', 'Output:')
        # Bukan item poin biasa yang diawali nomor seperti '1. Input data...'
        is_category_title = bool(
            re.match(r'^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$', t, re.IGNORECASE) or
            re.match(r'^\d+\.\s+(Fungsi\s+)(Input|Proses|Output|General|Fitur):?$', t, re.IGNORECASE) or
            (t.endswith(':') and len(t.split()) <= 3 and not re.match(r'^\d+\.', t))
        )

        if is_category_title:
            if current_group:
                groups.append(current_group)
                current_group = []
            groups.append([item])  # Header disimpan sebagai grup khusus (tidak diubah tanda bacanya)
        else:
            current_group.append(item)

    if current_group:
        groups.append(current_group)

    final_items = []
    for g in groups:
        # Jika grup berupa header, biarkan apa adanya
        if len(g) == 1:
            first = g[0].strip()
            if first.endswith(':') or re.match(r'^\d+\.\s+(Fungsi\s+)?(Input|Proses|Output)', first, re.IGNORECASE):
                final_items.append(g[0])
                continue

        l = len(g)
        for idx, it in enumerate(g):
            t = it.rstrip()
            # Bersihkan tanda baca lama dan kata 'dan' di akhir kalimat
            t = re.sub(r'\s+(dan|serta)$', '', t, flags=re.IGNORECASE)
            t = re.sub(r'[;.,:!\s]+$', '', t)

            if l == 1:
                t += '.'
            elif idx < l - 2:
                t += ';'
            elif idx == l - 2:
                t += '; dan'
            else:
                t += '.'
            final_items.append(t)

    return final_items

def populate_cell_paragraphs(target_cell, items, ns):
    """Mengisi cell tabel Word dengan paragraf rapi Bookman Old Style 10pt dan runs berformat italic/bold."""
    tcPr = target_cell.find(f"{{{ns['w']}}}tcPr")
    target_cell.clear()
    if tcPr is not None:
        target_cell.append(tcPr)

    for line in items:
        p = ET.Element(f"{{{ns['w']}}}p")
        pPr = ET.SubElement(p, f"{{{ns['w']}}}pPr")
        pStyle = ET.SubElement(pPr, f"{{{ns['w']}}}pStyle")
        pStyle.set(f"{{{ns['w']}}}val", "TableParagraph")

        # Tambahkan indentasi menjorok jika baris adalah sub-poin
        clean_l = line.strip()
        is_sub = bool(re.match(r'^[a-zA-Z][\.\)]\s+', clean_l) or re.match(r'^\([a-zA-Z0-9]+\)\s+', clean_l) or line.startswith('   '))
        if is_sub:
            ind = ET.SubElement(pPr, f"{{{ns['w']}}}ind")
            ind.set(f"{{{ns['w']}}}left", "400")

        # Format teks dengan aturan PUEBI & cetak miring istilah asing
        formatted_html = format_puebi_and_foreign_text(clean_l)
        runs_data = html_to_runs(formatted_html)

        for r_data in runs_data:
            r = ET.SubElement(p, f"{{{ns['w']}}}r")
            rPr = ET.SubElement(r, f"{{{ns['w']}}}rPr")

            # Font: Bookman Old Style
            rFonts = ET.SubElement(rPr, f"{{{ns['w']}}}rFonts")
            rFonts.set(f"{{{ns['w']}}}ascii", "Bookman Old Style")
            rFonts.set(f"{{{ns['w']}}}hAnsi", "Bookman Old Style")
            rFonts.set(f"{{{ns['w']}}}cs", "Bookman Old Style")

            # Size: 10 pt (sz val = 20, szCs val = 20)
            sz = ET.SubElement(rPr, f"{{{ns['w']}}}sz")
            sz.set(f"{{{ns['w']}}}val", "20")
            szCs = ET.SubElement(rPr, f"{{{ns['w']}}}szCs")
            szCs.set(f"{{{ns['w']}}}val", "20")

            if r_data.get('bold'):
                ET.SubElement(rPr, f"{{{ns['w']}}}b")
            if r_data.get('italic'):
                ET.SubElement(rPr, f"{{{ns['w']}}}i")

            t = ET.SubElement(r, f"{{{ns['w']}}}t")
            t.text = r_data['text']
            if r_data['text'].startswith(' ') or r_data['text'].endswith(' '):
                t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")

        target_cell.append(p)

def inject_to_t42_docx(docx_path, scope_items_31, scope_items_32=None):
    """
    Memasukkan hasil ekstraksi Poin 3.1 dan 3.2 ke tabel target di dokumen T.4.2 Word (.docx)
    menggunakan manipulasi OpenXML langsung (atau fallback PowerShell COM).
    """
    if scope_items_32 is None and isinstance(scope_items_31, (list, tuple)) and len(scope_items_31) == 2 and isinstance(scope_items_31[0], list):
        scope_items_31, scope_items_32 = scope_items_31

    try:
        # Gunakan manipulasi OpenXML murni (Cepat, OS-independent)
        with zipfile.ZipFile(docx_path, 'r') as zin:
            file_map = {name: zin.read(name) for name in zin.namelist()}

        doc_xml = file_map['word/document.xml']
        root = ET.fromstring(doc_xml)
        ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
        ET.register_namespace('w', ns['w'])

        target_cell_31 = None
        target_cell_32 = None
        for tbl in root.findall('.//w:tbl', ns):
            for row in tbl.findall('.//w:tr', ns):
                cells = row.findall('.//w:tc', ns)
                if len(cells) >= 2:
                    c1_text = ''.join(cells[0].itertext()).strip()
                    if 'Fungsi-fungsi yang tidak diuji' in c1_text or 'tidak diuji' in c1_text.lower():
                        target_cell_32 = cells[1]
                    elif 'Fungsi-fungsi yang diuji' in c1_text or 'yang diuji' in c1_text.lower():
                        target_cell_31 = cells[1]

        if target_cell_31 is not None and scope_items_31:
            populate_cell_paragraphs(target_cell_31, scope_items_31, ns)
        if target_cell_32 is not None and scope_items_32:
            populate_cell_paragraphs(target_cell_32, scope_items_32, ns)

        if target_cell_31 is not None or target_cell_32 is not None:
            # Tulis ulang zip
            with zipfile.ZipFile(docx_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
                for name, content in file_map.items():
                    if name == 'word/document.xml':
                        zout.writestr(name, ET.tostring(root, encoding='utf-8', xml_declaration=True))
                    else:
                        zout.writestr(name, content)

            return True, "Sukses mengupdate tabel 3.1 & 3.2 dokumen T.4.2 via OpenXML Engine"
    except Exception as e:
        print(f"[DEBUG] OpenXML direct inject error, falling back to COM: {e}")

    # Fallback ke PowerShell COM jika ada Word terinstall di Windows
    abs_docx = os.path.abspath(docx_path)
    json_path = os.path.join(os.path.dirname(abs_docx), "_temp_scope_items.json")
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump({'items_31': scope_items_31 or [], 'items_32': scope_items_32 or []}, f, ensure_ascii=False, indent=2)

    ps_script = f"""
$ErrorActionPreference = 'Stop'
$docxPath = "{abs_docx}"
$jsonPath = "{json_path}"

$data = Get-Content -Path $jsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
$items31 = $data.items_31
$items32 = $data.items_32

$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0

try {{
    $doc = $w.Documents.Open($docxPath, $false, $false)
    for ($t = 1; $t -le $doc.Tables.Count; $t++) {{
        $table = $doc.Tables.Item($t)
        for ($r = 1; $r -le $table.Rows.Count; $r++) {{
            try {{
                $cellText = $table.Cell($r, 1).Range.Text
                if ($cellText -match "tidak diuji" -and $items32.Count -gt 0) {{
                    $c = $table.Cell($r, 2)
                    $c.Range.Text = ($items32 -join "`r")
                    $c.Range.Font.Name = "Bookman Old Style"
                    $c.Range.Font.Size = 10
                }} elseif ($cellText -match "Fungsi-fungsi yang diuji" -and $items31.Count -gt 0) {{
                    $c = $table.Cell($r, 2)
                    $c.Range.Text = ($items31 -join "`r")
                    $c.Range.Font.Name = "Bookman Old Style"
                    $c.Range.Font.Size = 10
                }}
            }} catch {{}}
        }}
    }}

    $doc.Save()
    Write-Host "BERHASIL_UPDATE"
}} finally {{
    if ($doc) {{ $doc.Close([ref]$false) }}
    if ($w) {{ $w.Quit() }}
}}
"""
    ps_file = os.path.join(os.path.dirname(abs_docx), "_temp_injector.ps1")
    with open(ps_file, 'w', encoding='utf-8') as f:
        f.write(ps_script)

    try:
        proc = subprocess.run(
            ["powershell", "-ExecutionPolicy", "Bypass", "-File", ps_file],
            capture_output=True,
            text=True,
            timeout=60
        )
        if "BERHASIL_UPDATE" in proc.stdout:
            return True, "Sukses mengupdate tabel 3.1 & 3.2 dokumen T.4.2 via Word COM"
        else:
            return False, f"PowerShell Error: {proc.stderr or proc.stdout}"
    finally:
        if os.path.exists(json_path):
            os.remove(json_path)
        if os.path.exists(ps_file):
            os.remove(ps_file)

def export_to_standalone_docx(output_path, source_name, items_31, items_32=None):
    """
    Membuat file Word DOCX mandiri baru berisi Poin 3.1 dan Poin 3.2.
    """
    if items_32 is None and isinstance(items_31, (list, tuple)) and len(items_31) == 2 and isinstance(items_31[0], list):
        items_31, items_32 = items_31

    all_lines = ["3.1. Fungsi-fungsi yang diuji:"]
    all_lines.extend(items_31 or [])
    all_lines.append("")
    all_lines.append("3.2. Fungsi-fungsi yang tidak diuji:")
    all_lines.extend(items_32 or [])

    abs_out = os.path.abspath(output_path)
    json_path = os.path.join(os.path.dirname(abs_out), "_temp_export_items.json")
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump({'source': source_name, 'items': all_lines}, f, ensure_ascii=False, indent=2)

    ps_script = f"""
$ErrorActionPreference = 'Stop'
$outputPath = "{abs_out}"
$jsonPath = "{json_path}"

$data = Get-Content -Path $jsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
$items = $data.items

$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0

try {{
    $doc = $w.Documents.Add()
    $range = $doc.Range()
    $range.Text = ($items -join "`r")
    $range.Font.Name = "Bookman Old Style"
    $range.Font.Size = 10
    $doc.SaveAs([ref]$outputPath)
    Write-Host "BERHASIL_EXPORT"
}} finally {{
    if ($doc) {{ $doc.Close([ref]$false) }}
    if ($w) {{ $w.Quit() }}
}}
"""
    ps_file = os.path.join(os.path.dirname(abs_out), "_temp_export.ps1")
    with open(ps_file, 'w', encoding='utf-8') as f:
        f.write(ps_script)

    try:
        proc = subprocess.run(
            ["powershell", "-ExecutionPolicy", "Bypass", "-File", ps_file],
            capture_output=True,
            text=True,
            timeout=60
        )
        if "BERHASIL_EXPORT" in proc.stdout:
            return True, "Sukses membuat dokumen ekspor"
        else:
            return False, f"PowerShell Error: {proc.stderr or proc.stdout}"
    finally:
        if os.path.exists(json_path):
            os.remove(json_path)
        if os.path.exists(ps_file):
            os.remove(ps_file)

def main():
    parser = argparse.ArgumentParser(description="Tool Ekstrak Ruang Lingkup T.4.1 (DOCX / PDF) ke T.4.2")
    parser.add_argument("--t41", help="Path file T.4.1 (.docx diutamakan, atau .pdf)", default=None)
    parser.add_argument("--t42", help="Path file T.4.2 (DOCX)", default=None)
    parser.add_argument("--preview-only", action="store_true", help="Hanya tampilkan preview di console")
    parser.add_argument("--no-export", action="store_true", help="Jangan buat file export mandiri")
    args = parser.parse_args()

    curr_dir = os.path.dirname(os.path.abspath(__file__))

    # Peringatan utama
    print("=" * 70)
    print("[PERHATIAN / REKOMENDASI UTAMA]")
    print("Disarankan mengutamakan file T.4.1 berformat DOCX (.docx).")
    print("Format Word (.docx) menjaga 100% presisi teks, bold, italic, dan spasi.")
    print("Jika hanya ada file PDF (.pdf), sistem akan melakukan rekonstruksi teks cerdas.")
    print("=" * 70 + "\n")

    # Auto-detect file T.4.1 (Utamakan DOCX jika ada, lalu PDF)
    t41_file = args.t41
    if not t41_file:
        for f in os.listdir(curr_dir):
            if f.startswith("~$") or f.startswith("."):
                continue
            if ("t.4.1" in f.lower() or "t41" in f.lower()) and f.lower().endswith(".docx") and not f.startswith("Ruang_Lingkup_") and not f.endswith(".bak"):
                t41_file = os.path.join(curr_dir, f)
                break
        if not t41_file:
            for f in os.listdir(curr_dir):
                if f.startswith("~$") or f.startswith("."):
                    continue
                if ("t.4.1" in f.lower() or "t41" in f.lower()) and f.lower().endswith(".pdf"):
                    t41_file = os.path.join(curr_dir, f)
                    break

    # Auto-detect file T.4.2 jika tidak dispesifikasikan
    t42_file = args.t42
    if not t42_file and not args.preview_only:
        for f in os.listdir(curr_dir):
            if f.startswith("~$") or f.startswith("."):
                continue
            if ("t.4.2" in f.lower() or "t42" in f.lower()) and f.lower().endswith(".docx") and not f.endswith(".bak"):
                t42_file = os.path.join(curr_dir, f)
                break

    if not t41_file or not os.path.exists(t41_file):
        print(f"[ERROR] File T.4.1 (DOCX/PDF) tidak ditemukan!")
        sys.exit(1)

    is_docx = t41_file.lower().endswith(".docx")
    t41_base = os.path.splitext(os.path.basename(t41_file))[0]

    print(f"[INFO] Sumber Dokumen : {os.path.basename(t41_file)}")
    print(f"[INFO] Tipe Format    : {'DOCX (Akurasi Format 100%)' if is_docx else 'PDF (Ekstraksi Cerdas)'}")

    if is_docx:
        items_31, items_32 = extract_scope_from_docx(t41_file)
    else:
        tokens = extract_pdf_tokens(t41_file)
        items_31 = parse_scope_from_tokens(tokens)
        items_32 = parse_scope_1_2_from_tokens(tokens)

    # Terapkan standarisasi PUEBI & cetak miring istilah asing
    items_31 = [format_puebi_and_foreign_text(it) for it in items_31]
    items_32 = [format_puebi_and_foreign_text(it) for it in items_32]

    print(f"\n[INFO] Berhasil mengekstrak Ruang Lingkup Dokumen:")
    print(f"\n=== 3.1. Fungsi-fungsi yang diuji ({len(items_31)} item) ===\n")
    for it in items_31:
        if it.endswith(':') and not it[0].isdigit():
            print(f"\n  {it}")
        elif re.match(r'^[a-z]\.', it):
            print(f"      {it}")
        else:
            print(f"    • {it}")

    print(f"\n=== 3.2. Fungsi-fungsi yang tidak diuji ({len(items_32)} item) ===\n")
    for it in items_32:
        print(f"    {it}")

    if args.preview_only:
        print("\n[INFO] Mode --preview-only aktif. Selesai.")
        return

    # AUTO-EXPORT: Buat file .docx mandiri & file .txt
    if not args.no_export:
        export_docx = os.path.join(curr_dir, f"Ruang_Lingkup_{t41_base}.docx")
        export_txt = os.path.join(curr_dir, f"Ruang_Lingkup_{t41_base}.txt")

        print(f"\n[INFO] Meng-export dokumen mandiri ke: {os.path.basename(export_docx)}...")
        if os.path.exists(export_docx):
            try:
                os.remove(export_docx)
            except Exception:
                pass
        exp_ok, exp_msg = export_to_standalone_docx(export_docx, os.path.basename(t41_file), items_31, items_32)
        if exp_ok:
            print(f"[SUKSES] Dokumen export DOCX berhasil dibuat: {os.path.basename(export_docx)}")
        else:
            print(f"[WARNING] Gagal membuat export DOCX: {exp_msg}")

        with open(export_txt, 'w', encoding='utf-8') as f_txt:
            f_txt.write("=== 3.1. Fungsi-fungsi yang diuji ===\n")
            for it in items_31:
                if it.endswith(':') and not it[0].isdigit():
                    f_txt.write(f"\n{it}\n")
                elif re.match(r'^[a-z]\.', it):
                    f_txt.write(f"   {it}\n")
                else:
                    f_txt.write(f"{it}\n")
            f_txt.write("\n=== 3.2. Fungsi-fungsi yang tidak diuji ===\n")
            for it in items_32:
                f_txt.write(f"{it}\n")
        print(f"[SUKSES] Dokumen export TXT berhasil dibuat: {os.path.basename(export_txt)}")

    # JIKA ADA FILE T.4.2 -> Lakukan Inject langsung
    if t42_file and os.path.exists(t42_file):
        backup_file = t42_file + ".bak"
        if not os.path.exists(backup_file):
            shutil.copy2(t42_file, backup_file)
            print(f"\n[INFO] Backup T.4.2 dibuat di: {os.path.basename(backup_file)}")

        print(f"\n[INFO] Memasukkan hasil ekstraksi ke T.4.2: {os.path.basename(t42_file)}...")
        success, msg = inject_to_t42_docx(t42_file, items_31, items_32)
        if success:
            print(f"[SUKSES] {msg}")
        else:
            print(f"[GAGAL] {msg}")
    else:
        print(f"\n[INFO] Selesai. Hasil ekstraksi tersimpan di file export DOCX dan TXT.")

if __name__ == '__main__':
    main()
