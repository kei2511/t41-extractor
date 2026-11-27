const FOREIGN_PHRASES = [
  'User Acceptance Test', 'System Integration Testing', 'Learning Management System',
  'single sign-on', 'user-friendly', 'joint audit', 'exit meeting',
  'server development', 'server production', 'server staging',
  'real-time', 'e-learning', 'unit test', 'smoke test', 'stress test',
  'load test', 'regression test', 'data warehouse', 'batch processing',
  'service level agreement', 'front-end', 'back-end', 'full-stack',
  'end-to-end', 'pull request', 'merge request', 'code review',
  'health check', 'high availability', 'load balancer', 'disaster recovery'
];

const FOREIGN_WORDS = new Set([
  'input', 'output', 'storage', 'client', 'server', 'existing', 'upload',
  'download', 'view', 'file', 'deploy', 'update', 'bugs', 'bug', 'review',
  'thumbnail', 'minisite', 'responsive', 'tools', 'tool', 'online', 'offline',
  'dashboard', 'query', 'database', 'staging', 'testing', 'tester', 'developer',
  'development', 'framework', 'error', 'field', 'dropdown', 'pop-up', 'popup',
  'login', 'logout', 'flag', 'default', 'header', 'footer',
  'cookie', 'session', 'cache', 'bypass', 'patch', 'commit', 'merge', 'branch',
  'master', 'endpoint', 'payload', 'token', 'request', 'response', 'log',
  'logging', 'audit', 'runner', 'script', 'syntax', 'render', 'mock', 'null',
  'string', 'boolean', 'integer', 'float', 'array', 'object', 'list', 'table',
  'record', 'row', 'column', 'card', 'badge', 'modal', 'tooltip', 'layout',
  'interface', 'gateway', 'router', 'network', 'traffic', 'engine', 'scheduler',
  'trigger', 'cron', 'job', 'queue', 'worker', 'daemon', 'memory', 'disk', 'cpu',
  'host', 'domain', 'url', 'cloud', 'cluster', 'node', 'instance', 'container',
  'docker', 'pod', 'pipeline', 'release', 'tag', 'issue', 'ticket', 'defect',
  'enhancement', 'feature', 'hotfix', 'rollback', 'revert', 'push', 'pull',
  'fetch', 'rebase', 'stash', 'diff', 'remote', 'local', 'repo', 'repository',
  'build', 'compile', 'debug', 'trace', 'profiling', 'benchmark', 'metric',
  'alert', 'monitor', 'uptime', 'downtime', 'failover', 'backup', 'restore',
  'firewall', 'vpn', 'ssl', 'tls', 'certificate', 'encryption', 'decryption',
  'hash', 'salt', 'auth', 'authentication', 'authorization', 'credential',
  'permission', 'role', 'user', 'admin', 'superadmin', 'guest', 'tenant',
  'workspace', 'account', 'profile', 'setting', 'config', 'configuration',
  'env', 'variable', 'secret', 'key', 'value', 'param', 'argument', 'option',
  'command', 'template', 'theme', 'style', 'font', 'icon', 'asset',
  'image', 'video', 'audio', 'attachment', 'folder', 'directory', 'path', 'link',
  'route', 'service', 'microservice', 'monolith', 'socket', 'packet', 'middleware',
  'interceptor', 'handler', 'controller', 'model', 'entity', 'schema', 'migration',
  'seed', 'factory', 'fixture', 'test', 'coverage', 'stub', 'spy', 'assertion',
  'expectation', 'artifact', 'sandbox', 'email', 'e-mail',
  'approve', 'approval', 'submit', 'submission', 'export', 'import', 'reset',
  'click', 'check', 'cancel', 'delete', 'generate', 'refresh', 'sync', 'synchronize',
  'filter', 'search', 'print', 'preview', 'scan', 'edit', 'connect', 'disconnect',
  'install', 'uninstall', 'setup', 'guide', 'manual'
]);

const ID_STOPWORDS = new Set([
  'ke', 'di', 'dari', 'pada', 'untuk', 'dan', 'atau', 'serta', 'dengan',
  'oleh', 'ini', 'itu', 'yang', 'akan', 'telah', 'sudah', 'belum', 'tidak',
  'bukan', 'ada', 'bisa', 'dapat', 'harus', 'jika', 'bila', 'maka', 'karena',
  'sebab', 'seperti', 'sebagai', 'antara', 'lain', 'dalam', 'atas', 'bawah',
  'luar', 'ruang', 'lingkup', 'fungsi', 'rencana', 'laporan', 'pengujian',
  'sistem', 'aplikasi', 'modul', 'menu', 'halaman', 'fitur', 'proses', 'tahap',
  'langkah', 'catatan', 'nomor', 'surat', 'referensi', 'tanggal', 'waktu',
  'status', 'hasil', 'temuan', 'tindak', 'lanjut', 'kewajiban', 'pelaporan',
  'pengawasan', 'pemeriksaan', 'data', 'informasi', 'akumulasi', 'jumlah',
  'bukti', 'penyampaian', 'pembukaan', 'blokir', 'daftar', 'pihak',
  'terindikasi', 'pidana', 'asal', 'penarikan', 'perubahan', 'nama', 'izin',
  'usaha', 'validasi', 'minimal', 'pengisian', 'angka', 'sebesar', 'penolakan',
  'secara', 'berulang', 'perizinan', 'notifikasi', 'melalui', 'penyesuaian',
  'nomenklatur', 'menjadi', 'pelaksanaan', 'mengenai', 'gambaran', 'umum',
  'pengenaan', 'sanksi', 'keterlambatan', 'selain', 'tanda', 'terima',
  'monitoring', 'absensi', 'unggah', 'unduh', 'lihat', 'tampilan', 'mengacu',
  'lampiran', 'format', 'struktur', 'permohonan', 'hak', 'akses', 'terdampak',
  'validitas', 'orang', 'bagian', 'manajemen', 'bank', 'nasabah', 'rekening',
  'transaksi', 'otoritas', 'jasa', 'keuangan', 'pusat', 'media', 'parameter', 'berkas'
]);

function formatPuebiAndForeignText(text) {
  text = text.replace(/\bdi[\s\-]+unggah\b/gi, 'diunggah');
  text = text.replace(/\bdi[\s\-]+unduh\b/gi, 'diunduh');
  text = text.replace(/\bpenginputan\b/gi, 'peng-<i>input</i>-an');

  const prefixes = '(?:di|meng|men|mem|menge|peng|pem|pen|penge|ter|ber)';
  const suffixes = '(?:kan|i|an|nya)';
  const roots = Array.from(FOREIGN_WORDS).sort((a,b) => b.length - a.length).join('|');

  const regNoStrip = new RegExp(`\\b(${prefixes})(${roots})(${suffixes})?\\b`, 'gi');
  text = text.replace(regNoStrip, (m, p1, p2, p3) => p3 ? `${p1}-<i>${p2}</i>-${p3}` : `${p1}-<i>${p2}</i>`);

  const regStrip = new RegExp(`\\b(${prefixes})[\\s\\-]+(${roots})(?:[\\s\\-]+(${suffixes}))?\\b`, 'gi');
  text = text.replace(regStrip, (m, p1, p2, p3) => p3 ? `${p1}-<i>${p2}</i>-${p3}` : `${p1}-<i>${p2}</i>`);

  for (const phrase of FOREIGN_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reg = new RegExp(`\\b${escaped}\\b`, 'gi');
    text = text.replace(reg, (m) => `<i>${m}</i>`);
  }

  function replWord(word) {
    const low = word.toLowerCase();
    if (word === word.toUpperCase() && word.length >= 2 && /^[A-Z0-9]+$/.test(word)) return word;
    if (ID_STOPWORDS.has(low)) return word;
    if (FOREIGN_WORDS.has(low)) return `<i>${word}</i>`;
    return word;
  }

  const parts = text.split(/(<[^>]+>)/);
  let insideI = false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.toLowerCase() === '<i>') insideI = true;
    else if (p.toLowerCase() === '</i>') insideI = false;
    else if (!insideI && !p.startsWith('<')) {
      parts[i] = p.replace(/\b[a-zA-Z0-9_\-]+\b/g, replWord);
    }
  }

  let res = parts.join('');
  res = res.replace(/<i>\s*<i>/gi, '<i>').replace(/<\/i>\s*<\/i>/gi, '</i>');
  return res;
}

function applyPuebiAndForeignFormatting(paragraphs) {
  if (!paragraphs || !paragraphs.length) return;

  for (const p of paragraphs) {
    if (!p.runs || !p.runs.length) continue;

    const newRuns = [];
    for (const r of p.runs) {
      if (r.italic || !r.text || !r.text.trim()) {
        newRuns.push(r);
        continue;
      }

      const formatted = formatPuebiAndForeignText(r.text);

      if (!formatted.includes('<i>')) {
        newRuns.push({
          text: formatted,
          bold: r.bold || false,
          italic: r.italic || false
        });
        continue;
      }

      const subParts = formatted.split(/(<\/?i>)/i);
      let isItalic = false;
      for (const part of subParts) {
        if (part.toLowerCase() === '<i>') {
          isItalic = true;
        } else if (part.toLowerCase() === '</i>') {
          isItalic = false;
        } else if (part.length > 0) {
          newRuns.push({
            text: part,
            bold: r.bold || false,
            italic: isItalic
          });
        }
      }
    }
    p.runs = newRuns;
  }
}

const testStrings = [
  '1. Fungsi Input',
  'a. Unggah file pelaporan;',
  'b. Konfigurasi default batas waktu;',
  'c. Konfigurasi Parameter Absensi; dan',
  'd. Input nomor surat/referensi.',
  '2. Fungsi Proses',
  'a. Cek dan unggah file;',
  'b. Unduh aplikasi client;',
  'c. Validasi Laporan; dan',
  'd. Sistem Storage.',
  '3. Fungsi Output',
  'a. Lihat dan Download TKS PMV (Tampilan Laporan mengacu pada Lampiran Format Struktur Data APOLO Modul TKS PMV);',
  'b. Tanda Terima Penyampaian Pelaporan;',
  'c. Status Hasil Validasi pada Aplikasi Client;',
  'd. Monitoring Absensi Pelaporan; dan',
  'e. View/unduh laporan yang telah diupload.',
  '- Pengenaan sanksi keterlambatan pelaporan;',
  '- Permohonan Hak Akses ARO APOLO;',
  '- Fungsi existing yang tidak terdampak tidak diuji; dan',
  '- Validitas data akan diuji pada User Acceptance Test (UAT).'
];

console.log("=== HASIL FORMAT PUEBI & FOREIGN TEXT ===");
for (const s of testStrings) {
  console.log(formatPuebiAndForeignText(s));
}

console.log("\n=== HASIL APPLY PUEBI AND RUNS ===");
const paragraphs = testStrings.map(s => ({
  runs: [{ text: s, bold: false, italic: false }],
  level: 0
}));
applyPuebiAndForeignFormatting(paragraphs);
for (const p of paragraphs) {
  const lineRuns = p.runs.map(r => r.italic ? `[i]${r.text}[/i]` : r.text).join('');
  console.log(lineRuns);
}
