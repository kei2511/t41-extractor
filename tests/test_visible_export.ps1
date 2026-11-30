$docx = Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak'
$pdf = Join-Path $PWD 'tests\test_visible_export.pdf'
$w = New-Object -ComObject Word.Application
$w.Visible = $true
try {
    $doc = $w.Documents.Open($docx)
    Write-Host "Calling ExportAsFixedFormat..."
    $doc.ExportAsFixedFormat($pdf, 17, $false, 0, 0, 1, 1, 0, $true, $true, 0, $true, $true, $false)
    Write-Host "Success export!"
    $doc.Close([ref]$false)
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
