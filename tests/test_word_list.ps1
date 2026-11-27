$htmlContent = @'
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
body { font-family: 'Bookman Old Style', serif; font-size: 10pt; }
ol { margin-top: 0; margin-bottom: 0; padding-left: 20px; font-family: 'Bookman Old Style', serif; font-size: 10pt; }
li { margin-bottom: 2px; font-family: 'Bookman Old Style', serif; font-size: 10pt; }
ul { margin-top: 0; margin-bottom: 0; padding-left: 20px; font-family: 'Bookman Old Style', serif; font-size: 10pt; }
</style>
</head>
<body>
<ol style="font-family: 'Bookman Old Style', serif; font-size: 10pt;">
  <li>Fungsi <i>Input</i>
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt;">
      <li>Unggah <i>file</i> pelaporan;</li>
      <li>Konfigurasi <i>default</i> batas waktu;</li>
      <li>Konfigurasi Parameter Absensi; dan</li>
      <li><i>Input</i> nomor surat/referensi.</li>
    </ol>
  </li>
  <li>Fungsi Proses
    <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt;">
      <li>Cek dan unggah <i>file</i>;</li>
      <li>Unduh aplikasi <i>client</i>;</li>
      <li>Validasi Laporan; dan</li>
      <li>Sistem <i>Storage</i>.</li>
    </ol>
  </li>
</ol>
<ul style="font-family: 'Bookman Old Style', serif; font-size: 10pt; list-style-type: disc;">
  <li>Pengenaan sanksi keterlambatan pelaporan;</li>
  <li>Permohonan Hak Akses ARO APOLO;</li>
  <li>Fungsi <i>existing</i> yang tidak terdampak tidak diuji; dan</li>
  <li>Validitas data akan diuji pada <i>User Acceptance Test</i> (UAT).</li>
</ul>
</body>
</html>
'@

$testPath = Join-Path $PWD 'tests\test_word_list.html'
$htmlContent | Out-File -FilePath $testPath -Encoding utf8

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($testPath)
  Write-Host "Document opened successfully. Total paragraphs: " $doc.Paragraphs.Count
  for ($idx = 1; $idx -le $doc.Paragraphs.Count; $idx++) {
    $p = $doc.Paragraphs.Item($idx)
    $listFormat = $p.Range.ListFormat
    $listType = $listFormat.ListType
    $listString = $listFormat.ListString
    $text = $p.Range.Text.Trim()
    $fontName = $p.Range.Font.Name
    $fontSize = $p.Range.Font.Size
    Write-Host "P $idx : [ListType: $listType, ListString: '$listString', Font: $fontName $fontSize pt] Text: '$text'"
  }
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
