// Bump VERSION whenever any file below changes, so installed apps pick it up.
const VERSION = 'v3';
const PREFIX = 'expense-app-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/main.js', './js/db.js', './js/ui.js', './js/scan.js', './js/sync.js',
  './js/core/backup.js', './js/core/carrier.js', './js/core/csv.js', './js/core/dates.js',
  './js/core/invoice.js', './js/core/merge.js', './js/core/rules.js', './js/core/stats.js', './js/core/tap.js',
  './js/views/add.js', './js/views/backup.js', './js/views/claims.js', './js/views/detail.js', './js/views/form.js',
  './js/views/home.js', './js/views/importer.js', './js/views/list.js', './js/views/more.js',
  './js/views/company.js',
  './js/views/auto.js', './js/views/pending.js', './js/views/dups.js',
  './vendor/zxing/share.js', './vendor/zxing/reader/index.js', './vendor/zxing/reader/zxing_reader.wasm',
  './vendor/zxing/LICENSE', './vendor/zxing/LICENSE-zxing-cpp',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    if (request.mode === 'navigate') {
      return fetch(request).catch(() => cache.match('./index.html'));
    }
    return fetch(request);
  }));
});
