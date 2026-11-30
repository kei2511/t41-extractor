$docx = Join-Path $PWD 'Laporan T.4.2 SIPEGA Modul Self Assessment, Deklarasi Gratifikas.docx.bak'
$pdf = Join-Path $PWD 'tests\test_visible.pdf'
$w = New-Object -ComObject Word.Application
$w.Visible = $true
try {
    $doc = $w.Documents.Open($docx)
    Start-Sleep -Seconds 1
    # Check window title
    Write-Host "Caption:" $w.Caption
    $doc.Close([ref]$false)
} finally {
    $w.Quit()
}
