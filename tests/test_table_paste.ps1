$htmlContent = @'
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
</head>
<body>
<table border="1">
<tr>
  <td>Ruang Lingkup</td>
  <td>
    <ol style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
      <li>Fungsi <i>Input</i>
        <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
          <li>Unggah <i>file</i> pelaporan;</li>
          <li>Konfigurasi <i>default</i> batas waktu;</li>
          <li>Konfigurasi Parameter Absensi; dan</li>
          <li><i>Input</i> nomor surat/referensi.</li>
        </ol>
      </li>
      <li>Fungsi Proses
        <ol type="a" style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
          <li>Cek dan unggah <i>file</i>;</li>
          <li>Unduh aplikasi <i>client</i>;</li>
          <li>Validasi Laporan; dan</li>
          <li>Sistem <i>Storage</i>.</li>
        </ol>
      </li>
    </ol>
  </td>
</tr>
</table>
</body>
</html>
'@

$testPath = Join-Path $PWD 'tests\test_table_paste.html'
$htmlContent | Out-File -FilePath $testPath -Encoding utf8

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($testPath)
  $tbl = $doc.Tables.Item(1)
  $cell = $tbl.Cell(1, 2)
  Write-Host "Cell Paragraphs: " $cell.Range.Paragraphs.Count
  for ($idx = 1; $idx -le $cell.Range.Paragraphs.Count; $idx++) {
    $p = $cell.Range.Paragraphs.Item($idx)
    $listFormat = $p.Range.ListFormat
    $listType = $listFormat.ListType
    $listString = $listFormat.ListString
    $text = $p.Range.Text.Trim()
    Write-Host "P $idx : [ListType: $listType, ListString: '$listString'] Text: '$text'"
  }
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
