$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$p = $doc.Paragraphs.Add()
$p.Range.Text = "Hello"
# Check normal defaults
Write-Host "Normal Paragraph -> SpaceBefore:" $p.SpaceBefore "SpaceAfter:" $p.SpaceAfter "LineSpacingRule:" $p.LineSpacingRule "LineSpacing:" $p.LineSpacing
$doc.Close([ref]0)
$word.Quit()
