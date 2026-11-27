$htmlContent = @'
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
</head>
<body>
<h3>Option A: ul disc</h3>
<ul style="font-family: 'Bookman Old Style', serif; font-size: 10pt; list-style-type: disc;">
  <li>Pengenaan sanksi keterlambatan pelaporan;</li>
</ul>

<h3>Option B: ul with dash</h3>
<ul style="font-family: 'Bookman Old Style', serif; font-size: 10pt; list-style-type: '- ';">
  <li>Pengenaan sanksi keterlambatan pelaporan;</li>
</ul>

<h3>Option C: p with mso-list or hanging indent</h3>
<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-left: 24px; text-indent: -24px;">- &nbsp; Pengenaan sanksi keterlambatan pelaporan;</p>

<h3>Option D: ul style circle</h3>
<ul style="font-family: 'Bookman Old Style', serif; font-size: 10pt; list-style-type: circle;">
  <li>Pengenaan sanksi keterlambatan pelaporan;</li>
</ul>
</body>
</html>
'@

$testPath = Join-Path $PWD 'tests\test_bullets.html'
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
    $leftIndent = $p.Format.LeftIndent
    $firstLineIndent = $p.Format.FirstLineIndent
    Write-Host "P $idx : [ListType: $listType, ListString: '$listString', Left: $leftIndent, FirstLine: $firstLineIndent] Text: '$text'"
  }
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
