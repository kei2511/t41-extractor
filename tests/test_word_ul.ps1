$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Add()
    $html = @'
<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<ul style="font-family: 'Bookman Old Style'; font-size: 10pt; list-style-type: disc;">
  <li>Item 1</li>
  <li>Item 2</li>
</ul>
</body></html>
'@
    $tempHtml = Join-Path $PWD 'tests\temp_ul_test.html'
    $html | Out-File -FilePath $tempHtml -Encoding utf8
    $doc.Range().InsertFile($tempHtml)
    
    Write-Host "Paragraphs count: $($doc.Paragraphs.Count)"
    for ($i = 1; $i -le $doc.Paragraphs.Count; $i++) {
        $p = $doc.Paragraphs.Item($i)
        $t = $p.Range.Text.Trim()
        if ($t) {
            $lt = $p.Range.ListFormat.ListType
            $ls = $p.Range.ListFormat.ListString
            Write-Host "P $i : ListType=$lt, Marker='$ls', Text='$t'"
        }
    }
    $doc.Close([ref]$false)
} finally {
    $w.Quit()
}
