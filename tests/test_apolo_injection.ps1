$docPath = Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak'
$outPath = Join-Path $PWD 'tests\test_apolo_result.docx'
Copy-Item $docPath $outPath -Force

$html31 = @'
<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<ol style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Fungsi <i>Input</i>
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Unggah <i>File</i> Laporan;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Konfigurasi <i>default</i> batas waktu; dan</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Konfigurasi Parameter Absensi.</li>
    </ol>
  </li>
  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Fungsi Proses
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Cek dan unggah <i>file</i>;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Unduh aplikasi <i>client</i>;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Validasi Laporan;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;"><i>Generate</i> Absensi;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Sistem <i>Storage</i>; dan</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;"><i>Log Activity</i>.</li>
    </ol>
  </li>
  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Fungsi <i>Output</i>
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Unduh dokumen;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Tanda Terima Penyampaian Pelaporan;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Status Hasil Validasi pada Aplikasi <i>Client</i>;</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Monitoring Absensi Pelaporan; dan</li>
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;"><i>View</i> / unduh laporan yang telah di-unggah untuk periode berjalan.</li>
    </ol>
  </li>
</ol>
</body></html>
'@

$path31 = Join-Path $PWD 'tests\temp_apolo_31.html'
$html31 | Out-File -FilePath $path31 -Encoding utf8

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($outPath)
  $tbl = $doc.Tables.Item(3)
  $cell31 = $tbl.Cell(1, 2)
  $cell31.Range.Delete()
  $cell31.Range.InsertFile($path31)
  
  $lastP = $cell31.Range.Paragraphs.Last
  if ($lastP.Range.Text.Trim() -eq '' -and $cell31.Range.Paragraphs.Count -gt 1) {
    $lastP.Range.ListFormat.RemoveNumbers()
    $lastP.Range.Delete()
  }

  $doc.Save()
  Write-Host "Injection succeeded!"
  Write-Host "Cell 3.1 Paragraphs Count: $($cell31.Range.Paragraphs.Count)"
  for ($i = 1; $i -le $cell31.Range.Paragraphs.Count; $i++) {
    $p = $cell31.Range.Paragraphs.Item($i)
    $lt = $p.Range.ListFormat.ListType
    $ls = $p.Range.ListFormat.ListString
    $t = $p.Range.Text.Trim()
    Write-Host "P $i : [ListType: $lt, Marker: '$ls'] Text: '$t'"
  }
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
