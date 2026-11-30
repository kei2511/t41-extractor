$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    $doc = $w.Documents.Add()
    $p = $doc.Paragraphs.Add()
    $p.Range.Text = "Halo Dunia PDF"
    $pdf = Join-Path $PWD 'tests\test_add.pdf'
    Write-Host "Exporting new doc..."
    $doc.ExportAsFixedFormat($pdf, 17, $false, 0, 0, 1, 1, 0, $false, $false, 0, $false, $false, $false)
    Write-Host "Exported!"
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
