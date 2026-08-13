/* Fylunor service worker — app-shell cache, network-first for HTML */

/* The heavy engines are deliberately NOT precached — Tesseract (~6 MB, OCR),
   pdf.js (~1.7 MB, page rendering) and qpdf (~1.3 MB, encryption). Each is
   fetched on first use and then runtime-cached by the fetch handler below, so a
   user who never signs, protects or OCRs a document never pays for them. */
const CACHE = 'fylunor-v21';
const SHELL = [
  './',
  'index.html',
  'css/tokens.css',
  'css/app.css',
  'css/screens.css',
  'css/editor.css',
  'vendor/pdf-lib.min.js',
  'vendor/fonts/sora-latin.woff2',
  'vendor/fonts/manrope-latin.woff2',
  'js/config.js',
  'js/data.js',
  'js/state.js',
  'js/storage.js',
  'js/ui.js',
  'js/auth.js',
  'js/drive.js',
  'js/pdfview.js',
  'js/pdfsec.js',
  'js/compress.js',
  'js/ocr.js',
  'js/flows.js',
  'js/sign.js',
  'js/vault.js',
  'js/workflows.js',
  'js/pdftext.js',
  'js/share.js',
  'js/editor-shell.js',
  'js/editors/doc.js',
  'js/editors/sheet.js',
  'js/editors/image.js',
  'js/editors/scan.js',
  'js/editors/pdf.js',
  'js/editors/deck.js',
  'js/editors/form.js',
  'js/editors/invoice.js',
  'js/editors/resume.js',
  'js/ads.js',
  'js/screens.js',
  'js/app.js',
  'manifest.json',
  'assets/icon.svg',
  'assets/icon-maskable.svg'
];

/* Precache entry by entry: cache.addAll() is all-or-nothing, so a single
   unreachable asset would silently leave the app with no offline support. */
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const failed = [];
    await Promise.all(SHELL.map(async path => {
      try {
        const res = await fetch(new Request(path, { cache: 'reload' }));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await cache.put(path, res);
      } catch (err) {
        failed.push(`${path}: ${err.message}`);
      }
    }));
    if (failed.length) {
      await cache.put('__precache_errors__', new Response(JSON.stringify(failed), { headers: { 'Content-Type': 'application/json' } }));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // Google's identity script and Drive API must always hit the network
  if (new URL(req.url).origin !== location.origin) return;

  // HTML: network first so updates land immediately, cache as fallback offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { caches.open(CACHE).then(c => c.put(req, res.clone())); return res; })
        .catch(() => caches.match('index.html'))
    );
    return;
  }

  // Assets: cache first
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok && new URL(req.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }))
  );
});
