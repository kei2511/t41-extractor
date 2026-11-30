import sys, os, re
sys.path.insert(0, os.path.abspath('.'))
from ekstrak_t41_ke_t42 import (
    parse_scope_1_2_from_tokens,
    format_puebi_and_foreign_text,
    convert_items_to_html,
    inject_to_t42_docx
)

print("=== 1. TEST SUBBAB 1.2 SPLITTING & EXTRACTION ===")
# Simulasi tokens dari PDF APOLO di mana 1.2 berisi nomor berurutan
tokens_apolo_12 = [
    "1.2.", "Fungsi-fungsi", "yang", "tidak", "diuji",
    "1.", "Pengenaan", "sanksi", "keterlambatan", "pelaporan",
    "2.", "Permohonan", "Hak", "Akses", "ARO", "APOLO",
    "2.", "Aspek", "Pendukung"
]

items_32 = parse_scope_1_2_from_tokens(tokens_apolo_12)
items_32 = [format_puebi_and_foreign_text(it) for it in items_32]

print(f"Total item 3.2 terekstrak: {len(items_32)}")
for i, it in enumerate(items_32):
    print(f"  Item {i+1}: {it}")

# Validasi tidak ada angka manual '1.' atau '2.' di dalam teks
for it in items_32:
    assert not re.match(r'^-?\s*\d+[\.\)]', it), f"Error: Masih ada penomoran angka: {it}"
    assert it.startswith('- '), f"Error: Harus diawali '- ': {it}"

print("-> Ekstraksi & awalan strip '-' sukses!")

print("\n=== 2. TEST HTML CONVERSION FOR TAB 3.2 & WORD CLIPBOARD ===")
html_32 = convert_items_to_html(items_32, is_section_32=True)
print(html_32[:300] + "...")

# Validasi HTML ber-hanging indent dan berawalan '- &nbsp; '
assert "margin-left: 18pt; text-indent: -18pt;" in html_32
assert "- &nbsp;" in html_32
assert "<i>existing</i>" in html_32
assert "<i>User Acceptance Test</i>" in html_32
print("-> Format HTML Hanging Indent & Italic istilah asing sukses!")

print("\n=== 3. TEST INJEKSI DOCX T.4.2 ===")
import shutil
src_template = os.path.abspath('Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak')
target_docx = os.path.abspath('tests/test_apolo_32_verified.docx')
shutil.copyfile(src_template, target_docx)
items_31 = [
    "Fungsi Input",
    "Unggah File Laporan;",
    "Konfigurasi default batas waktu;",
    "Konfigurasi Parameter Absensi.",
    "Fungsi Proses",
    "Cek dan unggah file;",
    "Unduh aplikasi client;",
    "Validasi Laporan;",
    "Generate Absensi;",
    "Sistem Storage;",
    "Log Activity.",
    "Fungsi Output",
    "Unduh dokumen;",
    "Tanda Terima Penyampaian Pelaporan;",
    "Status Hasil Validasi pada Aplikasi Client;",
    "Monitoring Absensi Pelaporan; dan",
    "View / unduh laporan yang telah di-unggah untuk periode berjalan."
]

ok, msg = inject_to_t42_docx(target_docx, items_31, items_32)
print("Inject status:", ok, "| msg:", msg)
assert ok, "Injeksi DOCX gagal!"
