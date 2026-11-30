import subprocess
import os

test_html = """<!DOCTYPE html>
<html>
<head>
  <script src="../libs/jszip.min.js"></script>
  <script src="../libs/docx-preview.min.js"></script>
</head>
<body>
<div id="log">INIT</div>
<script>
window.onerror = function(msg, url, line) {
  document.getElementById('log').innerText += '\\nERROR: ' + msg + ' at ' + line;
};
try {
  document.getElementById('log').innerText += '\\nJSZip: ' + (typeof JSZip);
  document.getElementById('log').innerText += '\\ndocx: ' + (typeof docx);
  if (typeof docx !== 'undefined' && docx.renderAsync) {
    document.getElementById('log').innerText += '\\nrenderAsync: OK';
  }
} catch (e) {
  document.getElementById('log').innerText += '\\nEX: ' + e.message;
}
</script>
</body>
</html>"""

with open("tests/test_browser_render.html", "w", encoding="utf-8") as f:
    f.write(test_html)

edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
cmd = [
    edge_path,
    "--headless=new",
    "--disable-gpu",
    "--dump-dom",
    os.path.abspath("tests/test_browser_render.html")
]
p = subprocess.run(cmd, capture_output=True, text=True)
print("DOM OUTPUT:")
print(p.stdout)
