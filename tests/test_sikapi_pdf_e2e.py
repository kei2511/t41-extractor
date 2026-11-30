import http.server, socketserver, threading, subprocess, os

os.chdir(r'e:\sandbox\sandbox\t41')

html = """<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <script src="/libs/pdf.min.js"></script>
</head>
<body>
<pre id="out">LOADING...</pre>
<script>
(async () => {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/libs/pdf.worker.min.js';
    const resp = await fetch('/T.4.1%20Rencana%20SIT%20SikapiUangmu%20Modul%20Edukasi%20dan%20Duta%20Litera-.pdf');
    const buf = await resp.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
    const toks = [];
    for (let p = 1; p <= Math.min(2, pdfDoc.numPages); p++) {
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      for (const item of tc.items) {
        if (item.str.trim()) toks.push(item.str);
      }
    }
    document.getElementById('out').textContent = JSON.stringify(toks, null, 2);
  } catch (e) {
    document.getElementById('out').textContent = 'ERROR: ' + e.stack;
  }
})();
</script>
</body>
</html>"""

with open('tests/temp_sikapi_debug.html', 'w', encoding='utf-8') as f:
    f.write(html)

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args): pass

httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
port = httpd.server_address[1]
t = threading.Thread(target=httpd.serve_forever, daemon=True)
t.start()

edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
url = f"http://127.0.0.1:{port}/tests/temp_sikapi_debug.html"
p = subprocess.run([edge_path, "--headless=new", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", url], capture_output=True, text=True)
httpd.shutdown()
print(p.stdout[:18000])
