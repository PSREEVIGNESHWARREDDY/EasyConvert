/**
 * Synchronous theme initializer loaded in <head> to prevent dark/light flash
 * without requiring 'unsafe-inline' in the Content-Security-Policy.
 */
(function () {
  try {
    var stored = localStorage.getItem('easyconvert_theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = stored === 'light' || stored === 'dark' ? stored : (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
