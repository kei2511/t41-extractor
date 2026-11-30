$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
$p = $doc.Paragraphs.Add()
$p.Range.Text = "Hello Normal"
$doc.SaveAs2("e:\sandbox\sandbox\t41\tests\test_normal_default.docx")
$doc.Close([ref]0)
$word.Quit()
