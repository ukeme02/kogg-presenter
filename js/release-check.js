/* The mirror returns version numbers only. Keep destinations in the app. */
(function () {
  'use strict';
  const build = 208;
  const main = 'https://kogg-presenter.pages.dev';
  const backup = 'https://raw.githubusercontent.com/ukeme02/kogg-presenter/update-feeds/';
  const releases = 'https://github.com/ukeme02/kogg-presenter/releases';
  async function read(url, timeout) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeout);
    try {
      const res = await fetch(url, {cache:'no-store', credentials:'omit', redirect:'error',
        referrerPolicy:'no-referrer', signal:stop.signal});
      if (!res.ok) throw Error('Feed unavailable');
      const text = await res.text();
      if (text.length > 512) throw Error('Invalid feed');
      return JSON.parse(text);
    } finally {
      clearTimeout(timer);
    }
  }
  async function android() {
    for (const mirror of [false, true]) {
      try {
        const data = await read(mirror ? backup + 'android.json' : main + '/mobile/android.json', mirror ? 6500 : 4000);
        if (Number.isSafeInteger(data.code) && data.code > 0 && typeof data.version === 'string' &&
            /^\d{1,4}\.\d{1,4}\.\d{1,4}-preview$/.test(data.version)) {
          const apk = '/download/android-v' + data.version + '/kogg-presenter-' + data.version + '.apk';
          return {code:data.code, version:data.version, url:mirror ? releases + apk : main + '/landing#downloads'};
        }
      } catch {}
    }
    throw Error('Both Android feeds unavailable');
  }
  // A service worker must update from its own origin. A backup notice can
  // direct a cached browser session to the release without replacing its code.
  function watchWeb(registration, offer) {
    if (location.origin !== main || !registration.active || registration.waiting || registration.installing) return;
    const check = async () => {
      if (registration.waiting || registration.installing || !navigator.onLine) return;
      try {
        await registration.update();
      } catch {
        try {
          const {version} = await read(backup + 'web.json', 6500);
          if (Number.isSafeInteger(version) && version > build && !registration.waiting)
            offer(version);
        } catch {}
      }
    };
    void check();
    window.addEventListener('online', check);
  }
  window.KOGGRelease = {android, watchWeb, releases};
})();
