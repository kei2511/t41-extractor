$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$sel = $word.Selection
$sel.TypeText("Line 1`nLine 2")
$sel.Paragraphs.SpaceAfter = 0

# Execute the built-in command
# wdCommand = 1184 (SpaceAfter) or similar? Or let's test ParagraphFormat
# In Word, when Normal style has 8pt, what does standard Word 365 default to?
# Earlier we ran test_word_default_spacing.ps1 and Word.Documents.Add() gave:
# SpaceBefore: 0
# SpaceAfter: 8
# LineSpacingRule: 5 (Multiple)
# LineSpacing: 13.9 (1.15)
Write-Host "Normal Paragraph -> SpaceBefore:" $doc.Paragraphs.Item(1).SpaceBefore "SpaceAfter:" $doc.Paragraphs.Item(1).SpaceAfter

$doc.Close([ref]0)
$word.Quit()
