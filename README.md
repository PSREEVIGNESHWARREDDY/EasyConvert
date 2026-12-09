# EasyConvert — Private Client-Side PDF Toolkit

EasyConvert is a fast, mobile-first, multi-page PDF web application built with plain HTML5, CSS3, and modern vanilla JavaScript (ES Modules). **All files are processed 100% locally in the user's browser** using Web Workers, `pdf-lib`, `PDF.js`, `JSZip`, and `SortableJS`—zero files are ever uploaded to a server.

---

## Features (Phase 1)

1. **Merge PDF** (`merge-pdf.html`): Upload multiple PDFs, drag-and-drop reorder with SortableJS (plus keyboard/button arrows), remove files, and merge losslessly.
2. **Split PDF** (`split-pdf.html`): Live PDF.js page thumbnails, click-to-select or range syntax (`1-3, 5, 8-10`), plus "Extract Every Page" into a ZIP archive.
3. **Compress PDF** (`compress-pdf.html`): Quality presets (`Low`, `Medium`, `High`) and **Target Size Mode** (`Under 100 KB`, `200 KB`, `500 KB`, or custom KB) for exam and application portals.
4. **Images to PDF** (`images-to-pdf.html`): Convert JPG & PNG photos to PDF with A4, Letter, or Fit-to-Image sizing, Auto/Portrait/Landscape orientation, margins, and drag-to-reorder.
5. **PDF to Images** (`pdf-to-images.html`): Export every page as JPG or PNG at selectable resolution (`1.5×`, `2×`, `3×`), bundled into a ZIP download.
6. **Rotate PDF** (`rotate-pdf.html`): Rotate all pages at once or tap individual page thumbnails (+90° per tap) with live preview.

---

## Folder Structure

```text
EasyConvert/
├── index.html                  # Home page (hero, 6 tools grid, Why Us, FAQ)
├── merge-pdf.html              # Merge PDF tool page
├── split-pdf.html              # Split PDF tool page
├── compress-pdf.html           # Compress PDF tool page
├── images-to-pdf.html          # Images to PDF tool page
├── pdf-to-images.html          # PDF to Images tool page
├── rotate-pdf.html             # Rotate PDF tool page
├── about.html                  # About EasyConvert & architecture overview
├── contact.html                # Contact form & support page
├── privacy-policy.html         # AdSense-ready Privacy Policy (local processing)
├── terms.html                  # Terms of Service
├── 404.html                    # Custom 404 error page
├── sitemap.xml                 # XML sitemap for search engines
├── robots.txt                  # Crawler directives
├── README.md                   # Documentation
└── assets/
    ├── css/
    │   ├── variables.css       # Design tokens, light/dark themes, typography
    │   ├── main.css            # Header, dropdown, mobile drawer, cards, ads, cookie banner
    │   └── tools.css           # Dropzone, file lists, thumbnail grid, progress, results
    ├── img/
    │   ├── favicon.svg         # Site icon
    │   ├── logo.svg            # Brand mark
    │   └── og-cover.svg        # Open Graph preview artwork
    └── js/
        ├── theme-init.js       # Synchronous head script (prevents light/dark flash)
        ├── ads-config.js       # AdSense publisher/slot IDs + consent-gated loader
        ├── ui.js               # Header/footer/related-tools renderer, theme & cookie banner
        ├── utils.js            # File validation (magic bytes + size), CDN loaders, helpers
        ├── tool-flow.js        # Shared 4-stage UI controller (Upload -> Options -> Progress -> Result)
        ├── contact.js          # Contact form validation handler
        ├── core/
        │   └── pdf-engine.js   # Pure, UI-agnostic PDF functions reusable in Android WebView
        ├── workers/
        │   └── pdf-worker.js   # Background Web Worker running pdf-lib tasks off main thread
        └── tools/
            ├── merge-pdf.js
            ├── split-pdf.js
            ├── compress-pdf.js
            ├── images-to-pdf.js
            ├── pdf-to-images.js
            └── rotate-pdf.js
```

---

## Running Locally

Because EasyConvert uses ES Modules (`type="module"`) and Web Workers, serve the directory over HTTP rather than opening `file://` directly:

### Option 1: Node.js `serve`
```bash
npx serve .
```
Then open the printed URL (typically `http://localhost:3000`).

### Option 2: Python HTTP Server
```bash
python -m http.server 8080
```
Then open `http://localhost:8080`.

### Option 3: VS Code Live Server
Open the `EasyConvert` folder in VS Code and click **Go Live** (Live Server extension).

---

## Configuring Google AdSense

1. Open `assets/js/ads-config.js`.
2. Replace `publisherId` (`ca-pub-XXXXXXXXXXXXXXXX`) with your approved AdSense publisher ID.
3. Replace `headerBanner`, `toolSidebar`, and `resultBottom` with your real Ad Unit slot IDs.
4. Set `enabled: true` (and optionally `showPlaceholdersInDev: false`).
5. **Consent behavior:** `ads-config.js` will only inject `adsbygoogle.js` after the user clicks **Accept Cookies** in the consent banner.

---

## Replacing Placeholder Domain Before Deployment

Before deploying to production, replace `https://easyconvert.example` and `support@easyconvert.example` across:
- `<link rel="canonical">` and `og:url` / `og:image` / JSON-LD tags in all `.html` files
- `sitemap.xml` and `robots.txt`
- `contact.html`, `assets/js/contact.js`, and `privacy-policy.html`

---

## How to Add a New Tool (e.g. Add Watermark or Page Numbers)

1. **Core Logic (`assets/js/core/pdf-engine.js` & `assets/js/workers/pdf-worker.js`):**
   - Add a worker action (e.g. `addWatermark`) using `pdf-lib` inside `pdf-worker.js`.
   - Export a pure function (e.g. `watermarkPdf(file, options)`) in `pdf-engine.js` so it remains decoupled from the DOM and reusable in your Android app/WebView.
2. **HTML Page (`watermark-pdf.html`):**
   - Copy `merge-pdf.html` or `compress-pdf.html`, update `<title>`, `<meta name="description">`, canonical URL, JSON-LD, tool options inside `#stage-options`, the 3-step guide, 150–250 words of original content, mini FAQ, and `data-current-tool="watermark-pdf"`.
3. **Tool UI Script (`assets/js/tools/watermark-pdf.js`):**
   - Initialize `createToolFlow({ accept: 'pdf', ... })` and wire the Process button to your `pdf-engine.js` function.
4. **Navigation & Sitemap:**
   - Add the new tool entry to `TOOLS_CATALOG` in `assets/js/ui.js`, add a card in `index.html`, and add its `<url>` in `sitemap.xml`.

---

## Deployment Guides

### Cloudflare Pages / Netlify / Vercel
- **Build command:** *(Leave empty — no build step required)*
- **Publish / Output directory:** `.` (repository root)
- Push your repository to GitHub/GitLab, connect it in the platform dashboard, and deploy.

### GitHub Pages
1. Push the `EasyConvert` folder to a GitHub repository.
2. Go to **Settings -> Pages -> Build and deployment**, select **Deploy from a branch** (`main`, `/ (root)`).
3. All asset paths are relative (`assets/...`), so the site works both on custom domains and `https://<user>.github.io/<repo>/` subpaths.

---

## Google AdSense Approval Checklist

- [ ] Deploy on a custom top-level domain with HTTPS enabled (`https://yourdomain.com`).
- [ ] Replace `easyconvert.example` in all canonicals, `sitemap.xml`, `robots.txt`, and `privacy-policy.html`.
- [ ] Verify every tool page has unique, helpful original content (150–250+ words), 3-step instructions, and FAQ.
- [ ] Ensure `about.html`, `contact.html`, `privacy-policy.html`, and `terms.html` are live and linked in the footer.
- [ ] Connect a real email/form backend on `contact.html` (e.g. Formspree or Netlify Forms).
- [ ] Keep ad slots outside dropzones and away from action buttons, with `Advertisement` labels and reserved `min-height`.
- [ ] Test cookie consent banner (Accept vs Reject) so AdSense only loads when consented.
- [ ] Upload `ads.txt` to your site root once Google provides your publisher entry.

---

## Suggested Phase 2 Features

- **Add Page Numbers & Watermark:** Pure `pdf-lib` client-side stamping with font, opacity, and corner position controls.
- **Protect / Unlock PDF:** Client-side encryption/decryption (e.g. WASM-backed `qpdf` or `muPDF.js` worker).
- **Sign PDF:** Interactive canvas signature pad (draw/type/upload signature PNG) placed directly onto any PDF page.
- **Client-Side OCR:** `Tesseract.js` Web Worker to extract selectable text from scanned PDFs or create searchable PDFs.
- **Word / DOCX to PDF:** Client-side conversion via `mammoth.js` + print/canvas rendering, or optional backend microservice.
- **Android App Code Sharing:** Package `assets/js/core/pdf-engine.js` inside a Capacitor / Android WebView hybrid shell or share pure JS logic via a lightweight JavaScript bridge.
