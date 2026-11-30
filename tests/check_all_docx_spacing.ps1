$word = New-Object -ComObject Word.Application
$word.Visible = $false
$docs = Get-ChildItem "*.docx" -Exclude "~*"
foreach ($d in $docs) {
    Write-Host "=== Document: " $d.Name "==="
    try {
        $doc = $word.Documents.Open($d.FullName, $false, $true)
        for ($t = 1; $t -le [Math]::Min(3, $doc.Tables.Count); $t++) {
            $tbl = $doc.Tables.Item($t)
            for ($r = 1; $r -le [Math]::Min(4, $tbl.Rows.Count); $r++) {
                $c = $tbl.Cell($r, 2)
                if ($c.Range.Paragraphs.Count -gt 0) {
                    $p = $c.Range.Paragraphs.Item(1)
                    Write-Host "  T$t R$r P1: LineSpacingRule=" $p.LineSpacingRule "LineSpacing=" $p.LineSpacing "SpaceBefore=" $p.SpaceBefore "SpaceAfter=" $p.SpaceAfter
                }
            }
        }
        $doc.Close([ref]0)
    } catch {
        Write-Host "  Error opening: " $_.Exception.Message
    }
}
$word.Quit()
