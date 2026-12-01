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
    'User Acceptance Testing', 'User Acceptance Test',
    'System Integration Testing', 'System Integration Test',
    'Learning Management System', 'Content Management System',
    'role-based access control', 'disaster recovery center',
    'disaster recovery plan', 'business continuity plan',
    'business as usual', 'service level agreement',
    'single sign-on', 'user-friendly', 'joint audit', 'exit meeting',
    'server development', 'server production', 'server staging',
    'real-time', 'real time', 'e-learning', 'data warehouse', 'batch processing',
    'batch process', 'batch job', 'end of day', 'end-of-day', 'cut off', 'cut-off',
    'unit testing', 'unit test', 'smoke testing', 'smoke test',
    'stress testing', 'stress test', 'load testing', 'load test',
    'regression testing', 'regression test', 'penetration testing', 'penetration test',
    'security testing', 'security test', 'performance testing', 'performance test',
    'front-end', 'front end', 'back-end', 'back end', 'full-stack', 'full stack',
    'end-to-end', 'end to end', 'pull request', 'merge request', 'code review',
    'health check', 'high availability', 'load balancer', 'disaster recovery',
    'user login', 'user guide', 'user manual', 'user management', 'user access', 'user interface',
    'audit trail', 'audit log', 'test case', 'test cases', 'test script', 'test scripts',
    'test scenario', 'test scenarios', 'test data', 'negative test', 'negative testing',
    'positive test', 'positive testing', 'maker checker', 'maker-checker',
    'back office', 'front office', 'back-office', 'front-office',
    'data dictionary', 'source code', 'change request', 'release note', 'release notes',
    'bug fix', 'bug fixing', 'root cause analysis', 'push notification',
    'third party', 'third-party', 'error handling', 'read only', 'read-only'
]

FOREIGN_WORDS = {
    'input', 'inputs', 'output', 'outputs', 'storage', 'client', 'clients', 'server', 'servers',
    'existing', 'upload', 'uploads', 'uploaded', 'uploading', 'download', 'downloads', 'downloaded', 'downloading',
    'view', 'views', 'viewed', 'viewing', 'preview', 'previews', 'file', 'files', 'deploy', 'deployed', 'deployment',
    'update', 'updates', 'updated', 'updating', 'bugs', 'bug', 'review', 'reviews',
    'thumbnail', 'minisite', 'responsive', 'tools', 'tool', 'online', 'offline',
    'dashboard', 'dashboards', 'query', 'queries', 'database', 'databases', 'db',
    'staging', 'production', 'development', 'testing', 'tested', 'tester', 'testers', 'developer', 'developers',
    'framework', 'error', 'errors', 'field', 'fields', 'dropdown', 'dropdowns', 'pop-up', 'popup', 'popups',
    'login', 'logout', 'flag', 'flags', 'default', 'defaults', 'header', 'headers', 'footer', 'footers',
    'cookie', 'cookies', 'session', 'sessions', 'cache', 'caches', 'bypass', 'bypassed', 'patch', 'patches',
    'commit', 'commits', 'merge', 'merges', 'branch', 'branches', 'master',
    'endpoint', 'endpoints', 'payload', 'payloads', 'token', 'tokens', 'request', 'requests',
    'response', 'responses', 'log', 'logs', 'logging', 'audit', 'audits', 'runner', 'runners',
    'script', 'scripts', 'syntax', 'render', 'rendered', 'mock', 'mocks', 'null',
    'string', 'boolean', 'integer', 'float', 'array', 'object', 'objects', 'list', 'lists', 'table', 'tables',
    'record', 'records', 'row', 'rows', 'column', 'columns', 'card', 'cards', 'badge', 'badges',
    'modal', 'modals', 'tooltip', 'tooltips', 'layout', 'layouts',
    'interface', 'interfaces', 'gateway', 'gateways', 'router', 'routers', 'network', 'traffic',
    'engine', 'engines', 'scheduler', 'schedulers', 'trigger', 'triggers', 'cron', 'job', 'jobs',
    'queue', 'queues', 'worker', 'workers', 'daemon', 'memory', 'disk', 'cpu',
    'host', 'hosts', 'domain', 'domains', 'url', 'urls', 'cloud', 'cluster', 'node', 'nodes',
    'instance', 'instances', 'container', 'containers', 'docker', 'pod', 'pods',
    'pipeline', 'pipelines', 'release', 'releases', 'tag', 'tags', 'issue', 'issues',
    'ticket', 'tickets', 'defect', 'defects', 'enhancement', 'feature', 'features',
    'hotfix', 'rollback', 'revert', 'push', 'pull', 'fetch', 'rebase', 'stash', 'diff',
    'remote', 'local', 'repo', 'repository', 'build', 'builds', 'compile', 'debug',
    'trace', 'profiling', 'benchmark', 'metric', 'metrics', 'alert', 'alerts',
    'monitor', 'monitors', 'uptime', 'downtime', 'failover', 'backup', 'backups', 'restore',
    'firewall', 'vpn', 'ssl', 'tls', 'certificate', 'encryption', 'decryption',
    'hash', 'salt', 'auth', 'authentication', 'authorization', 'credential', 'credentials',
    'permission', 'permissions', 'role', 'roles', 'user', 'users', 'admin', 'admins', 'superadmin',
    'guest', 'tenant', 'workspace', 'account', 'accounts', 'profile', 'profiles',
    'setting', 'settings', 'config', 'configs', 'configuration', 'configurations',
    'env', 'variable', 'variables', 'secret', 'secrets', 'key', 'keys', 'value', 'values',
    'param', 'params', 'argument', 'arguments', 'option', 'options', 'command', 'commands',
    'template', 'templates', 'theme', 'themes', 'style', 'styles', 'font', 'fonts', 'icon', 'icons',
    'asset', 'assets', 'image', 'images', 'video', 'videos', 'audio', 'attachment', 'attachments',
    'folder', 'folders', 'directory', 'directories', 'path', 'paths', 'link', 'links',
    'route', 'routes', 'service', 'services', 'microservice', 'microservices', 'monolith',
    'socket', 'packet', 'middleware', 'interceptor', 'handler', 'handlers', 'controller', 'controllers',
    'model', 'models', 'entity', 'entities', 'schema', 'schemas', 'migration', 'migrations',
    'seed', 'factory', 'fixture', 'test', 'tests', 'coverage', 'stub', 'spy', 'assertion',
    'expectation', 'artifact', 'artifacts', 'sandbox', 'email', 'e-mail', 'mail',
    'approve', 'approves', 'approved', 'approval', 'approvals',
    'submit', 'submits', 'submitted', 'submission', 'submissions',
    'export', 'exports', 'exported', 'import', 'imports', 'imported',
    'reset', 'resets', 'click', 'check', 'checks', 'cancel', 'cancels', 'cancelled',
    'delete', 'deletes', 'deleted', 'generate', 'generates', 'generated',
    'refresh', 'refreshes', 'refreshed', 'sync', 'syncs', 'synced', 'synchronize', 'synchronized',
    'filter', 'filters', 'search', 'searches', 'print', 'prints', 'printed', 'preview', 'previews',
    'scan', 'scans', 'scanned', 'edit', 'edits', 'edited', 'connect', 'disconnect',
    'install', 'uninstall', 'setup', 'guide', 'guides', 'manual', 'manuals',
    'item', 'items', 'batch', 'batches', 'channel', 'channels', 'draft', 'drafts',
    'flow', 'flows', 'workflow', 'workflows', 'form', 'forms',
    'screen', 'screens', 'screenshot', 'screenshots',
    'button', 'buttons', 'checkbox', 'checkboxes', 'toggle', 'toggles', 'tab', 'tabs',
    'case', 'cases', 'scenario', 'scenarios', 'step', 'steps',
    'dummy', 'mockup', 'mock-up', 'mandatory', 'optional', 'timeout', 'timeouts',
    'realtime', 'backend', 'frontend', 'fullstack', 'cutoff',
    'password', 'passwords', 'passcode', 'username', 'usernames',
    'sign-in', 'sign-out', 'signin', 'signout', 'signup', 'sign-up',
    'maker', 'checker', 'approver', 'signer', 'handling', 'limit', 'limits',
    'level', 'levels', 'third-party', 'penetration', 'security',
    'code', 'codes', 'source', 'sources', 'overview', 'summary', 'notes', 'note',
    'details', 'action', 'actions', 'event', 'events', 'state', 'states',
    'scope', 'scopes', 'rule', 'rules', 'device', 'devices', 'platform', 'platforms',
    'browser', 'browsers', 'mobile', 'desktop', 'web', 'website', 'websites',
    'app', 'apps', 'application', 'applications', 'notification', 'notifications'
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
    'kantor', 'desa', 'kota', 'parameter', 'media', 'berkas',
    'per', 'hari', 'denda', 'perhitungan', 'pertama', 'kali', 'eksternal', 'internal',
    'dilakukan', 'terkait', 'dokumen', 'ketentuan', 'kebijakan', 'aturan', 'seluruh',
    'semua', 'tiap', 'setiap'
}

# Muat kamus komprehensif jika tersedia di libs/dictionary.json
_dict_json_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'libs', 'dictionary.json')
if os.path.exists(_dict_json_path):
    try:
        with open(_dict_json_path, 'r', encoding='utf-8') as _df:
            _ddata = json.load(_df)
            FOREIGN_PHRASES = _ddata.get('FOREIGN_PHRASES', FOREIGN_PHRASES)
            FOREIGN_WORDS = set(_ddata.get('FOREIGN_WORDS', FOREIGN_WORDS))
            ID_STOPWORDS = set(_ddata.get('ID_STOPWORDS', ID_STOPWORDS))
    except Exception:
        pass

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

    # Frasa asing multi-word di luar tag <i>
    for phrase in sorted(FOREIGN_PHRASES, key=len, reverse=True):
        pattern = rf'\b{re.escape(phrase)}\b'
        parts = re.split(r'(<[^>]+>)', text)
        inside_i = False
        for idx, p in enumerate(parts):
            if p.lower() == '<i>':
                inside_i = True
            elif p.lower() == '</i>':
                inside_i = False
            elif not inside_i and not p.startswith('<'):
                parts[idx] = re.sub(pattern, lambda m: f'<i>{m.group(0)}</i>', p, flags=re.IGNORECASE)
        text = ''.join(parts)

    # Kata asing tunggal di luar tag <i>
    def repl_word(m):
        word = m.group(0)
        low = word.lower()
        if word.isupper() and len(word) >= 2:
            return word
        if low in ID_STOPWORDS:
            return word
        if '-' in word:
            parts = low.split('-')
            if len(parts) == 2 and parts[0] == parts[1] and parts[0] in FOREIGN_WORDS:
                return f'<i>{word}</i>'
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
        for i in range(start_idx, min(len(tokens), start_idx + 25)):
            t = tokens[i].strip()
            if any(w in t.lower() for w in ['1.2', 'fungsi', 'yang', 'tidak', 'diuji', 'uji', 'cakupan', 'adapun', 'adalah', 'sebagai', 'berikut']) or t in ['-', '–', '—', ':']:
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
                # Pecah berdasarkan newline atau pola penomoran/bullet (misal '1. ... 2. ...')
                parts = re.split(r'(?:\r?\n|(?:\s+|^)(?:[•\-\*]|\(?\d+[\.\)]|\(?[a-zA-Z][\.\)])\s+)', full_str)
                for p in parts:
                    if not p:
                        continue
                    clean_p = re.sub(r'^(?:[•\-\*]\s*|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+', '', p.strip()).strip()
                    clean_p = re.sub(r'[;\.]\s*$', '', clean_p).strip()
                    if clean_p and clean_p.lower() not in ['-', '–', '—', 'tidak ada', 'nihil']:
                        t41_items.append(clean_p)

    cleaned_t41 = []
    for it in t41_items:
        c = re.sub(r'^(?:[•\-\*]\s*|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+', '', it.strip()).strip()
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

            # Pecah jika terdapat penomoran manual berurutan dalam satu paragraf (misal '1. ... 2. ...')
            parts = re.split(r'(?:(?:^|\r?\n)\s*[•\-\*]\s+|\s+[•\*]\s+|(?:\r?\n|\s+)(?![0-9]+\.[0-9]+)(?:\(?\d+[\.\)]|\(?[a-zA-Z][\.\)])\s+)', clean_t)
            for p in parts:
                if not p:
                    continue
                c = re.sub(r'^(?:[•\-\*]\s*|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+', '', p.strip()).strip()
                c = re.sub(r'^(?:\d+\.\d+\.?\s*)?Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji\s*[:\-–—\s]*', '', c, flags=re.IGNORECASE).strip()
                c = re.sub(r'[;\.]\s*$', '', c).strip()
                if c and not re.match(r'^[\-\–\—\s.;:]+$', c) and c.lower() not in ['tidak ada', 'nihil', 'n/a', 'none', 'kosong']:
                    t41_items.append(c)

    all_32 = t41_items + DEFAULT_T42_ITEMS_32
    punctuated_32 = standardize_punctuation_items(all_32)
    return ['- ' + it for it in punctuated_32]

def standardize_punctuation_items(items):
    """
    Menstandarkan tanda baca akhir per level hierarki (poin utama & sub-poin a, b, c...):
    - Poin utama yang memiliki anak (a, b, c...) -> diakhiri ':'
    - Pada masing-masing grup sejajar:
      * Poin 1 s.d. sebelum kedua terakhir -> ';'
      * Poin kedua dari terakhir -> '; dan'
      * Poin terakhir -> '.'
    """
    if not items:
        return items

    def is_header(item_str):
        t = item_str.strip()
        return bool(
            re.match(r'^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$', t, re.IGNORECASE) or
            re.match(r'^\d+\.\s+(Fungsi\s+)(Input|Proses|Output|General|Fitur):?$', t, re.IGNORECASE) or
            (t.endswith(':') and len(t.split()) <= 3 and not re.match(r'^\d+\.', t))
        )

    def is_child(item_str):
        t = item_str.strip()
        return bool(
            item_str.startswith('   ') or
            re.match(r'^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+', t) or
            re.match(r'^(?:[•\-\*]\s*)?\([a-zA-Z0-9]+\)\s+', t)
        )

    def strip_ending(s):
        t = s.rstrip()
        t = re.sub(r'\s+(dan|serta)$', '', t, flags=re.IGNORECASE)
        t = re.sub(r'[;.,:!\s]+$', '', t)
        return t

    # Petakan indeks ke grup masing-masing
    top_groups = []
    child_groups = []
    curr_top = []
    curr_child = []
    results = list(items)

    n = len(items)
    for i, item in enumerate(items):
        if is_header(item):
            if curr_top:
                top_groups.append(curr_top)
                curr_top = []
            if curr_child:
                child_groups.append(curr_child)
                curr_child = []
            continue

        if is_child(item):
            curr_child.append(i)
        else:
            if curr_child:
                child_groups.append(curr_child)
                curr_child = []
            has_children = (i + 1 < n and not is_header(items[i + 1]) and is_child(items[i + 1]))
            curr_top.append((i, has_children))

    if curr_top:
        top_groups.append(curr_top)
    if curr_child:
        child_groups.append(curr_child)

    for grp in top_groups:
        l = len(grp)
        for pos, (orig_idx, has_children) in enumerate(grp):
            base = strip_ending(items[orig_idx])
            if has_children:
                results[orig_idx] = base + ':'
            elif l == 1:
                results[orig_idx] = base + '.'
            elif pos < l - 2:
                results[orig_idx] = base + ';'
            elif pos == l - 2:
                results[orig_idx] = base + '; dan'
            else:
                results[orig_idx] = base + '.'

    for grp in child_groups:
        l = len(grp)
        for pos, orig_idx in enumerate(grp):
            base = strip_ending(items[orig_idx])
            if l == 1:
                results[orig_idx] = base + '.'
            elif pos < l - 2:
                results[orig_idx] = base + ';'
            elif pos == l - 2:
                results[orig_idx] = base + '; dan'
            else:
                results[orig_idx] = base + '.'

    return results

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

        # Line spacing 1.15 lines (w:line="276", w:lineRule="auto", before="0", after="0")
        spacing = ET.SubElement(pPr, f"{{{ns['w']}}}spacing")
        spacing.set(f"{{{ns['w']}}}line", "276")
        spacing.set(f"{{{ns['w']}}}lineRule", "auto")
        spacing.set(f"{{{ns['w']}}}before", "0")
        spacing.set(f"{{{ns['w']}}}after", "0")

        # Alignment: Justify (rata kiri-kanan)
        jc = ET.SubElement(pPr, f"{{{ns['w']}}}jc")
        jc.set(f"{{{ns['w']}}}val", "both")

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

def convert_items_to_html(items, is_section_32=False):
    """
    Mengonversi daftar item (string atau dict/runs) menjadi dokumen HTML
    dengan struktur auto-list resmi Word (<ol>, <ol type="a">, <li>)
    atau paragraf hanging indent (untuk Poin 3.2), Bookman Old Style 10pt.
    """
    if not items:
        return ""
    html = [
        "<!DOCTYPE html>",
        "<html><head><meta charset='utf-8'></head><body>",
        "<div style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15;\">"
    ]
    if is_section_32:
        for it in items:
            t = it.strip() if isinstance(it, str) else it.get('text', '').strip()
            if not t:
                continue
            clean_t = re.sub(r'^[•\-\*]\s*', '', t)
            formatted = format_puebi_and_foreign_text(clean_t)
            html.append(f"<p style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 8pt 0; margin-left: 18pt; text-indent: -18pt;\">- &nbsp; {formatted}</p>")
    else:
        in_ol = False
        in_sub_ol = False
        in_category_group = False

        def close_sub_ol():
            nonlocal in_sub_ol
            if in_sub_ol:
                html.append("    </ol>\n  </li>")
                in_sub_ol = False

        def close_ol():
            nonlocal in_ol
            close_sub_ol()
            if in_ol:
                html.append("</ol>")
                in_ol = False

        for i, it in enumerate(items):
            line = it.strip() if isinstance(it, str) else it.get('text', '').strip()
            if not line:
                continue

            clean_line = re.sub(r'^[•\-\*]\s+', '', line).strip()
            is_category = bool(
                re.match(r'^(?:[•\-\*]\s*)?(?:\d+\.\s*)?(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$', line, re.I) or
                (clean_line.endswith(':') and len(clean_line.split()) <= 3 and not re.match(r'^\d+\.', clean_line))
            )

            has_number = bool(re.match(r'^(?:[•\-\*]\s*)?\d+[\.\)]\s+', line))
            has_letter = bool(re.match(r'^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+', line))

            if is_category:
                close_sub_ol()
                if not in_ol:
                    html.append("<ol style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 18pt;\">")
                    in_ol = True
                stripped = re.sub(r'^(?:[•\-\*]\s*)?(?:\d+[\.\)]\s*)?', '', line).strip()
                formatted = format_puebi_and_foreign_text(stripped)
                html.append(f"  <li style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 8pt;\">{formatted}")
                html.append("    <ol type=\"a\" style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 18pt;\">")
                in_sub_ol = True
                in_category_group = True
                continue

            if in_category_group or has_letter:
                if not in_ol:
                    html.append("<ol style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 18pt;\">")
                    in_ol = True
                if not in_sub_ol:
                    html.append("    <ol type=\"a\" style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 18pt;\">")
                    in_sub_ol = True
                stripped = re.sub(r'^(?:[•\-\*]\s*)?(?:[a-zA-Z][\.\)]\s*)?', '', line).strip()
                formatted = format_puebi_and_foreign_text(stripped)
                html.append(f"      <li style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 8pt;\">{formatted}</li>")
            elif has_number:
                close_sub_ol()
                in_category_group = False
                if not in_ol:
                    html.append("<ol style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 18pt;\">")
                    in_ol = True
                stripped = re.sub(r'^(?:[•\-\*]\s*)?\d+[\.\)]\s*', '', line).strip()
                formatted = format_puebi_and_foreign_text(stripped)
                next_is_sub = False
                if i + 1 < len(items):
                    next_line = items[i + 1].strip() if isinstance(items[i + 1], str) else items[i + 1].get('text', '').strip()
                    if re.match(r'^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+', next_line):
                        next_is_sub = True
                if next_is_sub:
                    html.append(f"  <li style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 8pt;\">{formatted}")
                else:
                    html.append(f"  <li style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 8pt;\">{formatted}</li>")
            else:
                close_ol()
                in_category_group = False
                formatted = format_puebi_and_foreign_text(line)
                html.append(f"<p style=\"font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 8pt 0;\">{formatted}</p>")

        close_ol()

    html.append("</div></body></html>")
    return "\n".join(html)

def inject_to_t42_docx(docx_path, scope_items_31, scope_items_32=None):
    """
    Memasukkan hasil ekstraksi Poin 3.1 dan 3.2 ke tabel target di dokumen T.4.2 Word (.docx)
    menggunakan native Word COM InsertFile (menghasilkan Word Auto-List asli)
    dengan fallback OpenXML murni.
    """
    if scope_items_32 is None and isinstance(scope_items_31, (list, tuple)) and len(scope_items_31) == 2 and isinstance(scope_items_31[0], list):
        scope_items_31, scope_items_32 = scope_items_31

    abs_docx = os.path.abspath(docx_path)
    base_dir = os.path.dirname(abs_docx)
    html31_path = os.path.join(base_dir, "_temp_t42_31.html")
    html32_path = os.path.join(base_dir, "_temp_t42_32.html")
    ps_file = os.path.join(base_dir, "_temp_injector.ps1")

    # Generate HTML terformat Auto-List
    if scope_items_31:
        with open(html31_path, 'w', encoding='utf-8') as f:
            f.write(convert_items_to_html(scope_items_31, False))
    if scope_items_32:
        with open(html32_path, 'w', encoding='utf-8') as f:
            f.write(convert_items_to_html(scope_items_32, True))

    # Coba PowerShell Word COM lebih dulu (karena di Windows mendukung pembuatan native Outline Numbering)
    if os.name == 'nt':
        ps_script = f"""$ErrorActionPreference = 'Stop'
$docxPath = "{abs_docx}"
$html31Path = "{html31_path}"
$html32Path = "{html32_path}"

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
                if ($cellText -match "tidak diuji" -and (Test-Path $html32Path)) {{
                    $c = $table.Cell($r, 2)
                    $c.Range.Delete()
                    $c.Range.InsertFile($html32Path)
                    $lastP = $c.Range.Paragraphs.Last
                    if ($lastP.Range.Text.Trim() -eq "" -and $c.Range.Paragraphs.Count -gt 1) {{
                        $lastP.Range.Delete()
                    }}
                    for ($k = 1; $k -le $c.Range.Paragraphs.Count; $k++) {{
                        $pItem = $c.Range.Paragraphs.Item($k)
                        $txt = $pItem.Range.Text
                        if ($txt -match '^\\s*-\\s+') {{
                            $pItem.Range.Text = ($txt -replace '^\\s*-\\s+', '')
                        }}
                    }}
                    $bulletGallery = $w.ListGalleries.Item(1)
                    $bulletLt = $bulletGallery.ListTemplates.Item(1)
                    $bulletLt.ListLevels.Item(1).NumberFormat = "-"
                    $bulletLt.ListLevels.Item(1).Font.Name = "Bookman Old Style"
                    $bulletLt.ListLevels.Item(1).Font.Size = 10
                    $c.Range.ListFormat.ApplyListTemplate($bulletLt)
                    $c.Range.Paragraphs.LineSpacingRule = 5
                    $c.Range.Paragraphs.LineSpacing = 13.8
                    $c.Range.Paragraphs.SpaceBefore = 0
                    $c.Range.Paragraphs.SpaceAfter = 0
                    $c.Range.Paragraphs.Alignment = 3
                }} elseif ($cellText -match "yang diuji" -and (Test-Path $html31Path)) {{
                    $c = $table.Cell($r, 2)
                    $c.Range.Delete()
                    $c.Range.InsertFile($html31Path)
                    $lastP = $c.Range.Paragraphs.Last
                    if ($lastP.Range.Text.Trim() -eq "" -and $c.Range.Paragraphs.Count -gt 1) {{
                        $lastP.Range.ListFormat.RemoveNumbers()
                        $lastP.Range.Delete()
                    }}
                    $c.Range.Paragraphs.LineSpacingRule = 5
                    $c.Range.Paragraphs.LineSpacing = 13.8
                    $c.Range.Paragraphs.SpaceBefore = 0
                    $c.Range.Paragraphs.SpaceAfter = 0
                    $c.Range.Paragraphs.Alignment = 3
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
                return True, "Sukses mengupdate tabel 3.1 & 3.2 dokumen T.4.2 via Word COM (Native Auto-List)"
        except Exception as e:
            print(f"[DEBUG] Word COM inject error: {e}")
        finally:
            for p in (html31_path, html32_path, ps_file):
                if os.path.exists(p):
                    try: os.remove(p)
                    except: pass

    # Fallback OpenXML string replacement
    try:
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
                    if 'tidak diuji' in c1_text.lower():
                        target_cell_32 = cells[1]
                    elif 'yang diuji' in c1_text.lower():
                        target_cell_31 = cells[1]

        if target_cell_31 is not None and scope_items_31:
            populate_cell_paragraphs(target_cell_31, scope_items_31, ns)
        if target_cell_32 is not None and scope_items_32:
            populate_cell_paragraphs(target_cell_32, scope_items_32, ns)

        if target_cell_31 is not None or target_cell_32 is not None:
            with zipfile.ZipFile(docx_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
                for name, content in file_map.items():
                    if name == 'word/document.xml':
                        zout.writestr(name, ET.tostring(root, encoding='utf-8', xml_declaration=True))
                    else:
                        zout.writestr(name, content)
            return True, "Sukses mengupdate tabel 3.1 & 3.2 dokumen T.4.2 via OpenXML Engine"
    except Exception as e:
        return False, f"Gagal menginjeksi dokumen: {e}"

    return False, "Target sel tabel tidak ditemukan"

def generate_t42_report_html(items_31, items_32, doc_title="Laporan Hasil Pengujian SIT"):
    """
    Menghasilkan HTML dokumen Laporan T.4.2 resmi lengkap dengan tabel Ruang Lingkup (3.1 & 3.2)
    berstandar A4 portrait, font Bookman Old Style 10pt, line-height 1.15 untuk ekspor PDF.
    """
    h31 = convert_items_to_html(items_31, False)
    h32 = convert_items_to_html(items_32, True)

    html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{doc_title}</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 2.5cm 2.5cm 2.5cm 2.5cm;
  }}
  body {{
    font-family: 'Bookman Old Style', serif;
    font-size: 10pt;
    line-height: 1.15;
    color: #1a1a1a;
    margin: 0;
    padding: 0;
  }}
  .doc-header {{
    text-align: center;
    font-weight: bold;
    font-size: 12pt;
    margin-bottom: 20px;
    text-transform: uppercase;
    border-bottom: 2px solid #000;
    padding-bottom: 8px;
  }}
  .chapter-title {{
    font-size: 11pt;
    font-weight: bold;
    margin-top: 16px;
    margin-bottom: 8px;
  }}
  .intro-text {{
    margin-bottom: 12px;
    text-align: justify;
  }}
  table.t42-table {{
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    margin-bottom: 16px;
  }}
  table.t42-table th, table.t42-table td {{
    border: 1px solid #333;
    padding: 8px 10px;
    vertical-align: top;
    font-size: 10pt;
    line-height: 1.15;
  }}
  table.t42-table td.col-header {{
    width: 28%;
    font-weight: bold;
    background-color: #f9f9f9;
  }}
  table.t42-table td.col-content {{
    width: 72%;
  }}
  ol {{
    margin: 0;
    padding-left: 20px;
  }}
  li {{
    margin-bottom: 2px;
  }}
  p.dash-item {{
    margin: 0 0 2px 0;
    margin-left: 18pt;
    text-indent: -18pt;
  }}
</style>
</head>
<body>
  <div class="doc-header">{doc_title}</div>
  <div class="chapter-title">3. RUANG LINGKUP PENGUJIAN</div>
  <div class="intro-text">Sistem telah diuji pada tahap <i>System Integration Testing</i> (SIT) dengan rincian fungsi sebagai berikut:</div>

  <table class="t42-table">
    <tr>
      <td class="col-header">3.1. Fungsi-fungsi yang diuji</td>
      <td class="col-content">
        {h31}
      </td>
    </tr>
    <tr>
      <td class="col-header">3.2. Fungsi-fungsi yang tidak diuji</td>
      <td class="col-content">
        {h32}
      </td>
    </tr>
  </table>
</body>
</html>
"""
    return html

def export_to_pdf(output_pdf_path, items_31, items_32, doc_title="Laporan Hasil Pengujian SIT"):
    """
    Mengekspor dokumen Laporan T.4.2 ke format PDF menggunakan Microsoft Edge Headless engine
    (tersedia bawaan di Windows 10/11) dengan output A4 presisi 100%.
    """
    abs_pdf = os.path.abspath(output_pdf_path)
    base_dir = os.path.dirname(abs_pdf)
    temp_html = os.path.join(base_dir, "_temp_report_pdf.html")

    html_content = generate_t42_report_html(items_31, items_32, doc_title)
    with open(temp_html, 'w', encoding='utf-8') as f:
        f.write(html_content)

    edge_paths = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
    ]
    edge_bin = next((p for p in edge_paths if os.path.exists(p)), None)

    if edge_bin:
        cmd = [
            edge_bin,
            "--headless",
            "--disable-gpu",
            "--run-all-compositor-stages-before-draw",
            f"--print-to-pdf={abs_pdf}",
            temp_html
        ]
        try:
            res = subprocess.run(cmd, capture_output=True, timeout=30)
            if os.path.exists(abs_pdf) and os.path.getsize(abs_pdf) > 0:
                return True, f"Sukses mengekspor PDF ({os.path.getsize(abs_pdf)} bytes)"
            return False, f"Gagal mengekspor PDF via Edge: {res.stderr}"
        except Exception as e:
            return False, f"Eksepsi ekspor PDF Edge: {e}"
        finally:
            if os.path.exists(temp_html):
                try: os.remove(temp_html)
                except: pass

    # Fallback Playwright jika Edge CLI tidak ditemukan
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            page.set_content(html_content)
            page.pdf(path=abs_pdf, format="A4", margin={"top": "2.5cm", "bottom": "2.5cm", "left": "2.5cm", "right": "2.5cm"})
            browser.close()
        return True, "Sukses mengekspor PDF via Playwright"
    except Exception as err:
        return False, f"Mesin PDF tidak ditemukan: {err}"
    finally:
        if os.path.exists(temp_html):
            try: os.remove(temp_html)
            except: pass

def export_to_standalone_docx(output_path, source_name, items_31, items_32=None):
    """
    Membuat file Word DOCX mandiri baru berisi Poin 3.1 dan Poin 3.2 dengan Auto-List native Word.
    """
    if items_32 is None and isinstance(items_31, (list, tuple)) and len(items_31) == 2 and isinstance(items_31[0], list):
        items_31, items_32 = items_31

    abs_out = os.path.abspath(output_path)
    base_dir = os.path.dirname(abs_out)
    html_file = os.path.join(base_dir, "_temp_standalone.html")
    ps_file = os.path.join(base_dir, "_temp_export.ps1")

    # Bangun full HTML dengan judul 3.1 dan 3.2
    h31 = convert_items_to_html(items_31, False)
    h32 = convert_items_to_html(items_32, True)

    full_html = f"""<!DOCTYPE html>
<html><head><meta charset='utf-8'></head><body>
<div style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15;">
<p style="font-family: 'Bookman Old Style', serif; font-size: 11pt; font-weight: bold; margin-bottom: 6px;">3.1. Fungsi-fungsi yang diuji:</p>
{h31}
<br/>
<p style="font-family: 'Bookman Old Style', serif; font-size: 11pt; font-weight: bold; margin-bottom: 6px;">3.2. Fungsi-fungsi yang tidak diuji:</p>
{h32}
</div>
</body></html>
"""
    with open(html_file, 'w', encoding='utf-8') as f:
        f.write(full_html)

    ps_script = f"""$ErrorActionPreference = 'Stop'
$outputPath = "{abs_out}"
$htmlPath = "{html_file}"

$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0

try {{
    $doc = $w.Documents.Add()
    $range = $doc.Range()
    $range.InsertFile($htmlPath)
    $doc.SaveAs([ref]$outputPath)
    Write-Host "BERHASIL_EXPORT"
}} finally {{
    if ($doc) {{ $doc.Close([ref]$false) }}
    if ($w) {{ $w.Quit() }}
}}
"""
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
        for p in (html_file, ps_file):
            if os.path.exists(p):
                try: os.remove(p)
                except: pass

def main():
    parser = argparse.ArgumentParser(description="Tool Ekstrak Ruang Lingkup T.4.1 (DOCX / PDF) ke T.4.2")
    parser.add_argument("--t41", help="Path file T.4.1 (.docx diutamakan, atau .pdf)", default=None)
    parser.add_argument("--t42", help="Path file T.4.2 (DOCX)", default=None)
    parser.add_argument("--preview-only", action="store_true", help="Hanya tampilkan preview di console")
    parser.add_argument("--no-export", action="store_true", help="Jangan buat file export mandiri")
    parser.add_argument("--export-pdf", action="store_true", help="Ekspor dokumen laporan T.4.2 ke file PDF resmi (.pdf)")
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

        # Buat file export PDF mandiri
        export_pdf = os.path.join(curr_dir, f"Ruang_Lingkup_{t41_base}.pdf")
        pdf_ok, pdf_msg = export_to_pdf(export_pdf, items_31, items_32, f"Ruang Lingkup SIT - {t41_base}")
        if pdf_ok:
            print(f"[SUKSES] Dokumen export PDF berhasil dibuat: {os.path.basename(export_pdf)}")
        else:
            print(f"[WARNING] Gagal membuat export PDF: {pdf_msg}")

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
            # Jika diminta export-pdf atau auto-export PDF laporan utuh
            if args.export_pdf:
                report_pdf = os.path.join(curr_dir, f"Laporan_T42_{t41_base}.pdf")
                ok_rep, msg_rep = export_to_pdf(report_pdf, items_31, items_32, f"Laporan Hasil Pengujian SIT - {t41_base}")
                if ok_rep:
                    print(f"[SUKSES] Laporan T.4.2 format PDF berhasil diekspor: {os.path.basename(report_pdf)}")
        else:
            print(f"[GAGAL] {msg}")
    else:
        print(f"\n[INFO] Selesai. Hasil ekstraksi tersimpan di file export DOCX, PDF, dan TXT.")

if __name__ == '__main__':
    main()
