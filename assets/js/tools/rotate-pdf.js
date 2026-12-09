import { rotatePdf, openPdfJsDocument, renderPdfPageThumbnail } from '../core/pdf-engine.js';
import { createToolFlow } from '../tool-flow.js';
import { formatBytes, mapPdfErrorMessage } from '../utils.js';

const summaryEl = document.getElementById('rotate-workspace-summary');
const thumbGridEl = document.getElementById('rotate-thumb-grid');
const rotateAllLeftBtn = document.getElementById('rotate-all-left');
const rotateAllRightBtn = document.getElementById('rotate-all-right');
const rotateAll180Btn = document.getElementById('rotate-all-180');
const rotateResetAnglesBtn = document.getElementById('rotate-reset-angles');
const processBtn = document.getElementById('rotate-process-btn');

let currentFile = null;
let totalPages = 0;
/** @type {Record<number, number>} */
let pageRotations = {};

const flow = createToolFlow({
  accept: 'pdf',
  multiple: false,
  async onFilesAdded(files) {
    currentFile = files[0];
    pageRotations = {};
    await loadThumbnails(currentFile);
  },
  onReset() {
    currentFile = null;
    totalPages = 0;
    pageRotations = {};
    if (thumbGridEl) thumbGridEl.innerHTML = '';
  },
});

async function loadThumbnails(file) {
  if (!thumbGridEl || !summaryEl) return;
  thumbGridEl.innerHTML = '<p style="grid-column:1/-1;color:var(--color-text-muted);">Loading page previews...</p>';

  let pdfDoc;
  try {
    pdfDoc = await openPdfJsDocument(file);
    totalPages = pdfDoc.numPages;
    summaryEl.textContent = `${file.name} · ${totalPages} page${totalPages === 1 ? '' : 's'} · ${formatBytes(file.size)}`;
    thumbGridEl.innerHTML = '';

    for (let p = 1; p <= totalPages; p++) {
      pageRotations[p] = 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'page-thumb-card';
      card.dataset.page = String(p);
      card.setAttribute('aria-label', `Rotate page ${p} clockwise by 90 degrees`);
      card.innerHTML = `
        <span class="page-thumb-badge hidden">0&deg;</span>
        <div class="page-thumb-canvas-wrap"><canvas></canvas></div>
        <span class="page-thumb-label">Page ${p} (tap +90&deg;)</span>
      `;
      thumbGridEl.appendChild(card);

      // Render first 60 thumbnails directly; beyond 60 still support batch/click rotation cleanly
      if (p <= 60) {
        const canvas = card.querySelector('canvas');
        await renderPdfPageThumbnail(pdfDoc, p, canvas, 150);
      } else {
        const wrap = card.querySelector('.page-thumb-canvas-wrap');
        wrap.innerHTML = `<span style="font-weight:700;color:var(--color-text-subtle);">Page ${p}</span>`;
      }
    }
    syncBadges();
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  } finally {
    if (pdfDoc) await pdfDoc.destroy();
  }
}

function syncBadges() {
  if (!thumbGridEl) return;
  let rotatedCount = 0;
  thumbGridEl.querySelectorAll('.page-thumb-card').forEach((card) => {
    const p = Number(card.dataset.page);
    const angle = ((pageRotations[p] || 0) % 360 + 360) % 360;
    const badge = card.querySelector('.page-thumb-badge');
    const canvas = card.querySelector('canvas');

    if (angle !== 0) rotatedCount++;
    card.classList.toggle('is-selected', angle !== 0);
    if (badge) {
      badge.textContent = `+${angle}°`;
      badge.classList.toggle('hidden', angle === 0);
    }
    if (canvas) {
      canvas.style.transform = `rotate(${angle}deg)`;
    }
  });

  if (processBtn) {
    processBtn.disabled = rotatedCount === 0;
  }
}

function rotateAllBy(delta) {
  for (let p = 1; p <= totalPages; p++) {
    pageRotations[p] = ((pageRotations[p] || 0) + delta + 360) % 360;
  }
  syncBadges();
}

rotateAllLeftBtn?.addEventListener('click', () => rotateAllBy(270));
rotateAllRightBtn?.addEventListener('click', () => rotateAllBy(90));
rotateAll180Btn?.addEventListener('click', () => rotateAllBy(180));
rotateResetAnglesBtn?.addEventListener('click', () => {
  for (let p = 1; p <= totalPages; p++) pageRotations[p] = 0;
  syncBadges();
});

thumbGridEl?.addEventListener('click', (e) => {
  const card = e.target.closest('.page-thumb-card');
  if (!card) return;
  const p = Number(card.dataset.page);
  pageRotations[p] = ((pageRotations[p] || 0) + 90) % 360;
  syncBadges();
});

processBtn?.addEventListener('click', async () => {
  if (!currentFile) return;

  flow.clearError();
  flow.setStage('progress');
  flow.setProgress(10, 'Applying page rotations...');

  try {
    const res = await rotatePdf(currentFile, {
      rotations: pageRotations,
      onProgress: (pct, msg) => flow.setProgress(pct, msg),
    });

    const changedPages = Object.values(pageRotations).filter((deg) => deg % 360 !== 0).length;
    currentFile = null;
    pageRotations = {};
    if (thumbGridEl) thumbGridEl.innerHTML = '';

    flow.showResult({
      blob: res.blob,
      fileName: res.fileName,
      summary: `Rotated ${changedPages} page${changedPages === 1 ? '' : 's'} and saved "${res.fileName}".`,
      stats: [
        { label: 'Pages Rotated', value: `${changedPages} / ${res.pageCount}` },
        { label: 'Original Size', value: formatBytes(res.originalSize) },
        { label: 'Output Size', value: formatBytes(res.outputSize) },
      ],
    });
  } catch (err) {
    flow.setStage('options');
    flow.showError(err?.message || 'Could not rotate PDF.');
  }
});
