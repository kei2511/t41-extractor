import sys, os
sys.path.insert(0, os.path.abspath('.'))
from ekstrak_t41_ke_t42 import inject_to_t42_docx

items_apolo_31 = [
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

items_apolo_32 = [
    "- Pengenaan sanksi keterlambatan pelaporan;",
    "- Permohonan Hak Akses ARO APOLO;",
    "- Fungsi existing yang tidak terdampak tidak diuji; dan",
    "- Validitas data akan diuji pada User Acceptance Test (UAT)."
]

t42_target = os.path.abspath('tests/test_apolo_final.docx')
success, msg = inject_to_t42_docx(t42_target, items_apolo_31, items_apolo_32)
print("Inject success:", success, "| msg:", msg)
