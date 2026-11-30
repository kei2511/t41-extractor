$docx = Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak'
$pdf = Join-Path $PWD 'tests\test_template.pdf'
$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0
try {
    $doc = $w.Documents.Open($docx)
    Write-Host "Doc opened. Exporting to PDF..."
    $doc.ExportAsFixedFormat($pdf, 17)
    Write-Host "Doc exported!"
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
