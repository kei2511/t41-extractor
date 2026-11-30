$docx = Join-Path $PWD 'tests\test_popup_autolist_verified.docx'
$pdf = Join-Path $PWD 'tests\test_popup_autolist_verified.pdf'
$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0
try {
    $doc = $w.Documents.Open($docx, $false, $true)
    $doc.SaveAs2($pdf, 17)
    $doc.Close([ref]$false)
    $len = (Get-Item $pdf).Length
    Write-Host "SUCCESS_EXPORT_PDF: $len bytes"
} catch {
    Write-Host "Error: $($_.Exception.Message)"
} finally {
    $w.Quit()
}
