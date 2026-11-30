$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open("e:\sandbox\sandbox\t41\tests\test_spacing_applied.docx")
$table = $doc.Tables.Item(1)
$cell = $table.Cell(3, 2)
foreach ($p in $cell.Range.Paragraphs) {
    $txt = $p.Range.Text.Trim()
    if ($txt.Length -gt 0) {
        Write-Host "P: '$txt' -> LineSpacingRule:" $p.LineSpacingRule "LineSpacing:" $p.LineSpacing "SpaceBefore:" $p.SpaceBefore "SpaceAfter:" $p.SpaceAfter
    }
}
$doc.Close([ref]0)
$word.Quit()
