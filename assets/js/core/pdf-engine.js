/**
 * EasyConvert Pure Core PDF Engine
 *
 * Designed with clean, UI-agnostic functions (`mergePdfs`, `splitPdf`, `compressPdf`,
 * `imagesToPdf`, `pdfToImages`, `rotatePdf`) so core logic can be reused directly in
 * future Android WebView / Capacitor / mobile hybrid builds.
 */
import {
  loadPdfLib,
  loadPdfJs,
  loadJsZip,
  parsePageRanges,
  stripExtension,
  mapPdfErrorMessage,
} from '../utils.js';

const WORKER_URL = new URL('../workers/pdf-worker.js', import.meta.url);
let workerInstance = null;
let taskSeq = 0;

function getWorker() {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(WORKER_URL);
  }
  return workerInstance;
}

/**
 * Execute a PDF-lib operation inside the background Web Worker, with automatic
 * fallback to main-thread execution if Web Workers are unavailable.
 */
async function runWorkerTask(action, payload, transfer = [], onProgress) {
  const worker = getWorker();
  if (!worker) {
    return runFallbackTask(action, payload, onProgress);
  }

  try {
    return await new Promise((resolve, reject) => {
      const id = ++taskSeq;

      const onMessage = (event) => {
        const msg = event.data;
        if (!msg || msg.id !== id) return;

        if (msg.type === 'progress') {
          onProgress?.(msg.percent, msg.message);
        } else if (msg.type === 'done') {
          cleanup();
          resolve(msg.result);
        } else if (msg.type === 'error') {
          cleanup();
          const err = new Error(msg.error?.message || 'Worker processing failed.');
          err.name = msg.error?.name || 'Error';
          reject(err);
        }
      };

      const onError = (errEvent) => {
        cleanup();
        workerInstance?.terminate();
        workerInstance = null;
        reject(new Error(errEvent?.message || 'Web Worker error'));
      };

      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };

      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ id, action, payload }, transfer);
    });
  } catch (err) {
    // Only fall back for worker transport/initialization issues, never swallow PDF parsing errors
    if (/worker/i.test(String(err?.message || ''))) {
      return runFallbackTask(action, payload, onProgress);
    }
    throw err;
  }
}

/**
 * Main-thread fallback mirroring worker actions (used if Workers are disabled).
 */
async function runFallbackTask(action, payload, onProgress) {
  const { PDFDocument, PageSizes, degrees } = await loadPdfLib();

  if (action === 'merge') {
    const merged = await PDFDocument.create();
    for (let i = 0; i < payload.buffers.length; i++) {
      onProgress?.(Math.round(((i + 1) / payload.buffers.length) * 85), `Merging file ${i + 1}...`);
      const src = await PDFDocument.load(payload.buffers[i], { ignoreEncryption: false });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    const out = await merged.save({ useObjectStreams: true });
    return { buffer: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength), pageCount: merged.getPageCount() };
  }

  if (action === 'split') {
    const src = await PDFDocument.load(payload.buffer, { ignoreEncryption: false });
    const parts = [];
    for (let i = 0; i < payload.groups.length; i++) {
      const group = payload.groups[i];
      onProgress?.(20 + Math.round(((i + 1) / payload.groups.length) * 75), `Extracting part ${i + 1}...`);
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, group.map((p) => p - 1));
      copied.forEach((p) => outDoc.addPage(p));
      const out = await outDoc.save({ useObjectStreams: true });
      parts.push({ pages: group, buffer: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) });
    }
    return { parts, sourcePageCount: src.getPageCount() };
  }

  if (action === 'rotate') {
    const doc = await PDFDocument.load(payload.buffer, { ignoreEncryption: false });
    const pages = doc.getPages();
    pages.forEach((page, idx) => {
      const delta = payload.rotations[idx + 1] || 0;
      if (delta !== 0) {
        const cur = page.getRotation().angle || 0;
        page.setRotation(degrees(((cur + delta) % 360 + 360) % 360));
      }
    });
    const out = await doc.save({ useObjectStreams: true });
    return { buffer: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength), pageCount: pages.length };
  }

  if (action === 'imagesToPdf') {
    const doc = await PDFDocument.create();
    for (let i = 0; i < payload.images.length; i++) {
      const item = payload.images[i];
      onProgress?.(Math.round(((i + 1) / payload.images.length) * 85), `Embedding image ${i + 1}...`);
      const embedded = item.kind === 'png' ? await doc.embedPng(item.buffer) : await doc.embedJpg(item.buffer);
      let pageW;
      let pageH;
      if (payload.pageSize === 'fit') {
        pageW = embedded.width + payload.margin * 2;
        pageH = embedded.height + payload.margin * 2;
      } else {
        const base = payload.pageSize === 'letter' ? PageSizes.Letter : PageSizes.A4;
        const isLand = payload.orientation === 'landscape' || (payload.orientation === 'auto' && embedded.width > embedded.height);
        pageW = isLand ? base[1] : base[0];
        pageH = isLand ? base[0] : base[1];
      }
      const page = doc.addPage([pageW, pageH]);
      const availW = Math.max(10, pageW - payload.margin * 2);
      const availH = Math.max(10, pageH - payload.margin * 2);
      const scale = Math.min(availW / embedded.width, availH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      page.drawImage(embedded, { x: (pageW - drawW) / 2, y: (pageH - drawH) / 2, width: drawW, height: drawH });
    }
    const out = await doc.save({ useObjectStreams: true });
    return { buffer: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength), pageCount: payload.images.length };
  }

  if (action === 'buildPdfFromJpegs') {
    const doc = await PDFDocument.create();
    for (const p of payload.pages) {
      const embedded = await doc.embedJpg(p.buffer);
      const page = doc.addPage([p.widthPt, p.heightPt]);
      page.drawImage(embedded, { x: 0, y: 0, width: p.widthPt, height: p.heightPt });
    }
    const out = await doc.save({ useObjectStreams: true });
    return { buffer: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength), pageCount: payload.pages.length };
  }

  throw new Error(`Unsupported action: ${action}`);
}

/**
 * Load a PDF with PDF.js safely and throw a friendly error on password/corruption.
 * Caller must call `pdfDoc.destroy()` when done.
 */
export async function openPdfJsDocument(file) {
  try {
    const pdfjsLib = await loadPdfJs();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    return await loadingTask.promise;
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  }
}

/**
 * Inspect PDF page count without keeping file buffers in memory.
 */
export async function getPdfPageCount(file) {
  const doc = await openPdfJsDocument(file);
  try {
    return doc.numPages;
  } finally {
    await doc.destroy();
  }
}

/**
 * Render a single PDF.js page into a canvas scaled to fit `maxWidth`.
 */
export async function renderPdfPageThumbnail(pdfDoc, pageNumber, canvas, maxWidth = 180) {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = maxWidth / baseViewport.width;
  const viewport = page.getViewport({ scale });

  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));

  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  page.cleanup();
}

/**
 * Merge multiple PDF files in the provided array order.
 * @param {File[]} files
 * @param {{ outputName?: string, onProgress?: (pct: number, msg: string) => void }} options
 */
export async function mergePdfs(files, options = {}) {
  const { outputName = 'EasyConvert-merged.pdf', onProgress } = options;
  if (!files || files.length < 2) {
    throw new Error('Select at least 2 PDF files to merge.');
  }

  try {
    onProgress?.(5, 'Reading PDF files...');
    const originalSize = files.reduce((sum, f) => sum + f.size, 0);
    const buffers = await Promise.all(files.map((f) => f.arrayBuffer()));

    const res = await runWorkerTask('merge', { buffers }, buffers, onProgress);
    const blob = new Blob([res.buffer], { type: 'application/pdf' });
    onProgress?.(100, 'Complete!');

    return {
      blob,
      fileName: outputName,
      pageCount: res.pageCount,
      originalSize,
      outputSize: blob.size,
    };
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  }
}

/**
 * Split a PDF either by range groups or by extracting every page into a ZIP.
 * @param {File} file
 * @param {{ mode: 'ranges' | 'all', ranges?: string, bundleSinglePdf?: boolean, onProgress?: Function }} options
 */
export async function splitPdf(file, options = {}) {
  const { mode = 'ranges', ranges = '', bundleSinglePdf = false, onProgress } = options;
  if (!file) throw new Error('Select a PDF file to split.');

  try {
    onProgress?.(5, 'Inspecting PDF structure...');
    const totalPages = await getPdfPageCount(file);
    let groups = [];

    if (mode === 'all') {
      for (let p = 1; p <= totalPages; p++) {
        groups.push([p]);
      }
    } else {
      const parsed = parsePageRanges(ranges, totalPages, true);
      if (parsed.error) throw new Error(parsed.error);
      groups = bundleSinglePdf ? [parsed.pages] : parsed.groups;
    }

    const buffer = await file.arrayBuffer();
    const res = await runWorkerTask('split', { buffer, groups }, [buffer], onProgress);
    const baseName = stripExtension(file.name);

    if (res.parts.length === 1) {
      const part = res.parts[0];
      const blob = new Blob([part.buffer], { type: 'application/pdf' });
      onProgress?.(100, 'Complete!');
      return {
        blob,
        fileName: `${baseName}-pages-${part.pages[0]}${part.pages.length > 1 ? `-${part.pages[part.pages.length - 1]}` : ''}.pdf`,
        partsCount: 1,
        pageCount: part.pages.length,
        originalSize: file.size,
        outputSize: blob.size,
        isZip: false,
      };
    }

    onProgress?.(94, 'Packaging split PDFs into ZIP...');
    const JSZip = await loadJsZip();
    const zip = new JSZip();

    res.parts.forEach((part, idx) => {
      const label =
        part.pages.length === 1
          ? `page-${String(part.pages[0]).padStart(3, '0')}`
          : `pages-${part.pages[0]}-${part.pages[part.pages.length - 1]}`;
      zip.file(`${baseName}-${idx + 1}-${label}.pdf`, part.buffer);
    });

    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    onProgress?.(100, 'Complete!');

    return {
      blob: zipBlob,
      fileName: `${baseName}-split.zip`,
      partsCount: res.parts.length,
      pageCount: totalPages,
      originalSize: file.size,
      outputSize: zipBlob.size,
      isZip: true,
    };
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  }
}

/**
 * Render all PDF.js pages to JPEG ArrayBuffers at a specific scale & quality,
 * then assemble them into a compressed PDF in the Web Worker.
 */
async function renderAndBuildCompressedPdf(pdfDoc, renderScale, jpegQuality, onPageProgress) {
  const numPages = pdfDoc.numPages;
  const renderedPages = [];
  const transfer = [];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  for (let i = 1; i <= numPages; i++) {
    onPageProgress?.(i, numPages);
    const page = await pdfDoc.getPage(i);
    const ptViewport = page.getViewport({ scale: 1 });
    const pxViewport = page.getViewport({ scale: renderScale });

    canvas.width = Math.max(1, Math.round(pxViewport.width));
    canvas.height = Math.max(1, Math.round(pxViewport.height));

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: pxViewport }).promise;
    page.cleanup();

    const jpegBlob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
    );
    const buffer = await jpegBlob.arrayBuffer();

    renderedPages.push({
      buffer,
      widthPt: ptViewport.width,
      heightPt: ptViewport.height,
    });
    transfer.push(buffer);
  }

  // Release canvas memory promptly
  canvas.width = 0;
  canvas.height = 0;

  const built = await runWorkerTask('buildPdfFromJpegs', { pages: renderedPages }, transfer);
  return { buffer: built.buffer, pageCount: built.pageCount };
}

/**
 * Compress a PDF either via preset quality ('high' | 'medium' | 'low')
 * or by iteratively targeting a maximum output size in KB (e.g. 100 KB / 200 KB / 500 KB).
 */
export async function compressPdf(file, options = {}) {
  const { quality = 'medium', targetSizeKB = null, onProgress } = options;
  if (!file) throw new Error('Select a PDF file to compress.');

  const QUALITY_PRESETS = {
    high: { renderScale: 1.5, jpegQuality: 0.84 },
    medium: { renderScale: 1.25, jpegQuality: 0.64 },
    low: { renderScale: 1.0, jpegQuality: 0.42 },
  };

  let pdfDoc;
  try {
    onProgress?.(4, 'Opening PDF...');
    pdfDoc = await openPdfJsDocument(file);
    const baseName = stripExtension(file.name);

    if (!targetSizeKB) {
      const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.medium;
      const built = await renderAndBuildCompressedPdf(
        pdfDoc,
        preset.renderScale,
        preset.jpegQuality,
        (page, total) => {
          onProgress?.(8 + Math.round((page / total) * 85), `Compressing page ${page} of ${total}...`);
        }
      );

      const blob = new Blob([built.buffer], { type: 'application/pdf' });
      const savedPercent = Math.max(
        0,
        Math.round(((file.size - blob.size) / file.size) * 100)
      );
      onProgress?.(100, 'Complete!');

      return {
        blob,
        fileName: `${baseName}-compressed.pdf`,
        pageCount: built.pageCount,
        originalSize: file.size,
        outputSize: blob.size,
        savedPercent,
        reachedTarget: true,
        appliedPreset: quality,
      };
    }

    // Target Size iterative optimization (for exam & government portals)
    const targetBytes = targetSizeKB * 1024;
    const ladder = [
      { renderScale: 1.25, jpegQuality: 0.72 },
      { renderScale: 1.1, jpegQuality: 0.56 },
      { renderScale: 1.0, jpegQuality: 0.42 },
      { renderScale: 0.88, jpegQuality: 0.32 },
      { renderScale: 0.75, jpegQuality: 0.24 },
      { renderScale: 0.65, jpegQuality: 0.17 },
      { renderScale: 0.55, jpegQuality: 0.12 },
    ];

    let bestAttempt = null;
    for (let step = 0; step < ladder.length; step++) {
      const cfg = ladder[step];
      const basePct = Math.round((step / ladder.length) * 85);
      const built = await renderAndBuildCompressedPdf(
        pdfDoc,
        cfg.renderScale,
        cfg.jpegQuality,
        (page, total) => {
          onProgress?.(
            Math.min(95, basePct + Math.round((page / total) * 12)),
            `Pass ${step + 1}: Optimizing page ${page} of ${total} for ≤ ${targetSizeKB} KB...`
          );
        }
      );

      if (!bestAttempt || built.buffer.byteLength < bestAttempt.buffer.byteLength) {
        bestAttempt = { ...built, cfg };
      }

      if (built.buffer.byteLength <= targetBytes) {
        const blob = new Blob([built.buffer], { type: 'application/pdf' });
        const savedPercent = Math.max(0, Math.round(((file.size - blob.size) / file.size) * 100));
        onProgress?.(100, 'Target size achieved!');
        return {
          blob,
          fileName: `${baseName}-under-${targetSizeKB}kb.pdf`,
          pageCount: built.pageCount,
          originalSize: file.size,
          outputSize: blob.size,
          savedPercent,
          reachedTarget: true,
          targetSizeKB,
        };
      }
    }

    // Return smallest achievable result with transparent flag
    const blob = new Blob([bestAttempt.buffer], { type: 'application/pdf' });
    const savedPercent = Math.max(0, Math.round(((file.size - blob.size) / file.size) * 100));
    onProgress?.(100, 'Finished with smallest achievable size.');
    return {
      blob,
      fileName: `${baseName}-compressed.pdf`,
      pageCount: bestAttempt.pageCount,
      originalSize: file.size,
      outputSize: blob.size,
      savedPercent,
      reachedTarget: false,
      targetSizeKB,
    };
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  } finally {
    if (pdfDoc) {
      await pdfDoc.destroy();
    }
  }
}

/**
 * Convert JPG/PNG images to a normalized RGB buffer if needed (handles EXIF orientation in modern browsers)
 * and assemble them into a PDF inside the Web Worker.
 */
export async function imagesToPdf(files, options = {}) {
  const {
    pageSize = 'a4',
    orientation = 'auto',
    margin = 24,
    outputName = 'EasyConvert-images.pdf',
    onProgress,
  } = options;

  if (!files || !files.length) {
    throw new Error('Select at least one JPG or PNG image.');
  }

  try {
    onProgress?.(8, 'Preparing images...');
    const originalSize = files.reduce((sum, f) => sum + f.size, 0);
    const images = [];
    const transfer = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const buffer = await file.arrayBuffer();
      images.push({ buffer, kind: isPng ? 'png' : 'jpeg' });
      transfer.push(buffer);
    }

    const res = await runWorkerTask(
      'imagesToPdf',
      { images, pageSize, orientation, margin: Number(margin) || 0 },
      transfer,
      onProgress
    );

    const blob = new Blob([res.buffer], { type: 'application/pdf' });
    onProgress?.(100, 'Complete!');
    return {
      blob,
      fileName: outputName,
      pageCount: res.pageCount,
      originalSize,
      outputSize: blob.size,
    };
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  }
}

/**
 * Render every page of a PDF to JPG or PNG and package them in a ZIP archive.
 */
export async function pdfToImages(file, options = {}) {
  const { format = 'jpeg', scale = 2, quality = 0.9, onProgress } = options;
  if (!file) throw new Error('Select a PDF file to convert.');

  let pdfDoc;
  try {
    onProgress?.(5, 'Loading PDF pages...');
    pdfDoc = await openPdfJsDocument(file);
    const JSZip = await loadJsZip();
    const zip = new JSZip();

    const numPages = pdfDoc.numPages;
    const baseName = stripExtension(file.name);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = format === 'png' ? 'png' : 'jpg';

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: format === 'png' });

    for (let i = 1; i <= numPages; i++) {
      onProgress?.(8 + Math.round((i / numPages) * 80), `Rendering page ${i} of ${numPages}...`);
      const page = await pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale });

      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      if (format !== 'png') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }

      await page.render({ canvasContext: ctx, viewport }).promise;
      page.cleanup();

      const imgBlob = await new Promise((resolve) =>
        canvas.toBlob(resolve, mime, format === 'png' ? undefined : quality)
      );
      const padded = String(i).padStart(String(numPages).length, '0');
      zip.file(`${baseName}-page-${padded}.${ext}`, imgBlob);
    }

    canvas.width = 0;
    canvas.height = 0;

    onProgress?.(92, 'Creating ZIP archive...');
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    onProgress?.(100, 'Complete!');

    return {
      blob: zipBlob,
      fileName: `${baseName}-${ext}-images.zip`,
      pageCount: numPages,
      originalSize: file.size,
      outputSize: zipBlob.size,
    };
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  } finally {
    if (pdfDoc) {
      await pdfDoc.destroy();
    }
  }
}

/**
 * Rotate all or selected pages of a PDF using a 1-based page->angle delta map.
 */
export async function rotatePdf(file, options = {}) {
  const { rotations = {}, onProgress } = options;
  if (!file) throw new Error('Select a PDF file to rotate.');

  const hasRotation = Object.values(rotations).some((deg) => deg % 360 !== 0);
  if (!hasRotation) {
    throw new Error('Select at least one page and a rotation angle (90°, 180°, or 270°).');
  }

  try {
    onProgress?.(10, 'Reading PDF...');
    const buffer = await file.arrayBuffer();
    const res = await runWorkerTask('rotate', { buffer, rotations }, [buffer], onProgress);

    const blob = new Blob([res.buffer], { type: 'application/pdf' });
    onProgress?.(100, 'Complete!');

    return {
      blob,
      fileName: `${stripExtension(file.name)}-rotated.pdf`,
      pageCount: res.pageCount,
      originalSize: file.size,
      outputSize: blob.size,
    };
  } catch (err) {
    throw new Error(mapPdfErrorMessage(err));
  }
}
