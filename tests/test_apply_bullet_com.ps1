$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_apolo_32_verified.docx'))
    $tbl = $doc.Tables.Item(3)
    $cell32 = $tbl.Cell(2, 2)
    
    # Bersihkan teks '- ' manual dari setiap paragraf
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $txt = $p.Range.Text
        if ($txt -match '^\s*-\s+') {
            $newTxt = $txt -replace '^\s*-\s+', ''
            $p.Range.Text = $newTxt
        }
    }
    
    # Terapkan Bullet Gallery dengan format '-'
    $gallery = $w.ListGalleries.Item(1) # wdBulletGallery
    $lt = $gallery.ListTemplates.Item(1)
    $lt.ListLevels.Item(1).NumberFormat = "-"
    $lt.ListLevels.Item(1).Font.Name = "Bookman Old Style"
    $lt.ListLevels.Item(1).Font.Size = 10
    
    $cell32.Range.ListFormat.ApplyListTemplate($lt)
    
    Write-Host "Hasil penerapan Word Auto-List Bullet Dash pada Cell 3.2:"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $t = $p.Range.Text.Trim()
        if ($t) {
            $ltVal = $p.Range.ListFormat.ListType
            $ls = $p.Range.ListFormat.ListString
            Write-Host "P $i : [ListType: $ltVal, Marker: '$ls'] Text: '$t'"
        }
    }
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
