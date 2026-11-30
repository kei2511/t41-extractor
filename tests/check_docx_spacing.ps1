$word = New-Object -ComObject Word.Application
$word.Visible = $false
$files = Get-ChildItem "tests\*apolo*.docx", "*T.4.2*.docx" -ErrorAction SilentlyContinue
foreach ($f in $files) {
    $doc = $word.Documents.Open($f.FullName)
    $table = $doc.Tables.Item(1)
    # Check paragraph 1 in table
    $cell = $table.Cell(3, 2)
    $p = $cell.Range.Paragraphs.Item(1)
    Write-Host $f.Name "Cell 3,2 P1 -> LineSpacingRule:" $p.LineSpacingRule "LineSpacing:" $p.LineSpacing "SpaceBefore:" $p.SpaceBefore "SpaceAfter:" $p.SpaceAfter
    $doc.Close([ref]0)
}
$word.Quit()
