$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open("e:\sandbox\sandbox\t41\tests\test_apolo_final.docx")
Write-Host "Tables count: " $doc.Tables.Count
for ($t = 1; $t -le $doc.Tables.Count; $t++) {
    $tbl = $doc.Tables.Item($t)
    Write-Host "Table $t has rows: " $tbl.Rows.Count
    for ($r = 1; $r -le $tbl.Rows.Count; $r++) {
        $c1 = $tbl.Cell($r, 1).Range.Text.Trim()
        Write-Host "T$t R$r C1: '$c1'"
        if ($c1 -like "*diuji*") {
            $c2 = $tbl.Cell($r, 2)
            for ($k = 1; $k -le [Math]::Min(3, $c2.Range.Paragraphs.Count); $k++) {
                $p = $c2.Range.Paragraphs.Item($k)
                Write-Host "   P${k}: LineSpacingRule=" $p.LineSpacingRule "LineSpacing=" $p.LineSpacing "SpaceBefore=" $p.SpaceBefore "SpaceAfter=" $p.SpaceAfter
            }
        }
    }
}
$doc.Close([ref]0)
$word.Quit()
