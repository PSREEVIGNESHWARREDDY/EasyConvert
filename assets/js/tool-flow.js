import { validateFile, formatBytes, downloadBlob } from './utils.js';

/**
 * Shared 4-stage Tool Flow Controller:
 *   1) Empty / Dropzone (drag-and-drop + click + mobile file picker)
 *   2) Workspace / Options
 *   3) Processing (progress bar + aria-live status)
 *   4) Result (download + stats + "Process another file" + memory cleanup)
 */
export function createToolFlow({
  accept = 'pdf',
  multiple = false,
  onFilesAdded,
  onReset,
}) {
  const els = {
    dropzone: document.getElementById('tool-dropzone'),
    fileInput: document.getElementById('tool-file-input'),
    browseBtn: document.getElementById('tool-browse-btn'),
    addMoreInput: document.getElementById('tool-add-more-input'),
    addMoreBtn: document.getElementById('tool-add-more-btn'),
    errorBox: document.getElementById('tool-error-box'),
    errorText: document.getElementById('tool-error-text'),
    stageUpload: document.getElementById('stage-upload'),
    stageOptions: document.getElementById('stage-options'),
    stageProgress: document.getElementById('stage-progress'),
    stageResult: document.getElementById('stage-result'),
    progressBar: document.getElementById('progress-bar-fill'),
    progressText: document.getElementById('progress-status-text'),
    resultSummary: document.getElementById('result-summary'),
    resultStats: document.getElementById('result-stats'),
    resultWarning: document.getElementById('result-warning'),
    downloadBtn: document.getElementById('result-download-btn'),
    resetBtn: document.getElementById('result-reset-btn'),
    clearWorkspaceBtn: document.getElementById('workspace-clear-btn'),
  };

  let currentResult = null;

  function showError(message) {
    if (!els.errorBox || !els.errorText) return;
    els.errorText.textContent = message;
    els.errorBox.classList.remove('hidden');
  }

  function clearError() {
    if (!els.errorBox) return;
    els.errorBox.classList.add('hidden');
    if (els.errorText) els.errorText.textContent = '';
  }

  function setStage(stage) {
    els.stageUpload?.classList.toggle('hidden', stage !== 'upload');
    els.stageOptions?.classList.toggle('hidden', stage !== 'options');
    els.stageProgress?.classList.toggle('hidden', stage !== 'progress');
    els.stageResult?.classList.toggle('hidden', stage !== 'result');
  }

  function setProgress(percent, message) {
    const pct = Math.max(0, Math.min(100, Number(percent) || 0));
    if (els.progressBar) {
      els.progressBar.style.width = `${pct}%`;
      els.progressBar.parentElement?.setAttribute('aria-valuenow', String(pct));
    }
    if (els.progressText && message) {
      els.progressText.textContent = message;
    }
  }

  async function handleIncomingFiles(fileList) {
    clearError();
    const rawFiles = Array.from(fileList || []);
    if (!rawFiles.length) return;

    const candidateFiles = multiple ? rawFiles : [rawFiles[0]];
    const validFiles = [];
    const errors = [];

    for (const file of candidateFiles) {
      const check = await validateFile(file, { accept });
      if (check.valid) {
        validFiles.push(file);
      } else if (check.error) {
        errors.push(check.error);
      }
    }

    if (errors.length) {
      showError(errors[0]);
    }

    if (validFiles.length) {
      try {
        await onFilesAdded(validFiles);
        setStage('options');
      } catch (err) {
        showError(err?.message || 'Could not load selected file.');
        if (!els.stageOptions || els.stageOptions.classList.contains('hidden')) {
          setStage('upload');
        }
      }
    }
  }

  function showResult({ blob, fileName, summary, stats = [], warning = '' }) {
    currentResult = { blob, fileName };
    if (els.resultSummary) {
      els.resultSummary.textContent = summary || 'Your processed file is ready to download.';
    }
    if (els.resultStats) {
      els.resultStats.innerHTML = stats
        .map((s) => `<span class="result-stat">${s.label}: <strong>${s.value}</strong></span>`)
        .join('');
    }
    if (els.resultWarning) {
      if (warning) {
        els.resultWarning.textContent = warning;
        els.resultWarning.classList.remove('hidden');
      } else {
        els.resultWarning.classList.add('hidden');
      }
    }
    setStage('result');
  }

  function resetAll() {
    clearError();
    currentResult = null;
    if (els.fileInput) els.fileInput.value = '';
    if (els.addMoreInput) els.addMoreInput.value = '';
    setProgress(0, 'Preparing...');
    onReset?.();
    setStage('upload');
  }

  // Bind dropzone & file pickers
  if (els.dropzone && els.fileInput) {
    els.dropzone.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      els.fileInput.click();
    });

    els.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInput.click();
      }
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropzone.classList.add('is-dragover');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      els.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropzone.classList.remove('is-dragover');
      });
    });

    els.dropzone.addEventListener('drop', (e) => {
      handleIncomingFiles(e.dataTransfer?.files);
    });

    els.fileInput.addEventListener('change', () => {
      handleIncomingFiles(els.fileInput.files);
      els.fileInput.value = '';
    });
  }

  els.browseBtn?.addEventListener('click', () => els.fileInput?.click());
  els.addMoreBtn?.addEventListener('click', () => (els.addMoreInput || els.fileInput)?.click());

  els.addMoreInput?.addEventListener('change', () => {
    handleIncomingFiles(els.addMoreInput.files);
    els.addMoreInput.value = '';
  });

  els.downloadBtn?.addEventListener('click', () => {
    if (!currentResult?.blob) return;
    downloadBlob(currentResult.blob, currentResult.fileName);
  });

  els.resetBtn?.addEventListener('click', resetAll);
  els.clearWorkspaceBtn?.addEventListener('click', resetAll);

  return {
    els,
    setStage,
    setProgress,
    showError,
    clearError,
    showResult,
    resetAll,
    clearMemoryResult() {
      currentResult = null;
    },
    formatBytes,
  };
}
