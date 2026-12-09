import { compressPdf, getPdfPageCount } from '../core/pdf-engine.js';
import { createToolFlow } from '../tool-flow.js';
import { formatBytes, mapPdfErrorMessage } from '../utils.js';

const summaryEl = document.getElementById('compress-workspace-summary');
const modeRadios = document.querySelectorAll('input[name="compress-mode"]');
const qualityGroup = document.getElementById('compress-quality-group');
const targetGroup = document.getElementById('compress-target-group');
const targetPresetSelect = document.getElementById('compress-target-preset');
const customTargetWrap = document.getElementById('compress-custom-wrap');
const customTargetInput = document.getElementById('compress-custom-kb');
const processBtn = document.getElementById('compress-process-btn');

let currentFile = null;
let pageCount = 0;

const flow = createToolFlow({
  accept: 'pdf',
  multiple: false,
  async onFilesAdded(files) {
    const file = files[0];
    try {
      pageCount = await getPdfPageCount(file);
    } catch (err) {
      throw new Error(mapPdfErrorMessage(err));
    }
    currentFile = file;
    if (summaryEl) {
      summaryEl.textContent = `${file.name} · ${pageCount} page${pageCount === 1 ? '' : 's'} · Original: ${formatBytes(file.size)}`;
    }
    syncModeUi();
  },
  onReset() {
    currentFile = null;
    pageCount = 0;
  },
});

function getMode() {
  return document.querySelector('input[name="compress-mode"]:checked')?.value || 'preset';
}

function syncModeUi() {
  const mode = getMode();
  qualityGroup?.classList.toggle('hidden', mode !== 'preset');
  targetGroup?.classList.toggle('hidden', mode !== 'target');
}

function syncCustomTargetUi() {
  if (!customTargetWrap || !targetPresetSelect) return;
  customTargetWrap.classList.toggle('hidden', targetPresetSelect.value !== 'custom');
}

modeRadios.forEach((r) => r.addEventListener('change', syncModeUi));
targetPresetSelect?.addEventListener('change', syncCustomTargetUi);

processBtn?.addEventListener('click', async () => {
  if (!currentFile) return;

  const mode = getMode();
  let targetSizeKB = null;
  let quality = 'medium';

  if (mode === 'preset') {
    quality = document.querySelector('input[name="compress-quality"]:checked')?.value || 'medium';
  } else {
    const selectedTarget = targetPresetSelect?.value || '200';
    if (selectedTarget === 'custom') {
      const val = Number(customTargetInput?.value);
      if (!Number.isFinite(val) || val < 20 || val > 50000) {
        flow.showError('Enter a valid custom target size between 20 KB and 50,000 KB.');
        return;
      }
      targetSizeKB = Math.round(val);
    } else {
      targetSizeKB = Number(selectedTarget);
    }
  }

  flow.clearError();
  flow.setStage('progress');
  flow.setProgress(5, 'Initializing compression...');

  try {
    const res = await compressPdf(currentFile, {
      quality,
      targetSizeKB,
      onProgress: (pct, msg) => flow.setProgress(pct, msg),
    });

    currentFile = null;

    let warning = '';
    if (targetSizeKB && !res.reachedTarget) {
      warning = `Note: Reached the smallest readable quality (${formatBytes(res.outputSize)}), which is still above your ${targetSizeKB} KB target due to page count or dense scans.`;
    } else if (res.outputSize >= res.originalSize) {
      warning = 'Note: Your original PDF was already tightly compressed. Re-rendering as images did not shrink it further.';
    }

    flow.showResult({
      blob: res.blob,
      fileName: res.fileName,
      summary: `Compressed ${res.pageCount} page${res.pageCount === 1 ? '' : 's'} into "${res.fileName}".`,
      warning,
      stats: [
        { label: 'Original Size', value: formatBytes(res.originalSize) },
        { label: 'New Size', value: formatBytes(res.outputSize) },
        { label: 'Space Saved', value: `${res.savedPercent}%` },
      ],
    });
  } catch (err) {
    flow.setStage('options');
    flow.showError(err?.message || 'Failed to compress PDF.');
  }
});
