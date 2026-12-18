// Service worker: keeps the app shell available offline.
// The shell is cache-first and replaced as a whole set: bump CACHE on every deploy
// (including config changes) so phones switch to the new files atomically.
const CACHE = 'trip-v12';
const SDK = 'https://www.gstatic.com/firebasejs/13.2.0/';

const APP_SHELL = [
  './',
  'index.html',
  'css/style.css',
  'data/trip-template.csv',
  'js/app.js',
  'js/amap.js',
  'js/auth-hash.js',
  'js/authors.js',
  'js/categories.js',
  'js/config.js',
  'js/copy-items.js',
  'js/copy-menu.js',
  'js/dates.js',
  'js/delete-flow.js',
  'js/drag.js',
  'js/editor.js',
  'js/maps.js',
  'js/model.js',
  'js/order.js',
  'js/read-file.js',
  'js/render.js',
  'js/search.js',
  'js/status.js',
  'js/store-firestore.js',
  'js/store-local.js',
  'js/table.js',
  'js/timeout.js',
  'js/trip-file.js',
  'js/trip-firestore.js',
  'js/trip-forms.js',
  'js/trip.js',
];
const SDK_FILES = ['firebase-app.js', 'firebase-firestore.js', 'firebase-auth.js'].map((f) => SDK + f);

// Live Firebase traffic must never be served from cache
const BYPASS_HOSTS = ['firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'securetoken.googleapis.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' bypasses the HTTP cache so a new CACHE never stores old files
    await cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' })));
    // SDK files are best effort: they are cached again on first use
    await Promise.all(SDK_FILES.map((url) => cache.add(url).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (BYPASS_HOSTS.includes(url.hostname)) return;
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !req.url.startsWith(SDK)) return;

  // Cache-first, no background refresh: never mixes module versions from different deploys
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: sameOrigin });
    if (cached) return cached;
    if (req.mode === 'navigate') {
      const shell = await cache.match('index.html');
      if (shell) return shell;
    }
    try {
      const res = await fetch(req);
      // SDK URLs are versioned and immutable, so caching them on first use is safe
      if (res?.ok && req.url.startsWith(SDK)) cache.put(req, res.clone());
      return res;
    } catch {
      return Response.error();
    }
  })());
});
