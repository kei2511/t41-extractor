$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak'))
    $tbl = $doc.Tables.Item(3)
    $cell32 = $tbl.Cell(2, 2)
    Write-Host "Original Cell 3.2 paragraphs:"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $t = $p.Range.Text.Trim()
        $lt = $p.Range.ListFormat.ListType
        $ls = $p.Range.ListFormat.ListString
        Write-Host "P $i : ListType=$lt, Marker='$ls', Text='$t'"
    }
    $doc.Close([ref]$false)
} finally {
    $w.Quit()
}
