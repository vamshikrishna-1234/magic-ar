// Service worker: makes the app work offline once installed / saved.
// VERSION is rewritten by tools/build_offline.py whenever app files change.
const VERSION = '76de026732';
const CORE = `magic-ar-core-${VERSION}`;
const MEDIA = 'magic-ar-media';     // story videos + blessing audio (kept across app updates)
const MEDIA_RE = /\.(mp4|webm|m4a|mp3|wav)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    const cache = await caches.open(CORE);
    await cache.addAll(list.core);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('magic-ar-core-') && key !== CORE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (MEDIA_RE.test(url.pathname)) {
    event.respondWith(media(req));
    return;
  }
  event.respondWith(core(req, event));
});

// App files: answer from cache instantly, refresh the cache in the background when online.
async function core(req, event) {
  const cache = await caches.open(CORE);
  const cached = await cache.match(req, { ignoreSearch: true });
  const network = fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
  return Response.error();
}

// Videos/audio: serve from the media cache (with Range support, needed by iPhone), else from the network.
async function media(req) {
  const cache = await caches.open(MEDIA);
  const url = req.url.split('#')[0];
  const cached = await cache.match(url, { ignoreSearch: true });
  if (!cached) {
    try { return await fetch(req); } catch { return new Response('offline', { status: 503 }); }
  }
  const range = req.headers.get('range');
  if (!range) return cached;
  const buf = await cached.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let start = m[1] ? +m[1] : 0;
  let end = m[2] ? +m[2] : buf.byteLength - 1;
  if (!m[1] && m[2]) { start = buf.byteLength - +m[2]; end = buf.byteLength - 1; }
  end = Math.min(end, buf.byteLength - 1);
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': cached.headers.get('content-type') || 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
