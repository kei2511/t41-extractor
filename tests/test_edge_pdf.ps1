$edgePath = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$htmlPath = Join-Path $PWD 'tests\temp_test_pdf.html'
$pdfPath = Join-Path $PWD 'tests\temp_test_edge.pdf'

$html = @'
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  @page {
    size: A4 portrait;
    margin: 2.5cm 2.5cm 2.5cm 2.5cm;
  }
  body {
    font-family: 'Bookman Old Style', serif;
    font-size: 10pt;
    line-height: 1.15;
    color: #000;
  }
  h3 {
    font-size: 11pt;
    font-weight: bold;
    margin-bottom: 8px;
  }
  ol {
    margin: 0;
    padding-left: 24px;
  }
  li {
    margin-bottom: 2px;
  }
  .dash-list {
    margin-left: 18pt;
    text-indent: -18pt;
    margin-top: 0;
    margin-bottom: 2px;
  }
</style>
</head>
<body>
  <h3>3.1. Fungsi-fungsi yang diuji:</h3>
  <ol>
    <li>Fungsi <i>Input</i>
      <ol type="a">
        <li>Unggah <i>File</i> Laporan;</li>
        <li>Konfigurasi <i>default</i> batas waktu; dan</li>
        <li>Konfigurasi Parameter Absensi.</li>
      </ol>
    </li>
  </ol>
  <br>
  <h3>3.2. Fungsi-fungsi yang tidak diuji:</h3>
  <p class="dash-list">- &nbsp; Pengenaan sanksi keterlambatan pelaporan;</p>
  <p class="dash-list">- &nbsp; Permohonan Hak Akses ARO APOLO;</p>
  <p class="dash-list">- &nbsp; Fungsi <i>existing</i> yang tidak terdampak tidak diuji; dan</p>
  <p class="dash-list">- &nbsp; Validitas data akan diuji pada <i>User Acceptance Test</i> (UAT).</p>
</body>
</html>
'@

$html | Out-File -FilePath $htmlPath -Encoding utf8
Start-Process -FilePath $edgePath -ArgumentList "--headless --disable-gpu --run-all-compositor-stages-before-draw --print-to-pdf=`"$pdfPath`" `"$htmlPath`"" -Wait
$len = (Get-Item $pdfPath).Length
Write-Host "EDGE HEADLESS PDF SUCCESS! Size: $len bytes"
