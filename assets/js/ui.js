import {
  getCookieConsent,
  CONSENT_STORAGE_KEY,
  initAdSlots,
} from './ads-config.js';

/**
 * Tool registry used to build header dropdown, mobile drawer, and related tools consistently.
 */
export const TOOLS_CATALOG = [
  {
    id: 'merge-pdf',
    name: 'Merge PDF',
    shortDesc: 'Combine multiple PDFs in order',
    href: 'merge-pdf.html',
    tint: 'tint-merge',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/></svg>`,
  },
  {
    id: 'split-pdf',
    name: 'Split PDF',
    shortDesc: 'Extract pages or ranges into files',
    href: 'split-pdf.html',
    tint: 'tint-split',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>`,
  },
  {
    id: 'compress-pdf',
    name: 'Compress PDF',
    shortDesc: 'Shrink PDF size or hit 100KB/200KB',
    href: 'compress-pdf.html',
    tint: 'tint-compress',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
  },
  {
    id: 'images-to-pdf',
    name: 'Images to PDF',
    shortDesc: 'Convert JPG & PNG photos to PDF',
    href: 'images-to-pdf.html',
    tint: 'tint-img2pdf',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  },
  {
    id: 'pdf-to-images',
    name: 'PDF to Images',
    shortDesc: 'Export PDF pages as JPG or PNG ZIP',
    href: 'pdf-to-images.html',
    tint: 'tint-pdf2img',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><rect x="8" y="12" width="8" height="6" rx="1"/></svg>`,
  },
  {
    id: 'rotate-pdf',
    name: 'Rotate PDF',
    shortDesc: 'Rotate all or selected pages',
    href: 'rotate-pdf.html',
    tint: 'tint-rotate',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
  },
];

const THEME_STORAGE_KEY = 'easyconvert_theme';

function getCurrentPageFilename() {
  const path = window.location.pathname;
  const file = path.split('/').pop();
  return file || 'index.html';
}

function renderHeader() {
  const headerMount = document.getElementById('site-header');
  if (!headerMount) return;

  const current = getCurrentPageFilename();

  const dropdownItems = TOOLS_CATALOG.map(
    (t) => `
      <a class="dropdown-item" href="${t.href}" ${current === t.href ? 'aria-current="page"' : ''}>
        <span class="dropdown-item-icon ${t.tint}" style="color:#fff">${t.icon}</span>
        <span class="dropdown-item-text">
          <strong>${t.name}</strong>
          <span>${t.shortDesc}</span>
        </span>
      </a>`
  ).join('');

  const mobileLinks = TOOLS_CATALOG.map(
    (t) => `
      <a class="mobile-nav-link" href="${t.href}" ${current === t.href ? 'aria-current="page"' : ''}>
        <span class="dropdown-item-icon ${t.tint}" style="color:#fff">${t.icon}</span>
        <span>${t.name}</span>
      </a>`
  ).join('');

  headerMount.className = 'site-header';
  headerMount.innerHTML = `
    <div class="container header-inner">
      <a class="brand-logo" href="index.html" aria-label="EasyConvert Home">
        <img class="brand-mark" src="assets/img/logo.svg" alt="" width="34" height="34" />
        <span>EasyConvert</span>
        <span class="brand-badge">100% Local</span>
      </a>

      <nav class="desktop-nav" aria-label="Main navigation">
        <div class="nav-dropdown" id="tools-dropdown">
          <button
            type="button"
            class="nav-link"
            id="tools-dropdown-btn"
            aria-expanded="false"
            aria-haspopup="true"
            aria-controls="tools-dropdown-menu"
          >
            PDF Tools
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="dropdown-menu" id="tools-dropdown-menu" role="menu">
            ${dropdownItems}
          </div>
        </div>
        <a class="nav-link" href="compress-pdf.html" ${current === 'compress-pdf.html' ? 'aria-current="page"' : ''}>Compress</a>
        <a class="nav-link" href="merge-pdf.html" ${current === 'merge-pdf.html' ? 'aria-current="page"' : ''}>Merge</a>
        <a class="nav-link" href="about.html" ${current === 'about.html' ? 'aria-current="page"' : ''}>About</a>
        <a class="nav-link" href="privacy-policy.html" ${current === 'privacy-policy.html' ? 'aria-current="page"' : ''}>Privacy</a>
      </nav>

      <div class="header-actions">
        <button
          type="button"
          class="icon-btn"
          id="theme-toggle-btn"
          aria-label="Toggle dark mode"
          title="Switch light/dark theme"
        >
          <span id="theme-icon-mount" aria-hidden="true"></span>
        </button>

        <button
          type="button"
          class="icon-btn mobile-menu-btn"
          id="mobile-menu-btn"
          aria-label="Open menu"
          aria-expanded="false"
          aria-controls="mobile-nav-drawer"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>
    </div>

    <div class="mobile-nav" id="mobile-nav-drawer" aria-label="Mobile navigation">
      <div class="mobile-nav-group">
        <div class="mobile-nav-label">PDF Tools</div>
        <div class="mobile-nav-list">${mobileLinks}</div>
      </div>
      <div class="mobile-nav-group">
        <div class="mobile-nav-label">Company &amp; Legal</div>
        <div class="mobile-nav-list">
          <a class="mobile-nav-link" href="index.html">Home</a>
          <a class="mobile-nav-link" href="about.html">About Us</a>
          <a class="mobile-nav-link" href="contact.html">Contact</a>
          <a class="mobile-nav-link" href="privacy-policy.html">Privacy Policy</a>
          <a class="mobile-nav-link" href="terms.html">Terms of Service</a>
        </div>
      </div>
    </div>
  `;
}

function renderFooter() {
  const footerMount = document.getElementById('site-footer');
  if (!footerMount) return;

  const year = new Date().getFullYear();

  footerMount.className = 'site-footer';
  footerMount.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="brand-logo" href="index.html">
            <img class="brand-mark" src="assets/img/logo.svg" alt="" width="30" height="30" />
            <span>EasyConvert</span>
          </a>
          <p>
            Fast, free PDF tools that run 100% inside your browser. Your documents never leave your device—zero uploads, zero tracking of file contents.
          </p>
        </div>

        <div class="footer-col">
          <h3>PDF Tools</h3>
          <ul class="footer-links">
            <li><a href="merge-pdf.html">Merge PDF</a></li>
            <li><a href="split-pdf.html">Split PDF</a></li>
            <li><a href="compress-pdf.html">Compress PDF</a></li>
            <li><a href="images-to-pdf.html">Images to PDF</a></li>
            <li><a href="pdf-to-images.html">PDF to Images</a></li>
            <li><a href="rotate-pdf.html">Rotate PDF</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3>Company</h3>
          <ul class="footer-links">
            <li><a href="about.html">About EasyConvert</a></li>
            <li><a href="contact.html">Contact Support</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3>Privacy &amp; Legal</h3>
          <ul class="footer-links">
            <li><a href="privacy-policy.html">Privacy Policy</a></li>
            <li><a href="terms.html">Terms of Service</a></li>
            <li><button type="button" id="open-cookie-settings">Cookie Settings</button></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>&copy; ${year} EasyConvert. All files processed locally in your browser.</span>
        <span>Built for speed, privacy, and accessibility.</span>
      </div>
    </div>
  `;
}

function renderRelatedTools() {
  const mount = document.getElementById('related-tools-mount');
  if (!mount) return;

  const currentId = mount.dataset.currentTool || '';
  const related = TOOLS_CATALOG.filter((t) => t.id !== currentId).slice(0, 3);

  mount.innerHTML = `
    <section class="section" aria-labelledby="related-tools-heading">
      <div class="section-header">
        <h2 id="related-tools-heading">Related PDF Tools</h2>
        <p>Continue working privately in your browser with our other free utilities.</p>
      </div>
      <div class="related-tools-grid">
        ${related
          .map(
            (t) => `
          <a class="tool-card" href="${t.href}">
            <div class="tool-card-icon ${t.tint}">${t.icon}</div>
            <h3>${t.name}</h3>
            <p>${t.shortDesc}</p>
            <span class="tool-card-cta">Open tool &rarr;</span>
          </a>`
          )
          .join('')}
      </div>
    </section>
  `;
}

function initThemeToggle() {
  const btn = document.getElementById('theme-toggle-btn');
  const iconMount = document.getElementById('theme-icon-mount');
  if (!btn || !iconMount) return;

  const sunSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
  const moonSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

  const syncUi = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    iconMount.innerHTML = theme === 'dark' ? sunSvg : moonSvg;
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  };

  syncUi(document.documentElement.getAttribute('data-theme') || 'light');

  btn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota errors
    }
    syncUi(next);
  });
}

function initNavigationControls() {
  const dropdown = document.getElementById('tools-dropdown');
  const dropdownBtn = document.getElementById('tools-dropdown-btn');
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-nav-drawer');

  if (dropdown && dropdownBtn) {
    const closeDropdown = () => {
      dropdown.classList.remove('open');
      dropdownBtn.setAttribute('aria-expanded', 'false');
    };

    dropdownBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !dropdown.classList.contains('open');
      dropdown.classList.toggle('open', willOpen);
      dropdownBtn.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target)) closeDropdown();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDropdown();
    });
  }

  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener('click', () => {
      const willOpen = !mobileDrawer.classList.contains('open');
      mobileDrawer.classList.toggle('open', willOpen);
      mobileBtn.setAttribute('aria-expanded', String(willOpen));
      document.body.style.overflow = willOpen ? 'hidden' : '';
    });
  }
}

function initCookieBanner() {
  let banner = document.getElementById('cookie-consent-banner');
  if (!banner) {
    banner = document.createElement('aside');
    banner.id = 'cookie-consent-banner';
    banner.className = 'cookie-banner';
    banner.setAttribute('aria-label', 'Cookie consent');
    banner.innerHTML = `
      <p>
        <strong>Privacy &amp; Cookies:</strong> EasyConvert processes all PDF files locally in your browser without server uploads. We only use cookies for advertising (Google AdSense) if you accept. See our <a href="privacy-policy.html">Privacy Policy</a>.
      </p>
      <div class="cookie-banner-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="cookie-reject-btn">Reject Non-Essential</button>
        <button type="button" class="btn btn-primary btn-sm" id="cookie-accept-btn">Accept Cookies</button>
      </div>
    `;
    document.body.appendChild(banner);
  }

  const showBanner = () => banner.classList.add('visible');
  const hideBanner = () => banner.classList.remove('visible');

  if (getCookieConsent() === null) {
    showBanner();
  }

  document.getElementById('cookie-accept-btn')?.addEventListener('click', () => {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, 'accepted');
    } catch {
      // Ignore storage errors
    }
    hideBanner();
    initAdSlots();
  });

  document.getElementById('cookie-reject-btn')?.addEventListener('click', () => {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, 'rejected');
    } catch {
      // Ignore storage errors
    }
    hideBanner();
  });

  document.getElementById('open-cookie-settings')?.addEventListener('click', () => {
    showBanner();
  });
}

function initVercelAnalytics() {
  const host = window.location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1') return;
  if (document.querySelector('script[src="/_vercel/insights/script.js"]')) return;

  window.va =
    window.va ||
    function () {
      (window.vaq = window.vaq || []).push(arguments);
    };

  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.appendChild(script);
}

export function initSiteShell() {
  renderHeader();
  renderFooter();
  renderRelatedTools();
  initThemeToggle();
  initNavigationControls();
  initCookieBanner();
  initAdSlots();
  initVercelAnalytics();
}

// Auto-initialize shell on every page that imports ui.js
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSiteShell);
} else {
  initSiteShell();
}
