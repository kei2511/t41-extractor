$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Add()
    $p1 = $doc.Paragraphs.Add()
    $p1.Range.Text = "Baris 1"
    $p2 = $doc.Paragraphs.Add()
    $p2.Range.Text = "Baris 2"
    
    $gallery = $w.ListGalleries.Item(1) # wdBulletGallery
    $lt = $gallery.ListTemplates.Item(1)
    $lvl = $lt.ListLevels.Item(1)
    $lvl.NumberFormat = "-"
    
    $doc.Content.ListFormat.ApplyListTemplate($lt)
    for ($i = 1; $i -le $doc.Paragraphs.Count; $i++) {
        $p = $doc.Paragraphs.Item($i)
        $t = $p.Range.Text.Trim()
        if ($t) {
            Write-Host "P $i : ListType=$($p.Range.ListFormat.ListType), Marker='$($p.Range.ListFormat.ListString)', Text='$t'"
        }
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
