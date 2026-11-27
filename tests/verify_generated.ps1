$testPath = Join-Path $PWD 'tests\test_generated_auto_list.html'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($testPath)
  Write-Host "Total paragraphs:" $doc.Paragraphs.Count
  for ($idx = 1; $idx -le $doc.Paragraphs.Count; $idx++) {
    $p = $doc.Paragraphs.Item($idx)
    $listFormat = $p.Range.ListFormat
    $listType = $listFormat.ListType
    $listString = $listFormat.ListString
    $text = $p.Range.Text.Trim()
    $left = $p.Format.LeftIndent
    $first = $p.Format.FirstLineIndent
    Write-Host "P $idx : [List: $listType, '$listString', Left: $left, FirstLine: $first] Text: '$text'"
  }
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
