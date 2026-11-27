$htmlContent = @'
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
</head>
<body>
<table border="1">
<tr>
  <td>Option 1 (hanging indent with dash)</td>
  <td>
    <p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">- &nbsp; Pengenaan sanksi keterlambatan pelaporan yang sangat panjang sekali ini teks contoh untuk menguji apakah baris kedua dan baris ketiga akan otomatis menggantung (hanging indent) rapi tepat di bawah huruf P dari kata Pengenaan dan bukan di bawah tanda strip;</p>
  </td>
</tr>
<tr>
  <td>Option 2 (ul with bullet)</td>
  <td>
    <ul style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 18pt;">
      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">Pengenaan sanksi keterlambatan pelaporan yang sangat panjang sekali ini teks contoh untuk menguji apakah baris kedua dan baris ketiga akan otomatis menggantung (hanging indent) rapi tepat di bawah huruf P dari kata Pengenaan;</li>
    </ul>
  </td>
</tr>
</table>
</body>
</html>
'@

$testPath = Join-Path $PWD 'tests\test_hanging_indent.html'
$htmlContent | Out-File -FilePath $testPath -Encoding utf8

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
  $doc = $word.Documents.Open($testPath)
  $tbl = $doc.Tables.Item(1)
  $cell1 = $tbl.Cell(1, 2)
  $p1 = $cell1.Range.Paragraphs.Item(1)
  Write-Host "Option 1 (Dash hanging indent):"
  Write-Host "  LeftIndent: " $p1.Format.LeftIndent
  Write-Host "  FirstLineIndent: " $p1.Format.FirstLineIndent
  Write-Host "  Text: " $p1.Range.Text.Trim()

  $cell2 = $tbl.Cell(2, 2)
  $p2 = $cell2.Range.Paragraphs.Item(1)
  Write-Host "Option 2 (UL bullet):"
  Write-Host "  LeftIndent: " $p2.Format.LeftIndent
  Write-Host "  FirstLineIndent: " $p2.Format.FirstLineIndent
  Write-Host "  ListString: " $p2.Range.ListFormat.ListString
  Write-Host "  Text: " $p2.Range.Text.Trim()
  $doc.Close([ref]$false)
} finally {
  $word.Quit([ref]$false)
}
