$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open("e:\sandbox\sandbox\t41\tests\test_spacing_out.docx")
$table = $doc.Tables.Item(1)
$cell = $table.Cell(3, 2)
$p = $cell.Range.Paragraphs.Item(1)
Write-Host "Cell 3,2 P1 -> Text: '" $p.Range.Text.Trim() "'"
Write-Host "LineSpacingRule:" $p.LineSpacingRule "(5 = wdLineSpaceMultiple)"
Write-Host "LineSpacing:" $p.LineSpacing "(13.8 pt = 1.15 lines * 12 pt)"
Write-Host "SpaceBefore:" $p.SpaceBefore
Write-Host "SpaceAfter:" $p.SpaceAfter
$doc.Close([ref]0)
$word.Quit()
