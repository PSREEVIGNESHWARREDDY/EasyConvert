/**
 * EasyConvert PDF Web Worker
 * Executes CPU-intensive pdf-lib binary operations off the main UI thread.
 */
/* global importScripts, PDFLib */

const PDF_LIB_URL = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
let pdfLibLoaded = false;

function ensurePdfLib() {
  if (!pdfLibLoaded && typeof PDFLib === 'undefined') {
    importScripts(PDF_LIB_URL);
  }
  if (typeof PDFLib === 'undefined') {
    throw new Error('Failed to load PDFLib inside Web Worker.');
  }
  pdfLibLoaded = true;
  return PDFLib;
}

function postProgress(id, percent, message) {
  self.postMessage({ id, type: 'progress', percent, message });
}

async function handleMerge(id, payload) {
  const { PDFDocument } = ensurePdfLib();
  const { buffers } = payload;
  const merged = await PDFDocument.create();
  const total = buffers.length;

  for (let i = 0; i < total; i++) {
    postProgress(id, Math.round(((i + 0.2) / total) * 85), `Merging file ${i + 1} of ${total}...`);
    const src = await PDFDocument.load(buffers[i], { ignoreEncryption: false });
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    copied.forEach((page) => merged.addPage(page));
  }

  postProgress(id, 92, 'Finalizing merged PDF...');
  const outBytes = await merged.save({ useObjectStreams: true });
  const buffer = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength);

  return {
    result: { buffer, pageCount: merged.getPageCount() },
    transfer: [buffer],
  };
}

async function handleSplit(id, payload) {
  const { PDFDocument } = ensurePdfLib();
  const { buffer, groups } = payload;

  postProgress(id, 15, 'Reading source PDF...');
  const src = await PDFDocument.load(buffer, { ignoreEncryption: false });
  const parts = [];
  const transfer = [];

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const pct = 20 + Math.round(((i + 1) / groups.length) * 75);
    postProgress(id, pct, `Extracting part ${i + 1} of ${groups.length}...`);

    const outDoc = await PDFDocument.create();
    const zeroBased = group.map((p) => p - 1);
    const copied = await outDoc.copyPages(src, zeroBased);
    copied.forEach((page) => outDoc.addPage(page));

    const outBytes = await outDoc.save({ useObjectStreams: true });
    const partBuf = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength);
    parts.push({ pages: group, buffer: partBuf });
    transfer.push(partBuf);
  }

  return { result: { parts, sourcePageCount: src.getPageCount() }, transfer };
}

async function handleRotate(id, payload) {
  const { PDFDocument, degrees } = ensurePdfLib();
  const { buffer, rotations } = payload;

  postProgress(id, 25, 'Loading PDF pages...');
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: false });
  const pages = doc.getPages();

  postProgress(id, 60, 'Applying page rotations...');
  pages.forEach((page, idx) => {
    const delta = rotations[idx + 1] || 0;
    if (delta !== 0) {
      const current = page.getRotation().angle || 0;
      const nextAngle = ((current + delta) % 360 + 360) % 360;
      page.setRotation(degrees(nextAngle));
    }
  });

  postProgress(id, 88, 'Saving rotated PDF...');
  const outBytes = await doc.save({ useObjectStreams: true });
  const outBuf = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength);

  return {
    result: { buffer: outBuf, pageCount: pages.length },
    transfer: [outBuf],
  };
}

async function handleImagesToPdf(id, payload) {
  const { PDFDocument, PageSizes } = ensurePdfLib();
  const { images, pageSize, orientation, margin } = payload;
  const doc = await PDFDocument.create();
  const total = images.length;

  for (let i = 0; i < total; i++) {
    const item = images[i];
    postProgress(id, Math.round(((i + 0.3) / total) * 85), `Embedding image ${i + 1} of ${total}...`);

    const embedded =
      item.kind === 'png'
        ? await doc.embedPng(item.buffer)
        : await doc.embedJpg(item.buffer);

    const imgW = embedded.width;
    const imgH = embedded.height;

    let pageW;
    let pageH;

    if (pageSize === 'fit') {
      pageW = imgW + margin * 2;
      pageH = imgH + margin * 2;
    } else {
      const base = pageSize === 'letter' ? PageSizes.Letter : PageSizes.A4;
      const isLandscape =
        orientation === 'landscape' ||
        (orientation === 'auto' && imgW > imgH);
      pageW = isLandscape ? base[1] : base[0];
      pageH = isLandscape ? base[0] : base[1];
    }

    const page = doc.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  postProgress(id, 92, 'Generating PDF document...');
  const outBytes = await doc.save({ useObjectStreams: true });
  const outBuf = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength);

  return {
    result: { buffer: outBuf, pageCount: total },
    transfer: [outBuf],
  };
}

async function handleBuildPdfFromJpegs(id, payload) {
  const { PDFDocument } = ensurePdfLib();
  const { pages } = payload;
  const doc = await PDFDocument.create();

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const embedded = await doc.embedJpg(p.buffer);
    const page = doc.addPage([p.widthPt, p.heightPt]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: p.widthPt,
      height: p.heightPt,
    });
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  const outBuf = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength);
  return {
    result: { buffer: outBuf, pageCount: pages.length },
    transfer: [outBuf],
  };
}

self.onmessage = async (event) => {
  const { id, action, payload } = event.data;
  try {
    let response;
    if (action === 'merge') response = await handleMerge(id, payload);
    else if (action === 'split') response = await handleSplit(id, payload);
    else if (action === 'rotate') response = await handleRotate(id, payload);
    else if (action === 'imagesToPdf') response = await handleImagesToPdf(id, payload);
    else if (action === 'buildPdfFromJpegs') response = await handleBuildPdfFromJpegs(id, payload);
    else throw new Error(`Unknown worker action: ${action}`);

    self.postMessage({ id, type: 'done', result: response.result }, response.transfer);
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      error: { name: err?.name || 'Error', message: err?.message || String(err) },
    });
  }
};
