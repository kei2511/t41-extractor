$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_js_bullet_dash.docx'))
    $tbl = $doc.Tables.Item(3)
    $cell32 = $tbl.Cell(2, 2)
    Write-Host "=== VERIFIKASI OPENXML NATIVE AUTO-LIST BULLET DASH CELL 3.2 ==="
    Write-Host "Total Paragraf: $($cell32.Range.Paragraphs.Count)"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $t = $p.Range.Text.Trim()
        if ($t) {
            $lt = $p.Range.ListFormat.ListType
            $ls = $p.Range.ListFormat.ListString
            Write-Host "P $i : [ListType: $lt, Marker: '$ls'] Text: '$t'"
        }
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
