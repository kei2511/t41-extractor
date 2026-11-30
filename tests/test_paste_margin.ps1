$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()

$html = "<html><body><p style=""font-family: 'Bookman Old Style'; font-size: 10pt; line-height: 1.15; margin: 0 0 8pt 0;"">Test paragraph with 8pt after</p></body></html>"
Set-Clipboard -Value $html

$selection = $word.Selection
$selection.Paste()
$p = $doc.Paragraphs.Item(1)
Write-Host "P1 -> LineSpacingRule:" $p.LineSpacingRule "LineSpacing:" $p.LineSpacing "SpaceBefore:" $p.SpaceBefore "SpaceAfter:" $p.SpaceAfter

$doc.Close([ref]0)
$word.Quit()
