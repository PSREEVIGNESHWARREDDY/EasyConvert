/**
 * Shared UI helpers, file validation, pinned CDN lazy-loaders, and download/cleanup utilities.
 */

export const MAX_FILE_SIZE_MB = 100;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export const CDN_URLS = {
  pdfLib: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  pdfJs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs',
  pdfJsWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs',
  jsZip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  sortable: 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.6/Sortable.min.js',
};

const scriptPromises = new Map();
let pdfJsPromise = null;
let pdfJsWorkerBlobUrl = null;

/**
 * Load a classic UMD script once from CDN and cache its Promise.
 * @param {string} src
 * @returns {Promise<void>}
 */
export function loadExternalScript(src) {
  if (scriptPromises.has(src)) {
    return scriptPromises.get(src);
  }
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromises.delete(src);
      reject(new Error(`Failed to load required library from ${src}. Check your internet connection.`));
    };
    document.head.appendChild(script);
  });
  scriptPromises.set(src, promise);
  return promise;
}

export async function loadPdfLib() {
  if (window.PDFLib) return window.PDFLib;
  await loadExternalScript(CDN_URLS.pdfLib);
  if (!window.PDFLib) throw new Error('PDFLib failed to initialize.');
  return window.PDFLib;
}

export async function loadJsZip() {
  if (window.JSZip) return window.JSZip;
  await loadExternalScript(CDN_URLS.jsZip);
  if (!window.JSZip) throw new Error('JSZip failed to initialize.');
  return window.JSZip;
}

export async function loadSortable() {
  if (window.Sortable) return window.Sortable;
  await loadExternalScript(CDN_URLS.sortable);
  if (!window.Sortable) throw new Error('SortableJS failed to initialize.');
  return window.Sortable;
}

/**
 * Lazy-load PDF.js (ES module) and bind its cross-origin module worker safely via a Blob URL.
 * Using a same-origin Blob wrapper avoids cross-origin `new Worker()` SecurityError.
 */
export async function loadPdfJs() {
  if (pdfJsPromise) return pdfJsPromise;

  pdfJsPromise = (async () => {
    const pdfjsLib = await import(CDN_URLS.pdfJs);
    if (!pdfJsWorkerBlobUrl) {
      const workerBootstrap = `import "${CDN_URLS.pdfJsWorker}";`;
      const blob = new Blob([workerBootstrap], { type: 'application/javascript' });
      pdfJsWorkerBlobUrl = URL.createObjectURL(blob);
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfJsWorkerBlobUrl;
    return pdfjsLib;
  })().catch((err) => {
    pdfJsPromise = null;
    throw err;
  });

  return pdfJsPromise;
}

/**
 * Format byte count into readable units (KB, MB, GB).
 * @param {number} bytes
 * @param {number} decimals
 * @returns {string}
 */
export function formatBytes(bytes, decimals = 2) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${units[i]}`;
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripExtension(filename) {
  return String(filename || 'document').replace(/\.[^/.]+$/, '');
}

/**
 * Validate uploaded files by size and magic header bytes (not just filename).
 * @param {File} file
 * @param {{ accept: 'pdf' | 'image', maxBytes?: number }} options
 * @returns {Promise<{ valid: boolean, error?: string, kind?: 'pdf' | 'jpeg' | 'png' }>}
 */
export async function validateFile(file, { accept, maxBytes = MAX_FILE_SIZE_BYTES }) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  if (file.size === 0) {
    return { valid: false, error: `"${file.name}" is empty (0 bytes).` };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `"${file.name}" (${formatBytes(file.size)}) exceeds the ${formatBytes(maxBytes, 0)} browser processing limit.`,
    };
  }

  const headSlice = new Uint8Array(await file.slice(0, 16).arrayBuffer());

  if (accept === 'pdf') {
    // Check for "%PDF-" within the first 1024 bytes (some PDFs have leading whitespace/BOM)
    const scanSlice = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    const text = new TextDecoder('latin1').decode(scanSlice);
    if (!text.includes('%PDF-')) {
      return {
        valid: false,
        error: `"${file.name}" does not appear to be a valid PDF file.`,
      };
    }
    return { valid: true, kind: 'pdf' };
  }

  if (accept === 'image') {
    const isJpeg = headSlice[0] === 0xff && headSlice[1] === 0xd8 && headSlice[2] === 0xff;
    const isPng =
      headSlice[0] === 0x89 &&
      headSlice[1] === 0x50 &&
      headSlice[2] === 0x4e &&
      headSlice[3] === 0x47;

    if (!isJpeg && !isPng) {
      return {
        valid: false,
        error: `"${file.name}" is not a supported JPG or PNG image.`,
      };
    }
    return { valid: true, kind: isJpeg ? 'jpeg' : 'png' };
  }

  return { valid: false, error: 'Unsupported validation mode.' };
}

/**
 * Parse page range strings like "1-3, 5, 8-10" into sorted 1-based page indices.
 * Preserves user order if preserveOrder = true (useful for custom split), deduplicates.
 * @param {string} input
 * @param {number} maxPages
 * @param {boolean} preserveOrder
 * @returns {{ pages: number[], groups: number[][], error?: string }}
 */
export function parsePageRanges(input, maxPages, preserveOrder = true) {
  const raw = String(input || '').trim();
  if (!raw) {
    return { pages: [], groups: [], error: 'Enter at least one page or range (e.g. 1-3, 5).' };
  }

  const tokens = raw.split(',').map((t) => t.trim()).filter(Boolean);
  if (!tokens.length) {
    return { pages: [], groups: [], error: 'Enter valid page numbers separated by commas.' };
  }

  const seen = new Set();
  const pages = [];
  const groups = [];

  for (const token of tokens) {
    const singleMatch = /^(\d+)$/.exec(token);
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);

    if (singleMatch) {
      const p = Number(singleMatch[1]);
      if (p < 1 || p > maxPages) {
        return { pages: [], groups: [], error: `Page ${p} is out of range (1–${maxPages}).` };
      }
      groups.push([p]);
      if (!seen.has(p)) {
        seen.add(p);
        pages.push(p);
      }
    } else if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        return { pages: [], groups: [], error: `Range "${token}" is out of bounds (1–${maxPages}).` };
      }
      if (start > end) {
        return { pages: [], groups: [], error: `Range "${token}" has a start page greater than the end page.` };
      }
      const group = [];
      for (let p = start; p <= end; p++) {
        group.push(p);
        if (!seen.has(p)) {
          seen.add(p);
          pages.push(p);
        }
      }
      groups.push(group);
    } else {
      return { pages: [], groups: [], error: `Invalid range syntax: "${token}". Use formats like "1-3, 5".` };
    }
  }

  if (!preserveOrder) {
    pages.sort((a, b) => a - b);
  }

  return { pages, groups };
}

/**
 * Trigger a browser download for a Blob and revoke the temporary object URL afterward.
 * @param {Blob} blob
 * @param {string} filename
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();

  // Delay revocation slightly so browsers start streaming the download reliably
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}

/**
 * Convert raw pdf-lib / PDF.js errors into clear user-facing error messages.
 * @param {unknown} err
 * @returns {string}
 */
export function mapPdfErrorMessage(err) {
  const msg = String(err?.message || err || '');
  const name = String(err?.name || '');

  if (
    /encrypted|password/i.test(msg) ||
    name === 'EncryptedPDFError' ||
    name === 'PasswordException'
  ) {
    return 'This PDF is password-protected or encrypted. Please unlock it first before using this tool.';
  }
  if (/invalid pdf|failed to parse|header|xref|stream/i.test(msg)) {
    return 'This PDF file appears to be corrupted or uses an unsupported structure.';
  }
  if (/network|failed to fetch|load required library/i.test(msg)) {
    return 'Could not load processing library. Please check your internet connection and retry.';
  }
  return msg || 'An unexpected error occurred while processing your file.';
}
