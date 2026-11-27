$htmlContent = @'
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
</head>
<body>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 4px 0 2px 0;"><i>Input</i>:</p>
<ol style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
  <li>Input data terkait <i>joint audit</i> pada menu Hasil Pengawasan;</li>
  <li>Input data pada Modul Hasil Pengawasan...;</li>
</ol>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 4px 0 2px 0;">Proses:</p>
<ol style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">
  <li>Penarikan data dari MDM ke SIGAP...;</li>
  <li>Validasi minimal pengisian angka...;</li>
</ol>
</body>
</html>
'@

$testPath = Join-Path $PWD 'tests\test_category_headers.html'
$htmlContent | Out-File -FilePath $testPath -Encoding utf8

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($testPath)
  for ($idx = 1; $idx -le $doc.Paragraphs.Count; $idx++) {
    $p = $doc.Paragraphs.Item($idx)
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
