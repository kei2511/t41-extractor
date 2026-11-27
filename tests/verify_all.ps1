$files = @('tests\out_user.html', 'tests\out_sigap.html', 'tests\out_sikapi.html')
$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  foreach ($f in $files) {
    $full = Join-Path $PWD $f
    $doc = $word.Documents.Open($full)
    Write-Host "`n==================== FILE: $f ===================="
    Write-Host "Total paragraphs: " $doc.Paragraphs.Count
    for ($idx = 1; $idx -le $doc.Paragraphs.Count; $idx++) {
      $p = $doc.Paragraphs.Item($idx)
      $listFormat = $p.Range.ListFormat
      $listType = $listFormat.ListType
      $listString = $listFormat.ListString
      $text = $p.Range.Text.Trim()
      Write-Host "P $idx : [List: $listType, '$listString'] Text: '$text'"
    }
    $doc.Close([ref]$false)
  }
} finally {
  $word.Quit([ref]$false)
}
