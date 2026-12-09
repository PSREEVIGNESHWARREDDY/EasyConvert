/**
 * EasyConvert Google AdSense Configuration & Consent-Gated Loader
 *
 * Instructions:
 * 1. Replace `publisherId` with your approved AdSense ID (e.g. 'ca-pub-1234567890123456').
 * 2. Replace each slot ID under `slots` with the matching Ad Unit ID from AdSense.
 * 3. Set `enabled: true` when ready to serve live ads (ads still wait for cookie consent).
 */
export const ADS_CONFIG = {
  enabled: true, // Enabled with your AdSense publisher ID (loads after cookie consent)
  showPlaceholdersInDev: false, // Keep reserved boxes visible before AdSense approval
  publisherId: 'ca-pub-3550286983211544',
  slots: {
    headerBanner: '1111111111', // Horizontal leaderboard below sticky header
    toolSidebar: '2222222222',  // Rectangle in sidebar / below tool options
    resultBottom: '3333333333', // Horizontal banner on the result/download screen
  },
};

export const CONSENT_STORAGE_KEY = 'easyconvert_cookie_consent';

let adSenseScriptPromise = null;

/**
 * Check whether the user has accepted advertising/analytics cookies.
 * @returns {'accepted' | 'rejected' | null}
 */
export function getCookieConsent() {
  try {
    const val = localStorage.getItem(CONSENT_STORAGE_KEY);
    return val === 'accepted' || val === 'rejected' ? val : null;
  } catch {
    return null;
  }
}

/**
 * Load Google AdSense script dynamically ONLY after consent and valid configuration.
 * @returns {Promise<boolean>}
 */
export function loadAdSenseIfConsented() {
  const isConfigured =
    ADS_CONFIG.enabled &&
    ADS_CONFIG.publisherId &&
    !ADS_CONFIG.publisherId.includes('XXXX');

  if (!isConfigured || getCookieConsent() !== 'accepted') {
    return Promise.resolve(false);
  }

  if (adSenseScriptPromise) {
    return adSenseScriptPromise;
  }

  adSenseScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      ADS_CONFIG.publisherId
    )}`;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return adSenseScriptPromise;
}

/**
 * Populate all `.ad-slot[data-ad-slot]` containers on the page.
 * Reserves fixed min-height in CSS so Cumulative Layout Shift (CLS) stays 0.
 */
export async function initAdSlots() {
  const containers = document.querySelectorAll('.ad-slot[data-ad-slot]');
  if (!containers.length) return;

  const adsReady = await loadAdSenseIfConsented();

  containers.forEach((container) => {
    const slotKey = container.getAttribute('data-ad-slot');
    const slotId = ADS_CONFIG.slots[slotKey];

    if (adsReady && slotId && !/^([0-9])\1+$/.test(slotId)) {
      container.innerHTML = '';
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.style.width = '100%';
      ins.setAttribute('data-ad-client', ADS_CONFIG.publisherId);
      ins.setAttribute('data-ad-slot', slotId);
      ins.setAttribute('data-ad-format', container.dataset.adFormat || 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      container.appendChild(ins);

      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // AdSense script blocked by extension or offline; keep reserved space clean
      }
      return;
    }

    if (ADS_CONFIG.showPlaceholdersInDev) {
      if (!container.querySelector('.ad-placeholder-box')) {
        const sizeHint = container.dataset.sizeHint || 'Responsive Ad Unit';
        container.innerHTML = `
          <div class="ad-placeholder-box" role="region" aria-label="Advertisement placeholder">
            <strong>AdSense Slot: ${slotKey}</strong>
            <span>${sizeHint} &middot; Loads only after cookie consent</span>
          </div>
        `;
      }
    } else {
      const wrapper = container.closest('.ad-slot-wrapper');
      if (wrapper) wrapper.classList.add('hidden');
    }
  });
}
