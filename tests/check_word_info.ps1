$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
    Write-Host "Word Version: $($w.Version)"
    Write-Host "Word Build: $($w.Build)"
    Write-Host "Active Printer: $($w.ActivePrinter)"
} finally {
    $w.Quit()
}
