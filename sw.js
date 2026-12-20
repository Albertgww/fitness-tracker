/* Fitness tracker · offline cache. Bump VERSION when any file changes. */
const VERSION = 'ft-v24';
// the label reader's files (vendor/ocr/, about 17.5 MB) live in their own cache, kept across app versions.
// Rename it when any of them changes.
const OCR = 'ft-ocr-1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/core.js', 'js/calc.js', 'js/ui.js', 'js/viz.js', 'js/charts.js', 'js/today.js', 'js/food.js', 'js/scan.js', 'js/label.js', 'js/photo.js', 'js/workout.js', 'js/progress.js', 'js/goal.js', 'js/settings.js', 'js/app.js',
  'vendor/barcode-detector.js', 'vendor/zxing_reader.wasm', 'vendor/fonts/inter-tight-latin-wght-normal.woff2', 'vendor/fonts/jetbrains-mono-latin-wght-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== OCR).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  const into = u.pathname.includes('/vendor/ocr/') ? OCR : VERSION;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(into).then(c => c.put(r, copy)).catch(() => {})); }
    return res;
  }).catch(() => r.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
// the page asks for the reader's files ahead of time, so a label can be read offline the first time
self.addEventListener('message', e => {
  if (e.data?.type !== 'ocr' || !Array.isArray(e.data.files)) return;
  e.waitUntil(caches.open(OCR).then(c => Promise.all(e.data.files.filter(f => f.startsWith('vendor/ocr/')).map(f => c.match(f).then(hit => hit || c.add(f))))).catch(() => {}));
});
