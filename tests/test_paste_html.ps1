$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()

# Test HTML 1: line-height: 1.15;
$html1 = "<html><body><p style=""font-family: 'Bookman Old Style'; font-size: 10pt; line-height: 1.15;"">Test line-height 1.15</p></body></html>"
Set-Clipboard -Value $html1

# Paste into Word
$selection = $word.Selection
# Insert via DataObject / Clipboard
$selection.Paste()
$p1 = $doc.Paragraphs.Item(1)
Write-Host "P1 LineSpacingRule:" $p1.LineSpacingRule "LineSpacing:" $p1.LineSpacing

# Let's test what Word COM says when LineSpacingRule is wdLineSpaceMultiple (5)
# wdLineSpaceSingle = 0
# wdLineSpace1pt5 = 1
# wdLineSpaceDouble = 2
# wdLineSpaceMultiple = 5

$doc.Close([ref]0)
$word.Quit()
