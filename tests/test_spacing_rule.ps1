$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$p = $doc.Paragraphs.Add()
$p.Range.Text = "Paragraph 1"
# Set to 1.15
$p.LineSpacingRule = 5
$p.LineSpacing = 13.8 # 1.15 lines * 12 pt
$p.SpaceBefore = 0
$p.SpaceAfter = 0

Write-Host "LineSpacingRule:" $p.LineSpacingRule
Write-Host "LineSpacing:" $p.LineSpacing
Write-Host "SpaceBefore:" $p.SpaceBefore
Write-Host "SpaceAfter:" $p.SpaceAfter

$doc.SaveAs2("e:\sandbox\sandbox\t41\tests\test_line_115_clean.docx")
$doc.Close([ref]0)
$word.Quit()
