// Installable app + offline support (classic script, include on every page).
(function () {
  const MA = (window.MagicAR = window.MagicAR || {});
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW failed', e));
  }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    document.dispatchEvent(new Event('magicar-installable'));
  });
  MA.canInstall = () => !!deferred;
  MA.isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  MA.isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  MA.install = async () => {
    if (!deferred) return false;
    deferred.prompt();
    const r = await deferred.userChoice;
    deferred = null;
    return r.outcome === 'accepted';
  };

  /** Download every video/audio file into the offline cache. onProgress(doneBytes, totalFiles, doneFiles). */
  MA.saveOffline = async (onProgress) => {
    if (!('caches' in window)) throw new Error('Offline storage is not supported on this browser');
    try { await navigator.storage?.persist?.(); } catch { /* optional */ }
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    const core = await caches.open('magic-ar-core-' + list.version);
    const media = await caches.open('magic-ar-media');
    const all = [...list.core.map((u) => [core, u]), ...list.media.map((u) => [media, u])];
    let done = 0, bytes = 0;
    for (const [cache, u] of all) {
      if (!(await cache.match(u, { ignoreSearch: true }))) {
        const res = await fetch(u, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Download failed: ${u}`);
        const blob = await res.clone().blob();
        bytes += blob.size;
        await cache.put(u, res);
      }
      done++;
      onProgress?.(bytes, all.length, done);
    }
    localStorage.setItem('magicar-offline', list.version);
    return { files: all.length, bytes };
  };
  MA.offlineReady = async () => {
    try {
      const list = await (await fetch('precache.json')).json();
      const media = await caches.open('magic-ar-media');
      for (const u of list.media) if (!(await media.match(u, { ignoreSearch: true }))) return false;
      return true;
    } catch { return false; }
  };
})();
