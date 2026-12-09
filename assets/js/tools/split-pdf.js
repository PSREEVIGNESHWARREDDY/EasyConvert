import { splitPdf, openPdfJsDocument, renderPdfPageThumbnail } from '../core/pdf-engine.js';
import { createToolFlow } from '../tool-flow.js';
import { formatBytes, parsePageRanges, mapPdfErrorMessage } from '../utils.js';

const summaryEl = document.getElementById('split-workspace-summary');
const thumbGridEl = document.getElementById('split-thumb-grid');
const rangeInputEl = document.getElementById('split-ranges-input');
const rangeOptionsWrap = document.getElementById('split-range-options');
const bundleCheckbox = document.getElementById('split-bundle-single');
const processBtn = document.getElementById('split-process-btn');
const modeRadios = document.querySelectorAll('input[name="split-mode"]');

let currentFile = null;
let totalPages = 0;
let selectedPages = new Set();

const flow = createToolFlow({
  accept: 'pdf',
  multiple: false,
  async onFilesAdded(files) {
    currentFile = files[0];
    selectedPages.clear();
    await loadThumbnails(currentFile);
  },
  onReset() {
    currentFile = null;
    totalPages = 0;
    selectedPages.clear();
    if (thumbGridEl) thumbGridEl.innerHTML = '';
    if (rangeInputEl) rangeInputEl.value = '';
  },
});

function getSelectedMode() {
  return document.querySelector('input[name="split-mode"]:checked')?.value || 'ranges';
}

function syncModeUi() {
  const mode = getSelectedMode();
  rangeOptionsWrap?.classList.toggle('hidden', mode !== 'ranges');
  updateThumbnailHighlights();
}

modeRadios.forEach((r) => r.addEventListener('change', syncModeUi));

async function loadThumbnails(file) {
  if (!thumbGridEl || !summaryEl) return;
  thumbGridEl.innerHTML = '<p style="grid-column:1/-1;color:var(--color-text-muted);">Rendering page previews...</p>';

  let pdfDoc;
  try {
    pdfDoc = await openPdfJsDocument(file);
    totalPages = pdfDoc.numPages;
    summaryEl.textContent = `${file.name} · ${totalPages} page${totalPages === 1 ? '' : 's'} · ${formatBytes(file.size)}`;

    if (rangeInputEl) {
      rangeInputEl.value = totalPages > 1 ? `1-${Math.min(3, totalPages)}` : '1';
    }

    thumbGridEl.innerHTML = '';
    const maxPreview = Math.min(totalPages, 60);

    for (let p = 1; p <= maxPreview; p++) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'page-thumb-card';
      card.dataset.page = String(p);
      card.setAttribute('aria-pressed', 'false');
      card.innerHTML = `
        <div class="page-thumb-canvas-wrap"><canvas></canvas></div>
        <span class="page-thumb-label">Page ${p}</span>
      `;
      thumbGridEl.appendChild(card);

      const canvas = card.querySelector('canvas');
      await renderPdfPageThumbnail(pdfDoc, p, canvas, 150);
    }

    if (totalPages > maxPreview) {
      const note = document.createElement('p');
      note.style.cssText = 'grid-column:1/-1;font-size:0.85rem;color:var(--color-text-muted);margin:0.25rem 0 0;';
      note.textContent = `Showing previews for the first ${maxPreview} of ${totalPages} pages. You can still enter any page up to ${totalPages} in the range box.`;
      thumbGridEl.appendChild(note);
    }

    syncRangeToHighlights();
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  } finally {
    if (pdfDoc) await pdfDoc.destroy();
  }
}

function updateThumbnailHighlights() {
  if (!thumbGridEl) return;
  const mode = getSelectedMode();
  thumbGridEl.querySelectorAll('.page-thumb-card').forEach((card) => {
    const pageNum = Number(card.dataset.page);
    const active = mode === 'all' || selectedPages.has(pageNum);
    card.classList.toggle('is-selected', active);
    card.setAttribute('aria-pressed', String(active));
  });
}

function syncRangeToHighlights() {
  if (!rangeInputEl || !totalPages) return;
  const parsed = parsePageRanges(rangeInputEl.value, totalPages, true);
  if (!parsed.error) {
    selectedPages = new Set(parsed.pages);
  } else {
    selectedPages.clear();
  }
  updateThumbnailHighlights();
}

function formatPagesToRangeString(set) {
  const nums = Array.from(set).sort((a, b) => a - b);
  if (!nums.length) return '';
  const ranges = [];
  let start = nums[0];
  let prev = nums[0];

  for (let i = 1; i < nums.length; i++) {
    if (nums[i] === prev + 1) {
      prev = nums[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = nums[i];
      prev = nums[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(', ');
}

rangeInputEl?.addEventListener('input', syncRangeToHighlights);

thumbGridEl?.addEventListener('click', (e) => {
  const card = e.target.closest('.page-thumb-card');
  if (!card || getSelectedMode() !== 'ranges') return;
  const p = Number(card.dataset.page);
  if (selectedPages.has(p)) selectedPages.delete(p);
  else selectedPages.add(p);

  if (rangeInputEl) {
    rangeInputEl.value = formatPagesToRangeString(selectedPages);
  }
  updateThumbnailHighlights();
});

processBtn?.addEventListener('click', async () => {
  if (!currentFile) return;
  const mode = getSelectedMode();
  const ranges = rangeInputEl?.value || '';

  if (mode === 'ranges') {
    const parsed = parsePageRanges(ranges, totalPages, true);
    if (parsed.error) {
      flow.showError(parsed.error);
      return;
    }
  }

  flow.clearError();
  flow.setStage('progress');
  flow.setProgress(8, 'Preparing PDF split...');

  try {
    const res = await splitPdf(currentFile, {
      mode,
      ranges,
      bundleSinglePdf: Boolean(bundleCheckbox?.checked),
      onProgress: (pct, msg) => flow.setProgress(pct, msg),
    });

    // Release file reference from memory
    currentFile = null;
    if (thumbGridEl) thumbGridEl.innerHTML = '';

    flow.showResult({
      blob: res.blob,
      fileName: res.fileName,
      summary: res.isZip
        ? `Split into ${res.partsCount} PDF files inside "${res.fileName}".`
        : `Extracted ${res.pageCount} page${res.pageCount === 1 ? '' : 's'} into "${res.fileName}".`,
      stats: [
        { label: 'Output Files', value: String(res.partsCount) },
        { label: 'Original Size', value: formatBytes(res.originalSize) },
        { label: 'Output Size', value: formatBytes(res.outputSize) },
      ],
    });
  } catch (err) {
    flow.setStage('options');
    flow.showError(err?.message || 'Could not split this PDF.');
  }
});
