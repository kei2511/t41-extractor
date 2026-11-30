$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_raw_replace.docx'))
    $tbl = $doc.Tables.Item(3)
    $cell = $tbl.Cell(1, 2)
    Write-Host "Paragraphs count:" $cell.Range.Paragraphs.Count
    for ($i = 1; $i -le $cell.Range.Paragraphs.Count; $i++) {
        $p = $cell.Range.Paragraphs.Item($i)
        Write-Host "P $i : [ListType: $($p.Range.ListFormat.ListType), '$($p.Range.ListFormat.ListString)'] Text: '$($p.Range.Text.Trim())'"
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
