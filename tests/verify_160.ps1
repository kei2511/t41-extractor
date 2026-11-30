$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open("e:\sandbox\sandbox\t41\tests\test_spacing_160.docx")
$p = $doc.Paragraphs.Item(1)
Write-Host "P1 -> LineSpacingRule:" $p.LineSpacingRule "LineSpacing:" $p.LineSpacing "SpaceBefore:" $p.SpaceBefore "SpaceAfter:" $p.SpaceAfter
$doc.Close([ref]0)
$word.Quit()
