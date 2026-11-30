$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open("e:\sandbox\sandbox\t41\tests\test_apolo_final.docx")
$table = $doc.Tables.Item(1)
for ($r = 1; $r -le $table.Rows.Count; $r++) {
    $title = $table.Cell($r, 1).Range.Text.Trim()
    if ($title -match "diuji") {
        $c = $table.Cell($r, 2)
        Write-Host "=== Cell $r : $title ==="
        for ($p = 1; $p -le [Math]::Min(3, $c.Range.Paragraphs.Count); $p++) {
            $pObj = $c.Range.Paragraphs.Item($p)
            Write-Host "P${p}: '" $pObj.Range.Text.Trim() "' -> LineSpacingRule:" $pObj.LineSpacingRule "LineSpacing:" $pObj.LineSpacing "SpaceBefore:" $pObj.SpaceBefore "SpaceAfter:" $pObj.SpaceAfter
        }
    }
}
$doc.Close([ref]0)
$word.Quit()
