$testPath = Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx'
$htmlPath = Join-Path $PWD 'tests\test_table_paste.html'
$outPath = Join-Path $PWD 'tests\test_insert_file.docx'

Copy-Item $testPath $outPath -Force

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($outPath)
  $tbl = $doc.Tables.Item(3)
  $cell = $tbl.Cell(1, 2)
  $cell.Range.Delete()
  $cell.Range.InsertFile((Join-Path $PWD 'tests\out_user.html'))
  
  Write-Host "InsertFile succeeded! Total cell paragraphs: " $cell.Range.Paragraphs.Count
  for ($idx = 1; $idx -le [Math]::Min(10, $cell.Range.Paragraphs.Count); $idx++) {
    $p = $cell.Range.Paragraphs.Item($idx)
    $listFormat = $p.Range.ListFormat
    $listType = $listFormat.ListType
    $listString = $listFormat.ListString
    $text = $p.Range.Text.Trim()
    Write-Host "P $idx : [ListType: $listType, '$listString'] Text: '$text'"
  }
  $doc.Save()
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
