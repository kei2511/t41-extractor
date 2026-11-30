$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_bullet_dash_autolist.docx'))
    $tbl = $doc.Tables.Item(3)
    $cell32 = $tbl.Cell(2, 2)
    Write-Host "=== VERIFIKASI WORD AUTO-LIST DI CELL 3.2 ==="
    Write-Host "Total Paragraf: $($cell32.Range.Paragraphs.Count)"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $lt = $p.Range.ListFormat.ListType
        $ls = $p.Range.ListFormat.ListString
        $left = $p.Format.LeftIndent
        $first = $p.Format.FirstLineIndent
        $t = $p.Range.Text.Trim()
        Write-Host "P $i : [ListType: $lt, BulletMarker: '$ls', Left: $left, FirstLine: $first] Text: '$t'"
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
