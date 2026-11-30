$docPath = Join-Path $PWD 'tests\test_apolo_final.docx'
$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open($docPath)
    $cell = $doc.Tables.Item(3).Cell(1, 2)
    Write-Host "Count before:" $cell.Range.Paragraphs.Count
    while ($cell.Range.Paragraphs.Count -gt 1 -and $cell.Range.Paragraphs.Last.Range.Text.Trim() -eq "") {
        $p = $cell.Range.Paragraphs.Last
        $p.Range.ListFormat.RemoveNumbers()
        $p.Range.Delete()
    }
    Write-Host "Count after:" $cell.Range.Paragraphs.Count
    $doc.Save()
    $doc.Close([ref]$false)
} finally {
    $w.Quit()
}
