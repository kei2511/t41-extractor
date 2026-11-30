$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open("e:\sandbox\sandbox\t41\tests\test_spacing_160.docx")
$p = $doc.Paragraphs.Item(1)
Write-Host "P1 Text: '" $p.Range.Text.Trim() "'"
Write-Host "LineSpacingRule:" $p.LineSpacingRule "(5 = wdLineSpaceMultiple 1.15)"
Write-Host "LineSpacing:" $p.LineSpacing
Write-Host "SpaceBefore:" $p.SpaceBefore "(0 = Add Space Before Paragraph)"
Write-Host "SpaceAfter:" $p.SpaceAfter "(8 = Remove Space After Paragraph)"
$doc.Close([ref]0)
$word.Quit()
