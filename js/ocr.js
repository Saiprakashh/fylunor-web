/* Fylunor — OCR on vendored Tesseract.js.
 *
 * ~6 MB of engine and language data, so nothing here is loaded until the user
 * actually runs OCR. It is deliberately excluded from the service worker's
 * precache and cached on first use instead.
 *
 * The worker is created once and reused: spinning one up costs a few seconds,
 * and a multi-page scan would otherwise pay that per page.
 */

/* Absolute URLs, not relative ones: the Tesseract worker runs from a blob URL,
   and the emscripten glue resolves its .wasm sibling against the *worker's*
   base — a relative path there fails to parse. */
const OCR_BASE = new URL('vendor/tesseract', location.href).href.replace(/\/$/, '');

const OCR = {
  worker: null,
  loading: null,
  idleTimer: null,

  get available() { return true; },

  /** Load tesseract.min.js on demand. */
  loadScript() {
    if (window.Tesseract) return Promise.resolve();
    if (this.loading) return this.loading;
    this.loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${OCR_BASE}/tesseract.min.js`;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Could not load the OCR engine'));
      document.head.appendChild(s);
    });
    return this.loading;
  },

  async getWorker(onProgress) {
    await this.loadScript();
    clearTimeout(this.idleTimer);
    if (this.worker) return this.worker;

    onProgress?.({ stage: 'Starting the OCR engine', progress: 0 });

    // oem 1 = LSTM only, matching the lstm-only core we vendor.
    // Left alone, the engine never answers when one of its files cannot be had. Asked this way it says so.
    this.worker = await new Promise((ok, no) => Tesseract.createWorker('eng', 1, {
      errorHandler: e => { console.warn('The reading engine stopped', e); no(new Error('The words could not be read. Please try again.')); },
      // The file is packed, but its name does not say so: Android's build unpacks and renames every .gz, and then it is not found.
      gzip: false,
      workerPath: `${OCR_BASE}/worker.min.js`,
      // The single-file build with the wasm embedded. The split .js + .wasm
      // pair cannot resolve its own sibling from inside the blob-URL worker.
      corePath: `${OCR_BASE}/core/tesseract-core-simd-lstm.wasm.js`,
      langPath: `${OCR_BASE}/lang`,
      logger: m => {
        const stage = { loading_tesseract_core: 'Loading engine', initializing_tesseract: 'Starting engine',
                        loading_language_traineddata: 'Loading language', initializing_api: 'Preparing',
                        recognizing_text: 'Reading text' }[m.status] || m.status;
        this.tell?.({ stage, progress: m.progress ?? 0, reading: m.status === 'recognizing_text' });
      }
    }).then(ok, no));
    // Given a canvas, the engine makes a file of it with toBlob, which waits seconds each time on a phone. See canvasBlob.
    const read = this.worker.recognize; this.worker.recognize = async (im, ...more) => read(im instanceof HTMLCanvasElement ? await canvasBlob(im) || im : im, ...more);
    return this.worker;
  },

  /** Free the worker after a quiet period — it holds a lot of memory. */
  scheduleIdleRelease(ms = 60_000) {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.terminate(), ms);
  },

  async terminate() {
    clearTimeout(this.idleTimer);
    const w = this.worker;
    this.worker = null;
    try { await w?.terminate(); } catch { /* already gone */ }
  },

  /**
   * Recognise one image.
   * @param source Blob, canvas, ImageBitmap or data URL
   * @returns { text, confidence, words: [{text, bbox, confidence}], lines }
   */
  /** The page without the lines of its tables, and where those lines are. Null when it has none, or when that cannot be told. */
  async tableLines(source) {
    try {
      if (typeof ScanKit === 'undefined') return null; const src = source instanceof Blob ? await createImageBitmap(source) : source; if (!(src.width > 60)) return null; // Most pages have no table: a small copy tells that quickly.
      const none = Math.max(src.width, src.height) > 1500 && !await ScanKit.run('grid', ScanKit.dots(src, 1250)), dots = none ? null : ScanKit.dots(src, 1e9); if (source instanceof Blob) src.close?.(); if (none) return null;
      const got = await ScanKit.run('grid', dots); if (got) this.crossings(got.im, got.grids); return got && { canvas: ScanKit.canvas(got.im), im: got.im, grids: got.grids };
    } catch (err) { console.warn('The lines of a table could not be looked for', err); return null; }
  },

  /** Where two lines crossed, a dot of them can stay behind, and it would be read as a full stop. Only one that touches nothing is taken out. */
  crossings(im, grids) {
    const { d, w, h } = im, r = Math.max(5, Math.round(Math.max(w, h) / 330)), lum = i => (d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8;
    for (const g of grids) for (const X of g.xs) for (const Y of g.ys) {
      const x0 = Math.round(X) - r, y0 = Math.round(Y) - r, n = 2 * r; if (x0 < 0 || y0 < 0 || x0 + n >= w || y0 + n >= h) continue; const ring = []; for (let k = 0; k <= n; k++) ring.push((y0 * w + x0 + k) * 4, ((y0 + n) * w + x0 + k) * 4, ((y0 + k) * w + x0) * 4, ((y0 + k) * w + x0 + n) * 4);
      ring.sort((p, q) => lum(p) - lum(q)); const mid = ring[ring.length >> 1], bed = lum(mid); if (lum(ring[0]) < bed - 45) continue; const c = [d[mid], d[mid + 1], d[mid + 2]];
      for (let y = y0; y <= y0 + n; y++) for (let x = x0; x <= x0 + n; x++) { const i = (y * w + x) * 4; if (lum(i) < bed - 20) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } }
    }
  },
  /** The paper round what is in a cell, so that a piece cut out has no frame of another white. */
  paperAt({ d, w, h }, c) { const l = []; for (let k = 0; k <= 12; k++) for (const [x, y] of [[c.x0 + (c.x1 - c.x0) * k / 12, c.y0 - 2], [c.x0 + (c.x1 - c.x0) * k / 12, c.y1 + 2]]) { const X = Math.max(0, Math.min(w - 1, Math.round(x))), Y = Math.max(0, Math.min(h - 1, Math.round(y))), i = (Y * w + X) * 4; l.push([d[i], d[i + 1], d[i + 2]]); } l.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); return `rgb(${l[Math.floor(l.length * .6)].join()})`; },

  /** White words on a dark strip, as many tables have for their headings, turned into dark words on white. Null when there is no such strip. */
  async strips(source) {
    try {
      const src = source instanceof Blob ? await createImageBitmap(source) : source, W = src.width, H = src.height; if (!(W > 60 && H > 40)) return null; const k = Math.min(1, 700 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), s = document.createElement('canvas'); s.width = w; s.height = h; const sg = s.getContext('2d', { willReadFrequently: true }); sg.imageSmoothingQuality = 'high'; sg.drawImage(src, 0, 0, w, h); const d = sg.getImageData(0, 0, w, h).data, L = new Uint8Array(w * h); let light = 0; for (let i = 0; i < L.length; i++) { L[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8; if (L[i] > 140) light++; }
      const found = []; if (light > L.length * .45) {
        // A strip is a run of rows in which one long stretch is dark at both its top and its foot.
        const run = y => { let best = null, a = -1, gap = 0; for (let x = 0; x <= w; x++) { const dark = x < w && L[y * w + x] < 125; if (dark) { if (a < 0) a = x; gap = 0; } else if (a >= 0 && (++gap > 2 || x === w)) { const b = x - gap + 1; if (b - a > w * .18 && (!best || b - a > best[1] - best[0])) best = [a, b]; a = -1; gap = 0; } } return best; };
        for (let y = 0; y < h; y++) { const top = run(y); if (!top) continue; const [a, b] = top; let foot = y, off = 0; for (let q = y + 1; q < h && off <= Math.max(14, h * .05); q++) { let n = 0; for (let x = a; x < b; x++) if (L[q * w + x] < 125) n++; const part = n / (b - a); if (part > .93) { foot = q; off = 0; } else if (part < .3) break; else off++; } if (foot - y >= 7 && foot - y < h * .3) { // letters can cut the strip short: it goes on to both sides as long as it is dark
            const on = x => { let n = 0; for (let q = y + 1; q < foot; q++) if (L[q * w + x] < 125) n++; return n > (foot - y - 1) * .3; }, go = (x, s) => { let end = x; for (let k = x + s, off = 0; k >= 0 && k < w && off < 4; k += s) if (on(k)) { end = k; off = 0; } else off++; return end; }; found.push([go(a, -1), y, go(b - 1, 1) + 1, foot + 1]); } y = Math.max(y, foot); }
      }
      if (!found.length) { if (source instanceof Blob) src.close?.(); return null; } const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); if (source instanceof Blob) src.close?.(); let done = 0;
      for (const [a, y, b, z] of found) {
        const x0 = Math.max(0, Math.floor(a / k)), y0 = Math.max(0, Math.floor(y / k)), pw = Math.min(W, Math.ceil(b / k)) - x0, ph = Math.min(H, Math.ceil(z / k)) - y0, im = g.getImageData(x0, y0, pw, ph), p = im.data, n = new Uint32Array(256); for (let i = 0; i < p.length; i += 4) n[(p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28) >> 8]++; const at = f => { let q = 0; for (let v = 0; v < 256; v++) { q += n[v]; if (q >= pw * ph * f) return v; } return 255; }; let bed = 0; for (let v = 0; v < 150; v++) if (n[v] > n[bed]) bed = v; const ink = at(.985); if (ink - bed < 70) continue; done++;
        // The lines drawn on the strip stay lines, the strip becomes paper, the words become ink.
        // Close to a letter there are darker specks from the sharpening, which are no lines.
        const by = new Uint8Array(pw * ph), R = Math.max(3, Math.round(ph / 9)); for (let v = 0; v < ph; v++) for (let u = 0; u < pw; u++) { const i = (v * pw + u) * 4; if (((p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28) >> 8) > bed + (ink - bed) * .55) for (let q = Math.max(0, v - R); q <= Math.min(ph - 1, v + R); q++) by.fill(1, q * pw + Math.max(0, u - R), q * pw + Math.min(pw, u + R + 1)); }
        for (let i = 0; i < p.length; i += 4) { const v = Math.max(by[i / 4] ? bed : 0, (p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28) >> 8); p[i] = p[i + 1] = p[i + 2] = v < bed - 12 ? 0 : 255 - Math.max(0, Math.min(255, (v - bed - 8) * 255 / (ink - bed - 8))); } g.putImageData(im, x0, y0);
      } return done ? c : null;
    } catch (err) { console.warn('Dark strips could not be looked for', err); return null; }
  },

  /** What is written in a cell and was passed over is read again by itself, larger. */
  async missedCells(worker, ruled, words) {
    let left = 90; const cx = w => (w.bbox.x0 + w.bbox.x1) / 2, cy = w => (w.bbox.y0 + w.bbox.y1) / 2;
    for (const g of ruled.grids) for (const c of ScanWork.filled(ruled.im, g)) {
      const inside = words.filter(w => cx(w) > g.xs[c.c] && cx(w) < g.xs[c.c + 1] && cy(w) > g.ys[c.r] && cy(w) < g.ys[c.r + 1]), sure = inside.reduce((s, w) => s + w.confidence, 0) / (inside.length || 1), poor = inside.length && sure < 55, weak = !poor && inside.length > 1 && inside.some(w => w.confidence < 45); // one word of several that makes no sense: two lines in a cell were read as one
      // Ink beside the words that belongs to none of them: a letter or a digit was missed. A number in two halves is no better.
      const tall = c.y1 - c.y0, said = inside.map(w => w.text).join(''), few = /^[\d.,]+$/.test(said) && c.x1 - c.x0 > tall * (.8 * said.replace(/\D/g, '').length + .4 * said.replace(/\d/g, '').length + .3), cut = !poor && inside.length && (few || Math.min(...inside.map(w => w.bbox.x0)) - c.x0 > tall * .32 || c.x1 - Math.max(...inside.map(w => w.bbox.x1)) > tall * .32), torn = !poor && inside.length === 2 && inside.every(w => /^[\d.,]+$/.test(w.text)) && !inside.some(w => /\d{3}/.test(w.text)); if ((inside.length && !poor && !weak && !cut && !torn) || left-- <= 0) continue;
      const W = c.x1 - c.x0, H = c.y1 - c.y0, k = Math.max(1, Math.min(4, 44 / H)), pad = 16, t = document.createElement('canvas'); t.width = Math.round(W * k) + pad * 2; t.height = Math.round(H * k) + pad * 2; const x = t.getContext('2d'); x.fillStyle = this.paperAt(ruled.im, c); x.fillRect(0, 0, t.width, t.height); x.imageSmoothingQuality = 'high'; x.drawImage(ruled.canvas, c.x0, c.y0, W, H, pad, pad, W * k, H * k);
      const { data } = await worker.recognize(t, {}, { blocks: true }), got = (data.blocks || []).flatMap(b => b.paragraphs || []).flatMap(p => p.lines || []).flatMap(l => l.words || []).filter(w => w.text?.trim()); if (!got.length || (poor && data.confidence < Math.min(55, sure + 15)) || (weak && got.reduce((s, w) => s + w.confidence, 0) / got.length < sure + 3)) continue; if ((cut || torn) && (data.confidence < 50 || got.map(w => w.text).join('').length < said.length)) continue;
      for (const w of inside) words.splice(words.indexOf(w), 1); for (const w of got) words.push({ text: w.text, confidence: w.confidence, bbox: { x0: c.x0 + (w.bbox.x0 - pad) / k, y0: c.y0 + (w.bbox.y0 - pad) / k, x1: c.x0 + (w.bbox.x1 - pad) / k, y1: c.y0 + (w.bbox.y1 - pad) / k } });
    }
    await this.oddNumbers(worker, ruled, words);
  },

  /** In a column of numbers, a doubtful cell with letters in it ("liz" for 12) is read once more, as a number. */
  async oddNumbers(worker, ruled, words) {
    const cx = w => (w.bbox.x0 + w.bbox.x1) / 2, cy = w => (w.bbox.y0 + w.bbox.y1) / 2, odd = [];
    for (const g of ruled.grids) { const cells = ScanWork.filled(ruled.im, g).map(c => ({ c, on: words.filter(w => cx(w) > g.xs[c.c] && cx(w) < g.xs[c.c + 1] && cy(w) > g.ys[c.r] && cy(w) < g.ys[c.r + 1]) })).filter(x => x.on.length), num = x => /^[₹$\d.,%\s-]+$/.test(x.on.map(w => w.text).join('')); for (let k = 0; k < g.xs.length - 1; k++) { const l = cells.filter(x => x.c.c === k && x.c.r > 0), n = l.filter(num).length; if (n > 2 ? n >= l.length * .6 : n === 2 && l.length <= 4) odd.push(...l.filter(x => !num(x) && x.on.map(w => w.text).join('').length < 7 && Math.min(...x.on.map(w => w.confidence)) < 80)); } }
    if (!odd.length) return; try {
      await worker.setParameters({ tessedit_char_whitelist: '0123456789.,-%' });
      for (const { c, on } of odd.slice(0, 30)) { const W = c.x1 - c.x0, H = c.y1 - c.y0, k = Math.min(4, 36 / H), pad = 18, t = document.createElement('canvas'); t.width = Math.round(W * k) + pad * 2; t.height = Math.round(H * k) + pad * 2; const x = t.getContext('2d'); x.fillStyle = this.paperAt(ruled.im, c); x.fillRect(0, 0, t.width, t.height); x.imageSmoothingQuality = 'high'; x.drawImage(ruled.canvas, c.x0, c.y0, W, H, pad, pad, W * k, H * k); const { data } = await worker.recognize(t), s = (data.text || '').trim(); if (data.confidence < 70 || !/^-?\d[\d.,]*%?$/.test(s)) continue; for (const w of on) words.splice(words.indexOf(w), 1); words.push({ text: s, confidence: data.confidence, bbox: { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 } }); }
    } finally { await worker.setParameters({ tessedit_char_whitelist: '' }); }
  },

  /** A piece of a line in which something was read badly is read once more by itself, larger. The better reading stays. */
  async poorLines(worker, src, words, grids = []) {
    const cx = w => (w.bbox.x0 + w.bbox.x1) / 2, cy = w => (w.bbox.y0 + w.bbox.y1) / 2, out = words.filter(w => !grids.some(g => cx(w) > g.xs[0] && cx(w) < g.xs.at(-1) && cy(w) > g.ys[0] && cy(w) < g.ys.at(-1))), list = [];
    for (const l of OcrStruct.lines(out)) for (const part of OcrStruct.apart(l.words)) if (part.some(w => w.confidence < 62 && /[\p{L}\p{N}]/u.test(w.text)) && part.map(w => w.text).join('').length > 3) list.push(part); if (!list.length) return; let page = null;
    try {
      page = src instanceof Blob ? await createImageBitmap(src) : src; await worker.setParameters({ tessedit_pageseg_mode: '7' });
      for (const part of list.slice(0, 18)) {
        const y0 = Math.min(...part.map(w => w.bbox.y0)), y1 = Math.max(...part.map(w => w.bbox.y1)), x0 = Math.min(...part.map(w => w.bbox.x0)), x1 = Math.max(...part.map(w => w.bbox.x1)), H = y1 - y0, pad = H * .28, X = Math.max(0, x0 - pad), Y = Math.max(0, y0 - pad), W = Math.min(page.width, x1 + pad) - X, T = Math.min(page.height, y1 + pad) - Y, z = Math.min(4, 64 / T), b = 12, t = document.createElement('canvas'); if (H > page.height / 12) continue;
        t.width = Math.round(W * z) + b * 2; t.height = Math.round(T * z) + b * 2; const g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.imageSmoothingQuality = 'high'; g.drawImage(page, X, Y, W, T, b, b, W * z, T * z);
        const { data } = await worker.recognize(t, {}, { blocks: true }), got = (data.blocks || []).flatMap(q => q.paragraphs || []).flatMap(p => p.lines || []).flatMap(q => q.words || []).filter(w => w.text?.trim()), sure = l => l.reduce((s, w) => s + w.confidence * w.text.length, 0) / l.reduce((s, w) => s + w.text.length, 0), size = l => l.map(w => w.text).join('').length;
        if (!got.length || sure(got) < sure(part) + (sure(got) < 62 ? 14 : 4) || size(got) < size(part) * .7) continue; const at = words.indexOf(part[0]); for (const w of part) words.splice(words.indexOf(w), 1);
        words.splice(at, 0, ...got.map(w => ({ text: w.text, confidence: w.confidence, bbox: { x0: X + (w.bbox.x0 - b) / z, y0: Y + (w.bbox.y0 - b) / z, x1: X + (w.bbox.x1 - b) / z, y1: Y + (w.bbox.y1 - b) / z } }))); this.better = true;
      }
    } catch (err) { console.warn('Doubtful lines could not be read again', err); } finally { if (src instanceof Blob) page?.close?.(); await worker.setParameters({ tessedit_pageseg_mode: '6' }).catch(() => {}); }
  },

  /** A number has as many digits as fit in its width. One that was read with a digit too many or too few is read again by itself. */
  async digits(worker, src, words, grids = []) {
    const size = t => [...t].reduce((s, c) => s + (/\d/.test(c) ? 1 : .5), 0), list = words.filter(w => /^\d[\d.,]*$/.test(w.text)).map(w => ({ w, n: size(w.text), k: (w.bbox.x1 - w.bbox.x0) / Math.max(1, w.bbox.y1 - w.bbox.y0 - (/,/.test(w.text) ? (w.bbox.y1 - w.bbox.y0) * .17 : 0)) + .12 })), whole = list.filter(l => l.n >= 2 && l.w.confidence > 80).map(l => l.k / l.n).sort((a, b) => a - b), pitch = whole.length < 6 ? 0 : whole[whole.length >> 1], off = (n, k) => Math.abs(k / pitch - n), odd = pitch ? list.filter(l => l.n >= 2 && l.n < 9 && off(l.n, l.k) > Math.max(.68, l.n * .13)) : []; if (odd.length > list.length * .4) odd.length = 0; let page = null;
    // Money in a column has its two decimals in every row: where one has none, its dot was not seen.
    for (const g of grids) for (let c = 0; c < g.xs.length - 1; c++) { const col = list.filter(l => { const x = (l.w.bbox.x0 + l.w.bbox.x1) / 2, y = (l.w.bbox.y0 + l.w.bbox.y1) / 2; return x > g.xs[c] && x < g.xs[c + 1] && y > g.ys[0] && y < g.ys.at(-1); }), cents = col.filter(l => /\.\d\d$/.test(l.w.text)); if (cents.length > 2 && cents.length >= col.length * .7) for (const l of col) if (!/[.]\d\d$/.test(l.w.text)) { l.cents = true; if (!odd.includes(l)) odd.push(l); } }
    if (!odd.length) return;
    try {
      page = src instanceof Blob ? await createImageBitmap(src) : src; for (const l of odd.slice(0, 12)) {
        const b = l.w.bbox, H = b.y1 - b.y0, pad = H * .22, X = Math.max(0, b.x0 - pad), Y = Math.max(0, b.y0 - pad), W = Math.min(page.width, b.x1 + pad) - X, T = Math.min(page.height, b.y1 + pad) - Y; let best = null;
        for (const [z0, mode] of [[56, '8'], [84, '7']]) { const z = z0 / T, m = 16, t = document.createElement('canvas'); t.width = Math.round(W * z) + m * 2; t.height = Math.round(T * z) + m * 2; const g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.imageSmoothingQuality = 'high'; g.drawImage(page, X, Y, W, T, m, m, W * z, T * z); await worker.setParameters({ tessedit_pageseg_mode: mode }); const { data } = await worker.recognize(t, {}, { blocks: true }), text = (data.text || '').trim(); if (l.cents) { if (/^\d[\d.,]*\.\d\d$/.test(text) && data.confidence > 40 && text.replace(/\D/g, '') === l.w.text.replace(/\D/g, '')) { best = { text, o: 0, c: data.confidence }; break; } continue; } if (data.confidence >= 72 && /^\d[\d.,]*\d$/.test(text) && off(size(text), l.k) < .55 && off(size(text), l.k) < off(l.n, l.k) - .4 && (!best || off(size(text), l.k) < best.o)) best = { text, o: off(size(text), l.k), c: data.confidence }; }
        if (best) { l.w.text = best.text; l.w.confidence = Math.max(50, Math.round(best.c)); this.better = true; }
        else l.w.confidence = Math.min(l.w.confidence, 45); // it is shown as doubtful, not guessed
      }
    } catch (err) { console.warn('Numbers could not be read again', err); } finally { if (src instanceof Blob) page?.close?.(); await worker.setParameters({ tessedit_pageseg_mode: '6' }).catch(() => {}); }
  },

  /** A part of a word that was given twice, once with the word and once alone, is taken out. */
  twice(words) {
    for (let i = words.length - 1; i >= 0; i--) { const w = words[i], b = w.bbox, W = b.x1 - b.x0, H = b.y1 - b.y0; if (words.some(q => { if (q === w) return false; const c = q.bbox, x = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0), y = Math.min(b.y1, c.y1) - Math.max(b.y0, c.y0), same = q.text.length === w.text.length; return x > W * .6 && y > Math.min(H, c.y1 - c.y0) * .6 && (same ? q.confidence > w.confidence : q.text.length > w.text.length) && c.x1 - c.x0 >= W * .95; })) { words.splice(i, 1); this.better = true; } }
  },

  /** The one before the last letter of a GST number is always a Z, which is easily read as a 2. */
  gstin(words) { for (const w of words) w.text = w.text.replace(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d])[2z](?=[A-Z\d]\b)/g, '$1Z'); },

  /** Lines the engine passed over, as it does with a title that stands alone, are each read again by themselves. @returns [{ text, bbox, words }] */
  async missedLines(worker, src, words, grids) {
    const out = []; if (typeof ScanKit === 'undefined') return out; let page = null;
    try {
      page = src instanceof Blob ? await createImageBitmap(src) : src; if (!(page.width > 60 && page.height > 40)) return out; const k = Math.min(1, 1500 / Math.max(page.width, page.height)), boxes = words.map(w => [w.bbox.x0 * k, w.bbox.y0 * k, w.bbox.x1 * k, w.bbox.y1 * k]); for (const g of grids || []) boxes.push(Object.assign([g.xs[0] * k, g.ys[0] * k, g.xs.at(-1) * k, g.ys.at(-1) * k], { whole: true }));
      const lines = await ScanKit.run('loose', ScanKit.dots(page, 1500), boxes); if (!lines.length || lines.length > 60) return out; await worker.setParameters({ tessedit_pageseg_mode: '7' });
      for (const l of lines.slice(0, 24)) {
        const pad = (l[3] - l[1]) * .3, x0 = Math.max(0, (l[0] - pad) / k), y0 = Math.max(0, (l[1] - pad) / k), W = Math.min(page.width, (l[2] + pad) / k) - x0, H = Math.min(page.height, (l[3] + pad) / k) - y0, z = Math.min(4, 62 / H), t = document.createElement('canvas'), b = 10; t.width = Math.round(W * z) + b * 2; t.height = Math.round(H * z) + b * 2; const g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.imageSmoothingQuality = 'high'; g.drawImage(page, x0, y0, W, H, b, b, W * z, H * z);
        const { data } = await worker.recognize(t, {}, { blocks: true }), got = (data.blocks || []).flatMap(q => q.paragraphs || []).flatMap(p => p.lines || []).flatMap(q => q.words || []).filter(w => w.text?.trim()), text = got.map(w => w.text).join(' '), real = (text.match(/[\p{L}\p{N}]/gu) || []).length; if (data.confidence < 62 || real < 2 || real < text.replace(/\s/g, '').length * .7) continue;
        const list = got.map(w => ({ text: w.text, confidence: w.confidence, bbox: { x0: x0 + (w.bbox.x0 - b) / z, y0: y0 + (w.bbox.y0 - b) / z, x1: x0 + (w.bbox.x1 - b) / z, y1: y0 + (w.bbox.y1 - b) / z } })); out.push({ text, words: list, bbox: { x0, y0, x1: x0 + W, y1: y0 + H } });
      }
    } catch (err) { console.warn('Missed lines could not be looked for', err); } finally { if (src instanceof Blob) page?.close?.(); await worker.setParameters({ tessedit_pageseg_mode: '6' }).catch(() => {}); }
    return out;
  },

  async recognize(source, onProgress) {
    // Getting ready, the page itself, then what was hard to read: one bar for all three, which never goes back.
    let far = 0, part = 0; const tell = (stage, v) => { far = Math.max(far, Math.min(1, v)); onProgress?.({ stage, progress: far }); }; this.tell = m => m.reading && part === 1 ? tell(m.stage, .1 + m.progress * .6) : part === 2 ? tell('Reading text', far + .008) : tell(m.stage, .06);
    const worker = await this.getWorker(onProgress), plain = await this.strips(source) || source, ruled = await this.tableLines(plain); part = 1; this.better = false;
    const { data } = await worker.recognize(ruled ? ruled.canvas : plain, {}, { blocks: true });

    const words = [], rows = [];
    for (const block of data.blocks || []) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          const row = { text: line.text?.trim() || '', bbox: line.bbox, first: null };
          for (const w of line.words || []) {
            if (w.text?.trim()) { words.push({ text: w.text, bbox: w.bbox, confidence: w.confidence }); row.first ||= words.at(-1); }
          }
          if (row.first) rows.push(row);
        }
        if (rows.length) rows.at(-1).end = true;
      }
    }

    part = 2; this.twice(words); if (ruled) await this.missedCells(worker, ruled, words); await this.poorLines(worker, ruled ? ruled.canvas : plain, words, ruled?.grids); await this.digits(worker, ruled ? ruled.canvas : plain, words, ruled?.grids); this.twice(words); this.gstin(words);
    // A line found late goes in before the nearest line that stands under it.
    const late = await this.missedLines(worker, ruled ? ruled.canvas : plain, words, ruled?.grids); for (const l of late) {
      const mid = (l.bbox.y0 + l.bbox.y1) / 2, under = rows.filter(r => r.bbox && (r.bbox.y0 + r.bbox.y1) / 2 > mid && Math.min(r.bbox.x1, l.bbox.x1) > Math.max(r.bbox.x0, l.bbox.x0)).sort((a, b) => a.bbox.y0 - b.bbox.y0)[0], at = under ? words.indexOf(under.first) : -1, row = { text: l.text, bbox: l.bbox, first: l.words[0], end: true };
      if (at >= 0) { words.splice(at, 0, ...l.words); rows.splice(rows.indexOf(under), 0, row); } else { words.push(...l.words); rows.push(row); }
    }
    tell('Reading text', 1); this.tell = null; this.scheduleIdleRelease();

    /* Word boxes are in the source image's own pixels. Without its size they
       cannot be placed on a displayed copy at any other scale, so it is
       recorded here rather than re-measured by every caller that needs it. */
    let imageWidth = 0, imageHeight = 0;
    try {
      const bmp = await createImageBitmap(source);
      imageWidth = bmp.width; imageHeight = bmp.height;
      bmp.close?.();
    } catch { /* not something we can measure; the review falls back */ }

    /* With cells read by themselves, the text is put together again from where the words are. */
    const text = ruled || this.better ? OcrStruct.lines(words).map(l => l.text).join('\n') : late.length ? rows.map(r => r.text + (r.end ? '\n' : '')).join('\n').trim() : (data.text || '').trim();
    return {
      ...(ruled ? { grids: ruled.grids } : {}),
      text,
      confidence: Math.round(data.confidence || 0),
      words,
      imageWidth,
      imageHeight,
      lines: text.split('\n').filter(l => l.trim())
    };
  },

  /** Recognise several images, reporting page-level progress. */
  async recognizeAll(sources, onProgress) {
    const out = [];
    for (const [i, src] of sources.entries()) {
      const page = await this.recognize(src, p =>
        onProgress?.({ ...p, page: i + 1, pages: sources.length }));
      out.push(page);
    }
    return out;
  },

  /**
   * Build a searchable PDF: the original image on each page, with the
   * recognised words drawn invisibly on top so text selection and search work.
   */
  async searchablePdf(pages) {
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);

    for (const { blob, ocr } of pages) {
      const bytes = await blob.arrayBuffer();
      const isPng = blob.type === 'image/png' || new Uint8Array(bytes, 0, 4)[0] === 0x89;
      const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

      const page = doc.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });

      for (const w of ocr.words || []) {
        const b = w.bbox;
        if (!b) continue;
        const h = Math.max(1, b.y1 - b.y0);
        const boxWidth = Math.max(1, b.x1 - b.x0);
        // Scale the glyphs so the invisible text lines up with the pixels
        let size = h * 0.82;
        const natural = font.widthOfTextAtSize(w.text, size) || 1;
        if (natural > boxWidth) size *= boxWidth / natural;
        try {
          page.drawText(w.text, {
            x: b.x0,
            y: img.height - b.y1 + h * 0.16,
            size,
            font,
            color: rgb(0, 0, 0),
            opacity: 0                       // invisible, but selectable and searchable
          });
        } catch { /* glyph not in the standard font — skip that word */ }
      }
    }
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
};
