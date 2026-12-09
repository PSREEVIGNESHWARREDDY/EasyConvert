import { pdfToImages, getPdfPageCount } from '../core/pdf-engine.js';
import { createToolFlow } from '../tool-flow.js';
import { formatBytes, mapPdfErrorMessage } from '../utils.js';

const summaryEl = document.getElementById('pdf2img-workspace-summary');
const scaleSelect = document.getElementById('pdf2img-scale');
const processBtn = document.getElementById('pdf2img-process-btn');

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
      summaryEl.textContent = `${file.name} · ${pageCount} page${pageCount === 1 ? '' : 's'} · ${formatBytes(file.size)}`;
    }
  },
  onReset() {
    currentFile = null;
    pageCount = 0;
  },
});

processBtn?.addEventListener('click', async () => {
  if (!currentFile) return;

  const format = document.querySelector('input[name="pdf2img-format"]:checked')?.value || 'jpeg';
  const scale = Number(scaleSelect?.value || 2);

  flow.clearError();
  flow.setStage('progress');
  flow.setProgress(6, 'Preparing PDF renderer...');

  try {
    const res = await pdfToImages(currentFile, {
      format,
      scale,
      quality: 0.92,
      onProgress: (pct, msg) => flow.setProgress(pct, msg),
    });

    currentFile = null;

    flow.showResult({
      blob: res.blob,
      fileName: res.fileName,
      summary: `Exported ${res.pageCount} ${format.toUpperCase()} image${res.pageCount === 1 ? '' : 's'} into "${res.fileName}".`,
      stats: [
        { label: 'Exported Pages', value: String(res.pageCount) },
        { label: 'Format', value: format.toUpperCase() },
        { label: 'ZIP Size', value: formatBytes(res.outputSize) },
      ],
    });
  } catch (err) {
    flow.setStage('options');
    flow.showError(err?.message || 'Could not convert PDF pages to images.');
  }
});
