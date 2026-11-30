param([string]$Path = 'tests\test_step1.docx')
$testPath = Join-Path $PWD $Path
$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($testPath)
  Write-Host "Success opening $Path! Paragraphs: " $doc.Paragraphs.Count
  $doc.Close([ref]$false)
} catch {
  Write-Host "Error opening $Path : " $_.Exception.Message
} finally {
  $word.Quit([ref]$false)
}
