import { mergePdfs, getPdfPageCount } from '../core/pdf-engine.js';
import { createToolFlow } from '../tool-flow.js';
import { loadSortable, formatBytes, escapeHtml, mapPdfErrorMessage } from '../utils.js';

const fileListEl = document.getElementById('merge-file-list');
const summaryEl = document.getElementById('merge-workspace-summary');
const processBtn = document.getElementById('merge-process-btn');
const outputNameInput = document.getElementById('merge-output-name');

/** @type {{ id: string, file: File, pageCount: number | null }[]} */
let items = [];
let idSeq = 0;
let sortableReady = false;

const flow = createToolFlow({
  accept: 'pdf',
  multiple: true,
  async onFilesAdded(newFiles) {
    for (const file of newFiles) {
      let pageCount = null;
      try {
        pageCount = await getPdfPageCount(file);
      } catch (err) {
        throw new Error(`"${file.name}": ${mapPdfErrorMessage(err)}`);
      }
      items.push({ id: `pdf-${++idSeq}`, file, pageCount });
    }
    await ensureSortable();
    renderList();
  },
  onReset() {
    items = [];
    renderList();
  },
});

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
  const totalPages = items.reduce((sum, it) => sum + (it.pageCount || 0), 0);

  summaryEl.textContent = `${items.length} PDF${items.length === 1 ? '' : 's'} · ${totalPages} pages · ${formatBytes(totalSize)}`;
  processBtn.disabled = items.length < 2;

  fileListEl.innerHTML = items
    .map(
      (item, idx) => `
      <li class="file-item" data-id="${item.id}">
        <span class="file-drag-handle" title="Drag to reorder" aria-label="Drag ${escapeHtml(item.file.name)} to reorder">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
        </span>
        <div class="file-thumb">PDF</div>
        <div class="file-meta">
          <div class="file-name">${idx + 1}. ${escapeHtml(item.file.name)}</div>
          <div class="file-details">${formatBytes(item.file.size)} &middot; ${item.pageCount ?? '?'} page${item.pageCount === 1 ? '' : 's'}</div>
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

fileListEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const action = btn.dataset.action;

  if (action === 'remove') {
    items.splice(idx, 1);
    if (!items.length) {
      flow.resetAll();
    } else {
      renderList();
    }
  } else if (action === 'up' && idx > 0) {
    [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
    renderList();
  } else if (action === 'down' && idx < items.length - 1) {
    [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
    renderList();
  }
});

processBtn?.addEventListener('click', async () => {
  if (items.length < 2) {
    flow.showError('Please add at least 2 PDF files to merge.');
    return;
  }
  flow.clearError();
  flow.setStage('progress');
  flow.setProgress(8, 'Initializing Web Worker...');

  try {
    const rawName = (outputNameInput?.value || 'EasyConvert-merged').trim();
    const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
    const files = items.map((it) => it.file);

    const res = await mergePdfs(files, {
      outputName: safeName,
      onProgress: (pct, msg) => flow.setProgress(pct, msg),
    });

    // Clear input file references from memory immediately after processing
    items = [];
    renderList();

    flow.showResult({
      blob: res.blob,
      fileName: res.fileName,
      summary: `Combined ${res.pageCount} pages into "${res.fileName}".`,
      stats: [
        { label: 'Total Pages', value: String(res.pageCount) },
        { label: 'Original Total', value: formatBytes(res.originalSize) },
        { label: 'Merged Size', value: formatBytes(res.outputSize) },
      ],
    });
  } catch (err) {
    flow.setStage('options');
    flow.showError(err?.message || 'Failed to merge PDFs.');
  }
});
