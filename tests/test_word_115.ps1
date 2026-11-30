$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$p = $doc.Paragraphs.Add()
$p.Range.Text = "Hello line spacing 1.15"
$p.LineSpacingRule = 5 # wdLineSpaceMultiple
$p.LineSpacing = 13.8  # 1.15 lines
$path = "e:\sandbox\sandbox\t41\tests\test_spacing_115.docx"
$doc.SaveAs2($path)
$doc.Close([ref]0)
$word.Quit()
Write-Host "Saved to $path"
