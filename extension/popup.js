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
const fileDocxInput = document.getElementById('file-docx');
const docxFilenameLabel = document.getElementById('docx-filename');
const btnInjectDocx = document.getElementById('btn-inject-docx');
const toast = document.getElementById('toast');
const tab31 = document.getElementById('tab-31');
const tab32 = document.getElementById('tab-32');
const tabAll = document.getElementById('tab-all');

// Global State
let currentInputFile = null;
let currentFileType = null; // 'docx' or 'pdf'
let currentDocxFile = null;
let currentScope31 = []; // Array of paragraphs for 3.1
let currentScope32 = []; // Array of paragraphs for 3.2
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

    // Detect level from class or style
    let level = 0;
    if (el.classList && el.classList.contains('level-1')) level = 1;
    else if (el.classList && el.classList.contains('level-2')) level = 2;
    else if (el.style && (el.style.paddingLeft || el.style.marginLeft)) {
      const pad = parseInt(el.style.paddingLeft || el.style.marginLeft, 10);
      if (pad >= 40) level = 2;
      else if (pad >= 15) level = 1;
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
        const tag = node.tagName.toLowerCase();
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
      // If no explicit class but text starts with sub-item (e.g. "a.", "b.", "•"), assign level 1
      if (level === 0 && (/^[a-zA-Z][\.\)]\s+/.test(fullText) || /^\([a-zA-Z0-9]+\)\s+/.test(fullText))) {
        level = 1;
      }
      const isCategory = (el.classList && el.classList.contains('is-category')) ||
        /^3\.[12]\./.test(fullText) ||
        /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
        (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText));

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

// Render paragraph model into editor HTML
function renderParagraphsToEditor(paragraphs) {
  let html = '';
  for (let i = 0; i < paragraphs.length; i++) {
    const pData = paragraphs[i];
    const runs = pData.runs || pData;
    const level = typeof pData.level !== 'undefined' ? pData.level : (
      (runs.length > 0 && /^[a-zA-Z][\.\)]\s+/.test(runs.map(r => r.text).join('').trim())) ? 1 : 0
    );

    let pHtml = '';
    for (const r of runs) {
      let t = escapeHtml(r.text);
      if (r.bold && r.italic) t = `<b><i>${t}</i></b>`;
      else if (r.bold) t = `<b>${t}</b>`;
      else if (r.italic) t = `<i>${t}</i>`;
      pHtml += t;
    }

    const levelClass = level > 0 ? ` level-${level}` : '';
    const isCategoryClass = pData.isCategory ? ' is-category' : '';
    html += `<div class="p-item${levelClass}${isCategoryClass}">${pHtml || '<br>'}</div>`;
  }
  resultEditor.innerHTML = html;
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
      if (currentDocxFile) {
        btnInjectDocx.disabled = false;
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
    currentParagraphsData = currentScope31;
    currentActiveTab = '31';
    updateTabButtons();
    renderCurrentTab();

    const plainText = getEditorPlainText();
    btnCopy.disabled = plainText.trim().length === 0;
    btnDownloadTxt.disabled = plainText.trim().length === 0;
    if (currentDocxFile) {
      btnInjectDocx.disabled = plainText.trim().length === 0;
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
resultEditor.addEventListener('input', () => {
  saveEditorChangesToCurrentTab();
  updateItemCountDisplay();
  const text = getEditorPlainText().trim();
  btnCopy.disabled = text.length === 0;
  btnDownloadTxt.disabled = text.length === 0;
  if (currentDocxFile) {
    btnInjectDocx.disabled = text.length === 0;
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
    pdfFilenameLabel.innerHTML = 'Pilih atau Drag & Drop file <strong>T.4.1 (.docx diutamakan / .pdf)</strong>';
    filePdfInput.value = '';
    itemCountBadge.textContent = '0 item';
    updateSourceBadge(null);
    btnCopy.disabled = true;
    btnDownloadTxt.disabled = true;
    btnInjectDocx.disabled = true;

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
    const abId = ab.getAttributeNS(W_NS, "abstractNumId");
    const levels = {};
    const lvlElements = Array.from(ab.getElementsByTagNameNS(W_NS, "lvl"));
    for (const lvl of lvlElements) {
      const ilvl = lvl.getAttributeNS(W_NS, "ilvl") || '0';
      const numFmtEl = lvl.getElementsByTagNameNS(W_NS, "numFmt")[0];
      const lvlTextEl = lvl.getElementsByTagNameNS(W_NS, "lvlText")[0];
      const startEl = lvl.getElementsByTagNameNS(W_NS, "start")[0];

      levels[ilvl] = {
        fmt: numFmtEl ? (numFmtEl.getAttributeNS(W_NS, "val") || 'decimal') : 'decimal',
        lvlText: lvlTextEl ? (lvlTextEl.getAttributeNS(W_NS, "val") || `%${parseInt(ilvl, 10) + 1}.`) : `%${parseInt(ilvl, 10) + 1}.`,
        start: startEl ? parseInt(startEl.getAttributeNS(W_NS, "val"), 10) || 1 : 1
      };
    }
    abstractNumMap[abId] = levels;
  }

  const numMap = {};
  const numElements = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, "num"));
  for (const n of numElements) {
    const numId = n.getAttributeNS(W_NS, "numId");
    const abRefEl = n.getElementsByTagNameNS(W_NS, "abstractNumId")[0];
    if (numId && abRefEl) {
      numMap[numId] = abRefEl.getAttributeNS(W_NS, "val");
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

        const numId = numIdEl ? numIdEl.getAttributeNS(W_NS, 'val') : null;
        const ilvl = ilvlEl ? (ilvlEl.getAttributeNS(W_NS, 'val') || '0') : '0';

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
          } else {
            prefixText = '• ';
          }
        } else {
          prefixText = '• ';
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
      // Must start with "1." or "Input:" or "Fungsi Input" or similar
      const isActualFirstItem = /^\d+\.\s+/i.test(txt) ||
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

      let c = txt.replace(/^[•\-\*]\s+/, '').trim();
      if (c && !['-', '–', '—', 'tidak ada', 'nihil'].includes(c.toLowerCase())) {
        t41Items32.push(c);
      }
    }
  }

  const DEFAULT_T42_ITEMS = [
    "Fungsi existing yang tidak terdampak tidak diuji",
    "Validitas data akan diuji pada User Acceptance Test (UAT)"
  ];

  const merged32Strings = [...t41Items32, ...DEFAULT_T42_ITEMS];
  const paragraphs32 = merged32Strings.map(text => ({
    runs: [{ text: '- ' + text, bold: false, italic: false }],
    level: 0,
    isCategory: false
  }));

  applyStandardizedPunctuation(paragraphs32);
  applyPuebiAndForeignFormatting(finalDocxParagraphs);
  applyPuebiAndForeignFormatting(paragraphs32);

  return { scope31: finalDocxParagraphs, scope32: paragraphs32 };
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

        rawTokens.push({
          str: item.str,
          fontName: item.fontName,
          bold: isBold,
          italic: isItalic,
          x: item.transform[4],
          y: item.transform[5]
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

  const selected = [];
  let hasStarted = false;

  for (let i = startIdx; i < tokens.length; i++) {
    const tok = tokens[i];
    const t = tok.str.trim();
    if (!t) continue;

    // Stop Anchor
    if (hasStarted && (
      /1\.2\.?/i.test(t) ||
      /Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(t) ||
      /^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Hasil|Jadwal)/i.test(t)
    )) {
      break;
    }

    // Skip section headers & intro sentences before actual list begins
    if (!hasStarted) {
      if (/Fungsi\s*-\s*fungsi\s+yang\s+di\s*uji/i.test(t) ||
          /(^|\b)\d+\.\d+\.?/i.test(t) ||
          /sebagai\s+berikut/i.test(t) ||
          /diuji\s+untuk/i.test(t) ||
          /adalah/i.test(t) ||
          /akan\s+dibangun/i.test(t)) {
        continue;
      }

      if (/^\d+\./.test(t) && !t.startsWith('1.1')) {
        hasStarted = true;
      } else if (['Input', 'Input:', 'Proses', 'Proses:', 'Output', 'Output:'].includes(t) || /^(Fungsi\s+)?(Input|Proses|Output)/i.test(t)) {
        hasStarted = true;
      }
    }

    if (/^T\.4\.\d+$/i.test(t)) continue;
    if (/^\d+$/.test(t) && !/^\d+\./.test(t)) continue;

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
  const rawGroups = [];
  let currentGroup = [];

  for (const tok of fixed) {
    const t = tok.str;
    const isCategory = categoryHeaders.includes(t) || (t.endsWith(':') && t.split(' ').length <= 2 && !t.startsWith('1.1'));
    const isTop = /^\d+\./.test(t) && !t.startsWith('1.1');
    const isSub = /^[a-z]\./.test(t);

    if (isCategory || isTop || isSub) {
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

        if ((prevStr.length <= 2 && /^[a-zA-Z]+$/.test(prevStr)) || ['Penyemp', 'Ko', 'Li', 'M'].includes(prevStr)) {
          prefixSpace = false;
        } else if (currStr.startsWith('-') || prevStr.endsWith('-')) {
          prefixSpace = false;
        } else {
          prefixSpace = true;
        }
      }

      let cleanedStr = (prefixSpace ? ' ' : '') + tok.str;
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
      const isSubLetter = /^[a-zA-Z][\.\)]\s+/.test(fullText) || /^\([a-zA-Z0-9]+\)\s+/.test(fullText);
      const isBullet = /^[•\-\*]\s+/.test(fullText);
      const isCategoryHeader = /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) || (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText));
      
      let level = 0;
      if (isSubLetter || isBullet) {
        level = 1;
      }
      paragraphs.push({ runs: runs, level: level, isCategory: isCategoryHeader });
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
    const t = tokens[i].str;
    if (/(^|\b)1\.2\.?/i.test(t) || /Fungsi\s*-\s*fungsi\s+yang\s+tidak\s+di\s*uji/i.test(t)) {
      startIdx12 = i;
      break;
    }
  }

  const t41Items32 = [];
  if (startIdx12 !== -1) {
    let contentStart12 = -1;
    for (let i = startIdx12; i < Math.min(tokens.length, startIdx12 + 15); i++) {
      const t = tokens[i].str.trim();
      if (/1\.2/i.test(t) || /fungsi/i.test(t) || /tidak/i.test(t) || /diuji/i.test(t) || /uji/i.test(t) || ['-', '–', '—', ':'].includes(t)) {
        continue;
      }
      contentStart12 = i;
      break;
    }

    if (contentStart12 !== -1) {
      let contentEnd12 = tokens.length;
      for (let j = contentStart12; j < tokens.length; j++) {
        const t = tokens[j].str.trim();
        if (/^[2-9]\.\s+(Aspek|Lingkungan|Tugas|Jadwal)/i.test(t)) {
          contentEnd12 = j;
          break;
        }
        if (['2', '2.', '3', '3.'].includes(t)) {
          const ahead = tokens.slice(j, j + 4).map(x => x.str).join(' ').toLowerCase();
          if (ahead.includes('aspek') || ahead.includes('pendukung')) {
            contentEnd12 = j;
            break;
          }
        }
      }

      const raw12 = tokens.slice(contentStart12, contentEnd12);
      const filtered12 = [];
      for (const tok of raw12) {
        const c = tok.str.trim();
        if (/^T\.4\.\d+$/i.test(c) || /^\d+$/.test(c)) continue;
        filtered12.push(c);
      }

      let fullStr12 = filtered12.join(' ').trim();
      fullStr12 = fullStr12.replace(/\\\(|\(/g, '(').replace(/\\\)|\)/g, ')');
      if (fullStr12 && !['-', '–', '—', 'tidak ada', 'nihil', '- -'].includes(fullStr12.toLowerCase())) {
        const lines = fullStr12.split(/\r?\n/);
        for (const line of lines) {
          let cleanL = line.trim().replace(/^[•\-\*]\s+/, '');
          if (cleanL && !['-', '–', '—'].includes(cleanL)) {
            t41Items32.push(cleanL);
          }
        }
        if (t41Items32.length === 0 && fullStr12) {
          t41Items32.push(fullStr12.replace(/^[•\-\*]\s+/, ''));
        }
      }
    }
  }

  const DEFAULT_T42_ITEMS = [
    "Fungsi existing yang tidak terdampak tidak diuji",
    "Validitas data akan diuji pada User Acceptance Test (UAT)"
  ];

  const merged32Strings = [...t41Items32, ...DEFAULT_T42_ITEMS];
  const paragraphs32 = merged32Strings.map(text => ({
    runs: [{ text: '- ' + text, bold: false, italic: false }],
    level: 0,
    isCategory: false
  }));

  applyStandardizedPunctuation(paragraphs32);
  applyPuebiAndForeignFormatting(paragraphs);
  applyPuebiAndForeignFormatting(paragraphs32);

  return { scope31: paragraphs, scope32: paragraphs32 };
}

/**
 * Menerapkan standarisasi tanda baca akhir poin (; dan .) sesuai kaidah laporan T.4.2
 */
function applyStandardizedPunctuation(paragraphs) {
  // Identifikasi kelompok-kelompok sub-poin yang berada di bawah poin utama atau kategori
  let currentGroup = [];
  const groups = [];

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const fullText = (p.runs || []).map(r => r.text).join('').trim();
    const isHeader = p.isCategory ||
      /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      /^\d+\.\s+(Fungsi\s+)(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText));

    if (isHeader) {
      if (currentGroup.length > 0) {
        groups.push(currentGroup);
        currentGroup = [];
      }
    } else {
      currentGroup.push(p);
    }
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  // Terapkan tanda baca pada setiap grup sub-poin
  for (const group of groups) {
    const len = group.length;
    if (len === 1) {
      // Jika hanya ada 1 poin saja dalam grup, akhiri dengan titik
      formatParagraphEnding(group[0], '.');
    } else if (len >= 2) {
      for (let idx = 0; idx < len; idx++) {
        const item = group[idx];
        if (idx < len - 2) {
          // Poin ke-1 s.d. sebelum kedua terakhir -> akhiri ';'
          formatParagraphEnding(item, ';');
        } else if (idx === len - 2) {
          // Poin kedua dari terakhir -> akhiri '; dan'
          formatParagraphEnding(item, '; dan');
        } else if (idx === len - 1) {
          // Poin terakhir -> akhiri '.'
          formatParagraphEnding(item, '.');
        }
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
  'validitas', 'orang', 'bagian', 'manajemen', 'program', 'kualitas',
  'personil', 'durasi', 'target', 'jaringan', 'tugas', 'tanggung', 'jawab',
  'satuan', 'kerja', 'koordinator', 'air', 'cat', 'buku', 'tali', 'pasar',
  'kantor', 'desa', 'kota', 'parameter', 'media', 'berkas'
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

  // 4. Frasa asing multi-word (User Acceptance Test, single sign-on, joint audit, dll.)
  for (const phrase of FOREIGN_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reg = new RegExp(`\\b${escaped}\\b`, 'gi');
    text = text.replace(reg, (m) => `<i>${m}</i>`);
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

  const prefixRegex = /^(\s*(?:[•\-\*]\s*)?(?:\d+|[a-zA-Z]|\([a-zA-Z0-9]+\))[\.\)]\s*|\s*[•\-\*]\s+)/;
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
 * Render runs ke HTML dengan tag <b> dan <i>
 */
function renderRunsToHtml(runs) {
  let html = '';
  for (const r of runs) {
    let t = escapeHtml(r.text);
    if (r.bold && r.italic) t = `<b><i>${t}</i></b>`;
    else if (r.bold) t = `<b>${t}</b>`;
    else if (r.italic) t = `<i>${t}</i>`;
    html += t;
  }
  return html;
}

/**
 * Mengubah paragraf menjadi struktur Native Word Auto-List (<ol>, <li>, <ol type="a">)
 * lengkap dengan font Bookman Old Style 10pt dan hanging indent resmi Word.
 */
function convertParagraphsToNativeWordHtml(paragraphs) {
  if (!paragraphs || paragraphs.length === 0) return '';

  let html = '<div style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15;">\n';

  let inOl = false;
  let inSubOl = false;

  function closeSubOl() {
    if (inSubOl) {
      html += '    </ol>\n  </li>\n';
      inSubOl = false;
    }
  }

  function closeOl() {
    closeSubOl();
    if (inOl) {
      html += '</ol>\n';
      inOl = false;
    }
  }

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const fullText = (p.runs || []).map(r => r.text).join('').trim();
    if (!fullText) continue;

    // 1. Judul Bagian Utama (misal: "3.1. Fungsi-fungsi yang diuji" atau "3.2. ...")
    if (p.isCategory && /^3\.[12]\./.test(fullText)) {
      closeOl();
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 6px 0 2px 0;">${renderRunsToHtml(p.runs)}</p>\n`;
      continue;
    }

    // 2. Header Kategori tanpa nomor (misal: "Input:", "Proses:", "Output:")
    const isCategoryHeader = p.isCategory ||
      /^(Fungsi\s+)?(Input|Proses|Output|General|Fitur):?$/i.test(fullText) ||
      (fullText.endsWith(':') && fullText.split(' ').length <= 3 && !/^\d+\./.test(fullText));

    if (isCategoryHeader && !/^\d+\./.test(fullText)) {
      closeOl();
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; font-weight: bold; margin: 4px 0 2px 0;">${renderRunsToHtml(p.runs)}</p>\n`;
      continue;
    }

    // 3. Item Poin 3.2 dengan tanda strip / dash (hanging indent rapi Word)
    const isDashItem = /^[•\-\*]\s+/.test(fullText) && (p.level === 0 || /^3\.2/i.test(fullText));
    if (isDashItem && !/^[•\-\*]\s*\d+[\.\)]/.test(fullText) && !/^[•\-\*]\s*[a-zA-Z][\.\)]/.test(fullText)) {
      closeOl();
      const stripped = stripLeadingPrefixFromRuns(p.runs);
      const symbol = fullText.startsWith('•') ? '•' : '-';
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0; margin-left: 18pt; text-indent: -18pt;">${symbol} &nbsp; ${renderRunsToHtml(stripped.runs)}</p>\n`;
      continue;
    }

    // 4. Deteksi Level: Sub-poin (a., b., c.) vs Poin Utama (1., 2., 3.)
    const hasNumberPrefix = /^(?:[•\-\*]\s*)?\d+[\.\)]\s+/.test(fullText);
    const hasLetterPrefix = /^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+/.test(fullText);

    const isSubLetter = hasLetterPrefix || (p.level >= 1 && !hasNumberPrefix && !isCategoryHeader);
    const isNumberedItem = hasNumberPrefix || (!isSubLetter && !isCategoryHeader && p.level === 0);

    if (isSubLetter) {
      // Sub-poin lettered (a., b., c.)
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      if (!inSubOl) {
        html += '    <ol type="a" style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inSubOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(p.runs);
      html += `      <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}</li>\n`;
    } else if (isNumberedItem) {
      // Poin utama nomor (1., 2., 3.)
      closeSubOl();
      if (!inOl) {
        html += '<ol style="font-family: \'Bookman Old Style\', serif; font-size: 10pt; line-height: 1.15; margin: 0; padding-left: 24px;">\n';
        inOl = true;
      }
      const stripped = stripLeadingPrefixFromRuns(p.runs);

      // Cek apakah paragraf berikutnya adalah sub-poin dari item ini
      const nextP = paragraphs[i + 1];
      const nextFullText = nextP ? (nextP.runs || []).map(r => r.text).join('').trim() : '';
      const nextHasLetter = /^(?:[•\-\*]\s*)?[a-zA-Z][\.\)]\s+/.test(nextFullText);
      const nextHasNumber = /^(?:[•\-\*]\s*)?\d+[\.\)]\s+/.test(nextFullText);
      const nextIsSub = nextP && (nextHasLetter || (nextP.level >= 1 && !nextHasNumber && !nextP.isCategory));

      if (nextIsSub) {
        // Biarkan <li> tetap terbuka untuk menampung nested <ol type="a">
        html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}\n`;
      } else {
        html += `  <li style="font-family: 'Bookman Old Style', serif; font-size: 10pt; margin-bottom: 2px;">${renderRunsToHtml(stripped.runs)}</li>\n`;
      }
    } else {
      // Paragraf biasa di luar list
      closeOl();
      html += `<p style="font-family: 'Bookman Old Style', serif; font-size: 10pt; line-height: 1.15; margin: 0 0 2px 0;">${renderRunsToHtml(p.runs)}</p>\n`;
    }
  }

  closeOl();
  html += '</div>';
  return html;
}

btnCopy.addEventListener('click', async () => {
  const plainText = getEditorPlainText().trim();
  if (!plainText) return;

  // Generate clean Native Word Auto-List HTML
  const paragraphs = getParagraphsFromEditor();
  const exportHtml = convertParagraphsToNativeWordHtml(paragraphs);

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

// DOCX File Selection Handler (Template T.4.2)
fileDocxInput.addEventListener('change', (e) => {
  if (!e.target.files || e.target.files.length === 0) return;
  currentDocxFile = e.target.files[0];
  docxFilenameLabel.innerHTML = `Template T.4.2: <strong>${currentDocxFile.name}</strong>`;

  const text = getEditorPlainText().trim();
  if (text.length > 0 && !text.startsWith("Sedang membaca")) {
    btnInjectDocx.disabled = false;
  }
  showToast("Template T.4.2 siap untuk diinjeksi! 📄");
});

// Helper for cell paragraph injection
function injectParagraphsToCell(xmlDoc, W_NS, targetCell, paragraphs) {
  const tcPr = targetCell.getElementsByTagNameNS(W_NS, "tcPr")[0];
  while (targetCell.firstChild) {
    targetCell.removeChild(targetCell.firstChild);
  }
  if (tcPr) {
    targetCell.appendChild(tcPr);
  }

  for (const pItem of paragraphs) {
    const pRuns = pItem.runs || pItem;
    const pLevel = typeof pItem.level !== 'undefined' ? pItem.level : 0;

    const p = xmlDoc.createElementNS(W_NS, "w:p");
    const pPr = xmlDoc.createElementNS(W_NS, "w:pPr");
    const pStyle = xmlDoc.createElementNS(W_NS, "w:pStyle");
    pStyle.setAttributeNS(W_NS, "w:val", "TableParagraph");
    pPr.appendChild(pStyle);

    if (pLevel > 0) {
      const ind = xmlDoc.createElementNS(W_NS, "w:ind");
      const leftTwips = pLevel === 1 ? "400" : (pLevel >= 2 ? "800" : "0");
      ind.setAttributeNS(W_NS, "w:left", leftTwips);
      pPr.appendChild(ind);
    }

    p.appendChild(pPr);

    for (const runData of pRuns) {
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

      const t = xmlDoc.createElementNS(W_NS, "w:t");
      t.textContent = runData.text;
      if (runData.text.startsWith(' ') || runData.text.endsWith(' ') || runData.text.includes('  ')) {
        t.setAttribute("xml:space", "preserve");
      }
      r.appendChild(t);
      p.appendChild(r);
    }

    targetCell.appendChild(p);
  }
}

// ---------------------------------------------------------------------------
// 4. INJECT INTO DOCX (Both Poin 3.1 & 3.2 with Preserved Bold / Italic Runs)
// ---------------------------------------------------------------------------
btnInjectDocx.addEventListener('click', async () => {
  if (!currentDocxFile) {
    alert("Silakan upload file template T.4.2 (.docx) terlebih dahulu.");
    return;
  }
  const plainText = getEditorPlainText().trim();
  if (!plainText) {
    alert("Tidak ada teks ruang lingkup yang bisa diinjeksi.");
    return;
  }

  btnInjectDocx.disabled = true;
  btnInjectDocx.textContent = "Sedang menginjeksi dokumen...";

  try {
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

    if (targetCell31 && currentScope31.length > 0) {
      injectParagraphsToCell(xmlDoc, W_NS, targetCell31, currentScope31);
    }
    if (targetCell32 && currentScope32.length > 0) {
      injectParagraphsToCell(xmlDoc, W_NS, targetCell32, currentScope32);
    }

    // Serialize and save back
    const serializer = new XMLSerializer();
    const newDocXml = serializer.serializeToString(xmlDoc);
    zip.file("word/document.xml", newDocXml);

    const updatedBlob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(updatedBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Updated_${currentDocxFile.name}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast("Dokumen T.4.2 (Poin 3.1 & 3.2) berhasil diinjeksi dengan rapi! 🎉");
  } catch (err) {
    console.error(err);
    alert(`Gagal menginjeksi DOCX: ${err.message}`);
  } finally {
    btnInjectDocx.disabled = false;
    btnInjectDocx.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      <span>Injeksi & Download File T.4.2 (.docx)</span>
    `;
  }
});

// Initialize and restore previous session
restoreSession();
