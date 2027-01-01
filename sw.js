// Raise together with APP_VERSION in index.html on every change.
const PREFIX = 'headspace-';
const CACHE_NAME = PREFIX + 'v1.21';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './sync.js',
  './links.js',
  './photos.js',
  './sums.js',
  './shopping.js',
  './onedrive.js',
  './ai.js',
  './icons/icon-32.png',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});

// The family apps share one address and therefore one cache storage:
// remove only Headspace's own old caches.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, saved copy when offline. Notes are not kept here.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Large files that never change under the same name: saved copy first.
    if (url.pathname.includes('/vendor/')) { const saved = await cache.match(e.request); if (saved) return saved; }
    try {
      const res = await fetch(e.request);
      // Addresses with a query (such as a sign-in reply) are never saved.
      if (res.ok && !url.search) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const saved = await cache.match(e.request, { ignoreSearch: true });
      if (saved) return saved;
      if (e.request.mode === 'navigate') return cache.match('./index.html');
      throw err;
    }
  })());
});
