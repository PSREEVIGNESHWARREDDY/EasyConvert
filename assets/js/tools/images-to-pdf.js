import { imagesToPdf } from '../core/pdf-engine.js';
import { createToolFlow } from '../tool-flow.js';
import { loadSortable, formatBytes, escapeHtml } from '../utils.js';

const fileListEl = document.getElementById('img2pdf-file-list');
const summaryEl = document.getElementById('img2pdf-workspace-summary');
const processBtn = document.getElementById('img2pdf-process-btn');
const pageSizeSelect = document.getElementById('img2pdf-pagesize');
const orientationSelect = document.getElementById('img2pdf-orientation');
const marginSelect = document.getElementById('img2pdf-margin');

/** @type {{ id: string, file: File, previewUrl: string }[]} */
let items = [];
let idSeq = 0;
let sortableReady = false;

const flow = createToolFlow({
  accept: 'image',
  multiple: true,
  async onFilesAdded(newFiles) {
    for (const file of newFiles) {
      const previewUrl = URL.createObjectURL(file);
      items.push({ id: `img-${++idSeq}`, file, previewUrl });
    }
    await ensureSortable();
    renderList();
  },
  onReset() {
    revokeAllPreviews();
    items = [];
    renderList();
  },
});

function revokeAllPreviews() {
  items.forEach((it) => {
    if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
  });
}

async function ensureSortable() {
  if (sortableReady || !fileListEl) return;
  const Sortable = await loadSortable();
  Sortable.create(fileListEl, {
    animation: 160,
    handle: '.file-drag-handle',
    ghostClass: 'sortable-ghost',
    onEnd(evt) {
      const { oldIndex, newIndex } = evt;
      if (oldIndex == null || newIndex == null || oldIndex === newIndex) return;
      const [moved] = items.splice(oldIndex, 1);
      items.splice(newIndex, 0, moved);
      renderList();
    },
  });
  sortableReady = true;
}

function renderList() {
  if (!fileListEl || !summaryEl || !processBtn) return;
  const totalSize = items.reduce((sum, it) => sum + it.file.size, 0);
  summaryEl.textContent = `${items.length} Image${items.length === 1 ? '' : 's'} · ${formatBytes(totalSize)}`;
  processBtn.disabled = items.length === 0;

  fileListEl.innerHTML = items
    .map(
      (item, idx) => `
      <li class="file-item" data-id="${item.id}">
        <span class="file-drag-handle" title="Drag to reorder" aria-label="Drag ${escapeHtml(item.file.name)} to reorder">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
        </span>
        <div class="file-thumb">
          <img src="${item.previewUrl}" alt="" />
        </div>
        <div class="file-meta">
          <div class="file-name">${idx + 1}. ${escapeHtml(item.file.name)}</div>
          <div class="file-details">${formatBytes(item.file.size)}</div>
        </div>
        <div class="file-controls">
          <button type="button" class="btn btn-ghost btn-sm" data-action="up" data-idx="${idx}" aria-label="Move ${escapeHtml(item.file.name)} up" ${idx === 0 ? 'disabled' : ''}>&uarr;</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="down" data-idx="${idx}" aria-label="Move ${escapeHtml(item.file.name)} down" ${idx === items.length - 1 ? 'disabled' : ''}>&darr;</button>
          <button type="button" class="btn btn-danger-ghost btn-sm" data-action="remove" data-idx="${idx}" aria-label="Remove ${escapeHtml(item.file.name)}">&times;</button>
        </div>
      </li>`
    )
    .join('');
}

pageSizeSelect?.addEventListener('change', () => {
  if (!orientationSelect) return;
  orientationSelect.disabled = pageSizeSelect.value === 'fit';
});

fileListEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const action = btn.dataset.action;

  if (action === 'remove') {
    const [removed] = items.splice(idx, 1);
    if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
    if (!items.length) flow.resetAll();
    else renderList();
  } else if (action === 'up' && idx > 0) {
    [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
    renderList();
  } else if (action === 'down' && idx < items.length - 1) {
    [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
    renderList();
  }
});

processBtn?.addEventListener('click', async () => {
  if (!items.length) {
    flow.showError('Add at least one JPG or PNG image.');
    return;
  }

  flow.clearError();
  flow.setStage('progress');
  flow.setProgress(8, 'Converting images to PDF...');

  try {
    const files = items.map((it) => it.file);
    const res = await imagesToPdf(files, {
      pageSize: pageSizeSelect?.value || 'a4',
      orientation: orientationSelect?.value || 'auto',
      margin: Number(marginSelect?.value || 24),
      outputName: 'EasyConvert-images.pdf',
      onProgress: (pct, msg) => flow.setProgress(pct, msg),
    });

    revokeAllPreviews();
    items = [];
    renderList();

    flow.showResult({
      blob: res.blob,
      fileName: res.fileName,
      summary: `Created a ${res.pageCount}-page PDF from your images.`,
      stats: [
        { label: 'Total Pages', value: String(res.pageCount) },
        { label: 'Images Total', value: formatBytes(res.originalSize) },
        { label: 'PDF Size', value: formatBytes(res.outputSize) },
      ],
    });
  } catch (err) {
    flow.setStage('options');
    flow.showError(err?.message || 'Could not convert images to PDF.');
  }
});
