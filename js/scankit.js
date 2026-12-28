/* Fylunor — a scanned page, from the photo to the file.
 *
 * The photo is kept as it was taken. How it should look is written beside it, so
 * corners, colours and turning can be changed at any time without taking it again.
 * The work on the dots is js/scanwork.js, which runs beside the page so that the
 * camera and the buttons never wait for it.
 *
 *   run            one piece of work, in the background when the phone can
 *   page, make     a page record; what it looks like when it is done
 *   sheets, pdf    where each page goes on paper, and the PDF
 *   read           the words on the pages
 */
const ScanKit = {
  /** A phone with several lenses at the back may hand over the wide one, which bends the page, darkens its corners and has no light. The main one has the lowest number. @returns its id, or null when it is in use already */
  async mainLens(s) {
    try { const no = d => +(/camera2?\s+(\d+)/i.exec(d.label)?.[1] ?? NaN), track = s.getVideoTracks()[0], back = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && /back|rear|environment/i.test(d.label) && no(d) >= 0).sort((a, b) => no(a) - no(b)); return back.length > 1 && back[0].label !== track.label ? back[0].deviceId : null; } catch { return null; }
  },
  /** Android names the light only once the camera has been running for a moment, so it is asked for a few times. @returns whether it has one */
  async light(track, here) {
    for (const ms of [0, 400, 800, 1500, 2500]) { await new Promise(r => setTimeout(r, ms)); if (!here() || track.readyState !== 'live') return false; if (track.getCapabilities?.().torch) return true; if (ms === 400 && 'ImageCapture' in window) { const c = await new ImageCapture(track).getPhotoCapabilities().catch(() => null); if (!here()) return false; if (c?.fillLightMode?.length) return true; } } return false;
  },
  lens: '',            // the main camera at the back, once it is known
  MODES: {
    doc: { r: .72, label: 'Document', name: 'Scan', look: 'colour', say: 'Point the camera at a page' },
    receipt: { r: .46, label: 'Receipt', name: 'Receipt', look: 'grey', say: 'Fit the whole receipt in the picture' },
    id: { r: 1.586, label: 'ID card', name: 'ID card', look: 'even', say: 'The front of the card first' },
    book: { r: 1.36, label: 'Book', name: 'Book', look: 'colour', flat: true, fingers: true, halves: true, say: 'Open the book flat, both pages in the picture' },
    board: { r: 1.5, label: 'Whiteboard', name: 'Whiteboard', look: 'board', say: 'Fit the whole board in the picture' },
    photo: { label: 'Photo', name: 'Photo', look: 'photo', plain: true, say: 'Kept just as the camera sees it' }
  },
  LOOKS: [['colour', 'True colour'], ['clean', 'White paper'], ['even', 'Soft'], ['grey', 'Grey'], ['bw', 'Black'], ['board', 'Board'], ['photo', 'As it is']],
  PENS: [['blue', 'Blue pen'], ['red', 'Red pen'], ['green', 'Green pen'], ['pencil', 'Pencil'], ['lines', 'Ruled lines']],

  /** How the scanner is opened for one kind of paper. @param then 'ocr' or 'table' when the page is to be read straight away */
  seed(mode, then = '') { const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); return { name: `${this.MODES[mode].name} — ${day}`, content: { mode, then } }; },

  /* ================= beside the page ================= */
  worker: null, jobs: new Map(), nth: 0,
  /** @returns the worker, or false when this phone has none */
  async side() {
    if (this.worker !== null) return this.worker;
    return this.worker = await (this.starting ||= new Promise(done => {
      let w; const no = () => { w?.terminate(); done(false); }, late = setTimeout(no, 6000);
      try { w = new Worker('js/scanwork.js'); } catch { clearTimeout(late); return done(false); }
      w.onerror = e => { e.preventDefault?.(); clearTimeout(late); if (this.worker === w) { this.worker = false; for (const j of this.jobs.values()) j.no(new Error('That page could not be made ready. Try again.')); this.jobs.clear(); } else no(); };
      w.onmessage = e => { const { id, ok, err } = e.data; if (id === 'up') { clearTimeout(late); return done(w); } const j = this.jobs.get(id); if (!j) return; this.jobs.delete(id); err ? j.no(new Error(err)) : j.ok(ok); };
      w.postMessage({ id: 'up', act: 'tidy', args: [1] });
    }));
  },
  /** Pictures handed over are gone from here afterwards: make a new one each time. */
  async run(act, ...args) {
    const w = await this.side(); if (!w) { await new Promise(r => setTimeout(r)); return ScanWork[act](...args); }
    const id = ++this.nth, move = [...new Set(args.filter(a => a?.d).map(a => a.d.buffer))]; return new Promise((ok, no) => { this.jobs.set(id, { ok, no }); w.postMessage({ id, act, args }, move); });
  },

  /* ================= pictures and dots ================= */
  dots(src, side = 3000) { const w = src.width || src.videoWidth, h = src.height || src.videoHeight, k = Math.min(1, side / Math.max(w, h)), c = k < 1 ? Pix.size(src, w * k, h * k) : Pic.canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); if (k === 1) g.drawImage(src, 0, 0); return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; },
  canvas(im) { const c = Pic.canvas(im.w, im.h); c.getContext('2d').putImageData(new ImageData(im.d, im.w, im.h), 0, 0); return c; },
  async open(blob, name = 'Photo') { return ToolKit.decode(await Pix.usual(blob, name)); },
  WHOLE: [[0, 0], [1, 0], [1, 1], [0, 1]],
  /** Where the paper is. A photo that is only the page has none, and stays whole. */
  async paper(src, card = false) { const got = await this.run('locate', this.dots(src, 800), card); return got?.q || null; },
  /** A photo of a sheet, cut out and made flat. The same photo comes back when no sheet is seen in it. */
  async straight(blob) {
    try {
      const b = await createImageBitmap(blob), src = Pic.canvas(b.width, b.height); src.getContext('2d').drawImage(b, 0, 0); b.close?.(); const q = await this.paper(src); if (!q) return blob;
      const [o] = await this.run('page', this.dots(src, 3000), { q, r: await this.shape(q, src.width, src.height), side: 2600, turn: 0, look: 'clean', more: 0, only: 0 }); return await canvasBlob(this.canvas(o.im), 'image/jpeg', .92) || blob;
    } catch (err) { console.warn('The photo is read as it is', err); return blob; }
  },
  async shape(q, w, h) { return q ? ScanWork.tidy(ScanWork.ratio(q, w, h)).r : null; },

  /* ================= a page ================= */
  /** @param hint where the camera saw the page just before, for a photo in which it is hard to find  @returns one page, or two for an open book */
  async pages(blob, mode = 'doc', src = null, hint = null) {
    const own = src || await this.open(blob), m = this.MODES[mode], w = own.width, h = own.height, seen = m.plain ? null : await this.paper(own, mode === 'id'), q = hint && !m.plain && (!seen || ScanWork.area(seen) < ScanWork.area(hint) * .6) ? hint : seen, r = await this.shape(q, w, h);
    const p = { id: `p${++this.nth}`, raw: blob, w, h, q, r, mode, look: m.look, more: 0, turn: 0, flat: Boolean(m.flat), fingers: Boolean(m.fingers), marks: {}, half: '', blob: null, url: '', words: null };
    let two = false; if (m.halves) { const wide = r || w / h; two = wide > 1.12; if (two) { const im = this.dots(own, 900), k = q ? ScanWork.warp(im, q, 900, Math.round(900 / wide)) : im; p.fold = ScanWork.fold(k)?.x ?? .5; } } if (!src) own.close?.();
    return two ? [{ ...p, half: 'l' }, { ...p, id: `${p.id}r`, half: 'r', marks: {} }] : [p];
  },
  /** The page as it should look. */
  async make(p, side = 2500) {
    const src = await this.open(p.raw), im = this.dots(src); src.close?.(); const pens = Object.values(p.marks || {}).some(Boolean);
    const [out] = await this.run('page', im, { q: p.q, hug: p.hug, r: p.r, side, turn: p.turn, look: p.look, more: p.more, flat: p.flat, fingers: p.fingers, marks: pens ? p.marks : null, halves: p.half ? { x: p.fold } : null, only: p.half === 'r' ? 1 : 0 });
    return { canvas: this.canvas(out.im), note: out.note };
  },
  /** The same page small, to be looked at while the real one is made. @param im the open photo */
  async quick(p, im) { const [o] = await this.run('page', this.dots(im, 1500), { q: p.q, hug: p.hug, r: p.r, side: 1100, turn: p.turn, look: p.look, more: p.more, flat: p.flat, fingers: p.fingers, halves: p.half ? { x: p.fold } : null, only: p.half === 'r' ? 1 : 0, quick: true }); return { c: this.canvas(o.im), sharp: o.note.sharp }; },
  async blobOf(c, look, q = .92) { return canvasBlob(c, 'image/jpeg', look === 'bw' ? Math.min(q, .8) : q); },

  /* ================= on paper ================= */
  MM: 72 / 25.4, A4: [595.28, 841.89],
  /** Where each page goes. pages: [{ w, h, mode }] in dots. @param size '' as it is, or a4, letter */
  sheets(pages, size = '') {
    const out = [], mm = this.MM, [AW, AH] = size === 'letter' ? [612, 792] : this.A4;
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i], r = p.w / p.h;
      if (p.mode === 'id') {
        const two = pages[i + 1]?.mode === 'id' ? [i, i + 1] : [i], s = { w: AW, h: AH, on: [] }; let y = 25 * mm;
        for (const k of two) { const c = pages[k], q = c.w / c.h, like = v => Math.abs(Math.log(q / v)) < .07, [W, H] = like(85.6 / 53.98) ? [85.6, 53.98] : like(53.98 / 85.6) ? [53.98, 85.6] : q >= 1 ? [125, 125 / q] : [88, 88 / q], z = Math.min(1, 118 / H), w = W * mm * z, h = H * mm * z; s.on.push({ k, x: (AW - w) / 2, y, w, h }); y += h + 10 * mm; }
        out.push(s); i += two.length - 1; continue;
      }
      if (size) { const t = r > 1 ? [AH, AW] : [AW, AH], z = Math.min(t[0] / p.w, t[1] / p.h), w = p.w * z, h = p.h * z; out.push({ w: t[0], h: t[1], on: [{ k: i, x: (t[0] - w) / 2, y: (t[1] - h) / 2, w, h }] }); continue; }
      let w, h; if (p.mode === 'receipt' && r < .8) { w = 80 * mm; h = w / r; } else { const a = AW / AH; if (Math.abs(Math.log(r / a)) < .02) [w, h] = [AW, AH]; else if (Math.abs(Math.log(r * a)) < .02) [w, h] = [AH, AW]; else [w, h] = r > 1 ? [AH, AH / r] : [AH * r, AH]; } const z = Math.min(1, 14000 / Math.max(w, h)); out.push({ w: w * z, h: h * z, on: [{ k: i, x: 0, y: 0, w: w * z, h: h * z }] });
    }
    return out;
  },
  /** @param pages [{ blob, w, h, mode, words }]; words from OCR.recognize are laid over the picture, unseen but there to be found and copied */
  async pdf(pages, { size = '', title = '' } = {}) {
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib, doc = await PDFDocument.create(), ims = []; if (title) doc.setTitle(title); doc.setProducer('Fylunor'); doc.setCreator('Fylunor');
    for (const p of pages) { const b = new Uint8Array(await p.blob.arrayBuffer()); ims.push(b[0] === 0x89 ? await doc.embedPng(b) : await doc.embedJpg(b)); } const font = pages.some(p => p.words) && await doc.embedFont(StandardFonts.Helvetica);
    for (const s of this.sheets(pages.map((p, i) => ({ mode: p.mode, w: ims[i].width, h: ims[i].height })), size)) {
      const page = doc.addPage([s.w, s.h]);
      for (const o of s.on) {
        page.drawImage(ims[o.k], { x: o.x, y: s.h - o.y - o.h, width: o.w, height: o.h }); const z = o.w / ims[o.k].width;
        for (const t of pages[o.k].words?.words || []) { const b = t.bbox; if (!b) continue; const h = Math.max(1, b.y1 - b.y0) * z, w = Math.max(1, b.x1 - b.x0) * z; try { let fs = h * .82; const n = font.widthOfTextAtSize(t.text, fs) || 1; if (n > w) fs *= w / n; page.drawText(t.text, { x: o.x + b.x0 * z, y: s.h - o.y - b.y1 * z + h * .16, size: fs, font, color: rgb(0, 0, 0), opacity: 0 }); } catch { /* a letter this font does not have */ } }
      }
    }
    return new Blob([await doc.save()], { type: 'application/pdf' });
  },

  /* ================= the words ================= */
  /** Reads as many pages as the plan allows. @returns how many were left out */
  async read(pages, say = () => {}, here = () => true) {
    const cap = State.limit('ocrPages'), todo = pages.slice(0, cap); for (const [i, p] of todo.entries()) { if (p.words) continue; await say(todo.length > 1 ? `Reading page ${i + 1} of ${todo.length}` : 'Reading the words', i / todo.length); const w = await OCR.recognize(p.blob, x => say(todo.length > 1 ? `Reading page ${i + 1} of ${todo.length}` : 'Reading the words', (i + (x.stage === 'Reading' || x.progress ? x.progress : 0)) / todo.length)); if (!here()) return 0; p.words = w; } return Math.max(0, pages.length - cap);
  },
  left: n => n ? ` ${n === 1 ? 'One page was' : `${n} pages were`} not read. The free plan reads the first ${State.limit('ocrPages')}; Pro reads them all.` : '',
  /** One photo, taken with the phone's own camera app. */
  own() { return new Promise(done => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' }); i.setAttribute('capture', 'environment'); i.style.display = 'none'; i.addEventListener('change', () => { done(i.files[0] || null); i.remove(); }); i.addEventListener('cancel', () => { done(null); i.remove(); }); document.body.append(i); i.click(); }); }
};
