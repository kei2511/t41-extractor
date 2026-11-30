$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_apolo_32_verified.docx'))
    $tbl = $doc.Tables.Item(3)
    $cell32 = $tbl.Cell(2, 2)
    Write-Host "=== VERIFIKASI CELL 3.2 DENGAN WORD COM ==="
    Write-Host "Total Paragraf: $($cell32.Range.Paragraphs.Count)"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $t = $p.Range.Text.Trim()
        if ($t -eq '') { continue }
        $lt = $p.Range.ListFormat.ListType
        $left = $p.Format.LeftIndent
        $first = $p.Format.FirstLineIndent
        Write-Host "P $i : [ListType: $lt, Left: $left, FirstLine: $first] Text: '$t'"
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
