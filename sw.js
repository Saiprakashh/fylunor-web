/* Fylunor service worker — app-shell cache, network-first for HTML */

/* The heavy engines are deliberately NOT precached — Tesseract (~6 MB, OCR),
   pdf.js (~1.7 MB, page rendering) and qpdf (~1.3 MB, encryption). Each is
   fetched on first use and then runtime-cached by the fetch handler below, so a
   user who never signs, protects or OCRs a document never pays for them. */
/* MUST be bumped whenever any cached asset changes.
 *
 * Assets below are served stale-while-revalidate, and `activate` deletes every
 * cache EXCEPT this one — so while this string stays the same, an app update
 * ships new JS in the APK and the worker goes on serving the old JS beside it.
 * That is not hypothetical: an update once put a new sync.js next to a stale
 * app.js, and the feature's own entry point was missing because it lived in the
 * file that did not update. */
const CACHE = 'fylunor-v164';

/* WHAT GETS PRECACHED IS READ OUT OF index.html, NOT LISTED HERE.
 *
 * It used to be a hand-maintained array, and it drifted: the app grew to load
 * 73 assets while the list still named 42. Because `activate` deletes every
 * cache except the current one, each new version threw away the 38 files it did
 * not know about, and a person who updated and then opened the app offline got
 * a blank screen — an uncached script means a ReferenceError inside
 * DOMContentLoaded, which kills the rest of the boot.
 *
 * A list that has to be kept in step with another file will eventually fall out
 * of step with it. Deriving it removes the possibility rather than policing it.
 *
 * The heavy engines stay out, and now they do so BY CONSTRUCTION rather than by
 * being left off a list: Tesseract (~6 MB), pdf.js (~1.7 MB) and qpdf (~1.3 MB)
 * are loaded dynamically, never as tags, so nothing here can see them. A person
 * who never OCRs, signs or protects a document still never pays for them.
 */

/* Everything the app needs that no tag in index.html points at. */
const EXTRAS = [
  './',
  'index.html',
  'manifest.json',
  'assets/icon.svg',
  'assets/icon-maskable.svg',
  'assets/icon.png',
  'assets/icon-maskable.png',
  'assets/icon-192.png',
  'assets/lang/bills.hi.txt',
  'assets/lang/bills.te.txt',
  'assets/lang/decks.hi.txt',
  'assets/lang/decks.te.txt',
  'assets/lang/forms.hi.txt',
  'assets/lang/forms.te.txt',
  'assets/lang/library.hi.txt',
  'assets/lang/library.te.txt',
  'assets/lang/resume.hi.txt',
  'assets/lang/resume.te.txt',
  'assets/mark.png',
  /* Written into the page by screens.js, so no tag names them. */
  'assets/intro/workspace.webp',
  'assets/intro/scan.webp',
  'assets/intro/organise.webp',
  'assets/intro/drive.webp',
  'assets/intro/privacy.webp',
  'assets/intro/welcome.webp',
  'assets/lyvorian-mark-v2.png',
  'assets/home/create.webp',
  'assets/home/scan.webp',
  'assets/home/import.webp',
  'assets/home/convert.webp',
  'assets/home/backup.webp',
  'assets/home/storage.webp',
  'assets/kinds/doc.webp',
  'assets/kinds/sheet.webp',
  'assets/kinds/pdf.webp',
  'assets/kinds/scan.webp',
  'assets/kinds/image.webp',
  'assets/kinds/deck.webp',
  'assets/kinds/form.webp',
  'assets/kinds/folder.webp',
  'assets/tools/board.webp',
  'assets/tools/book.webp',
  'assets/tools/chart.webp',
  'assets/tools/clamp.webp',
  'assets/tools/compress.webp',
  'assets/tools/cut.webp',
  'assets/tools/export.webp',
  'assets/tools/header.webp',
  'assets/tools/id.webp',
  'assets/tools/join.webp',
  'assets/tools/letter.webp',
  'assets/tools/merge.webp',
  'assets/tools/ocr.webp',
  'assets/tools/pack.webp',
  'assets/tools/piggy.webp',
  'assets/tools/protect.webp',
  'assets/tools/report.webp',
  'assets/tools/split.webp',
  'assets/tools/table.webp',
  'assets/tools/template.webp',
  'assets/tools/wallet.webp',
  'assets/tools/attach.webp',
  'assets/tools/bates.webp',
  'assets/tools/blank-add.webp',
  'assets/tools/blank-off.webp',
  'assets/tools/booklet.webp',
  'assets/tools/compare.webp',
  'assets/tools/crop.webp',
  'assets/tools/invoice.webp',
  'assets/tools/letters.webp',
  'assets/tools/mix.webp',
  'assets/tools/nup.webp',
  'assets/tools/order.webp',
  'assets/tools/poster.webp',
  'assets/tools/receipt.webp',
  'assets/tools/repair.webp',
  'assets/tools/replace.webp',
  'assets/tools/resume.webp',
  'assets/tools/size.webp',
  'assets/tools/takeout.webp',
  'assets/tools/text.webp',
  'assets/tools/totext.webp',
  'assets/tools/turn.webp',
  'assets/tools/unlock.webp',
  'assets/tools/water.webp',
  'assets/tools/organise.webp',
  'assets/tools/portal.webp',
  'assets/tools/privacy.webp',
  'assets/tools/sign.webp',
  'assets/tools/collage.webp',
  'assets/tools/cutout.webp',
  'assets/tools/details.webp',
  'assets/tools/flat.webp',
  'assets/tools/grey.webp',
  'assets/tools/hidden.webp',
  'assets/tools/idpage.webp',
  'assets/tools/letterhead.webp',
  'assets/tools/many.webp',
  'assets/tools/marks.webp',
  'assets/tools/passport.webp',
  'assets/tools/print.webp',
  'assets/tools/qr.webp',
  'assets/tools/read.webp',
  'assets/tools/redact.webp',
  'assets/tools/shape.webp',
  'assets/tools/sheets.webp',
  'assets/tools/tiles.webp',
  'assets/tools/unzip.webp',
  'assets/tools/words.webp',
  'assets/tools/apart.webp',
  'assets/tools/magnet.webp',
  'assets/tools/broom.webp',
  'assets/tools/brush.webp',
  'assets/tools/labels.webp',
  'assets/tools/counter.webp',
  'assets/tools/tweezers.webp',
  'assets/tools/rubber.webp',
  'assets/tools/scanbar.webp',
  'assets/tools/wipe.webp',
  'assets/tools/findmany.webp',
  'assets/tools/fillmany.webp',
  'assets/tools/boxes.webp',
  'assets/tools/halve.webp',
  'assets/tools/straight.webp',
  'assets/tools/margins.webp',
  'assets/tools/longpage.webp',
  'assets/tools/swap.webp',
  'assets/tools/same.webp',
  'assets/tools/unhide.webp',
  'assets/tools/peel.webp',
  'assets/tools/highlight.webp',
  'assets/tools/sealed.webp',
  'assets/tools/tickets.webp',
  'assets/tools/gst.webp',
  'assets/tools/payslip.webp',
  'assets/tools/gate.webp',
  'assets/tools/onepage.webp',
  'assets/tools/columns.webp',
  'assets/tools/contact.webp',
  'assets/tools/trace.webp',
  'assets/tools/counting.webp',
  'assets/tools/erase.webp',
  'assets/tools/place.webp',
  'assets/tools/archive.webp',
  'assets/tools/certify.webp',
  'assets/tools/measure.webp',
  'assets/tools/pagenames.webp',
  'assets/tools/officeopen.webp',
  'assets/tools/officelock.webp',
  'assets/tools/oldhindi.webp',
  'assets/tools/rename.webp',
  'assets/tools/findhidden.webp',
  'assets/tools/exam.webp',
  'assets/tools/calendar.webp',
  'assets/tools/practice.webp',
  'assets/tools/joblist.webp',
  'assets/tools/ebook.webp',
  'assets/tools/notes.webp',
  'assets/tools/links.webp',
  'assets/tools/straighten.webp',
  'assets/tools/light.webp',
  'assets/tools/cover.webp',
  'assets/tools/drawon.webp',
  'assets/tools/photosize.webp',
  'assets/tools/frames.webp',
  'assets/tools/moving.webp',
  'assets/tools/beforeafter.webp',
  'assets/tools/dropper.webp',
  'assets/tools/cleanup.webp',
  'assets/tools/addpages.webp',
  'assets/tools/flatten.webp',
  'assets/tools/penoff.webp',
  'assets/tools/longbill.webp',
  'assets/tools/visiting.webp',
  'assets/tools/billrows.webp',
  'assets/tools/booklet-id.webp',
  'assets/tools/oldphotos.webp',
  'assets/tools/barcode.webp',
  'assets/tools/answersheet.webp',
  'assets/tools/answercheck.webp',
  'assets/tools/divider.webp',
  'assets/tools/pile.webp',
  /* Reached from @font-face inside the CSS, so there is no tag to find them by.
     Precached rather than left to the runtime because a display serif that
     arrives late reflows every heading — and offline it would never arrive. */
  'vendor/fonts/sora-latin.woff2',
  'vendor/fonts/manrope-latin.woff2',
  /* The headlines of the intro and the name on the welcome-back screen. */
  'vendor/fonts/doc/playfair-la-b.ttf',
  'vendor/fonts/doc/playfair-la-z.ttf'
];

/** Every same-origin asset index.html pulls in, plus the extras above. */
async function shellList() {
  const res = await fetch(new Request('index.html', { cache: 'reload' }));
  if (!res.ok) throw new Error(`index.html: HTTP ${res.status}`);
  const html = await res.text();

  const found = [];
  for (const m of html.matchAll(/<(?:script[^>]+src|link[^>]+href)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(?:[a-z]+:)?\/\//i.test(url) || url.startsWith('data:')) continue;  // off-origin
    found.push(url.split('?')[0]);
  }
  if (!found.length) throw new Error('index.html named no assets');
  return [...new Set([...EXTRAS, ...found])];
}

/* Precache entry by entry: cache.addAll() is all-or-nothing, so a single
   unreachable asset would silently leave the app with no offline support. */
/* 🔴 In the phone app this worker steps aside. The files are already in the app, and the
   page asking for the worker to be removed is not enough: Android closes the app first,
   and the old one kept answering with the previous version's files. */
const IN_PHONE_APP = location.origin === 'https://localhost';

self.addEventListener('install', e => {
  if (IN_PHONE_APP) return e.waitUntil(self.skipWaiting());
  e.waitUntil((async () => {
    /* Deliberately NOT caught. If the list cannot be read the install fails,
       the new worker never activates, and the one already serving keeps its
       full cache — far better than activating with a half-stocked one and
       deleting the cache that worked. */
    const shell = await shellList();

    const cache = await caches.open(CACHE);
    const failed = [];
    await Promise.all(shell.map(async path => {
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
  if (IN_PHONE_APP) {
    return e.waitUntil(caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
      .then(() => self.clients.claim()).then(() => self.registration.unregister()));
  }
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (IN_PHONE_APP) return;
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

  /* Assets: stale while revalidate.
   *
   * Answer from cache when there is one, so launching stays instant and works
   * with no network — but ALWAYS refetch in the background and replace what is
   * stored. Pure cache-first meant a forgotten CACHE bump served stale code
   * forever; this way it costs one launch and then heals itself, which matters
   * because the bump is a thing a person has to remember. */
  e.respondWith(
    caches.match(req).then(hit => {
      const fresh = fetch(req).then(res => {
        if (res.ok && new URL(req.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(err => {
        // Offline with nothing cached is a real failure; offline WITH a cached
        // copy is not, and must not reject the response we already returned.
        if (hit) return hit;
        throw err;
      });
      return hit || fresh;
    })
  );
});
