/* Fitness tracker · offline cache. Bump VERSION when any file changes. */
const VERSION = 'ft-v11';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/core.js', 'js/calc.js', 'js/ui.js', 'js/viz.js', 'js/charts.js', 'js/today.js', 'js/food.js', 'js/scan.js','js/workout.js', 'js/progress.js', 'js/settings.js', 'js/app.js',
  'vendor/barcode-detector.js', 'vendor/zxing_reader.wasm', 'vendor/fonts/inter-tight-latin-wght-normal.woff2', 'vendor/fonts/jetbrains-mono-latin-wght-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => r.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
