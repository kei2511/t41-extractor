$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    Write-Host "=== 1. VERIFIKASI DOKUMEN HASIL INJEKSI T.4.2 (.docx) ==="
    $doc = $w.Documents.Open((Join-Path $PWD 'tests\test_final_t42.docx'))
    $tbl = $doc.Tables.Item(3)
    
    # Check Cell 3.1
    $cell31 = $tbl.Cell(1, 2)
    Write-Host "`n-- [Cell 3.1 - Fungsi-fungsi yang diuji] Total Paragraf: $($cell31.Range.Paragraphs.Count)"
    for ($i = 1; $i -le [Math]::Min(12, $cell31.Range.Paragraphs.Count); $i++) {
        $p = $cell31.Range.Paragraphs.Item($i)
        $lt = $p.Range.ListFormat.ListType
        $ls = $p.Range.ListFormat.ListString
        $t = $p.Range.Text.Trim()
        Write-Host "P $i : [ListType: $lt, Marker: '$ls'] Text: '$t'"
    }

    # Check Cell 3.2
    $cell32 = $tbl.Cell(2, 2)
    Write-Host "`n-- [Cell 3.2 - Fungsi-fungsi yang tidak diuji] Total Paragraf: $($cell32.Range.Paragraphs.Count)"
    for ($i = 1; $i -le $cell32.Range.Paragraphs.Count; $i++) {
        $p = $cell32.Range.Paragraphs.Item($i)
        $left = $p.Format.LeftIndent
        $first = $p.Format.FirstLineIndent
        $t = $p.Range.Text.Trim()
        Write-Host "P $i : [Left: $left, FirstLine: $first] Text: '$t'"
    }
    $doc.Close([ref]$false)

    Write-Host "`n=== 2. VERIFIKASI DOKUMEN EKSPOR MANDIRI (.docx) ==="
    $docExport = $w.Documents.Open((Join-Path $PWD 'Ruang_Lingkup_T.4.1 Rencana SIT SikapiUangmu Modul Edukasi dan Duta Litera-.docx'))
    Write-Host "-- Total Paragraf Dokumen Ekspor: $($docExport.Paragraphs.Count)"
    for ($i = 1; $i -le [Math]::Min(15, $docExport.Paragraphs.Count); $i++) {
        $p = $docExport.Paragraphs.Item($i)
        $lt = $p.Range.ListFormat.ListType
        $ls = $p.Range.ListFormat.ListString
        $t = $p.Range.Text.Trim()
        Write-Host "P $i : [ListType: $lt, Marker: '$ls'] Text: '$t'"
    }
    $docExport.Close([ref]$false)

} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
