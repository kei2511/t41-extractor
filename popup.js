/**
 * Ekstraktor Ruang Lingkup T.4.1 ke T.4.2 (Hybrid: DOCX & PDF)
 * - Mendukung ekstraksi langsung dari dokumen DOCX (100% presisi format, bold, italic, spasi)
 * - Mendukung ekstraksi cerdas dari PDF (deteksi font & koordinat posisi)
 * - Menyalin ke clipboard dengan Rich Text (HTML) & Plain Text
 * - Menginjeksi teks berformat ke tabel target di template T.4.2 (.docx)
 */

if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'libs/pdf.worker.min.js';
}

// DOM Elements
const filePdfInput = document.getElementById('file-pdf');
const pdfFilenameLabel = document.getElementById('pdf-filename');
const resultEditor = document.getElementById('result-text');
const itemCountBadge = document.getElementById('item-count');
const sourceBadge = document.getElementById('source-badge');
const btnClear = document.getElementById('btn-clear');
const btnCopy = document.getElementById('btn-copy');
const btnDownloadTxt = document.getElementById('btn-download-txt');
const btnPrintPdf = document.getElementById('btn-print-pdf');
const fileDocxInput = document.getElementById('file-docx');
const docxFilenameLabel = document.getElementById('docx-filename');
const btnInjectDocxAutolist = document.getElementById('btn-inject-docx-autolist');
const btnInjectDocx = document.getElementById('btn-inject-docx');
const toast = document.getElementById('toast');

function setDocxButtonsDisabled(disabled) {
  [btnInjectDocxAutolist, btnInjectDocx].forEach((btn) => {
    if (btn) btn.disabled = disabled;
  });
}
const tab31 = document.getElementById('tab-31');
const tab32 = document.getElementById('tab-32');
const tabAll = document.getElementById('tab-all');

// Global State
let currentInputFile = null;
let currentFileType = null; // 'docx' or 'pdf'
let currentDocxFile = null;
let currentScope31 = []; // Array of paragraphs for 3.1
let currentScope32 = []; // Array of paragraphs for 3.2
let currentRawExtraction = { section11Text: '', section12Text: '' }; // Raw text 1.1 & 1.2 for AI JSON bridge
let currentActiveTab = '31'; // '31', '32', or 'all'
let currentParagraphsData = []; // Backward compatibility

// Storage polyfill (Web localStorage vs Chrome Extension Storage)
const storage = {
  async get(keys) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
    }
    const result = {};
    for (const k of keys) {
      const val = localStorage.getItem(k);
      if (val !== null) {
        try { result[k] = JSON.parse(val); } catch (e) { result[k] = val; }
      }
    }
    return result;
  },
  async set(items) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => chrome.storage.local.set(items, resolve));
    }
    for (const [k, v] of Object.entries(items)) {
      localStorage.setItem(k, typeof v === 'object' ? JSON.stringify(v) : v);
    }
  },
  async remove(keys) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => chrome.storage.local.remove(keys, resolve));
    }
    for (const k of keys) {
      localStorage.removeItem(k);
    }
  }
};

// Count items and update badge
function updateItemCount(text) {
  if (!text || !text.trim()) {
    itemCountBadge.textContent = '0 item';
    return;
  }
  const lines = text.split('\n').filter(l => l.trim().length > 0);
  const count = lines.filter(l => /^\d+\./.test(l.trim())).length;
  itemCountBadge.textContent = count > 0 ? `${count} fungsi terdeteksi` : `${lines.length} baris`;
}

// Update source badge
function updateSourceBadge(type) {
  if (!sourceBadge) return;
  if (type === 'docx') {
    sourceBadge.textContent = 'DOCX (Akurat 100%)';
    sourceBadge.className = 'source-badge badge-docx';
    sourceBadge.style.display = 'inline-flex';
  } else if (type === 'pdf') {
    sourceBadge.textContent = 'PDF (Ekstraksi Cerdas)';
    sourceBadge.className = 'source-badge badge-pdf';
    sourceBadge.style.display = 'inline-flex';
  } else {
    sourceBadge.style.display = 'none';
  }
}

// Convert HTML inside editor to array of paragraph lines / text
function getEditorPlainText() {
  return resultEditor.innerText || resultEditor.textContent || '';
}

// Convert editor content into Paragraph Data Model for DOCX injection
function getParagraphsFromEditor() {
  const pContainers = Array.from(resultEditor.querySelectorAll('.p-item, div, p'));
  const paragraphs = [];

  const elementsToProcess = pContainers.length > 0 ? pContainers : [resultEditor];

  for (const el of elementsToProcess) {
    if (el === resultEditor && pContainers.length > 0) continue;

    // Detect level from data-level, class, or style
    let level = 0;
    const rawDataLevel = el.getAttribute ? el.getAttribute('data-level') : null;
    const hasExplicitLevel = rawDataLevel !== null && rawDataLevel !== '';
    if (hasExplicitLevel) {
      level = parseInt(rawDataLevel, 10);
    } else if (el.classList) {
      const clsMatch = Array.from(el.classList).find(c => /^level-(-?\d+)$/.test(c));
      if (clsMatch) {
        level = parseInt(clsMatch.match(/^level-(-?\d+)$/)[1], 10);
      } else if (el.style && (el.style.paddingLeft || el.style.marginLeft)) {
        const pad = parseInt(el.style.paddingLeft || el.style.marginLeft, 10);
        if (pad >= 55) level = 3;
        else if (pad >= 35) level = 2;
        else if (pad >= 15) level = 1;
      }
    }

    const runs = [];
    function traverse(node, isBold, isItalic) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent) {
          runs.push({
            text: node.textContent,
            bold: isBold,
            italic: isItalic
          });
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.dataset?.sourceMarker !== undefined) {
          runs.push({text: node.dataset.sourceMarker + ' ', bold: false, italic: false});
          return;
        }
        const tag = node.tagName.toLowerCase();
        if (tag === 'br') runs.push({ text: '\n', bold: isBold, italic: isItalic });
        const bold = isBold || tag === 'b' || tag === 'strong' || node.style.fontWeight === 'bold' || parseInt(node.style.fontWeight, 10) >= 600;
        const italic = isItalic || tag === 'i' || tag === 'em' || node.style.fontStyle === 'italic';
        for (const child of node.childNodes) {
          traverse(child, bold, italic);
        }
      }
    }

    traverse(el, false, false);
    const fullText = runs.map(r => r.text).join('').trim();
    if (fullText.length > 0) {
      // Only infer level when element didn't carry an explicit data-level
      if (!hasExplicitLevel && level === 0 && (/^[a-z][\.\)]\s+/.test(fullText) || /^\([a-zA-Z0-9]+\)\s+/.test(fullText))) {
        level = 1;
      }
      const isCategory = (el.classList && el.classList.contains('is-category')) ||
        /^3\.[12]\./.test(fullText) ||
        /^[A-Z]\.\s+/.test(fullText) ||
        /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
        (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText) && !/^[a-z]\./.test(fullText));

      paragraphs.push({ runs, level, isCategory });
    }
  }

  // Fallback if empty
  if (paragraphs.length === 0) {
    const rawLines = (resultEditor.innerText || '').split('\n');
    for (const line of rawLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const isSub = /^[a-zA-Z][\.\)]\s+/.test(trimmed) || line.startsWith('   ') || line.startsWith('\t');
      const isCat = /^3\.[12]\./.test(trimmed) || /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(trimmed) || (trimmed.endsWith(':') && trimmed.split(' ').length <= 3);
      paragraphs.push({
        runs: [{ text: trimmed, bold: false, italic: false }],
        level: isSub ? 1 : 0,
        isCategory: isCat
      });
    }
  }

  return paragraphs;
}

// Preview the same numbering instances and levels used by the DOCX writer.
function updateWordMarkers(paragraphs = getParagraphsFromEditor()) {
  if (!resultEditor.hasAttribute('data-word-layout')) return;
  const automatic = document.querySelector('#numbering-mode')?.value === 'auto';
  const rows = Array.from(resultEditor.querySelectorAll('.p-item'));
  if (rows.length !== paragraphs.length) return;
  const plan = automatic ? buildAutoListPlanForScope(paragraphs) : null;
  let section32 = currentActiveTab === '32';
  rows.forEach((row, index) => {
    const item = paragraphs[index];
    const text = (item.runs || item).map(run => run.text).join('');
    if (currentActiveTab === 'all' && item.isCategory && /^3\.[12]\./.test(text)) section32 = text.startsWith('3.2.');
    const marker = row.querySelector('.word-marker');
    if (!marker) return;
    const original = marker.dataset.sourceMarker ?? marker.textContent.trim();
    if (automatic) {
      marker.dataset.sourceMarker = original;
      marker.contentEditable = 'false';
    } else {
      delete marker.dataset.sourceMarker;
      marker.removeAttribute('contenteditable');
    }
    const assignment = plan?.itemAssignments.get(index);
    const label = section32 ? (item.level > 0 ? '▪' : '-') : assignment?.label ?? original;
    if (marker.textContent !== label + ' ') marker.textContent = label + ' ';
  });
}

// Render paragraph model into editor HTML
function renderParagraphsToEditor(paragraphs) {
  let html = '';
  for (let i = 0; i < paragraphs.length; i++) {
    const pData = paragraphs[i];
    const runs = pData.runs || pData;
    const level = typeof pData.level !== 'undefined' ? pData.level : (
      (runs.length > 0 && /^[a-zA-Z][\.\)]\s+/.test(runs.map(r => r.text).join('').trim())) ? 1 : 0
    );

    const sectionHeading = pData.isCategory && /^3\.[12]\./.test(runs.map(r => r.text).join('').trim());
    const wordLayout = resultEditor.hasAttribute('data-word-layout');
    const stripped = wordLayout && !sectionHeading && level >= 0
      ? stripLeadingPrefixFromRuns(runs) : { prefix: '', runs };
    const marker = stripped.prefix.trim();
    let pHtml = marker ? `<span class="word-marker">${escapeHtml(marker)} </span>` : '';
    for (const r of stripped.runs) {
      let t = escapeHtml(r.text).replace(/\n/g, '<br>');
      if (r.bold && r.italic) t = `<b><i>${t}</i></b>`;
      else if (r.bold) t = `<b>${t}</b>`;
      else if (r.italic) t = `<i>${t}</i>`;
      pHtml += t;
    }

    const levelClass = level > 0 ? ` level-${level}` : '';
    const depth = pData.isSection32 ? (level > 0 ? 1 : 0) : Math.max(0, level);
    const extraPadStyle = wordLayout
      ? ` style="margin-left:${depth * 18}pt;padding-left:${marker ? 18 : 0}pt;text-indent:${marker ? -18 : 0}pt"`
      : level >= 3 ? ` style="padding-left: ${level * 18}px;"` : '';
    const isCategoryClass = pData.isCategory ? ' is-category' : '';
    html += `<div class="p-item${levelClass}${isCategoryClass}" data-level="${level}"${extraPadStyle}>${pHtml || '<br>'}</div>`;
  }
  resultEditor.innerHTML = html;
  updateWordMarkers(paragraphs);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Tab Management & Rendering
function updateTabButtons() {
  [tab31, tab32, tabAll].forEach(btn => btn && btn.classList.remove('active'));
  if (currentActiveTab === '31' && tab31) tab31.classList.add('active');
  else if (currentActiveTab === '32' && tab32) tab32.classList.add('active');
  else if (currentActiveTab === 'all' && tabAll) tabAll.classList.add('active');
}

function saveEditorChangesToCurrentTab() {
  const currentParagraphs = getParagraphsFromEditor();
  if (currentActiveTab === '31') {
    currentScope31 = currentParagraphs;
  } else if (currentActiveTab === '32') {
    currentScope32 = currentParagraphs;
  }
}

function renderCurrentTab() {
  if (currentActiveTab === '31') {
    renderParagraphsToEditor(currentScope31);
  } else if (currentActiveTab === '32') {
    renderParagraphsToEditor(currentScope32);
  } else if (currentActiveTab === 'all') {
    const combined = [
      { runs: [{ text: '3.1. Fungsi-fungsi yang diuji', bold: true, italic: false }], level: 0, isCategory: true },
      ...currentScope31,
      { runs: [{ text: '3.2. Fungsi-fungsi yang tidak diuji', bold: true, italic: false }], level: 0, isCategory: true },
      ...currentScope32
    ];
    renderParagraphsToEditor(combined);
  }
  updateItemCountDisplay();
}

function updateItemCountDisplay() {
  const c31 = currentScope31.length;
  const c32 = currentScope32.length;
  if (c31 === 0 && c32 === 0) {
    itemCountBadge.textContent = '0 item';
  } else if (currentActiveTab === '31') {
    itemCountBadge.textContent = `3.1: ${c31} item`;
  } else if (currentActiveTab === '32') {
    itemCountBadge.textContent = `3.2: ${c32} item`;
  } else {
    itemCountBadge.textContent = `3.1: ${c31} | 3.2: ${c32}`;
  }
}

if (tab31) {
  tab31.addEventListener('click', () => {
    saveEditorChangesToCurrentTab();
    currentActiveTab = '31';
    updateTabButtons();
    renderCurrentTab();
  });
}
if (tab32) {
  tab32.addEventListener('click', () => {
    saveEditorChangesToCurrentTab();
    currentActiveTab = '32';
    updateTabButtons();
    renderCurrentTab();
  });
}
if (tabAll) {
  tabAll.addEventListener('click', () => {
    saveEditorChangesToCurrentTab();
    currentActiveTab = 'all';
    updateTabButtons();
    renderCurrentTab();
  });
}

// Save session
async function saveSession() {
  saveEditorChangesToCurrentTab();
  await storage.set({
    savedScope31: currentScope31,
    savedScope32: currentScope32,
    savedActiveTab: currentActiveTab,
    savedPdfName: currentInputFile ? currentInputFile.name : '',
    savedFileType: currentFileType
  });
}

// Restore saved session
async function restoreSession() {
  try {
    const data = await storage.get(['savedScope31', 'savedScope32', 'savedActiveTab', 'savedPdfName', 'savedFileType']);
    if (data && (data.savedScope31 || data.savedScope32)) {
      currentScope31 = data.savedScope31 || [];
      currentScope32 = data.savedScope32 || [];
      currentActiveTab = data.savedActiveTab || '31';
      currentFileType = data.savedFileType || 'pdf';

      if (data.savedPdfName) {
        pdfFilenameLabel.innerHTML = `File sebelumnya: <strong>${data.savedPdfName}</strong>`;
        updateSourceBadge(currentFileType);
      }

      updateTabButtons();
      renderCurrentTab();

      btnCopy.disabled = false;
      btnDownloadTxt.disabled = false;
      if (btnPrintPdf) btnPrintPdf.disabled = false;
      if (currentDocxFile) {
        setDocxButtonsDisabled(false);
      }
    }
  } catch (e) {
    console.warn("Could not restore session:", e);
  }
}

// Show Toast feedback
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2500);
}

// Drag & Drop Handlers
function setupDragDrop(zoneId, inputId) {
  const zone = document.getElementById(zoneId);
  const input = document.getElementById(inputId);

  ['dragenter', 'dragover'].forEach(name => {
    zone.addEventListener(name, (e) => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach(name => {
    zone.addEventListener(name, (e) => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove('drag-over');
    });
  });

  zone.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files.length > 0) {
      input.files = e.dataTransfer.files;
      const event = new Event('change', { bubbles: true });
      input.dispatchEvent(event);
    }
  });
}

setupDragDrop('drop-zone-pdf', 'file-pdf');
setupDragDrop('drop-zone-docx', 'file-docx');

// Input File (DOCX / PDF) Handler
filePdfInput.addEventListener('change', async (e) => {
  if (!e.target.files || e.target.files.length === 0) return;
  const file = e.target.files[0];
  currentInputFile = file;

  const isDocx = /\.docx$/i.test(file.name);
  currentFileType = isDocx ? 'docx' : 'pdf';
  updateSourceBadge(currentFileType);

  pdfFilenameLabel.innerHTML = `File terpilih: <strong>${file.name}</strong>`;
  resultEditor.innerHTML = `<em>Sedang membaca dan mengekstrak ruang lingkup dari ${isDocx ? 'Word (.docx)' : 'PDF'}...</em>`;
  itemCountBadge.textContent = "Memproses...";

  try {
    const arrayBuffer = await file.arrayBuffer();
    let result = { scope31: [], scope32: [] };

    if (isDocx) {
      result = await extractScopeFromDocx(arrayBuffer);
    } else {
      result = await extractScopeFromPdf(arrayBuffer);
    }

    currentScope31 = result.scope31 || [];
    currentScope32 = result.scope32 || [];
    currentRawExtraction = result.raw || { section11Text: '', section12Text: '' };
    currentParagraphsData = currentScope31;
    currentActiveTab = '31';
    updateTabButtons();
    renderCurrentTab();

    const plainText = getEditorPlainText();
    btnCopy.disabled = plainText.trim().length === 0;
    btnDownloadTxt.disabled = plainText.trim().length === 0;
    if (btnPrintPdf) btnPrintPdf.disabled = plainText.trim().length === 0;
    if (currentDocxFile) {
      setDocxButtonsDisabled(plainText.trim().length === 0);
    }

    await saveSession();
    showToast(`Ruang lingkup (3.1 & 3.2) berhasil diekstrak dari ${isDocx ? 'DOCX (100% Presisi)' : 'PDF'}! ✅`);
  } catch (err) {
    console.error(err);
    resultEditor.innerHTML = `<span style="color:#ef4444;">Gagal mengekstrak file: ${escapeHtml(err.message)}</span>`;
    itemCountBadge.textContent = "Error";
    updateSourceBadge(null);
  }
});

// Auto-save edited text in editor
document.querySelector('#numbering-mode')?.addEventListener('change', () => updateWordMarkers());
resultEditor.addEventListener('input', (event) => {
  if (resultEditor.hasAttribute('data-word-layout') && event.inputType === 'insertParagraph' &&
      document.querySelector('#numbering-mode')?.value === 'auto') {
    const focus = window.getSelection()?.focusNode;
    const row = (focus?.nodeType === Node.ELEMENT_NODE ? focus : focus?.parentElement)?.closest('.p-item');
    const prior = row?.previousElementSibling?.querySelector('.word-marker');
    if (prior && !row.querySelector('.word-marker')) {
      row.prepend(prior.cloneNode(true));
      window.getSelection().collapse(row, 1);
    }
  }
  if (resultEditor.hasAttribute('data-word-layout')) updateWordMarkers();
  saveEditorChangesToCurrentTab();
  updateItemCountDisplay();
  const text = getEditorPlainText().trim();
  btnCopy.disabled = text.length === 0;
  btnDownloadTxt.disabled = text.length === 0;
  if (btnPrintPdf) btnPrintPdf.disabled = text.length === 0;
  if (currentDocxFile) {
    setDocxButtonsDisabled(text.length === 0);
  }
  saveSession();
});

// Clear session button
if (btnClear) {
  btnClear.addEventListener('click', async () => {
    resultEditor.innerHTML = '';
    currentInputFile = null;
    currentFileType = null;
    currentScope31 = [];
    currentScope32 = [];
    currentParagraphsData = [];
    currentActiveTab = '31';
    updateTabButtons();
    pdfFilenameLabel.innerHTML = 'Pilih atau Drag & Drop file <strong>T.4.1 (.pdf diutamakan / .docx)</strong>';
    filePdfInput.value = '';
    itemCountBadge.textContent = '0 item';
    updateSourceBadge(null);
    btnCopy.disabled = true;
    btnDownloadTxt.disabled = true;
    if (btnPrintPdf) btnPrintPdf.disabled = true;
    setDocxButtonsDisabled(true);

    await storage.remove(['savedScope31', 'savedScope32', 'savedActiveTab', 'savedResultHtml', 'savedResultText', 'savedPdfName', 'savedFileType', 'savedItemCount']);
    showToast("Sesi berhasil dibersihkan! 🔄");
  });
}

// ---------------------------------------------------------------------------
// 1. EXTRACT FROM DOCX (Preserve 100% Formatting: Bold, Italic, Indents & Word Numbering)
// ---------------------------------------------------------------------------

function toLetters(num) {
  let s = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    s = String.fromCharCode(97 + rem) + s;
    num = Math.floor((num - 1) / 26);
  }
  return s;
}

function toRoman(num) {
  const map = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
    [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
    [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
  ];
  let res = '';
  for (const [val, roman] of map) {
    while (num >= val) {
      res += roman;
      num -= val;
    }
  }
  return res;
}

function parseNumberingDefinitions(numXmlStr) {
  if (!numXmlStr) return { numMap: {}, abstractNumMap: {} };

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(numXmlStr, "application/xml");
  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

  const abstractNumMap = {};
  const abstractElements = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, "abstractNum"));
  for (const ab of abstractElements) {
    const abId = ab.getAttributeNS(W_NS, "abstractNumId") || ab.getAttribute("w:abstractNumId") || ab.getAttribute("abstractNumId");
    const levels = {};
    const lvlElements = Array.from(ab.getElementsByTagNameNS(W_NS, "lvl"));
    for (const lvl of lvlElements) {
      const ilvl = lvl.getAttributeNS(W_NS, "ilvl") || lvl.getAttribute("w:ilvl") || lvl.getAttribute("ilvl") || '0';
      const numFmtEl = lvl.getElementsByTagNameNS(W_NS, "numFmt")[0];
      const lvlTextEl = lvl.getElementsByTagNameNS(W_NS, "lvlText")[0];
      const startEl = lvl.getElementsByTagNameNS(W_NS, "start")[0];

      const getVal = (el, def) => el ? (el.getAttributeNS(W_NS, "val") || el.getAttribute("w:val") || el.getAttribute("val") || def) : def;

      levels[ilvl] = {
        fmt: getVal(numFmtEl, 'decimal'),
        lvlText: getVal(lvlTextEl, `%${parseInt(ilvl, 10) + 1}.`),
        start: parseInt(getVal(startEl, '1'), 10) || 1
      };
    }
    if (abId) abstractNumMap[abId] = levels;
  }

  const numMap = {};
  const numElements = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, "num"));
  for (const n of numElements) {
    const numId = n.getAttributeNS(W_NS, "numId") || n.getAttribute("w:numId") || n.getAttribute("numId");
    const abRefEl = n.getElementsByTagNameNS(W_NS, "abstractNumId")[0];
    if (numId && abRefEl) {
      numMap[numId] = abRefEl.getAttributeNS(W_NS, "val") || abRefEl.getAttribute("w:val") || abRefEl.getAttribute("val");
    }
  }

  return { numMap, abstractNumMap };
}

function formatLevelNumber(val, fmt) {
  if (fmt === 'lowerLetter') return toLetters(val);
  if (fmt === 'upperLetter') return toLetters(val).toUpperCase();
  if (fmt === 'lowerRoman') return toRoman(val);
  if (fmt === 'upperRoman') return toRoman(val).toUpperCase();
  if (fmt === 'bullet') return '•';
  return String(val);
}

async function extractScopeFromDocx(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const xmlStr = await zip.file("word/document.xml").async("text");

  let numberingInfo = { numMap: {}, abstractNumMap: {} };
  const numFile = zip.file("word/numbering.xml");
  if (numFile) {
    try {
      const numXmlStr = await numFile.async("text");
      numberingInfo = parseNumberingDefinitions(numXmlStr);
    } catch (e) {
      console.warn("Could not parse word/numbering.xml:", e);
    }
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlStr, "application/xml");
  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

  // Tracker for list numbering counter per numId & ilvl
  const listCounters = {};

  // Collect all paragraphs in document order
  const pElements = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, "p"));
  const allDocParagraphs = [];

  for (const p of pElements) {
    const runs = [];
    const childNodes = Array.from(p.childNodes);

    // Check if paragraph has Word List Numbering (w:numPr)
    let prefixText = '';
    const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
    if (pPr) {
      const numPr = pPr.getElementsByTagNameNS(W_NS, 'numPr')[0];
      if (numPr) {
        const numIdEl = numPr.getElementsByTagNameNS(W_NS, 'numId')[0];
        const ilvlEl = numPr.getElementsByTagNameNS(W_NS, 'ilvl')[0];

        const numId = numIdEl ? (numIdEl.getAttributeNS(W_NS, 'val') || numIdEl.getAttribute('w:val') || numIdEl.getAttribute('val')) : null;
        const ilvl = ilvlEl ? (ilvlEl.getAttributeNS(W_NS, 'val') || ilvlEl.getAttribute('w:val') || ilvlEl.getAttribute('val') || '0') : '0';

        if (numId && numberingInfo.numMap[numId]) {
          const abId = numberingInfo.numMap[numId];
          const abDef = numberingInfo.abstractNumMap[abId];
          const lvlDef = abDef ? abDef[ilvl] : null;

          if (lvlDef) {
            const counterKey = `${numId}_${ilvl}`;
            if (typeof listCounters[counterKey] === 'undefined') {
              listCounters[counterKey] = lvlDef.start || 1;
            } else {
              listCounters[counterKey]++;
            }

            const currentVal = listCounters[counterKey];
            const fmtStr = lvlDef.lvlText || '%1.';

            if (lvlDef.fmt === 'bullet') {
              prefixText = '• ';
            } else {
              // Substitute placeholders like %1, %2, %3...
              let formattedPrefix = fmtStr.replace(/%(\d+)/g, (m, p1) => {
                const targetLvl = String(parseInt(p1, 10) - 1);
                const val = targetLvl === ilvl ? currentVal : (listCounters[`${numId}_${targetLvl}`] || 1);
                const targetFmt = (abDef && abDef[targetLvl]) ? abDef[targetLvl].fmt : lvlDef.fmt;
                return formatLevelNumber(val, targetFmt);
              });

              prefixText = `${formattedPrefix} `;
            }
          }
        }
      }
    }

    // Determine nesting level (0 = top, 1 = sub-point like a./b./c., 2 = sub-sub)
    let pLevel = 0;
    const pPrEl = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
    if (pPrEl) {
      const numPr = pPrEl.getElementsByTagNameNS(W_NS, 'numPr')[0];
      if (numPr) {
        const ilvlEl = numPr.getElementsByTagNameNS(W_NS, 'ilvl')[0];
        pLevel = ilvlEl ? parseInt(ilvlEl.getAttributeNS(W_NS, 'val') || '0', 10) : 0;
      } else {
        const indEl = pPrEl.getElementsByTagNameNS(W_NS, 'ind')[0];
        if (indEl) {
          const leftVal = parseInt(indEl.getAttributeNS(W_NS, 'left') || '0', 10);
          if (leftVal >= 720) pLevel = 1;
          if (leftVal >= 1440) pLevel = 2;
        }
      }
    }

    // Add prefix run if any
    if (prefixText) {
      // If the paragraph already begins with explicit number/letter/bullet (e.g. "1.", "a.", "•"),
      // don't prepend duplicate numbering!
      const rawText = childNodes.map(c => c.textContent || '').join('').trim();
      const alreadyNumbered = /^((\d+|[a-zA-Z])[\.\)]|•|\-)\s+/.test(rawText);
      if (!alreadyNumbered) {
        runs.push({
          text: prefixText,
          bold: false,
          italic: false
        });
      }
    }

    for (const child of childNodes) {
      if (child.localName === 'r') {
        const rPr = child.getElementsByTagNameNS(W_NS, 'rPr')[0];
        let bold = false;
        let italic = false;

        if (rPr) {
          const bEl = rPr.getElementsByTagNameNS(W_NS, 'b')[0];
          if (bEl && bEl.getAttributeNS(W_NS, 'val') !== '0' && bEl.getAttributeNS(W_NS, 'val') !== 'false') {
            bold = true;
          }
          const iEl = rPr.getElementsByTagNameNS(W_NS, 'i')[0];
          if (iEl && iEl.getAttributeNS(W_NS, 'val') !== '0' && iEl.getAttributeNS(W_NS, 'val') !== 'false') {
            italic = true;
          }
        }

        const tElements = Array.from(child.getElementsByTagNameNS(W_NS, 't'));
        for (const t of tElements) {
          runs.push({
            text: t.textContent || '',
            bold: bold,
            italic: italic
          });
        }
      }
    }

    const fullText = runs.map(r => r.text).join('').trim();
    if (fullText.length > 0) {
      // If level wasn't set by numPr but text looks like sub-level ("a.", "b.", "1)", etc.), mark as level 1
      if (pLevel === 0 && (/^[a-zA-Z][\.\)]\s+/.test(fullText) || /^\([a-zA-Z0-9]+\)\s+/.test(fullText))) {
        pLevel = 1;
      }
      allDocParagraphs.push({ text: fullText, runs: runs, level: pLevel });
    }
  }

  // Anchor Search: Start at 1.1 or Fungsi-fungsi yang diuji, Stop at 1.2 or next chapter
  let startIdx = -1;
  for (let i = 0; i < allDocParagraphs.length; i++) {
    const txt = allDocParagraphs[i].text;
    if (/Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji/i.test(txt) || /(^|\b)1\.1\.?/i.test(txt)) {
      startIdx = i;
      break;
    }
  }
  if (startIdx === -1) {
    for (let i = 0; i < allDocParagraphs.length; i++) {
      if (/(^|\b)1\.\s*Cakupan/i.test(allDocParagraphs[i].text)) {
        startIdx = i;
        break;
      }
    }
  }
  if (startIdx === -1) startIdx = 0;

  const extracted = [];
  let hasStarted = false;

  for (let i = startIdx; i < allDocParagraphs.length; i++) {
    const item = allDocParagraphs[i];
    const txt = item.text.trim();

    // Stop Anchor: Any paragraph containing "Fungsi-fungsi yang tidak diuji",
    // or starting with 1.2, 3.2, 2., etc.
    if (hasStarted && (
      /Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(txt) ||
      /(^|\b)\d+\.2\.?/i.test(txt) ||
      /^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Hasil|Jadwal)/i.test(txt)
    )) {
      break;
    }

    // Skip the section header itself:
    // e.g. "1.1.", "1.1. Fungsi-fungsi yang diuji", "3.1. Fungsi-fungsi yang diuji",
    // or introductory sentence like "Adapun fungsi-fungsi yang akan dibangun... adalah sebagai berikut:"
    if (/Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji/i.test(txt) ||
      /(^|\b)\d+\.\d+\.?\s*(Ruang\s+Lingkup)?$/i.test(txt) ||
      /^(Ruang\s+Lingkup)$/i.test(txt)) {
      continue;
    }

    // Skip any introductory sentences before the actual list items
    // (e.g. "...telah diuji...", "...adalah sebagai berikut:", "sebagai berikut:", "...Modul Laporan...adalah")
    if (!hasStarted) {
      if (/sebagai\s+berikut\s*:?$/i.test(txt) ||
        /adalah\s*:?$/i.test(txt) ||
        /diuji\s+untuk/i.test(txt) ||
        /telah\s+diuji/i.test(txt) ||
        /akan\s+dibangun/i.test(txt) ||
        /(adapun|berikut)\s+ini/i.test(txt)) {
        continue;
      }

      // Check if this paragraph is indeed the START of the functions list:
      // Must start with "1.", "a.", bullet, or "Input:" / "Fungsi Input" or similar
      const isActualFirstItem = /^\d+\.\s+/i.test(txt) ||
        /^[a-z]\.\s+/i.test(txt) ||
        /^[•\-\*]\s+/i.test(txt) ||
        /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?/i.test(txt) ||
        /^Modul\s+[A-Z0-9]/i.test(txt) && /:/i.test(txt);
      if (!isActualFirstItem) {
        continue; // Skip any residual introductory narrative text
      }
    }

    // Trigger start on actual function content
    hasStarted = true;

    // Filter noise like T.4.1 page header/footer
    if (/^T\.4\.\d+$/i.test(txt)) continue;
    if (/^\d+$/.test(txt) && !/^\d+\./.test(txt)) continue;

    extracted.push({ runs: item.runs, level: item.level || 0 });
  }

  const finalDocxParagraphs = extracted.length > 0 ? extracted : allDocParagraphs.map(p => ({ runs: p.runs, level: p.level || 0 }));
  applyStandardizedPunctuation(finalDocxParagraphs);

  // Ekstraksi 1.2: Poin 3.2 Fungsi-fungsi yang tidak diuji dari DOCX
  let startIdx12 = -1;
  for (let i = 0; i < allDocParagraphs.length; i++) {
    const t = allDocParagraphs[i].text;
    if (/Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(t) || /(^|\b)1\.2\.?/i.test(t)) {
      startIdx12 = i;
      break;
    }
  }

  const t41Items32 = [];
  if (startIdx12 !== -1) {
    let hasStarted12 = false;
    for (let i = startIdx12; i < allDocParagraphs.length; i++) {
      const item = allDocParagraphs[i];
      const txt = item.text.trim();
      if (!txt) continue;

      if (hasStarted12 && (
        /^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Hasil|Jadwal)/i.test(txt) ||
        /(^|\b)[2-9]\.1\.?/i.test(txt)
      )) {
        break;
      }

      if (/Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(txt) || /(^|\b)\d+\.2\.?\s*(Ruang\s+Lingkup)?$/i.test(txt)) {
        continue;
      }

      if (!hasStarted12) {
        if (/sebagai\s+berikut\s*:?$/i.test(txt) || /adalah\s*:?$/i.test(txt)) {
          continue;
        }
      }
      hasStarted12 = true;

      if (/^T\.4\.\d+$/i.test(txt)) continue;

      // Memecah teks jika terdapat penomoran manual berurutan dalam satu paragraf (misal "1. ... 2. ...")
      const subParts = txt.split(/(?:\s+|^)(?:[•\-\*]|\(?\d+[\.\)]|\(?[a-zA-Z][\.\)])\s+/).filter(Boolean);
      for (const sp of subParts) {
        let c = sp.replace(/^(?:[•\-\*]\s*|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+/, '').trim();
        c = c.replace(/[;\.]\s*$/, '').trim();
        if (c && !/^[\-\–\—\u2212\s.;:]+$/.test(c) && !/^\d{1,3}$/.test(c) && !/^(?:(?:fungsi\s*-?\s*)?fungsi(?:\s+yang)?(?:\s+tidak)?|(?:yang\s+)?tidak)?\s*di\s*uji$/i.test(c) && !['tidak ada', 'nihil', 'n/a', 'none', 'kosong'].includes(c.toLowerCase())) {
          t41Items32.push(c);
        }
      }
    }
  }

  const DEFAULT_T42_ITEMS = [
    "Fungsi existing yang tidak terdampak tidak diuji",
    "Validitas data akan diuji pada User Acceptance Test (UAT)"
  ];

  const merged32Strings = [...t41Items32, ...DEFAULT_T42_ITEMS];
  const paragraphs32 = merged32Strings.map(text => {
    const cleanT = text.replace(/^(?:[•\-\*]\s*|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+/, '').trim();
    return {
      runs: [{ text: '- ' + cleanT, bold: false, italic: false }],
      level: 0,
      isCategory: false,
      isSection32: true
    };
  });

  applyStandardizedPunctuation(paragraphs32);
  applyPuebiAndForeignFormatting(finalDocxParagraphs);
  applyPuebiAndForeignFormatting(paragraphs32);

  return {
    scope31: finalDocxParagraphs,
    scope32: paragraphs32,
    raw: {
      section11Text: extracted.map(p => (p.runs || []).map(r => r.text).join('')).join('\n'),
      section12Text: t41Items32.join('\n')
    }
  };
}

// ---------------------------------------------------------------------------
// 2. EXTRACT FROM PDF (Rich Parser with Font & Coordinate Awareness)
// ---------------------------------------------------------------------------
async function extractScopeFromPdf(arrayBuffer) {
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;

  const rawTokens = [];

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    await page.getOperatorList(); // Trigger loading font metadata ke page.commonObjs

    // Build real font family & name map from page.commonObjs & textContent.styles
    const fontInfoMap = {};
    for (const [fontId, style] of Object.entries(textContent.styles || {})) {
      let realName = '';
      if (page.commonObjs && page.commonObjs.has(fontId)) {
        const fontObj = page.commonObjs.get(fontId);
        realName = fontObj ? (fontObj.name || fontObj.loadedName || '') : '';
      }
      fontInfoMap[fontId] = (realName + ' ' + (style.fontFamily || '')).toLowerCase();
    }

    for (const item of textContent.items) {
      const str = item.str.trim();
      if (str.length > 0) {
        const fontDesc = fontInfoMap[item.fontName] || (item.fontName || '').toLowerCase();
        const isBold = fontDesc.includes('bold') || fontDesc.includes('-bd') || fontDesc.includes('_bd') ||
          fontDesc.includes('heavy') || fontDesc.includes('black') || /bold/i.test(fontDesc);
        const isItalic = fontDesc.includes('italic') || fontDesc.includes('-it') || fontDesc.includes('_it') ||
          fontDesc.includes('oblique') || /italic/i.test(fontDesc);

        const normStr = item.str.replace(/[\uF0B7\uF0A7\uF076\uF0D8]/g, '•');
        rawTokens.push({
          str: normStr,
          rawStr: normStr,
          fontName: item.fontName,
          bold: isBold,
          italic: isItalic,
          x: item.transform[4],
          y: item.transform[5],
          w: item.width || 0,
          fontSize: Math.hypot(item.transform[0], item.transform[1]) || 10
        });
      }
    }
  }

  return parseScopeTokensRich(rawTokens);
}

function parseScopeTokensRich(tokens) {
  let startIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].str;
    if (/1\.1\.?/i.test(t) || /Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji/i.test(t)) {
      startIdx = i;
      break;
    }
  }
  if (startIdx === -1) {
    for (let i = 0; i < tokens.length; i++) {
      if (/1\.\s*Cakupan/i.test(tokens[i].str)) {
        startIdx = i;
        break;
      }
    }
  }
  if (startIdx === -1) startIdx = 0;

  const leftColX11 = tokens[startIdx] && typeof tokens[startIdx].x === 'number' ? tokens[startIdx].x : null;
  const isSection12Boundary = (toks, idx) => {
    const s = (toks[idx].str || '').trim();
    if (/Fungsi\s*-?\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(s)) return true;
    if (/(?:^|\b)1\.2\.?(?:\b|$)/.test(s)) {
      const ahead = toks.slice(idx, Math.min(toks.length, idx + 8)).map(x => x.str).join(' ');
      if (/Fungsi\s*-?\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(ahead)) return true;
      if (/^1\.2\.?$/.test(s) && leftColX11 !== null && typeof toks[idx].x === 'number' && Math.abs(toks[idx].x - leftColX11) <= 20) return true;
    }
    return false;
  };
  const isIsolatedPageNum = (toks, idx) => {
    const cur = toks[idx];
    const s = (cur.str || '').trim();
    if (!/^\d{1,3}$/.test(s)) return false;
    const prevSame = idx > 0 && typeof toks[idx - 1].y === 'number' && typeof cur.y === 'number' && Math.abs(toks[idx - 1].y - cur.y) <= 4;
    const nextSame = idx + 1 < toks.length && typeof toks[idx + 1].y === 'number' && typeof cur.y === 'number' && Math.abs(toks[idx + 1].y - cur.y) <= 4;
    return !prevSame && !nextSame;
  };

  const selected = [];
  let hasStarted = false;

  for (let i = startIdx; i < tokens.length; i++) {
    const tok = tokens[i];
    const t = tok.str.trim();
    if (!t) continue;

    // Stop Anchor
    if (hasStarted && (
      isSection12Boundary(tokens, i) ||
      /^(?:\d+\.?\s+)?(?:Aspek\s+Pendukung|Lingkungan\s+Pengujian|Tugas\s+dan\s+Tanggung\s+Jawab|Hasil\s+Temuan|Jadwal)/i.test(t) ||
      /^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Hasil|Jadwal)/i.test(t)
    )) {
      break;
    }

    // Skip section headers & intro sentences before actual list begins
    if (!hasStarted) {
      if (/Fungsi\s*-\s*fungsi\s+yang\s+(akan\s+)?di\s*uji/i.test(t) ||
        /(^|\b)\d+\.\d+\.?/i.test(t) ||
        /sebagai\s+berikut/i.test(t) ||
        /meliputi\s*:?$/i.test(t) ||
        /diuji\s+untuk/i.test(t) ||
        /adalah/i.test(t) ||
        /akan\s+dibangun/i.test(t)) {
        continue;
      }

      if ((/^\d+[\.\)]/.test(t) && !t.startsWith('1.1') && !t.startsWith('1.2')) ||
        /^(?:[a-z]|i{1,3}|iv|vi{1,3}|ix|x)[\.\)]/i.test(t) ||
        /^[•▪▫◦○●➢‣∙·\*]/.test(t) ||
        /^o(?:\s|$)/.test(t)) {
        hasStarted = true;
      } else if (['Input', 'Input:', 'Proses', 'Proses:', 'Output', 'Output:'].includes(t) || /^(Fungsi\s+)?(Input|Proses|Output)/i.test(t)) {
        hasStarted = true;
      }
    }

    if (/^T\.?\s*4\.\s*\d+$/i.test(t)) continue;
    if (/^T\.?\s*4\.?$/i.test(t)) {
      if (i + 1 < tokens.length && /^\d+$/.test(tokens[i + 1].str.trim()) && Math.abs((tokens[i + 1].y || 0) - (tok.y || 0)) <= 4) i++;
      continue;
    }
    if (isIsolatedPageNum(tokens, i)) continue;

    if (!hasStarted) continue;
    selected.push(tok);
  }

  // Combine standalone ':' with previous token
  const fixed = [];
  for (const tok of selected) {
    const t = tok.str.trim();
    if (t === ':' && fixed.length > 0) {
      const prev = fixed[fixed.length - 1];
      prev.str = prev.str.trim() + ':';
    } else {
      fixed.push({ ...tok, str: tok.str.trim() });
    }
  }

  // Group tokens into items based on category/numbers
  const categoryHeaders = ['Input:', 'Proses:', 'Output:', 'General:', 'Fitur:'];
  const nonCategoryColons = /^(yaitu|yakni|antara\s+lain|sebagai\s+berikut|meliputi|terdiri\s+dari|berupa|adalah|seperti|misalnya|contoh|contohnya|berikut):?$/i;
  const rawGroups = [];
  let currentGroup = [];

  for (const tok of fixed) {
    const t = tok.str;
    const isNewLine = currentGroup.length === 0 || Math.abs(tok.y - currentGroup[currentGroup.length - 1].y) > 4;
    const isCategory = categoryHeaders.includes(t) ||
      /^(?:Fungsi\s+)(Input|Proses|Output|General|Fitur):?$/i.test(t) ||
      (/^(Input|Proses|Output|General|Fitur)$/.test(t) && isNewLine) ||
      (t.endsWith(':') && t.split(' ').length <= 2 && !t.startsWith('1.1') && !nonCategoryColons.test(t) && !/^\d+\./.test(t) && !/^[a-zA-Z]\./.test(t) && currentGroup.length === 0);
    const isTop = /^\d+(?:\.\d+)*[\.\)]/.test(t) && isNewLine;
    const isUpperCat = /^[A-Z]\./.test(t) && isNewLine;
    const isSub = /^(?:[a-z]|i{1,3}|iv|v|vi{0,3}|ix|x)[\.\)](?:\s|$)/.test(t);
    const isBullet = /^[•▪▫◦○●➢‣∙·]/.test(t) || ((/^[\-\*]$/.test(t) || t === 'o' || /^o\s+[a-zA-Z0-9(]/.test(t)) && isNewLine);
    const prevGroupText = currentGroup.length > 0 ? currentGroup.map(x => x.str).join(' ').trim() : '';
    const afterCategoryLine = isNewLine && /^[A-Z]\.\s*(?:Fungsi\s+)?(?:Input|Proses|Output|General|Fitur):?$/i.test(prevGroupText) && !/^(Input|Proses|Output|General|Fitur):?$/i.test(t);

    const isLoneMarkerInGroup = currentGroup.length === 1 && /^(?:\d+(?:\.\d+)*|[a-zA-Z]|i{1,3}|iv|vi{1,3}|ix|x)[\.\)]$/.test(currentGroup[0].str.trim()) && !isNewLine;
    if (!isLoneMarkerInGroup && (isCategory || isTop || isUpperCat || isSub || isBullet || afterCategoryLine)) {
      if (currentGroup.length > 0) {
        rawGroups.push(currentGroup);
        currentGroup = [];
      }
    }
    currentGroup.push(tok);
  }
  if (currentGroup.length > 0) {
    rawGroups.push(currentGroup);
  }

  // Polish each group into paragraph runs
  const paragraphs = [];
  for (const group of rawGroups) {
    const runs = [];
    for (let idx = 0; idx < group.length; idx++) {
      const tok = group[idx];
      let prefixSpace = false;

      if (idx > 0) {
        const prevTok = group[idx - 1];
        const prevStr = prevTok.str;
        const currStr = tok.str;
        const sameLine = typeof prevTok.y === 'number' && typeof tok.y === 'number' && Math.abs(tok.y - prevTok.y) <= 4;

        if (currStr.startsWith('-') || prevStr.endsWith('-') || prevStr.endsWith('(') || currStr.startsWith(')')) {
          prefixSpace = false;
        } else if (['Penyemp', 'Ko', 'Li', 'M'].includes(prevStr) || (/[“"][A-Z]$/.test(prevStr) && /^[a-z]/.test(currStr))) {
          prefixSpace = false;
        } else if (sameLine && typeof prevTok.w === 'number' && prevTok.w > 0 && typeof prevTok.x === 'number' && typeof tok.x === 'number') {
          // Gunakan jarak koordinat PDF asli: jika token menempel tanpa spasi (gap < ~14% fontSize), gabung tanpa spasi
          const hasExplicitRawSpace = (prevTok.rawStr && /\s$/.test(prevTok.rawStr)) || (tok.rawStr && /^\s/.test(tok.rawStr));
          if (hasExplicitRawSpace) {
            prefixSpace = true;
          } else {
            const gap = tok.x - (prevTok.x + prevTok.w);
            const spaceThreshold = Math.max(1.2, (prevTok.fontSize || 10) * 0.14);
            prefixSpace = gap >= spaceThreshold;
          }
        } else {
          prefixSpace = true;
        }
      }

      // Short list title followed by a longer, aligned description on a new line.
      // Require enough unused width to rule out ordinary word wrapping.
      const prev = group[idx - 1];
      const titleBreak = idx > 0 && Math.abs(tok.y - prev.y) > 4
        && Math.abs(prev.y - group[0].y) <= 4
        && /^(?:\d+|[a-z])[.)]\s+/i.test(group.slice(0, idx).map(t => t.str).join(' '))
        && tok.x > group[0].x + 4 && /^[A-Z]/.test(tok.str)
        && group.slice(idx).some(t => Math.abs(t.y - tok.y) <= 4
          && t.x + t.w > prev.x + prev.w + Math.max(24, tok.w * tok.str.split(/\s/)[0].length / tok.str.length + 4));
      let cleanedStr = (titleBreak ? '\n' : prefixSpace ? ' ' : '') + tok.str;
      cleanedStr = cleanedStr.replace(/\\\(|\(/g, '(').replace(/\\\)|\)/g, ')');
      cleanedStr = cleanedStr.replace(/\(CIU\\/g, '(CIU)').replace(/\(TKT\\/g, '(TKT)');

      runs.push({
        text: cleanedStr,
        bold: tok.bold,
        italic: tok.italic
      });
    }

    if (runs.length > 0) {
      const fullText = runs.map(r => r.text).join('').trim();
      // Indentasi level 1 jika:
      // - Berupa sub-huruf seperti 'a.', 'b.', 'c.'
      // - Berupa list '(1)', '(a)', atau bullet '•', '-'
      // - Berupa poin nomor (misal '1. Unggah...') yang berada di bawah header kategori (seperti 'Fungsi Input', 'Input:')
      const isUpperCategory = /^[A-Z]\.\s*/.test(fullText);
      const isSubLetter = /^(?:[a-z]|i{1,3}|iv|vi{1,3}|ix|x)[\.\)]\s+/.test(fullText) || /^\([a-zA-Z0-9]+\)\s+/.test(fullText);
      const isBullet = /^[•▪▫◦○●➢‣∙·\-\*]\s*/.test(fullText) || /^o\s+[a-zA-Z0-9(]/.test(fullText);
      const isCategoryHeader = isUpperCategory || /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) || (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText));

      let level = 0;
      if (isSubLetter || isBullet) {
        level = 1;
      }
      const firstX = group[0] && typeof group[0].x === 'number' ? group[0].x : null;
      paragraphs.push({ runs: runs, level: level, isCategory: isCategoryHeader, pdfX: firstX });
    }
  }

  // Clustering posisi horizontal X agar hierarki dalam PDF (misal WBS 4 level campuran) terdeteksi tepat sesuai indentasi asli
  const markerXs = paragraphs
    .filter(p => typeof p.pdfX === 'number' && !isNaN(p.pdfX))
    .filter(p => {
      const ft = (p.runs || []).map(r => r.text).join('').trim();
      return /^(?:[•▪▫◦○●➢‣∙·\*]\s*)?(?:\d+(?:\.\d+)*|[a-zA-Z]|i{1,3}|iv|vi{1,3}|ix|x|\([a-zA-Z0-9]+\))[\.\)]\s*/.test(ft) || /^[•▪▫◦○●➢‣∙·\*]\s*/.test(ft) || /^o\s+[a-zA-Z0-9(]/.test(ft);
    })
    .map(p => p.pdfX)
    .sort((a, b) => a - b);

  const xClusters = [];
  for (const xv of markerXs) {
    if (xClusters.length === 0 || (xv - xClusters[xClusters.length - 1]) > 7) {
      xClusters.push(xv);
    }
  }

  if (xClusters.length >= 2 || (xClusters.length === 1 && paragraphs.every(p => !p.isCategory))) {
    for (const p of paragraphs) {
      if (typeof p.pdfX !== 'number' || isNaN(p.pdfX)) continue;
      const ft = (p.runs || []).map(r => r.text).join('').trim();
      const hasMarker = /^(?:[•▪▫◦\*]\s*)?(?:\d+|[a-zA-Z]|\([a-zA-Z0-9]+\))[\.\)]\s*/.test(ft) || /^[•▪▫◦\*]\s+/.test(ft);
      if (!hasMarker && p.isCategory && p.pdfX < xClusters[0] - 5) {
        p.level = -1; // Header tanpa nomor di kiri luar daftar (gaya SIGAP)
      } else {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let ci = 0; ci < xClusters.length; ci++) {
          const d = Math.abs(p.pdfX - xClusters[ci]);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = ci;
          }
        }
        p.level = bestIdx;
      }
    }
  }

  // Pass ketiga (Task 1): Standarisasi tanda baca akhir pada setiap grup sub-poin
  // - Poin awal s.d. sebelum kedua terakhir: diakhiri titik koma (";")
  // - Poin kedua dari terakhir: diakhiri titik koma dan kata dan ("; dan")
  // - Poin terakhir: diakhiri tanda titik (".")
  applyStandardizedPunctuation(paragraphs);

  // Ekstraksi 1.2: Poin 3.2 Fungsi-fungsi yang tidak diuji dari tokens PDF
  let startIdx12 = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (isSection12Boundary(tokens, i)) {
      startIdx12 = i;
      break;
    }
  }

  const t41Items32 = [];
  if (startIdx12 !== -1) {
    let contentStart12 = -1;
    for (let i = startIdx12; i < Math.min(tokens.length, startIdx12 + 25); i++) {
      const t = tokens[i].str.trim();
      if (/^1\.2\.?(?:\s+Fungsi[\s\-]*(?:fungsi(?:\s+yang(?:\s+tidak(?:\s+di\s*uji)?)?)?)?)?$/i.test(t) ||
        /^(Fungsi\s*-?\s*fungsi(\s+yang(\s+tidak(\s+di\s*uji)?)?)?|(?:fungsi\s+)?yang\s+tidak(\s+di(\s*uji)?)?|tidak\s+di(\s*uji)?|di\s*uji|Fungsi-?|fungsi|yang|tidak|diuji|uji|cakupan|adapun|adalah|sebagai|berikut|[\-\–\—\u2212:])$/i.test(t)) {
        continue;
      }
      contentStart12 = i;
      break;
    }

    if (contentStart12 !== -1) {
      let contentEnd12 = tokens.length;
      for (let j = contentStart12; j < tokens.length; j++) {
        const t = tokens[j].str.trim();
        if (/^(?:\d+\.?\s+)?(?:Aspek\s+Pendukung|Lingkungan\s+Pengujian|Tugas\s+dan\s+Tanggung\s+Jawab|Jadwal)/i.test(t)) {
          contentEnd12 = j;
          break;
        }
        if (/^[1-9]\.?$/.test(t) && (j === 0 || typeof tokens[j].y !== 'number' || typeof tokens[j - 1].y !== 'number' || Math.abs(tokens[j].y - tokens[j - 1].y) > 4)) {
          const nextTokStr = tokens[j + 1] ? tokens[j + 1].str.trim().toLowerCase() : '';
          if (/^(aspek|lingkungan|tugas|jadwal)/i.test(nextTokStr)) {
            contentEnd12 = j;
            break;
          }
        }
      }

      const leftColX12 = tokens[startIdx12] && typeof tokens[startIdx12].x === 'number' ? tokens[startIdx12].x : null;
      const rightColX12 = tokens[contentStart12] && typeof tokens[contentStart12].x === 'number' ? tokens[contentStart12].x : null;
      const col1CutoffX12 = (leftColX12 !== null && rightColX12 !== null && (rightColX12 - leftColX12) > 30)
        ? (leftColX12 + (rightColX12 - leftColX12) * 0.45)
        : null;

      const raw12 = tokens.slice(contentStart12, contentEnd12);
      const filtered12 = [];
      for (let ri = 0; ri < raw12.length; ri++) {
        const tok = raw12[ri];
        const c = tok.str.trim();
        if (/^T\.?\s*4\.\s*\d+$/i.test(c) || isIsolatedPageNum(raw12, ri)) continue;
        if (/^T\.?\s*4\.?$/i.test(c)) {
          if (ri + 1 < raw12.length && /^\d+$/.test(raw12[ri + 1].str.trim()) && Math.abs((raw12[ri + 1].y || 0) - (tok.y || 0)) <= 4) ri++;
          continue;
        }
        if (col1CutoffX12 !== null && typeof tok.x === 'number' && tok.x < col1CutoffX12) continue;
        filtered12.push({ str: c, rawStr: tok.rawStr, x: tok.x, y: tok.y, w: tok.w, fontSize: tok.fontSize });
      }

      let fullStr12 = '';
      for (let idx12 = 0; idx12 < filtered12.length; idx12++) {
        const curr = filtered12[idx12];
        if (idx12 === 0) {
          fullStr12 += curr.str;
        } else {
          const prev = filtered12[idx12 - 1];
          const isNewLine = Math.abs(curr.y - prev.y) > 4;
          const isHyphenEnd = /[a-zA-Z0-9]-$/.test(prev.str);
          const hasExplicitSpace = (prev.rawStr && /\s$/.test(prev.rawStr)) || (curr.rawStr && /^\s/.test(curr.rawStr));
          const isTightGap = !isNewLine && !hasExplicitSpace && typeof prev.w === 'number' && prev.w > 0 && typeof prev.x === 'number' && typeof curr.x === 'number' && (curr.x - (prev.x + prev.w)) < Math.max(1.2, (prev.fontSize || 10) * 0.14);
          if (isHyphenEnd) {
            // Gabung kata ber-strip tanpa spasi (misal: "Fungsi-" + "fungsi" -> "Fungsi-fungsi")
            fullStr12 += curr.str;
          } else if (curr.str === '-' && /[a-zA-Z]$/.test(prev.str) && idx12 + 1 < filtered12.length && /^[a-zA-Z]/.test(filtered12[idx12 + 1].str)) {
            fullStr12 += curr.str;
          } else if (prev.str.endsWith('-') && prev.str.length > 1 && /^[a-zA-Z]/.test(curr.str) && !/\s-$/.test(prev.str)) {
            fullStr12 += curr.str;
          } else if (!isNewLine && (/^[.,;:)\]]$/.test(curr.str) || isTightGap || (!hasExplicitSpace && /\d$/.test(prev.str) && /^\d+$/.test(curr.str)))) {
            fullStr12 += curr.str;
          } else if (isNewLine) {
            fullStr12 += '\n' + curr.str;
          } else {
            fullStr12 += ' ' + curr.str;
          }
        }
      }
      fullStr12 = fullStr12.trim().replace(/\\\(|\(/g, '(').replace(/\\\)|\)/g, ')');
      fullStr12 = fullStr12.replace(/\bT\.?\s*4\.\s*\d+\b/gi, '').trim();
      fullStr12 = fullStr12.replace(/^(?:\d+(?:\.\d+)?\.?\s*)?(?:Fungsi\s*-\s*)?fungsi(?:\s+yang)?(?:\s+tidak)?\s+di\s*uji\s*[:\-–—\s]*/i, '').trim();
      fullStr12 = fullStr12.replace(/(?:^|\r?\n)\s*(?:\d+(?:\.\d+)?\.?\s*)?(?:Fungsi\s*-\s*)?fungsi\s+yang\s+(?:tidak\s+)?di\s*uji\s*(?=\r?\n|$)/gi, '').trim();
      if (fullStr12 && !/^[\-\–\—\s.;:]+$/.test(fullStr12) && !['tidak ada', 'nihil', 'n/a', 'none', 'kosong'].includes(fullStr12.toLowerCase())) {
        const hasNumberedParents12 = /(?:^|\r?\n|\s+)(?:\d+[\.\)]|[a-zA-Z][\.\)])\s+/.test(fullStr12);
        // Tandai batas awal setiap sub-item agar level 0 (- ) vs level 1 (▪ ) terjaga
        const marked12 = fullStr12.replace(/(?:^|\r?\n)\s*(?:([•▪▫◦○●➢‣∙·\-\*])|(o)(?=\s+[a-zA-Z0-9(]))\s*|(?:\s+([•▪▫◦○●➢‣∙·\*])\s+)|(?:\r?\n|\s+)(?![0-9]+\.[0-9]+)(\(?\d+[\.\)]|\(?[a-zA-Z][\.\)])\s+/g, (m, b1, b2, b3, num) => {
          if (b1 || b2 || b3) return '<<<BRK>>><<<SUB>>>';
          if (num) return '<<<BRK>>><<<NUM>>>';
          return ' ';
        });
        const subParts = marked12.split('<<<BRK>>>').filter(Boolean);
        for (const sp of subParts) {
          const isBulletChunk = sp.startsWith('<<<SUB>>>');
          let cleanL = sp.replace(/^<<<(?:SUB|NUM)>>>/, '').replace(/\s*\r?\n\s*/g, ' ').trim().replace(/^(?:[•▪▫◦○●➢‣∙·\-\*]\s*|o\s+(?=[a-zA-Z0-9(])|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+/, '').trim();
          cleanL = cleanL.replace(/\s*\bT\.?\s*4\.\s*\d+\b\s*/gi, ' ').trim();
          cleanL = cleanL.replace(/^(?:\d+(?:\.\d+)?\.?\s*)?(?:(?:Fungsi\s*-\s*)?fungsi(?:\s+yang)?(?:\s+tidak)?|(?:yang\s+)?tidak)?\s*di\s*uji\s*[:\-–—\u2212\s]*/i, '').trim();
          cleanL = cleanL.replace(/[;\.]\s*$/, '').trim();
          if (cleanL && !/^[\-\–\—\u2212\s.;:]+$/.test(cleanL) && !/^\d{1,3}$/.test(cleanL) && !['tidak ada', 'nihil', 'n/a', 'none', 'kosong'].includes(cleanL.toLowerCase())) {
            t41Items32.push({ text: cleanL, level: (hasNumberedParents12 && isBulletChunk) ? 1 : 0 });
          }
        }
      }
    }
  }

  const DEFAULT_T42_ITEMS = [
    { text: "Fungsi existing yang tidak terdampak tidak diuji", level: 0 },
    { text: "Validitas data akan diuji pada User Acceptance Test (UAT)", level: 0 }
  ];

  const merged32Items = [...t41Items32, ...DEFAULT_T42_ITEMS];
  const paragraphs32 = merged32Items.map(item => {
    const rawStr = typeof item === 'string' ? item : item.text;
    const lvl32 = typeof item === 'string' ? 0 : (item.level || 0);
    const cleanT = rawStr.replace(/^(?:[•▪▫◦○●➢‣∙·\-\*]\s*|\(?\d+[\.\)]\s*|\(?[a-zA-Z][\.\)]\s*)+/, '').trim();
    const prefix32 = lvl32 === 1 ? '▪ ' : '- ';
    return {
      runs: [{ text: prefix32 + cleanT, bold: false, italic: false }],
      level: lvl32,
      isCategory: false,
      isSection32: true
    };
  });

  applyStandardizedPunctuation(paragraphs32);
  applyPuebiAndForeignFormatting(paragraphs);
  applyPuebiAndForeignFormatting(paragraphs32);

  const raw11Text = selected.map(t => t.str).join(' ').replace(/\s+/g, ' ').trim();
  const raw12Text = t41Items32.map(it => (typeof it === 'string' ? it : it.text)).join('\n');

  return {
    scope31: paragraphs,
    scope32: paragraphs32,
    raw: {
      section11Text: raw11Text,
      section12Text: raw12Text
    }
  };
}

/**
 * Menerapkan standarisasi tanda baca akhir poin (; dan .) sesuai kaidah laporan T.4.2
 */
function applyStandardizedPunctuation(paragraphs) {
  // Algoritma stack multi-level: mendukung kedalaman hierarki bebas (0, 1, 2, 3, dst.)
  const isHeaderItem = (p) => {
    const fullText = (p.runs || []).map(r => r.text).join('').trim();
    return Boolean(
      p.isCategory ||
      /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      /^\d+\.\s+(Fungsi\s+)(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText) && !/^[a-z]\./.test(fullText))
    );
  };

  const stack = [];
  const finishedGroups = [];

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const lvl = p.level || 0;

    if (isHeaderItem(p)) {
      while (stack.length > 0 && stack[stack.length - 1].level >= lvl) {
        finishedGroups.push({ items: stack.pop().items, continuesParent: false });
      }
      continue;
    }

    while (stack.length > 0 && stack[stack.length - 1].level > lvl) {
      const popped = stack.pop().items;
      const continuesParent = stack.length > 0 && popped.some(it => it.p.isSection32);
      finishedGroups.push({ items: popped, continuesParent });
    }
    if (stack.length === 0 || stack[stack.length - 1].level < lvl) {
      stack.push({ level: lvl, items: [] });
    }

    const nextP = i + 1 < paragraphs.length ? paragraphs[i + 1] : null;
    const hasChildren = Boolean(nextP && !isHeaderItem(nextP) && (nextP.level || 0) > lvl);
    stack[stack.length - 1].items.push({ p, hasChildren });
  }

  while (stack.length > 0) {
    finishedGroups.push({ items: stack.pop().items, continuesParent: false });
  }

  for (const fg of finishedGroups) {
    const group = fg.items;
    const len = group.length;
    for (let idx = 0; idx < len; idx++) {
      const { p, hasChildren } = group[idx];
      if (hasChildren) {
        // Setiap poin induk yang memiliki sub-poin di bawahnya diakhiri titik dua ':'
        formatParagraphEnding(p, ':');
      } else if (fg.continuesParent) {
        // Sub-bullet (▪) di dalam 3.2 tetap diakhiri ';' karena daftar induk '-' masih berlanjut
        formatParagraphEnding(p, ';');
      } else if (len === 1) {
        formatParagraphEnding(p, '.');
      } else if (idx < len - 2) {
        formatParagraphEnding(p, ';');
      } else if (idx === len - 2) {
        formatParagraphEnding(p, '; dan');
      } else {
        formatParagraphEnding(p, '.');
      }
    }
  }
}

/**
 * Membersihkan tanda baca lama di ujung run terakhir dan menambahkan suffix yang baru
 */
function formatParagraphEnding(paragraph, suffix) {
  if (!paragraph || !paragraph.runs || paragraph.runs.length === 0) return;

  // Cari run paling terakhir yang berisi teks bukan spasi kosong
  let lastRun = null;
  for (let i = paragraph.runs.length - 1; i >= 0; i--) {
    if (paragraph.runs[i].text && paragraph.runs[i].text.trim().length > 0) {
      lastRun = paragraph.runs[i];
      break;
    }
  }
  if (!lastRun) return;

  // Hapus tanda baca lama di akhir: titik, koma, titik koma, dan kata "dan" yang menempel di ujung
  let t = lastRun.text.trimEnd();
  t = t.replace(/\s+(dan|serta)$/i, ''); // Hapus kata "dan" lama jika ada
  t = t.replace(/[;.,:!\s]+$/, '');     // Hapus tanda baca lama

  lastRun.text = t + suffix;
}

// ---------------------------------------------------------------------------
// STANDARISASI PUEBI & CETAK MIRING (ITALIC) KATA/ISTILAH ASING
// ---------------------------------------------------------------------------

// Muat Kamus Komprehensif dari libs/dictionary.js jika tersedia
if (typeof T42_DICT === 'undefined' && typeof require !== 'undefined') {
  try {
    globalThis.T42_DICT = require('./libs/dictionary.js');
  } catch (e) { }
}

const FOREIGN_PHRASES = (typeof T42_DICT !== 'undefined' && T42_DICT.FOREIGN_PHRASES) || [
  'User Acceptance Testing', 'User Acceptance Test',
  'System Integration Testing', 'System Integration Test',
  'Learning Management System', 'Content Management System',
  'role-based access control', 'disaster recovery center',
  'disaster recovery plan', 'business continuity plan',
  'business as usual', 'service level agreement',
  'single sign-on', 'user-friendly', 'joint audit', 'exit meeting',
  'server development', 'server production', 'server staging',
  'real-time', 'real time', 'e-learning', 'data warehouse', 'batch processing',
  'batch process', 'batch job', 'end of day', 'end-of-day', 'cut off', 'cut-off',
  'unit testing', 'unit test', 'smoke testing', 'smoke test',
  'stress testing', 'stress test', 'load testing', 'load test',
  'regression testing', 'regression test', 'penetration testing', 'penetration test',
  'security testing', 'security test', 'performance testing', 'performance test',
  'front-end', 'front end', 'back-end', 'back end', 'full-stack', 'full stack',
  'end-to-end', 'end to end', 'pull request', 'merge request', 'code review',
  'health check', 'high availability', 'load balancer', 'disaster recovery',
  'user login', 'user guide', 'user manual', 'user management', 'user access', 'user interface',
  'audit trail', 'audit log', 'test case', 'test cases', 'test script', 'test scripts',
  'test scenario', 'test scenarios', 'test data', 'negative test', 'negative testing',
  'positive test', 'positive testing', 'maker checker', 'maker-checker',
  'back office', 'front office', 'back-office', 'front-office',
  'data dictionary', 'source code', 'change request', 'release note', 'release notes',
  'bug fix', 'bug fixing', 'root cause analysis', 'push notification',
  'third party', 'third-party', 'error handling', 'read only', 'read-only'
];

const FOREIGN_WORDS = (typeof T42_DICT !== 'undefined' && T42_DICT.FOREIGN_WORDS) || new Set([
  'input', 'inputs', 'output', 'outputs', 'storage', 'client', 'clients', 'server', 'servers',
  'existing', 'upload', 'uploads', 'uploaded', 'uploading', 'download', 'downloads', 'downloaded', 'downloading',
  'view', 'views', 'viewed', 'viewing', 'preview', 'previews', 'file', 'files', 'deploy', 'deployed', 'deployment',
  'update', 'updates', 'updated', 'updating', 'bugs', 'bug', 'review', 'reviews',
  'thumbnail', 'minisite', 'responsive', 'tools', 'tool', 'online', 'offline',
  'dashboard', 'dashboards', 'query', 'queries', 'database', 'databases', 'db',
  'staging', 'production', 'development', 'testing', 'tested', 'tester', 'testers', 'developer', 'developers',
  'framework', 'error', 'errors', 'field', 'fields', 'dropdown', 'dropdowns', 'pop-up', 'popup', 'popups',
  'login', 'logout', 'flag', 'flags', 'default', 'defaults', 'header', 'headers', 'footer', 'footers',
  'cookie', 'cookies', 'session', 'sessions', 'cache', 'caches', 'bypass', 'bypassed', 'patch', 'patches',
  'commit', 'commits', 'merge', 'merges', 'branch', 'branches', 'master',
  'endpoint', 'endpoints', 'payload', 'payloads', 'token', 'tokens', 'request', 'requests',
  'response', 'responses', 'log', 'logs', 'logging', 'audit', 'audits', 'runner', 'runners',
  'script', 'scripts', 'syntax', 'render', 'rendered', 'mock', 'mocks', 'null',
  'string', 'boolean', 'integer', 'float', 'array', 'object', 'objects', 'list', 'lists', 'table', 'tables',
  'record', 'records', 'row', 'rows', 'column', 'columns', 'card', 'cards', 'badge', 'badges',
  'modal', 'modals', 'tooltip', 'tooltips', 'layout', 'layouts',
  'interface', 'interfaces', 'gateway', 'gateways', 'router', 'routers', 'network', 'traffic',
  'engine', 'engines', 'scheduler', 'schedulers', 'trigger', 'triggers', 'cron', 'job', 'jobs',
  'queue', 'queues', 'worker', 'workers', 'daemon', 'memory', 'disk', 'cpu',
  'host', 'hosts', 'domain', 'domains', 'url', 'urls', 'cloud', 'cluster', 'node', 'nodes',
  'instance', 'instances', 'container', 'containers', 'docker', 'pod', 'pods',
  'pipeline', 'pipelines', 'release', 'releases', 'tag', 'tags', 'issue', 'issues',
  'ticket', 'tickets', 'defect', 'defects', 'enhancement', 'feature', 'features',
  'hotfix', 'rollback', 'revert', 'push', 'pull', 'fetch', 'rebase', 'stash', 'diff',
  'remote', 'local', 'repo', 'repository', 'build', 'builds', 'compile', 'debug',
  'trace', 'profiling', 'benchmark', 'metric', 'metrics', 'alert', 'alerts',
  'monitor', 'monitors', 'uptime', 'downtime', 'failover', 'backup', 'backups', 'restore',
  'firewall', 'vpn', 'ssl', 'tls', 'certificate', 'encryption', 'decryption',
  'hash', 'salt', 'auth', 'authentication', 'authorization', 'credential', 'credentials',
  'permission', 'permissions', 'role', 'roles', 'user', 'users', 'admin', 'admins', 'superadmin',
  'guest', 'tenant', 'workspace', 'account', 'accounts', 'profile', 'profiles',
  'setting', 'settings', 'config', 'configs', 'configuration', 'configurations',
  'env', 'variable', 'variables', 'secret', 'secrets', 'key', 'keys', 'value', 'values',
  'param', 'params', 'argument', 'arguments', 'option', 'options', 'command', 'commands',
  'template', 'templates', 'theme', 'themes', 'style', 'styles', 'font', 'fonts', 'icon', 'icons',
  'asset', 'assets', 'image', 'images', 'video', 'videos', 'audio', 'attachment', 'attachments',
  'folder', 'folders', 'directory', 'directories', 'path', 'paths', 'link', 'links',
  'route', 'routes', 'service', 'services', 'microservice', 'microservices', 'monolith',
  'socket', 'packet', 'middleware', 'interceptor', 'handler', 'handlers', 'controller', 'controllers',
  'model', 'models', 'entity', 'entities', 'schema', 'schemas', 'migration', 'migrations',
  'seed', 'factory', 'fixture', 'test', 'tests', 'coverage', 'stub', 'spy', 'assertion',
  'expectation', 'artifact', 'artifacts', 'sandbox', 'email', 'e-mail', 'mail',
  'approve', 'approves', 'approved', 'approval', 'approvals',
  'submit', 'submits', 'submitted', 'submission', 'submissions',
  'export', 'exports', 'exported', 'import', 'imports', 'imported',
  'reset', 'resets', 'click', 'check', 'checks', 'cancel', 'cancels', 'cancelled',
  'delete', 'deletes', 'deleted', 'generate', 'generates', 'generated',
  'refresh', 'refreshes', 'refreshed', 'sync', 'syncs', 'synced', 'synchronize', 'synchronized',
  'filter', 'filters', 'search', 'searches', 'print', 'prints', 'printed', 'preview', 'previews',
  'scan', 'scans', 'scanned', 'edit', 'edits', 'edited', 'connect', 'disconnect',
  'install', 'uninstall', 'setup', 'guide', 'guides', 'manual', 'manuals',
  'item', 'items', 'batch', 'batches', 'channel', 'channels', 'draft', 'drafts',
  'flow', 'flows', 'workflow', 'workflows', 'form', 'forms',
  'screen', 'screens', 'screenshot', 'screenshots',
  'button', 'buttons', 'checkbox', 'checkboxes', 'toggle', 'toggles', 'tab', 'tabs',
  'case', 'cases', 'scenario', 'scenarios', 'step', 'steps',
  'dummy', 'mockup', 'mock-up', 'mandatory', 'optional', 'timeout', 'timeouts',
  'realtime', 'backend', 'frontend', 'fullstack', 'cutoff',
  'password', 'passwords', 'passcode', 'username', 'usernames',
  'sign-in', 'sign-out', 'signin', 'signout', 'signup', 'sign-up',
  'maker', 'checker', 'approver', 'signer', 'handling', 'limit', 'limits',
  'level', 'levels', 'third-party', 'penetration', 'security',
  'code', 'codes', 'source', 'sources', 'overview', 'summary', 'notes', 'note',
  'details', 'action', 'actions', 'event', 'events', 'state', 'states',
  'scope', 'scopes', 'rule', 'rules', 'device', 'devices', 'platform', 'platforms',
  'browser', 'browsers', 'mobile', 'desktop', 'web', 'website', 'websites',
  'app', 'apps', 'application', 'applications', 'notification', 'notifications'
]);

const ID_STOPWORDS = (typeof T42_DICT !== 'undefined' && T42_DICT.ID_STOPWORDS) || new Set([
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
  'validitas', 'orang', 'bagian', 'manajemen', 'program', 'kualitas',
  'personil', 'durasi', 'target', 'jaringan', 'tugas', 'tanggung', 'jawab',
  'satuan', 'kerja', 'koordinator', 'air', 'cat', 'buku', 'tali', 'pasar',
  'kantor', 'desa', 'kota', 'parameter', 'media', 'berkas',
  'per', 'hari', 'denda', 'perhitungan', 'pertama', 'kali', 'eksternal', 'internal',
  'dilakukan', 'terkait', 'dokumen', 'ketentuan', 'kebijakan', 'aturan', 'seluruh',
  'semua', 'tiap', 'setiap', 'menu'
]);

/**
 * Memformat string teks sesuai kaidah PUEBI & mencetak miring (tag <i></i>) istilah asing.
 */
function formatPuebiAndForeignText(text) {
  if (!text) return '';

  // 1. Normalisasi kata Indonesia yang salah ber-strip
  text = text.replace(/\bdi[\s\-]+unggah\b/gi, 'diunggah');
  text = text.replace(/\bdi[\s\-]+unduh\b/gi, 'diunduh');

  // 2. Bentuk baku serapan khusus
  text = text.replace(/\bpenginputan\b/gi, 'peng-<i>input</i>-an');

  // 3. Imbuhan Indonesia + kata dasar asing (di-upload, meng-input, peng-input-an, dll.)
  const prefixes = '(?:di|meng|men|mem|menge|peng|pem|pen|penge|ter|ber)';
  const suffixes = '(?:kan|i|an|nya)';
  const roots = Array.from(FOREIGN_WORDS).sort((a, b) => b.length - a.length).join('|');

  const regNoStrip = new RegExp(`\\b(${prefixes})(${roots})(${suffixes})?\\b`, 'gi');
  text = text.replace(regNoStrip, (m, p1, p2, p3) => p3 ? `${p1}-<i>${p2}</i>-${p3}` : `${p1}-<i>${p2}</i>`);

  const regStrip = new RegExp(`\\b(${prefixes})[\\s\\-]+(${roots})(?:[\\s\\-]+(${suffixes}))?\\b`, 'gi');
  text = text.replace(regStrip, (m, p1, p2, p3) => p3 ? `${p1}-<i>${p2}</i>-${p3}` : `${p1}-<i>${p2}</i>`);

  // 4. Frasa asing multi-word di luar tag <i> (User Acceptance Test, single sign-on, dll.)
  const sortedPhrases = [...FOREIGN_PHRASES].sort((a, b) => b.length - a.length);
  for (const phrase of sortedPhrases) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reg = new RegExp(`\\b${escaped}\\b`, 'gi');
    const parts = text.split(/(<[^>]+>)/);
    let insideI = false;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.toLowerCase() === '<i>') {
        insideI = true;
      } else if (p.toLowerCase() === '</i>') {
        insideI = false;
      } else if (!insideI && !p.startsWith('<')) {
        parts[i] = p.replace(reg, (m) => `<i>${m}</i>`);
      }
    }
    text = parts.join('');
  }

  // 5. Kata asing tunggal di luar tag <i>
  function replWord(word) {
    const low = word.toLowerCase();
    // Akronim all-caps 2 huruf atau lebih (UAT, SIT, OJK, ARO, APOLO, PMV) tetap tegak
    if (word === word.toUpperCase() && word.length >= 2 && /^[A-Z0-9]+$/.test(word)) {
      return word;
    }
    // Kata stopwords Indonesia tetap tegak
    if (ID_STOPWORDS.has(low)) {
      return word;
    }
    // Kata ulang & kata majemuk istilah asing dengan tanda hubung (item-item, user-friendly, sign-on)
    if (word.includes('-')) {
      const parts = low.split('-').filter(Boolean);
      const hyphenParticles = new Set(['on', 'off', 'in', 'out', 'to', 'up', 'down', 'by', 'friendly', 'based', 'driven', 'ready', 'only', 'time', 'end', 'side', 'level', 'step']);
      if (parts.length === 2 && parts[0] === parts[1] && FOREIGN_WORDS.has(parts[0])) {
        return `<i>${word}</i>`;
      }
      if (parts.length >= 2 &&
        !parts.some(pt => ID_STOPWORDS.has(pt)) &&
        parts.some(pt => FOREIGN_WORDS.has(pt)) &&
        parts.every(pt => FOREIGN_WORDS.has(pt) || hyphenParticles.has(pt))) {
        return `<i>${word}</i>`;
      }
    }
    // Istilah asing dicetak miring
    if (FOREIGN_WORDS.has(low)) {
      return `<i>${word}</i>`;
    }
    return word;
  }

  const parts = text.split(/(<[^>]+>)/);
  let insideI = false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.toLowerCase() === '<i>') {
      insideI = true;
    } else if (p.toLowerCase() === '</i>') {
      insideI = false;
    } else if (!insideI && !p.startsWith('<')) {
      parts[i] = p.replace(/\b[a-zA-Z0-9_\-]+\b/g, replWord);
    }
  }

  let res = parts.join('');
  res = res.replace(/<i>\s*<i>/gi, '<i>').replace(/<\/i>\s*<\/i>/gi, '</i>');
  return res;
}

/**
 * Memecah paragraph runs menjadi sub-runs terstruktur { text, bold, italic }
 * berdasarkan hasil pemformatan PUEBI dan tag <i> istilah asing.
 */
function applyPuebiAndForeignFormatting(paragraphs) {
  if (!paragraphs || !paragraphs.length) return;

  for (const p of paragraphs) {
    if (!p.runs || !p.runs.length) continue;

    // Gabungkan run berurutan yang memiliki atribut bold & italic sama
    // agar frasa multi-kata/tanda hubung (seperti "user-friendly", "single sign-on", "User Acceptance Test")
    // tidak terpecah antar token PDF.
    const mergedRuns = [];
    for (const r of p.runs) {
      if (!r.text) continue;
      const prev = mergedRuns[mergedRuns.length - 1];
      if (prev && (!!prev.bold === !!r.bold) && (!!prev.italic === !!r.italic)) {
        prev.text += r.text;
      } else {
        mergedRuns.push({ text: r.text, bold: !!r.bold, italic: !!r.italic });
      }
    }

    const newRuns = [];
    for (const r of mergedRuns) {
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

// ---------------------------------------------------------------------------
// 3. COPY TO CLIPBOARD (Native Word Auto-List HTML + Plain Text Fallback)
// ---------------------------------------------------------------------------

/**
 * Menghapus prefix penomoran/huruf manual (misal: "1. ", "• 1. ", "a. ", "- ") dari runs
 * agar penomoran di-handle resmi oleh Word Auto-List tanpa double numbering.
 */
function stripLeadingPrefixFromRuns(runs) {
  if (!runs || runs.length === 0) return { runs: [], prefix: '' };
  const cloned = runs.map(r => ({ ...r }));
  const fullText = cloned.map(r => r.text).join('');

  const prefixRegex = /^(\s*(?:[•▪▫◦○●➢‣∙·\-\*]\s*)?(?:\d+(?:\.\d+)*|[a-zA-Z]|i{1,3}|iv|vi{1,3}|ix|x|\([a-zA-Z0-9]+\))[\.\)]\s*|\s*[•▪▫◦○●➢‣∙·]\s*|\s*[\-\*]\s+|\s*o\s+(?=[a-zA-Z0-9(]))/;
  const m = fullText.match(prefixRegex);
  if (!m) {
    return { runs: cloned, prefix: '' };
  }

  const prefixLen = m[0].length;
  const prefixStr = m[0];
  let charsToRemove = prefixLen;

  for (let i = 0; i < cloned.length && charsToRemove > 0; i++) {
    const r = cloned[i];
    if (r.text.length <= charsToRemove) {
      charsToRemove -= r.text.length;
      r.text = '';
    } else {
      r.text = r.text.substring(charsToRemove);
      charsToRemove = 0;
    }
  }

  const cleanRuns = cloned.filter(r => r.text.length > 0);
  return { runs: cleanRuns, prefix: prefixStr };
}

/**
 * Render runs ke HTML dengan font Bookman Old Style 10pt dan tag format
 */
function renderRunsToHtml(runs) {
  let html = '';
  for (const r of runs) {
    let t = escapeHtml(r.text).replace(/\n/g, '<br>');
    let spanStyle = "font-family: 'Bookman Old Style', serif; font-size: 10.0pt; line-height: 1.15; mso-ascii-font-family: 'Bookman Old Style'; mso-hansi-font-family: 'Bookman Old Style'; mso-bidi-font-family: 'Bookman Old Style';";
    if (r.bold) spanStyle += " font-weight: bold;";
    if (r.italic) spanStyle += " font-style: italic;";
    html += `<span style="${spanStyle}">${t}</span>`;
  }
  return html;
}

/**
 * Mengubah paragraf menjadi struktur Native Word Auto-List (<ol>, <li>, <ol type="a">)
 * lengkap dengan font Bookman Old Style 10pt dan hanging indent resmi Word.
 */
function convertParagraphsToNativeWordHtml(paragraphs) {
  if (!paragraphs || paragraphs.length === 0) return '';

  const baseFont = "font-family: 'Bookman Old Style', serif; font-size: 10.0pt; line-height: 1.15; text-align: justify; mso-ascii-font-family: 'Bookman Old Style'; mso-hansi-font-family: 'Bookman Old Style'; mso-bidi-font-family: 'Bookman Old Style';";
  let html = `<div style="${baseFont}">\n`;

  let isUnderSection32 = (currentActiveTab === '32');

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const rawRuns = p.runs || p;
    const fullText = (rawRuns || []).map(r => r.text).join('').trim();
    if (!fullText) continue;

    const cleanText = fullText.replace(/^[•\-\*]\s+/, '').trim();

    // 1. Judul Bagian Utama (misal: "3.1. Fungsi-fungsi yang diuji" atau "3.2. ...")
    if (p.isCategory && /^3\.[12]\./.test(cleanText)) {
      if (/^3\.2\./.test(cleanText)) {
        isUnderSection32 = true;
      } else if (/^3\.1\./.test(cleanText)) {
        isUnderSection32 = false;
      }
      html += `<p style="${baseFont} font-weight: bold; margin: 6px 0 2px 0;">${renderRunsToHtml(rawRuns)}</p>\n`;
      continue;
    }

    // 2. Deteksi Poin 3.2: di Tab 3.2, di bawah subbab 3.2, atau ditandai isSection32
    const isCategoryHeader = p.isCategory ||
      /^(?:[•\-\*]\s*)?(?:\d+\.\s*)?(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      (cleanText.endsWith(':') && cleanText.split(' ').length <= 3 && !/^\d+\./.test(cleanText) && !/^[a-z]\./.test(cleanText));
    const isSection32Item = (isUnderSection32 || p.isSection32) && !isCategoryHeader;

    if (isSection32Item) {
      const stripped = stripLeadingPrefixFromRuns(rawRuns);
      const lvl32 = (typeof p.level === 'number' && p.level > 0) ? 1 : 0;
      const bullet32 = lvl32 === 1 ? '&#9642;' : '-';
      const marginPt32 = lvl32 === 1 ? 36 : 18;
      html += `<p style="${baseFont} margin: 0; margin-left: ${marginPt32}pt; text-indent: -18pt;">${bullet32} &nbsp; ${renderRunsToHtml(stripped.runs)}</p>\n`;
      continue;
    }

    // 3. Poin 3.1: Pertahankan prefix asli T.4.1 (1., a., •, A., dst.) + tab + hanging indent sesuai kedalaman level
    const stripped = stripLeadingPrefixFromRuns(rawRuns);
    const cleanPrefix = (stripped.prefix || '').trim();
    const lvl = typeof p.level === 'number' ? p.level : 0;

    if (!cleanPrefix || lvl < 0) {
      const leftPt = Math.max(0, lvl) * 18;
      html += `<p style="${baseFont} margin: 0; margin-left: ${leftPt}pt;">${renderRunsToHtml(rawRuns)}</p>\n`;
    } else {
      const leftPt = (lvl + 1) * 18;
      const prefixBold = Boolean(rawRuns[0] && rawRuns[0].bold);
      const prefixHtml = renderRunsToHtml([{ text: cleanPrefix, bold: prefixBold, italic: false }]);
      html += `<p style="${baseFont} margin: 0; margin-left: ${leftPt}pt; text-indent: -18pt;">${prefixHtml}<span style="mso-tab-count:1;">&nbsp;&nbsp; </span>${renderRunsToHtml(stripped.runs)}</p>\n`;
    }
  }

  html += '</div>';
  return html;
}

btnCopy.addEventListener('click', async () => {
  const plainText = getEditorPlainText().trim();
  if (!plainText) return;

  // Pastikan ejaan PUEBI, cetak miring, dan tanda baca terstandarisasi sebelum disalin
  saveEditorChangesToCurrentTab();
  applyStandardizedPunctuation(currentScope31);
  applyStandardizedPunctuation(currentScope32);
  applyPuebiAndForeignFormatting(currentScope31);
  applyPuebiAndForeignFormatting(currentScope32);

  // Generate clean Native Word Auto-List HTML dengan font baku Bookman Old Style 10pt
  const paragraphs = getParagraphsFromEditor();
  const innerHtml = convertParagraphsToNativeWordHtml(paragraphs);

  const exportHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  @font-face {
    font-family: "Bookman Old Style";
  }
  body, div, p, ol, li, span {
    font-family: "Bookman Old Style", serif !important;
    font-size: 10.0pt !important;
    line-height: 1.15 !important;
    mso-ascii-font-family: "Bookman Old Style" !important;
    mso-hansi-font-family: "Bookman Old Style" !important;
    mso-bidi-font-family: "Bookman Old Style" !important;
  }
</style>
</head>
<body>
<!--StartFragment-->
${innerHtml}
<!--EndFragment-->
</body>
</html>`;

  try {
    if (navigator.clipboard && navigator.clipboard.write) {
      const blobHtml = new Blob([exportHtml], { type: 'text/html' });
      const blobText = new Blob([plainText], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': blobHtml,
          'text/plain': blobText
        })
      ]);
      showToast("Tersalin ke Clipboard sebagai Native Word Auto-List! Siap dipaste ke Word ✔");
      return;
    }
  } catch (err) {
    console.warn("ClipboardItem API failed, fallback to standard copy:", err);
  }

  // Fallback
  try {
    await navigator.clipboard.writeText(plainText);
    showToast("Tersalin ke Clipboard (Plain Text)! ✔");
  } catch (err) {
    const range = document.createRange();
    range.selectNodeContents(resultEditor);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('copy');
    showToast("Tersalin ke Clipboard! ✔");
  }
});

// Download TXT
btnDownloadTxt.addEventListener('click', () => {
  saveEditorChangesToCurrentTab();
  const baseName = currentInputFile ? currentInputFile.name.replace(/\.(docx|pdf)$/i, '') : 'T41_Ruang_Lingkup';

  let content = "=== 3.1. Fungsi-fungsi yang diuji ===\n";
  for (const p of currentScope31) {
    const txt = (p.runs || []).map(r => r.text).join('');
    content += `${p.level === 1 ? '   ' : ''}${txt}\n`;
  }
  content += "\n=== 3.2. Fungsi-fungsi yang tidak diuji ===\n";
  for (const p of currentScope32) {
    const txt = (p.runs || []).map(r => r.text).join('');
    content += `${txt}\n`;
  }

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Ruang_Lingkup_${baseName}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("File .TXT berhasil didownload! 📥");
});

// Cetak / Ekspor PDF Resmi Laporan Ruang Lingkup
if (btnPrintPdf) {
  btnPrintPdf.addEventListener('click', () => {
    saveEditorChangesToCurrentTab();
    applyStandardizedPunctuation(currentScope31);
    applyStandardizedPunctuation(currentScope32);
    applyPuebiAndForeignFormatting(currentScope31);
    applyPuebiAndForeignFormatting(currentScope32);

    const docTitle = currentInputFile ? `Ruang Lingkup SIT - ${currentInputFile.name.replace(/\.[^/.]+$/, '')}` : 'Laporan Hasil Pengujian SIT';
    const html31 = convertParagraphsToNativeWordHtml(currentScope31);
    const html32 = convertParagraphsToNativeWordHtml(currentScope32, true);

    const printHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(docTitle)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 2.5cm 2.5cm 2.5cm 2.5cm;
  }
  body {
    font-family: 'Bookman Old Style', serif;
    font-size: 10pt;
    line-height: 1.15;
    color: #1a1a1a;
    margin: 0;
    padding: 24px;
    background: #fff;
  }
  .doc-header {
    text-align: center;
    font-weight: bold;
    font-size: 12pt;
    margin-bottom: 24px;
    text-transform: uppercase;
    border-bottom: 2px solid #222;
    padding-bottom: 8px;
  }
  .chapter-title {
    font-size: 11pt;
    font-weight: bold;
    margin-top: 16px;
    margin-bottom: 8px;
  }
  .intro-text {
    margin-bottom: 12px;
    text-align: justify;
  }
  table.t42-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    margin-bottom: 16px;
  }
  table.t42-table th, table.t42-table td {
    border: 1px solid #444;
    padding: 8px 10px;
    vertical-align: top;
    font-size: 10pt;
    line-height: 1.15;
  }
  table.t42-table td.col-header {
    width: 28%;
    font-weight: bold;
    background-color: #f7f9fa;
  }
  table.t42-table td.col-content {
    width: 72%;
    text-align: justify;
  }
  ol {
    margin: 0;
    padding-left: 20px;
  }
  li {
    margin-bottom: 8pt;
  }
  @media print {
    body {
      padding: 0;
    }
    .no-print {
      display: none !important;
    }
  }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom: 16px; padding: 12px 16px; background: #e0f2fe; border: 1px solid #bae6fd; border-radius: 6px; display: flex; justify-content: space-between; align-items: center;">
    <div><strong>Preview Dokumen PDF:</strong> Gunakan menu printer browser untuk menyimpan sebagai <strong>Save as PDF</strong>.</div>
    <button onclick="window.print()" style="background: #0284c7; color: white; border: none; padding: 8px 16px; border-radius: 4px; font-weight: bold; cursor: pointer;">Cetak / Simpan PDF</button>
  </div>
  <div class="doc-header">Laporan Hasil Pengujian SIT</div>
  <div class="chapter-title">3. RUANG LINGKUP PENGUJIAN</div>
  <div class="intro-text">Sistem telah diuji pada tahap <i>System Integration Testing</i> (SIT) dengan rincian fungsi sebagai berikut:</div>

  <table class="t42-table">
    <tr>
      <td class="col-header">3.1. Fungsi-fungsi yang diuji</td>
      <td class="col-content">
        ${html31}
      </td>
    </tr>
    <tr>
      <td class="col-header">3.2. Fungsi-fungsi yang tidak diuji</td>
      <td class="col-content">
        ${html32}
      </td>
    </tr>
  </table>
</body>
</html>`;

    const blob = new Blob([printHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (win) {
      win.focus();
      setTimeout(() => {
        try { win.print(); } catch (e) { }
      }, 500);
    } else {
      showToast("Pop-up diblokir browser, mohon izinkan pop-up untuk mencetak PDF! ⚠️");
    }
  });
}

// DOCX File Selection Handler (Template T.4.2)
fileDocxInput.addEventListener('change', (e) => {
  if (!e.target.files || e.target.files.length === 0) return;
  currentDocxFile = e.target.files[0];
  docxFilenameLabel.innerHTML = `Template T.4.2: <strong>${currentDocxFile.name}</strong>`;

  const text = getEditorPlainText().trim();
  if (text.length > 0 && !text.startsWith("Sedang membaca")) {
    setDocxButtonsDisabled(false);
  }
  showToast("Template T.4.2 siap untuk diinjeksi! 📄");
});

function romanToIntSimple(str) {
  const map = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let total = 0;
  const s = (str || '').toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const cur = map[s[i]] || 0;
    const nxt = map[s[i + 1]] || 0;
    total += cur < nxt ? -cur : cur;
  }
  return total || 1;
}

function classifyPrefixForAutoList(cleanPrefix, level, nextSameLevelPrefix = '') {
  if (!cleanPrefix || level < 0) return null;
  if (/^\d+\.\d+/.test(cleanPrefix)) return null;

  let m;
  if ((m = cleanPrefix.match(/^(\d+)\.$/))) {
    return { key: 'dec_dot', numFmt: 'decimal', lvlTextTpl: '%L.', start: parseInt(m[1], 10) || 1 };
  }
  if ((m = cleanPrefix.match(/^(\d+)\)$/))) {
    return { key: 'dec_paren', numFmt: 'decimal', lvlTextTpl: '%L)', start: parseInt(m[1], 10) || 1 };
  }
  if ((m = cleanPrefix.match(/^\((\d+)\)$/))) {
    return { key: 'dec_wrap', numFmt: 'decimal', lvlTextTpl: '(%L)', start: parseInt(m[1], 10) || 1 };
  }
  if ((m = cleanPrefix.match(/^([A-Z])\.$/))) {
    return { key: 'upper_dot', numFmt: 'upperLetter', lvlTextTpl: '%L.', start: m[1].charCodeAt(0) - 64 };
  }
  if ((m = cleanPrefix.match(/^([A-Z])\)$/))) {
    return { key: 'upper_paren', numFmt: 'upperLetter', lvlTextTpl: '%L)', start: m[1].charCodeAt(0) - 64 };
  }
  if ((m = cleanPrefix.match(/^(ii|iii|iv|vi{1,3}|ix|xi{1,3}|[ivxlcdm]{2,})\.$/i))) {
    return { key: 'lroman_dot', numFmt: 'lowerRoman', lvlTextTpl: '%L.', start: romanToIntSimple(m[1]) };
  }
  if ((m = cleanPrefix.match(/^([a-z])\.$/))) {
    if (m[1] === 'i' && /^ii[\.\)]$/i.test((nextSameLevelPrefix || '').trim())) {
      return { key: 'lroman_dot', numFmt: 'lowerRoman', lvlTextTpl: '%L.', start: 1 };
    }
    return { key: 'lower_dot', numFmt: 'lowerLetter', lvlTextTpl: '%L.', start: m[1].charCodeAt(0) - 96 };
  }
  if ((m = cleanPrefix.match(/^([a-z])\)$/))) {
    return { key: 'lower_paren', numFmt: 'lowerLetter', lvlTextTpl: '%L)', start: m[1].charCodeAt(0) - 96 };
  }
  if ((m = cleanPrefix.match(/^\(([a-z])\)$/))) {
    return { key: 'lower_wrap', numFmt: 'lowerLetter', lvlTextTpl: '(%L)', start: m[1].charCodeAt(0) - 96 };
  }
  if (/^[•▪▫◦○●➢‣∙·\-\*o]$/.test(cleanPrefix)) {
    const bulletChar = cleanPrefix === '*' ? '•' : cleanPrefix;
    return { key: `bullet_${bulletChar}`, numFmt: 'bullet', lvlTextTpl: bulletChar, start: 1, isBullet: true };
  }
  return null;
}

function buildAutoListPlanForScope(paragraphs) {
  const abstracts = [];
  const nums = [];
  const itemAssignments = new Map();
  let nextAbsId = 9100;
  let nextNumId = 910;

  let activeAbs = null;
  let activeNum = null;
  const parents = [];

  // Precompute stripped prefix + level for lookahead (needed to disambiguate "i." vs "ii.")
  const metaList = paragraphs.map((pItem) => {
    const rawRuns = pItem.runs || pItem;
    const fullText = (rawRuns || []).map(r => r.text).join('').trim();
    const cleanText = fullText.replace(/^[•\-\*]\s+/, '').trim();
    const isSkip = Boolean(pItem.isCategory && /^3\.[12]\./.test(cleanText)) || !fullText;
    const stripped = isSkip ? { runs: [], prefix: '' } : stripLeadingPrefixFromRuns(rawRuns);
    const cleanPrefix = (stripped.prefix || '').trim();
    const rawLvl = typeof pItem.level === 'number' ? pItem.level : 0;
    return { isSkip, stripped, cleanPrefix, rawLvl };
  });

  for (let i = 0; i < paragraphs.length; i++) {
    const meta = metaList[i];
    if (meta.isSkip) continue;

    let nextSamePrefix = '';
    for (let j = i + 1; j < metaList.length; j++) {
      if (!metaList[j].isSkip && metaList[j].rawLvl === meta.rawLvl) {
        nextSamePrefix = metaList[j].cleanPrefix;
        break;
      }
    }

    const fmt = classifyPrefixForAutoList(meta.cleanPrefix, meta.rawLvl, nextSamePrefix);
    if (!fmt) {
      if (!meta.cleanPrefix || meta.rawLvl < 0) {
        activeAbs = null;
        activeNum = null;
        parents.length = 0;
      }
      continue;
    }

    const ilvl = Math.max(0, Math.min(8, meta.rawLvl));
    // Switching a child format must not advance or replace its parent list.
    while (parents.length && ilvl < parents[parents.length - 1].level) {
      const parent = parents.pop();
      activeAbs = parent.abs;
      activeNum = parent.num;
    }
    const needNewList = !activeAbs || !activeNum;
    const existingLvl = activeAbs && activeAbs.levels[ilvl];
    const formatConflict = existingLvl && existingLvl.key !== fmt.key;

    if (needNewList) {
      activeAbs = { id: String(nextAbsId++), levels: {} };
      activeAbs.levels[ilvl] = { ...fmt };
      abstracts.push(activeAbs);

      activeNum = { id: String(nextNumId++), abstractId: activeAbs.id, overrides: {} };
      if (!fmt.isBullet) {
        activeNum.overrides[ilvl] = fmt.start;
      }
      nums.push(activeNum);
    } else if (formatConflict) {
      if (ilvl > 0 && (!parents.length || parents[parents.length - 1].level < ilvl)) {
        parents.push({ level: ilvl, abs: activeAbs, num: activeNum });
      }
      const clonedLevels = {};
      for (let k = 0; k < ilvl; k++) {
        if (activeAbs.levels[k]) clonedLevels[k] = { ...activeAbs.levels[k] };
      }
      clonedLevels[ilvl] = { ...fmt };

      activeAbs = { id: String(nextAbsId++), levels: clonedLevels };
      abstracts.push(activeAbs);

      const newOverrides = {};
      if (!fmt.isBullet) {
        newOverrides[ilvl] = fmt.start;
      }

      activeNum = { id: String(nextNumId++), abstractId: activeAbs.id, overrides: newOverrides };
      nums.push(activeNum);
    } else if (!existingLvl) {
      activeAbs.levels[ilvl] = { ...fmt };
      if (!fmt.isBullet && fmt.start !== 1) activeNum.overrides[ilvl] = fmt.start;
    }

    const counters = activeNum.counters || (activeNum.counters = []);
    counters.length = ilvl + 1;
    const number = counters[ilvl] === undefined ? activeNum.overrides[ilvl] ?? 1 : counters[ilvl] + 1;
    counters[ilvl] = number;
    let value = String(number);
    if (fmt.numFmt === 'lowerLetter' || fmt.numFmt === 'upperLetter') {
      const base = fmt.numFmt === 'lowerLetter' ? 97 : 65;
      value = String.fromCharCode(base + (number - 1) % 26).repeat(Math.ceil(number / 26));
    } else if (fmt.numFmt === 'lowerRoman') {
      let remainder = number;
      value = '';
      for (const [weight, symbol] of [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]) {
        value += symbol.repeat(Math.floor(remainder / weight));
        remainder %= weight;
      }
    }
    itemAssignments.set(i, {
      label: fmt.lvlTextTpl.replace('%L', value),
      numId: activeNum.id,
      ilvl,
      strippedRuns: meta.stripped.runs
    });
  }

  let abstractsXml = '';
  for (const abs of abstracts) {
    let lvlsXml = '';
    for (let k = 0; k <= 8; k++) {
      const l = abs.levels[k];
      if (!l) continue;
      const leftPos = (k + 1) * 360;
      const lvlText = l.isBullet ? l.lvlTextTpl : l.lvlTextTpl.replace('%L', `%${k + 1}`);
      const safeLvlText = lvlText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      lvlsXml += `<w:lvl w:ilvl="${k}"><w:start w:val="1"/><w:numFmt w:val="${l.numFmt}"/><w:lvlText w:val="${safeLvlText}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${leftPos}" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl>`;
    }
    abstractsXml += `<w:abstractNum w:abstractNumId="${abs.id}" w15:restartNumberingAfterBreak="0" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w:multiLevelType w:val="hybridMultilevel"/>${lvlsXml}</w:abstractNum>`;
  }

  let numsXml = '';
  for (const n of nums) {
    let ovXml = '';
    for (const [k, startVal] of Object.entries(n.overrides)) {
      ovXml += `<w:lvlOverride w:ilvl="${k}"><w:startOverride w:val="${startVal}"/></w:lvlOverride>`;
    }
    numsXml += `<w:num w:numId="${n.id}"><w:abstractNumId w:val="${n.abstractId}"/>${ovXml}</w:num>`;
  }

  return { itemAssignments, abstractsXml, numsXml };
}

// Helper for cell paragraph injection (Poin 3.1: Exact Prefix + Tab + Hanging Indent atau Auto-List | Poin 3.2: Bullet Dash Auto-List)
function injectParagraphsToCell(xmlDoc, W_NS, targetCell, paragraphs, numId, isSection32 = false, useAutoList = false, autoListPlan = null) {
  const tcPr = targetCell.getElementsByTagNameNS(W_NS, "tcPr")[0];
  while (targetCell.firstChild) {
    targetCell.removeChild(targetCell.firstChild);
  }
  if (tcPr) {
    targetCell.appendChild(tcPr);
  }

  for (let i = 0; i < paragraphs.length; i++) {
    const pItem = paragraphs[i];
    const rawRuns = pItem.runs || pItem;
    const fullText = (rawRuns || []).map(r => r.text).join('').trim();
    if (!fullText) continue;

    const cleanText = fullText.replace(/^[•\-\*]\s+/, '').trim();

    // Abaikan judul subbab jika ada (misal: "3.1. Fungsi-fungsi yang diuji")
    if (pItem.isCategory && /^3\.[12]\./.test(cleanText)) {
      continue;
    }

    let useNumbering = false;
    let paraNumId = String(numId);
    let targetLevel = 0;
    let leftTwips = "360";
    let hangingTwips = "360";
    let tabStopPos = null;
    let runsToRender = [];

    if (isSection32) {
      // Poin 3.2: Native Word Auto-List Bullet Dash (-) level 0 & Square (▪) level 1
      useNumbering = true;
      const lvl32 = (typeof pItem.level === 'number' && pItem.level > 0) ? 1 : 0;
      targetLevel = lvl32;
      leftTwips = lvl32 === 1 ? "720" : "360";
      hangingTwips = "360";
      runsToRender = stripLeadingPrefixFromRuns(rawRuns).runs;
    } else if (useAutoList && autoListPlan && autoListPlan.itemAssignments.has(i)) {
      // Poin 3.1 (Mode Auto-List): Native Word Auto-List sesuai level & format prefix T.4.1
      const assign = autoListPlan.itemAssignments.get(i);
      useNumbering = true;
      paraNumId = assign.numId;
      targetLevel = assign.ilvl;
      leftTwips = String((assign.ilvl + 1) * 360);
      hangingTwips = "360";
      runsToRender = assign.strippedRuns;
    } else {
      // Poin 3.1 (Mode Presisi): Pertahankan penomoran/huruf/bullet asli T.4.1 dengan Tab & Hanging Indent sesuai kedalaman level
      const stripped = stripLeadingPrefixFromRuns(rawRuns);
      const cleanPrefix = (stripped.prefix || '').trim();
      const lvl = typeof pItem.level === 'number' ? pItem.level : 0;

      if (!cleanPrefix || lvl < 0) {
        // Header tanpa nomor (misal: "Input:", "Proses:", "Output:")
        leftTwips = String(Math.max(0, lvl) * 360);
        hangingTwips = "0";
        runsToRender = rawRuns;
      } else {
        leftTwips = String((lvl + 1) * 360);
        hangingTwips = "360";
        tabStopPos = leftTwips;
        const prefixBold = Boolean(rawRuns[0] && rawRuns[0].bold);
        runsToRender = [
          { text: cleanPrefix, bold: prefixBold, italic: false, addTab: true },
          ...stripped.runs
        ];
      }
    }

    const p = xmlDoc.createElementNS(W_NS, "w:p");
    const pPr = xmlDoc.createElementNS(W_NS, "w:pPr");
    const pStyle = xmlDoc.createElementNS(W_NS, "w:pStyle");
    pStyle.setAttributeNS(W_NS, "w:val", "TableParagraph");
    pPr.appendChild(pStyle);

    if (useNumbering) {
      // Native Word Auto-List numPr (untuk 3.2)
      const numPr = xmlDoc.createElementNS(W_NS, "w:numPr");
      const ilvl = xmlDoc.createElementNS(W_NS, "w:ilvl");
      ilvl.setAttributeNS(W_NS, "w:val", String(targetLevel));
      numPr.appendChild(ilvl);
      const numIdEl = xmlDoc.createElementNS(W_NS, "w:numId");
      numIdEl.setAttributeNS(W_NS, "w:val", paraNumId);
      numPr.appendChild(numIdEl);
      pPr.appendChild(numPr);
    }

    if (tabStopPos) {
      const tabs = xmlDoc.createElementNS(W_NS, "w:tabs");
      const tab = xmlDoc.createElementNS(W_NS, "w:tab");
      tab.setAttributeNS(W_NS, "w:val", "left");
      tab.setAttributeNS(W_NS, "w:pos", tabStopPos);
      tabs.appendChild(tab);
      pPr.appendChild(tabs);
    }

    // Spacing: Line spacing 1.15 lines (276 twips, auto line rule, before 0, after 0)
    const spacing = xmlDoc.createElementNS(W_NS, "w:spacing");
    spacing.setAttributeNS(W_NS, "w:line", "276");
    spacing.setAttributeNS(W_NS, "w:lineRule", "auto");
    spacing.setAttributeNS(W_NS, "w:before", "0");
    spacing.setAttributeNS(W_NS, "w:after", "0");
    pPr.appendChild(spacing);

    const ind = xmlDoc.createElementNS(W_NS, "w:ind");
    ind.setAttributeNS(W_NS, "w:left", leftTwips);
    if (hangingTwips !== "0") {
      ind.setAttributeNS(W_NS, "w:hanging", hangingTwips);
    }
    pPr.appendChild(ind);

    // Alignment: Justify (rata kiri-kanan) untuk 3.1 dan 3.2
    const jc = xmlDoc.createElementNS(W_NS, "w:jc");
    jc.setAttributeNS(W_NS, "w:val", "both");
    pPr.appendChild(jc);

    // Set font style Bookman Old Style 10pt for paragraph mark
    const pRPr = xmlDoc.createElementNS(W_NS, "w:rPr");
    const rFontsP = xmlDoc.createElementNS(W_NS, "w:rFonts");
    rFontsP.setAttributeNS(W_NS, "w:ascii", "Bookman Old Style");
    rFontsP.setAttributeNS(W_NS, "w:hAnsi", "Bookman Old Style");
    rFontsP.setAttributeNS(W_NS, "w:cs", "Bookman Old Style");
    pRPr.appendChild(rFontsP);
    const szP = xmlDoc.createElementNS(W_NS, "w:sz");
    szP.setAttributeNS(W_NS, "w:val", "20");
    pRPr.appendChild(szP);
    const szCsP = xmlDoc.createElementNS(W_NS, "w:szCs");
    szCsP.setAttributeNS(W_NS, "w:val", "20");
    pRPr.appendChild(szCsP);
    pPr.appendChild(pRPr);

    p.appendChild(pPr);

    for (const runData of runsToRender) {
      const r = xmlDoc.createElementNS(W_NS, "w:r");
      const rPr = xmlDoc.createElementNS(W_NS, "w:rPr");

      const rFonts = xmlDoc.createElementNS(W_NS, "w:rFonts");
      rFonts.setAttributeNS(W_NS, "w:ascii", "Bookman Old Style");
      rFonts.setAttributeNS(W_NS, "w:hAnsi", "Bookman Old Style");
      rFonts.setAttributeNS(W_NS, "w:cs", "Bookman Old Style");
      rPr.appendChild(rFonts);

      const sz = xmlDoc.createElementNS(W_NS, "w:sz");
      sz.setAttributeNS(W_NS, "w:val", "20");
      rPr.appendChild(sz);
      const szCs = xmlDoc.createElementNS(W_NS, "w:szCs");
      szCs.setAttributeNS(W_NS, "w:val", "20");
      rPr.appendChild(szCs);

      if (runData.bold) {
        const b = xmlDoc.createElementNS(W_NS, "w:b");
        rPr.appendChild(b);
      }
      if (runData.italic) {
        const i = xmlDoc.createElementNS(W_NS, "w:i");
        rPr.appendChild(i);
      }
      r.appendChild(rPr);

      runData.text.split('\n').forEach((part, index) => {
        if (index) r.appendChild(xmlDoc.createElementNS(W_NS, "w:br"));
        const t = xmlDoc.createElementNS(W_NS, "w:t");
        t.textContent = part;
        if (/^ | $|  /.test(part)) t.setAttribute("xml:space", "preserve");
        r.appendChild(t);
      });
      if (runData.addTab) {
        const tabEl = xmlDoc.createElementNS(W_NS, "w:tab");
        r.appendChild(tabEl);
      }
      p.appendChild(r);
    }

    targetCell.appendChild(p);
  }
}

// ---------------------------------------------------------------------------
// 4. INJECT INTO DOCX (Both Poin 3.1 & 3.2 with Preserved Bold / Italic Runs)
// ---------------------------------------------------------------------------

// IndexedDB helper for saving docx buffer for PDF viewer
function saveInjectedBufferToDB(buffer) {
  return new Promise((resolve, reject) => {
    try {
      const timer = setTimeout(() => resolve(), 1500); // safety timeout
      const req = indexedDB.open("T42ExportDB", 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("docs")) {
          db.createObjectStore("docs");
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        const tx = db.transaction("docs", "readwrite");
        const store = tx.objectStore("docs");
        store.put(buffer, "latestDocx");
        tx.oncomplete = () => {
          clearTimeout(timer);
          try { db.close(); } catch (_) { }
          resolve();
        };
        tx.onerror = () => {
          clearTimeout(timer);
          try { db.close(); } catch (_) { }
          reject(tx.error);
        };
      };
      req.onerror = () => {
        clearTimeout(timer);
        resolve(); // jangan memblokir proses jika DB restricted di browser
      };
    } catch (err) {
      resolve();
    }
  });
}

// Injeksi XML dan kembalikan Blob serta ArrayBuffer dokumen T.4.2
async function generateInjectedDocx(useAutoList = false) {
  if (!currentDocxFile) {
    throw new Error("Silakan upload file template T.4.2 (.docx) terlebih dahulu.");
  }
  const plainText = getEditorPlainText().trim();
  if (!plainText) {
    throw new Error("Tidak ada teks ruang lingkup yang bisa diinjeksi.");
  }

  saveEditorChangesToCurrentTab();

  const arrayBuffer = await currentDocxFile.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  // Read word/document.xml
  const docXmlStr = await zip.file("word/document.xml").async("text");
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXmlStr, "application/xml");

  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const tables = xmlDoc.getElementsByTagNameNS(W_NS, "tbl");

  let targetCell31 = null;
  let targetCell32 = null;
  for (let t = 0; t < tables.length; t++) {
    const tbl = tables[t];
    const rows = tbl.getElementsByTagNameNS(W_NS, "tr");
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const cells = row.getElementsByTagNameNS(W_NS, "tc");
      if (cells.length >= 2) {
        const c1Text = (cells[0].textContent || "").trim();
        if (c1Text.includes("tidak diuji")) {
          targetCell32 = cells[1];
        } else if (c1Text.includes("Fungsi-fungsi yang diuji") || c1Text.includes("yang diuji")) {
          targetCell31 = cells[1];
        }
      }
    }
  }

  if (!targetCell31 && !targetCell32) {
    throw new Error("Tidak menemukan sel 'Fungsi-fungsi yang diuji' atau 'tidak diuji' pada tabel dokumen T.4.2");
  }

  // Pastikan tanda baca (; dan .) dan cetak miring istilah asing terstandarisasi
  applyStandardizedPunctuation(currentScope31);
  applyStandardizedPunctuation(currentScope32);
  applyPuebiAndForeignFormatting(currentScope31);
  applyPuebiAndForeignFormatting(currentScope32);

  const autoListPlan31 = useAutoList && currentScope31.length > 0
    ? buildAutoListPlanForScope(currentScope31)
    : null;

  // Ekstrak atau daftarkan numId native Word Auto-List (Poin 3.1: 1. / a. / dinamis, Poin 3.2: - )
  let numId31 = "999";
  let numId32 = "998";

  let numberingFile = zip.file("word/numbering.xml");
  if (numberingFile) {
    let numXmlStr = await numberingFile.async("text");

    const absMatches = Array.from(numXmlStr.matchAll(/<w:abstractNum\s+[^>]*w:abstractNumId="([^"]+)"[\s\S]*?<\/w:abstractNum>/g));
    let outlineAbsId = null;
    let dashAbsId = null;

    for (const m of absMatches) {
      const absXml = m[0];
      const absId = m[1];

      // Periksa masing-masing level secara presisi di dalam blok <w:lvl>
      const lvls = Array.from(absXml.matchAll(/<w:lvl\s+[^>]*w:ilvl="([^"]+)"[\s\S]*?<\/w:lvl>/g));
      let lvl0Fmt = null, lvl0Txt = null;
      let lvl1Fmt = null, lvl1Txt = null;

      for (const l of lvls) {
        if (l[1] === "0") {
          lvl0Fmt = (l[0].match(/<w:numFmt\s+[^>]*w:val="([^"]+)"/) || [])[1];
          lvl0Txt = (l[0].match(/<w:lvlText\s+[^>]*w:val="([^"]+)"/) || [])[1];
        }
        if (l[1] === "1") {
          lvl1Fmt = (l[0].match(/<w:numFmt\s+[^>]*w:val="([^"]+)"/) || [])[1];
          lvl1Txt = (l[0].match(/<w:lvlText\s+[^>]*w:val="([^"]+)"/) || [])[1];
        }
      }

      // Prioritaskan abstractNum outline resmi (level 0 desimal 1., level 1 huruf a.)
      if (!outlineAbsId && lvl0Fmt === "decimal" && lvl0Txt === "%1." && lvl1Fmt === "lowerLetter" && lvl1Txt === "%2.") {
        outlineAbsId = absId;
      }
      // Prioritaskan abstractNum bullet dash resmi (level 0 bullet - dan level 1 bullet ▪)
      if (!dashAbsId && lvl0Fmt === "bullet" && lvl0Txt === "-" && lvl1Fmt === "bullet" && lvl1Txt === "▪") {
        dashAbsId = absId;
      }
    }

    let extraAbstracts = '';
    if (!outlineAbsId) {
      outlineAbsId = "9999";
      extraAbstracts += `<w:abstractNum w:abstractNumId="9999" w15:restartNumberingAfterBreak="0" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0" w:tplc="A3F09BCE"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl><w:lvl w:ilvl="1" w:tplc="04090019"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>`;
    }
    if (!dashAbsId) {
      dashAbsId = "9998";
      extraAbstracts += `<w:abstractNum w:abstractNumId="9998"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="▪"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>`;
    }

    // Bersihkan entri num 910-999 & abstractNum 9100-9999 lama jika ada
    numXmlStr = numXmlStr.replace(/<w:num\s+[^>]*w:numId="(?:98[89]|9[1-9]\d)"[\s\S]*?<\/w:num>/g, '');
    numXmlStr = numXmlStr.replace(/<w:abstractNum\s+[^>]*w:abstractNumId="(?:999[6789]|9[1-8]\d\d)"[\s\S]*?<\/w:abstractNum>/g, '');

    if (autoListPlan31 && autoListPlan31.abstractsXml) {
      extraAbstracts += autoListPlan31.abstractsXml;
    }

    // Pastikan abstractNum 9997 untuk Bullet (•) 3.1 dan 9996 untuk A. -> 1. -> a. selalu tersedia
    extraAbstracts += `<w:abstractNum w:abstractNumId="9997"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>`;
    extraAbstracts += `<w:abstractNum w:abstractNumId="9996" w15:restartNumberingAfterBreak="0" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%2."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl><w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%3."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1080" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>`;

    // Daftarkan numId 999 & 997..990 (untuk 1./a.), numId 998 (dash 3.2), numId 989 (bullet • 3.1), dan numId 988 (A. -> 1. -> a.)
    let extraNums31 = `<w:num w:numId="999"><w:abstractNumId w:val="${outlineAbsId}"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride><w:lvlOverride w:ilvl="1"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`;
    for (let rId = 997; rId >= 990; rId--) {
      extraNums31 += `<w:num w:numId="${rId}"><w:abstractNumId w:val="${outlineAbsId}"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride><w:lvlOverride w:ilvl="1"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`;
    }
    const newNum32 = `<w:num w:numId="998"><w:abstractNumId w:val="${dashAbsId}"/></w:num>`;
    const newNumBullet = `<w:num w:numId="989"><w:abstractNumId w:val="9997"/></w:num>`;
    const newNumUpper = `<w:num w:numId="988"><w:abstractNumId w:val="9996"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`;

    if (extraAbstracts && numXmlStr.includes("<w:num ")) {
      numXmlStr = numXmlStr.replace("<w:num ", extraAbstracts + "<w:num ");
    } else if (extraAbstracts) {
      numXmlStr = numXmlStr.replace("</w:numbering>", extraAbstracts + "</w:numbering>");
    }

    const extraAutoNums31 = autoListPlan31 ? autoListPlan31.numsXml : '';
    numXmlStr = numXmlStr.replace("</w:numbering>", `${extraNums31}${newNum32}${newNumBullet}${newNumUpper}${extraAutoNums31}</w:numbering>`);
    zip.file("word/numbering.xml", numXmlStr);
  } else {
    // Jika template belum memiliki numbering.xml sama sekali
    let extraNumsFallback = `<w:num w:numId="999"><w:abstractNumId w:val="9999"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>\n`;
    for (let rId = 997; rId >= 990; rId--) {
      extraNumsFallback += `  <w:num w:numId="${rId}"><w:abstractNumId w:val="9999"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>\n`;
    }
    const extraAutoAbsFallback = autoListPlan31 ? autoListPlan31.abstractsXml : '';
    const extraAutoNumsFallback = autoListPlan31 ? autoListPlan31.numsXml : '';
    const newNumberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="9999" w15:restartNumberingAfterBreak="0" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0" w:tplc="A3F09BCE"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl><w:lvl w:ilvl="1" w:tplc="04090019"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="9998"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="9997"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Bookman Old Style" w:hAnsi="Bookman Old Style" w:cs="Bookman Old Style"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:lvl></w:abstractNum>
  ${extraAutoAbsFallback}
  ${extraNumsFallback}  <w:num w:numId="998"><w:abstractNumId w:val="9998"/></w:num>
  <w:num w:numId="989"><w:abstractNumId w:val="9997"/></w:num>
  ${extraAutoNumsFallback}
</w:numbering>`;
    zip.file("word/numbering.xml", newNumberingXml);

    const ctFile = zip.file("[Content_Types].xml");
    if (ctFile) {
      let ctStr = await ctFile.async("text");
      if (!ctStr.includes("wordprocessingml.numbering+xml")) {
        ctStr = ctStr.replace("</Types>", `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`);
        zip.file("[Content_Types].xml", ctStr);
      }
    }
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      let relsStr = await relsFile.async("text");
      if (!relsStr.includes("relationships/numbering")) {
        relsStr = relsStr.replace("</Relationships>", `<Relationship Id="rIdNumDedicated9999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`);
        zip.file("word/_rels/document.xml.rels", relsStr);
      }
    }
  }

  if (targetCell31 && currentScope31.length > 0) {
    injectParagraphsToCell(xmlDoc, W_NS, targetCell31, currentScope31, numId31, false, useAutoList, autoListPlan31);
  }
  if (targetCell32 && currentScope32.length > 0) {
    injectParagraphsToCell(xmlDoc, W_NS, targetCell32, currentScope32, numId32, true, useAutoList, null);
  }

  // Serialize and save back
  const serializer = new XMLSerializer();
  const newDocXml = serializer.serializeToString(xmlDoc);
  zip.file("word/document.xml", newDocXml);

  const updatedBlob = await zip.generateAsync({ type: "blob" });
  const updatedBuffer = await updatedBlob.arrayBuffer();

  return {
    blob: updatedBlob,
    arrayBuffer: updatedBuffer,
    fileName: currentDocxFile.name
  };
}

// ---------------------------------------------------------------------------
// Listener: Injeksi & Download .docx (Dengan Auto-List & Tanpa Auto-List)
// ---------------------------------------------------------------------------
async function handleDocxInjectClick(btnEl, useAutoList) {
  const originalHtml = btnEl.innerHTML;
  setDocxButtonsDisabled(true);
  btnEl.textContent = "Sedang menginjeksi dokumen...";

  try {
    const { blob, fileName } = await generateInjectedDocx(useAutoList);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const suffix = useAutoList ? "AutoList_" : "";
    a.download = `Updated_${suffix}${fileName}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const modeLabel = useAutoList ? "dengan Auto-List" : "tanpa Auto-List";
    showToast(`Dokumen T.4.2 (.docx) ${modeLabel} berhasil diinjeksi & diunduh! 🎉`);
  } catch (err) {
    console.error(err);
    alert(`Gagal menginjeksi DOCX: ${err.message}`);
  } finally {
    btnEl.innerHTML = originalHtml;
    const text = getEditorPlainText().trim();
    setDocxButtonsDisabled(!currentDocxFile || text.length === 0);
  }
}

if (btnInjectDocx) {
  btnInjectDocx.addEventListener('click', () => handleDocxInjectClick(btnInjectDocx, false));
}
if (btnInjectDocxAutolist) {
  btnInjectDocxAutolist.addEventListener('click', () => handleDocxInjectClick(btnInjectDocxAutolist, true));
}

// ---------------------------------------------------------------------------
// 5. BACKEND JSON BRIDGE (Untuk Integrasi AI / External Script tanpa UI FE)
// ---------------------------------------------------------------------------

function serializeParagraphsForJson(paragraphs, isSection32Default = false) {
  return (paragraphs || []).map((p) => {
    const runs = Array.isArray(p.runs)
      ? p.runs.map((r) => ({
          text: String(r.text || ''),
          bold: Boolean(r.bold),
          italic: Boolean(r.italic)
        }))
      : [{ text: String(p.text || ''), bold: false, italic: false }];
    return {
      level: typeof p.level === 'number' ? p.level : 0,
      isCategory: Boolean(p.isCategory),
      isSection32: typeof p.isSection32 === 'boolean' ? p.isSection32 : isSection32Default,
      text: runs.map((r) => r.text).join(''),
      runs
    };
  });
}

function normalizeParagraphsFromJson(items, isSection32Default = false) {
  if (!Array.isArray(items)) return [];
  const normalized = [];
  for (const item of items) {
    if (!item) continue;
    let runs = [];
    if (Array.isArray(item.runs) && item.runs.length > 0) {
      runs = item.runs
        .map((r) => ({
          text: String(r && r.text !== undefined ? r.text : ''),
          bold: Boolean(r && r.bold),
          italic: Boolean(r && r.italic)
        }))
        .filter((r) => r.text.length > 0);
    }
    if (runs.length === 0 && typeof item.text === 'string' && item.text.trim().length > 0) {
      runs = [{ text: item.text, bold: false, italic: false }];
    }
    if (runs.length === 0) continue;
    normalized.push({
      runs,
      level: typeof item.level === 'number' && !Number.isNaN(item.level) ? item.level : 0,
      isCategory: Boolean(item.isCategory),
      isSection32: typeof item.isSection32 === 'boolean' ? item.isSection32 : isSection32Default
    });
  }
  return normalized;
}

function buildScopeJsonPayload() {
  if (typeof saveEditorChangesToCurrentTab === 'function' && typeof resultEditor !== 'undefined' && resultEditor) {
    saveEditorChangesToCurrentTab();
  }
  return {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    source: {
      fileName: currentInputFile ? currentInputFile.name : null,
      fileType: currentFileType || null
    },
    raw: {
      section11Text: currentRawExtraction ? (currentRawExtraction.section11Text || '') : '',
      section12Text: currentRawExtraction ? (currentRawExtraction.section12Text || '') : ''
    },
    scope31: serializeParagraphsForJson(currentScope31, false),
    scope32: serializeParagraphsForJson(currentScope32, true)
  };
}

function exportScopeToJson(options = {}) {
  const pretty = options.pretty !== false;
  const payload = buildScopeJsonPayload();
  return pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
}

function importScopeFromJson(jsonOrObject, options = {}) {
  const data = typeof jsonOrObject === 'string' ? JSON.parse(jsonOrObject) : jsonOrObject;
  if (!data || typeof data !== 'object') {
    throw new Error('Format JSON scope tidak valid.');
  }

  if (Array.isArray(data.scope31)) {
    currentScope31 = normalizeParagraphsFromJson(data.scope31, false);
  }
  if (Array.isArray(data.scope32)) {
    currentScope32 = normalizeParagraphsFromJson(data.scope32, true);
  }
  if (data.raw && typeof data.raw === 'object') {
    currentRawExtraction = {
      section11Text: String(data.raw.section11Text || ''),
      section12Text: String(data.raw.section12Text || '')
    };
  }

  if (options.applyFormatting) {
    applyStandardizedPunctuation(currentScope31);
    applyStandardizedPunctuation(currentScope32);
    applyPuebiAndForeignFormatting(currentScope31);
    applyPuebiAndForeignFormatting(currentScope32);
  }

  currentParagraphsData = currentActiveTab === '32' ? currentScope32 : currentScope31;

  if (options.render !== false && typeof renderCurrentTab === 'function' && typeof resultEditor !== 'undefined' && resultEditor) {
    renderCurrentTab();
    const plainText = getEditorPlainText().trim();
    if (btnCopy) btnCopy.disabled = plainText.length === 0;
    if (btnDownloadTxt) btnDownloadTxt.disabled = plainText.length === 0;
    if (btnPrintPdf) btnPrintPdf.disabled = plainText.length === 0;
    if (currentDocxFile) setDocxButtonsDisabled(plainText.length === 0);
    if (typeof saveSession === 'function') saveSession();
  }

  return { scope31: currentScope31, scope32: currentScope32 };
}

globalThis.T42ScopeBridge = {
  exportPayload: buildScopeJsonPayload,
  exportJson: exportScopeToJson,
  importJson: importScopeFromJson,
  generateDocx: generateInjectedDocx,
  reviewParagraphs() {
    const payload = buildScopeJsonPayload();
    const rows = [];
    for (const section of ['31','32']) {
      if (currentActiveTab !== 'all' && currentActiveTab !== section) continue;
      const actual = payload['scope'+section];
      const expected = JSON.parse(JSON.stringify(actual));
      applyStandardizedPunctuation(expected);
      applyPuebiAndForeignFormatting(expected);
      const plan = buildAutoListPlanForScope(actual);
      const raw = payload.raw['section1'+(section === '31' ? '1' : '2')+'Text'];
      for (const [i, item] of actual.entries()) {
        const neighbor = p => p ? {text:p.text.slice(0,250),level:p.level} : null;
        const anchor = item.text.match(/[\p{L}\d]+/gu)?.sort((a,b)=>b.length-a.length).find(w=>w.length>=4 && raw.includes(w));
        const pos = anchor ? raw.indexOf(anchor) : -1;
        rows.push({text:item.text, context:{
          bagian: section === '31' ? '3.1' : '3.2', level:item.level, judul:item.isCategory, runs:item.runs,
          acuanMesin:expected[i].runs, sebelumnya:neighbor(actual[i-1]), berikutnya:neighbor(actual[i+1]),
          mode:document.querySelector('#numbering-mode')?.value,
          labelOtomatis:section === '32' ? (item.level>0?'▪':'-') : plan.itemAssignments.get(i)?.label,
          cuplikanSumber:pos<0?null:raw.slice(Math.max(0,pos-120),pos+240)
        }});
      }
    }
    return rows;
  },
  getState: () => ({
    scope31: currentScope31,
    scope32: currentScope32,
    raw: currentRawExtraction,
    activeTab: currentActiveTab
  })
};

// Initialize and restore previous session
restoreSession();
