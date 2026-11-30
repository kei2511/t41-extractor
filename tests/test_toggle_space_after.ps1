$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$sel = $word.Selection
$sel.TypeText("Line 1`nLine 2")
# Set SpaceAfter to 0
$doc.Paragraphs.Item(1).SpaceAfter = 0
Write-Host "When SpaceAfter is 0: SpaceAfter=" $doc.Paragraphs.Item(1).SpaceAfter

# When SpaceAfter is 8:
$doc.Paragraphs.Item(1).SpaceAfter = 8
Write-Host "When SpaceAfter is 8: SpaceAfter=" $doc.Paragraphs.Item(1).SpaceAfter

$doc.Close([ref]0)
$word.Quit()
