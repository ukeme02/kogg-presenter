/* Share the website appearance across Overview, Try, and Setup. */
(() => {
  'use strict';

  const storageKey = 'kogg-website-appearance';
  const root = document.documentElement;
  const browserColor = document.querySelector('meta[name="theme-color"]');
  let toggle;

  function savedMode() {
    try { return localStorage.getItem(storageKey); }
    catch { return null; }
  }

  function showMode(mode) {
    const dark = mode === 'dark';
    root.classList.toggle('dark', dark);
    document.body?.classList.toggle('dark', dark);
    browserColor?.setAttribute('content', dark ? '#0b1529' : '#f6f3ed');
    if (toggle) {
      const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
    }
  }

  showMode(savedMode());

  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.querySelector('.site-theme-toggle');
    showMode(root.classList.contains('dark') ? 'dark' : 'light');
    if (!toggle) return;
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const nextMode = root.classList.contains('dark') ? 'light' : 'dark';
      showMode(nextMode);
      try { localStorage.setItem(storageKey, nextMode); } catch {}
    });
  }, { once: true });

  window.addEventListener('storage', event => {
    if (event.key === storageKey) showMode(event.newValue);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) showMode(savedMode());
  });
})();
