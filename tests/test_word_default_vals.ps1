$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$p = $doc.Paragraphs.Add()
$p.Range.Text = "Line"
# Word Normal default
Write-Host "Default SpaceAfter in Word:" $p.SpaceAfter
Write-Host "Default SpaceBefore in Word:" $p.SpaceBefore
Write-Host "Default LineSpacing:" $p.LineSpacing
Write-Host "Default LineSpacingRule:" $p.LineSpacingRule
$doc.Close([ref]0)
$word.Quit()
