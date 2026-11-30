$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_apolo_final.docx'))
    $tbl = $doc.Tables.Item(3)

    # Check Cell 3.1
    $cell31 = $tbl.Cell(1, 2)
    Write-Host "=== CELL 3.1 (Fungsi yang diuji) ==="
    Write-Host "Total Paragraf: $($cell31.Range.Paragraphs.Count)"
    for ($i = 1; $i -le $cell31.Range.Paragraphs.Count; $i++) {
        $p = $cell31.Range.Paragraphs.Item($i)
        $lt = $p.Range.ListFormat.ListType
        $ls = $p.Range.ListFormat.ListString
        $t = $p.Range.Text.Trim()
        Write-Host "P $i : [ListType: $lt, Marker: '$ls'] Text: '$t'"
    }

    # Check Cell 3.2
    $cell32 = $tbl.Cell(2, 2)
    Write-Host "`n=== CELL 3.2 (Fungsi yang tidak diuji) ==="
    Write-Host "Total Paragraf: $($cell32.Range.Paragraphs.Count)"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $left = $p.Format.LeftIndent
        $first = $p.Format.FirstLineIndent
        $t = $p.Range.Text.Trim()
        Write-Host "P $i : [Left: $left, FirstLine: $first] Text: '$t'"
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
