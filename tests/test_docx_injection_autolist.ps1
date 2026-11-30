$testPath = Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx'
$outPath = Join-Path $PWD 'tests\test_injected_autolist.docx'
Copy-Item $testPath $outPath -Force

# Generate HTML files for 3.1 and 3.2 separately
$html31 = @'
<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<ol style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Fungsi <i>Input</i>
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Unggah <i>file</i> pelaporan;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Konfigurasi <i>default</i> batas waktu;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Konfigurasi Parameter Absensi; dan</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;"><i>Input</i> nomor surat/referensi.</li>
    </ol>
  </li>
  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Fungsi Proses
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Cek dan unggah <i>file</i>;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Unduh aplikasi <i>client</i>;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Validasi Laporan; dan</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Sistem <i>Storage</i>.</li>
    </ol>
  </li>
</ol>
</body></html>
'@

$html32 = @'
<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">- &nbsp; Pengenaan sanksi keterlambatan pelaporan;</p>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">- &nbsp; Permohonan Hak Akses ARO APOLO;</p>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">- &nbsp; Fungsi <i>existing</i> yang tidak terdampak tidak diuji; dan</p>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">- &nbsp; Validitas data akan diuji pada <i>User Acceptance Test</i> (UAT).</p>
</body></html>
'@

$path31 = Join-Path $PWD 'tests\temp_31.html'
$path32 = Join-Path $PWD 'tests\temp_32.html'
$html31 | Out-File -FilePath $path31 -Encoding utf8
$html32 | Out-File -FilePath $path32 -Encoding utf8

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($outPath)
  $tbl = $doc.Tables.Item(3)
  
  # Row 1: 3.1
  $cell31 = $tbl.Cell(1, 2)
  $cell31.Range.Delete()
  $cell31.Range.InsertFile($path31)

  # Row 2: 3.2
  $cell32 = $tbl.Cell(2, 2)
  $cell32.Range.Delete()
  $cell32.Range.InsertFile($path32)

  $doc.Save()
  Write-Host "Injection into DOCX succeeded!"

  # Inspect cell 3.1
  Write-Host "`nCell 3.1 Paragraphs: " $cell31.Range.Paragraphs.Count
  for ($i = 1; $i -le $cell31.Range.Paragraphs.Count; $i++) {
    $p = $cell31.Range.Paragraphs.Item($i)
    $listType = $p.Range.ListFormat.ListType
    $listStr = $p.Range.ListFormat.ListString
    $t = $p.Range.Text.Trim()
    Write-Host "P $i : [ListType: $listType, '$listStr'] Text: '$t'"
  }

  # Inspect cell 3.2
  Write-Host "`nCell 3.2 Paragraphs: " $cell32.Range.Paragraphs.Count
  for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
    $p = $cell32.Range.Paragraphs.Item($i)
    $left = $p.Format.LeftIndent
    $first = $p.Format.FirstLineIndent
    $t = $p.Range.Text.Trim()
    Write-Host "P $i : [Left: $left, FirstLine: $first] Text: '$t'"
  }

  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
