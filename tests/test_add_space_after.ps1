$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$p = $doc.Paragraphs.Add()
$p.Range.Text = "Testing Add Space After"
$p.SpaceAfter = 0
Write-Host "Initial SpaceAfter:" $p.SpaceAfter

# Now simulate Word adding space after paragraph
# In Word COM, there isn't a direct 'AddSpaceAfter' method, but let's see what Word sets when using default:
# If you set SpaceAfter = 8 or SpaceAfter = 6, does Word show 'Remove Space After Paragraph'?
$p.SpaceAfter = 8
Write-Host "Set to 8 -> SpaceAfter:" $p.SpaceAfter
$p.SpaceAfter = 6
Write-Host "Set to 6 -> SpaceAfter:" $p.SpaceAfter
$p.SpaceAfter = 4
Write-Host "Set to 4 -> SpaceAfter:" $p.SpaceAfter
$doc.Close([ref]0)
$word.Quit()
