/* Fylunor — the scanner over a document that is open.
 *
 * The same scanner as in Tools (js/editors/scan.js), with its laser, its own
 * shot and its preview, laid over whatever is being worked on. The document
 * stays open below, just as it was left. When the pages are good, the user says
 * how they should go in: as pictures, as words, or as the cells of a table.
 *
 *   ScanIn.open()   the scanner; gives back the pages, or null
 *   ScanIn.into     what each kind of document does with them
 */

const ScanIn = {
  on: null,
  last: {},              // what was scanned last in each place, to begin with it again

  /**
   * @param o.title  over the camera
   * @param o.ways   how the pages can go in: [{ k, icon, t, d, read }]; with one way nothing is asked. `read` needs the words.
   * @param o.also   a switch under the ways: { t, d }, its answer comes back as `also` (and the words are read for it)
   * @param o.one    a single page is wanted   @param o.only  the kinds of paper offered   @param o.mode  the first of them
   * @param o.place  a name, to remember the kind of paper by
   * @returns { way, pages: [{ blob, w, h, mode, words, cut }], left, also } or null
   */
  open(o = {}) {
    if (this.on) return Promise.resolve(null);
    return new Promise(resolve => {
      const el = document.createElement('section'); el.className = 'si no-swipe'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.title || 'Scanner'); el.tabIndex = -1;
      el.innerHTML = `<header class="si-top"><button type="button" class="icon-btn" data-si="leave" aria-label="Close the scanner">${icon('i-close')}</button><b>${esc(o.title || 'Scanner')}</b></header><div class="si-room"></div><div class="si-ask" hidden><div class="si-card" role="group"></div></div>`;
      const from = document.activeElement, scan = EDITORS.scan(), ways = o.ways || [{ k: 'pic' }], me = this.on = { el, scan, o, ways, from, resolve, still: [], turn: 0 };
      scan.guest = { one: Boolean(o.one), only: o.only || null, say: o.say || (o.one ? 'Use it' : 'Put it in'), done: () => this.done(), ask: q => this.ask(q) };
      // What lies below keeps still: it can neither be reached nor hear the keys.
      for (const x of document.body.children) if (!x.inert && !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(x.tagName) && x.id !== 'toast') { x.inert = true; me.still.push(x); }
      me.keys = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.back(); } else if (!el.contains(e.target)) e.stopImmediatePropagation(); }; window.addEventListener('keydown', me.keys, true);
      me.paste = e => { if (!el.contains(e.target)) e.stopImmediatePropagation(); }; window.addEventListener('paste', me.paste, true);
      document.body.append(el); document.body.classList.add('is-scanning'); el.focus({ preventScroll: true }); el.addEventListener('click', e => { const b = e.target.closest('[data-si]'); if (b && !b.disabled) this.press(b); });
      Ads.sync(); const mode = this.last[o.place] || o.mode || 'doc'; Promise.resolve(scan.mount(el.querySelector('.si-room'), {}, { mode })).catch(err => { console.warn(err); toast('The scanner could not be opened'); this.close(null); });
    });
  },
  close(got) {
    const me = this.on; if (!me) return; this.on = null; me.turn++; if (me.o.place) this.last[me.o.place] = me.scan.mode; me.answer?.(false);
    window.removeEventListener('keydown', me.keys, true); window.removeEventListener('paste', me.paste, true); for (const x of me.still) x.inert = false; document.body.classList.remove('is-scanning');
    me.scan.destroy(); me.el.remove(); Ads.sync(); if (me.from?.isConnected && me.from.offsetParent && !me.from.isContentEditable) me.from.focus({ preventScroll: true }); me.resolve(got);
  },
  /** The phone's back button: out of a question, then out of what the scanner shows, then out of the scanner. */
  back() { const me = this.on; if (!me) return; if (me.answer) return this.reply(false); if (!me.el.querySelector('.si-ask').hidden) return this.hush(); if (me.scan.back()) return; return this.leave(); },
  async leave() {
    const me = this.on, n = me.scan.pages.length; if (n && !await this.ask({ title: 'Leave the scanner?', message: `${n === 1 ? 'The page' : `The ${n} pages`} you took will not be kept.`, ok: 'Leave', cancel: 'Stay here', danger: true })) return; if (this.on === me) this.close(null);
  },

  /* ================= questions, on the scanner itself ================= */
  show(html) { const a = this.on.el.querySelector('.si-ask'); a.firstElementChild.innerHTML = html; a.hidden = false; this.on.el.querySelector('.si-room').inert = true; (a.querySelector('.btn-danger ~ button') || a.querySelector('button'))?.focus({ preventScroll: true }); },
  hush() { const me = this.on; if (!me) return; me.turn++; me.el.querySelector('.si-ask').hidden = true; me.el.querySelector('.si-room').inert = false; },
  ask({ title, message = '', ok = 'Yes', cancel = 'Cancel', danger = false }) {
    this.show(`<h2>${esc(title)}</h2><p>${esc(message)}</p><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-si="yes">${esc(ok)}</button><button type="button" class="btn btn-quiet" data-si="no">${esc(cancel)}</button>`);
    return new Promise(done => { this.on.answer = done; });
  },
  reply(v) { const me = this.on, f = me.answer; me.answer = null; this.hush(); f?.(v); },
  press(b) {
    const a = b.dataset.si, me = this.on; if (a === 'leave') { if (me.answer) this.reply(false); return this.leave(); } if (a === 'yes' || a === 'no') return this.reply(a === 'yes'); if (a === 'hush') return this.hush();
    if (a === 'also') { me.also = !me.also; b.classList.toggle('on', me.also); return b.setAttribute('aria-checked', me.also); }
    if (a === 'way') return this.take(me.ways.find(w => w.k === b.dataset.k));
  },

  /* ================= handing over ================= */
  async done() {
    const me = this.on, { scan, ways, o } = me; if (!scan.pages.length) return toast('Take a picture first'); if (ways.length < 2 && !o.also) return this.take(ways[0]); const n = scan.pages.length;
    this.show(`<h2>${n === 1 ? 'How should the page go in?' : `How should the ${n} pages go in?`}</h2>${ways.map(w => `<button type="button" class="si-way" data-si="way" data-k="${w.k}"><span class="glyph">${icon(w.icon)}</span><span><b>${esc(w.t)}</b><small>${esc(w.d)}</small></span></button>`).join('')}
      ${o.also ? `<div class="opt-row"><div style="flex:1"><div class="t">${esc(o.also.t)}</div><div class="d">${esc(o.also.d)}</div></div><button type="button" class="switch${me.also ? ' on' : ''}" role="switch" aria-checked="${Boolean(me.also)}" aria-label="${esc(o.also.t)}" data-si="also"><i></i></button></div>` : ''}<button type="button" class="btn btn-quiet" data-si="hush">Back to the pages</button>`);
  },
  async take(way) {
    const me = this.on, { scan } = me, words = Boolean(way.read || me.also), turn = ++me.turn, here = () => this.on === me && me.turn === turn; if (scan.view === 'camera') scan.show('desk');
    this.show(`<h2>${words ? 'Reading the words' : 'Making it ready'}</h2><p class="si-how" role="status">One moment</p><div class="si-bar" aria-hidden="true"><i></i></div><button type="button" class="btn btn-quiet" data-si="hush">Stop</button>`);
    const how = me.el.querySelector('.si-how'), bar = me.el.querySelector('.si-bar i'), say = (t, part = 0) => { if (here()) { how.textContent = part ? `${t} · ${Math.round(part * 100)}%` : t; bar.style.width = `${Math.round(part * 100)}%`; } return new Promise(r => setTimeout(r)); };
    try {
      await scan.idle(); if (!here()) return; const pages = scan.pages.filter(p => p.blob); if (!pages.length) throw new Error('The page could not be made ready. Take it again.'); let left = 0;
      if (words) { left = await ScanKit.read(pages, say, here); if (!here()) return; if (way.read && !pages.some(p => p.words?.words?.length)) return this.none(me.ways.length > 1); }
      // A photo that nothing was done to goes on just as the camera gave it.
      const list = await Promise.all(pages.map(async p => { const as = p.mode === 'photo' && p.look === 'photo' && !p.q && !p.turn && !p.more; return { blob: as ? p.raw : p.blob, w: as ? p.w : p.cw, h: as ? p.h : p.ch, mode: p.mode, cut: Boolean(p.q), words: p.words?.words?.length ? p.words : null }; })); if (here()) this.close({ way: way.k, pages: list, left, also: Boolean(me.also) });
    } catch (err) { console.warn(err); if (here()) this.show(`<h2>That did not work</h2><p>${esc(err.message || 'Try it again.')}</p><button type="button" class="btn btn-primary" data-si="hush">Back to the pages</button>`); }
  },
  none(other) { this.show(`<h2>No words were found</h2><p>The page may be handwritten, blurred, or in a language other than English. You can take it again${other ? ', or put it in as a picture' : ''}.</p><button type="button" class="btn btn-primary" data-si="hush">Back to the pages</button>`); },

  /* ================= what the words become ================= */
  seen(p) { return p.see ||= OcrStruct.analyse(p.words); },
  /** Line by line, as they stand on the paper. */
  lines(pages) { return pages.filter(p => p.words).flatMap(p => this.seen(p).lines.map(l => l.text.trim())).filter(Boolean); },
  /** Paragraphs kept together, with an empty line between them; a table as cells with a tab between. */
  plain(pages) {
    return pages.filter(p => p.words).map(p => OcrStruct.blocks(this.seen(p)).reduce((s, b) => s + (s ? b.near ? '\n' : '\n\n' : '') + b.text.trim(), '')).filter(Boolean).join('\n\n');
  },
  /** The rows of everything that was read: tables as they are, other words as one cell a line, in the order of the paper. */
  rows(pages) {
    const seen = pages.filter(p => p.words).map(p => this.seen(p)), tables = OcrStruct.stitch(seen); if (!tables.length) return { rows: seen.flatMap(s => s.lines.map(l => [l.text.trim()])).filter(r => r[0]), tables: 0 };
    return { rows: tables.flatMap((t, i) => [...(i ? [[]] : []), ...t.rows]).map(r => r.map(v => String(v ?? '').trim())), tables: tables.length };
  },
  /** Nothing that was read off paper may turn into a formula. */
  cell: v => String(v ?? '').replace(/^[\s=@]+/, '').trim(),
  /** What a paper form asks, one question a line, without the dots and boxes to write on. */
  asks(pages) {
    const out = []; for (const l of this.lines(pages)) for (let s of l.split(/(?<=[_.…]{4,})\s+(?=\p{L})/u)) {
      s = s.replace(/[|\[\]{}]+/g, ' ').replace(/[_.…·-]{3,}/g, ' ').replace(/\s{2,}/g, ' ').trim(); const box = /^(?:[□☐❑○◯OoDC]|\(\s*\)|\[\s*\])\s+(?=\p{Lu})/u; if (box.test(s)) s = `- ${s.replace(box, '')}`;
      s = s.replace(/\s*[:;,]\s*$/, '').trim(); if ((s.match(/\p{L}/gu) || []).length < 3 || /^(?:page|p\.)\s*\d+/i.test(s)) continue; out.push(s);
    } return out.join('\n');
  },
  check: r => `Compare it with the paper.${ScanKit.left(r.left)}`,

  /* ================= each kind of document ================= */
  WORDS: { k: 'words', icon: 'i-type', t: 'As words', d: 'To change as you like. Reads printed English.', read: true },
  into: {
    async doc(ed) {
      ed.closePanel(); const r = await ScanIn.open({ title: 'Scan into the document', ways: [{ k: 'pic', icon: 'i-image', t: 'The exact sheet', d: 'Just as it is on the paper. You can change its words afterwards.' }, { k: 'look', icon: 'i-doc', t: 'Typed again, with the same look', d: 'Real words and tables in the sizes and colours of the paper. Reads printed English.', read: true }, { ...ScanIn.WORDS, t: 'Only the words', d: 'Plain text in your own style. Reads printed English.' }] }); if (!r || ed.gone) return; const n = r.pages.length, empty = ed.blank();
      if (r.way === 'look') { const out = []; for (const p of r.pages.filter(p => p.words)) out.push(await ScanSheet.flow(p)); if (ed.gone) return; const one = empty && out.find(o => o.page); if (one) ed.setPage(one.page); ScanSheet.put(ed, out.map(o => o.html), empty); return toast(`The page is typed again. ${ScanIn.check(r)}`); }
      if (r.way === 'pic') { await ScanSheet.exact(ed, r.pages, empty); return toast(n === 1 ? 'The sheet is in. Tap it to change its words.' : `${n} sheets are in. Tap one to change its words.`); }
      const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = DocHtml.clean(r.pages.filter(p => p.words).map(p => OcrStruct.toHtml(ScanIn.seen(p))).join('')); const nodes = [...d.body.children].filter(x => x.textContent.trim()).map(x => document.importNode(x, true)); ed.putBlocks(nodes); ed.commit(); toast(`The words are in. ${ScanIn.check(r)}`);
    },
    async sheet(ed) {
      ed.closePanel(); const r = await ScanIn.open({ title: 'Scan into the sheet', say: 'Fill the cells', ways: [{ k: 'cells', read: true }] }); if (!r) return; const { rows, tables } = ScanIn.rows(r.pages), b = ed.box(), cells = {}, w = Math.max(1, ...rows.map(x => x.length)), h = rows.length; let c0 = b.c0, r0 = b.r0, moved = false;
      // Nothing that stands there is written over: then it goes below the last row.
      const full = (c, y) => Object.entries(ed.sheet.cells).some(([k, v]) => { if (v === '' || v === undefined) return false; const m = /^([A-Z]+)(\d+)$/.exec(k); if (!m) return false; let x = 0; for (const l of m[1]) x = x * 26 + l.charCodeAt(0) - 64; return x - 1 >= c && x - 1 < c + w && +m[2] - 1 >= y && +m[2] - 1 < y + h; });
      if (full(c0, r0)) { const [, tall] = SheetCalc.size(ed.sheet); c0 = 0; r0 = tall + 1; moved = true; } rows.forEach((row, y) => row.forEach((v, x) => { const t = ScanIn.cell(v); if (t) cells[refOf(c0 + x, r0 + y)] = t; })); ed.change(cells, null); ed.select(c0, r0, c0 + w - 1, r0 + h - 1);
      toast(`${tables ? `${h} rows are in` : 'No table was seen, so each line is in a cell'}${moved ? ', below what was there' : ''}. ${ScanIn.check(r)}`);
    },
    async deck(ed) {
      ed.stopTyping(); ed.closePanel(true); const r = await ScanIn.open({ title: 'Scan into the presentation', ways: [{ k: 'slides', icon: 'i-deck', t: 'Each page on a new slide', d: 'As large as it goes.' }, { k: 'here', icon: 'i-image', t: 'On this slide', d: 'As a picture to move and size.' }, { ...ScanIn.WORDS, t: 'New slides from the words' }] }); if (!r) return; const p = ed.p, n = r.pages.length;
      if (r.way === 'words') return ed.fromWords(ScanIn.plain(r.pages)); const name = i => n > 1 ? `Scan ${i + 1}` : 'Scan'; ed.busy = true; let e = null;
      try { if (r.way === 'here') for (const [i, x] of r.pages.entries()) { const s = await ed.ready(x.blob), k = Math.min(1, p.w * .6 / s.w, p.h * .8 / s.h), at = ed.spare(s.w * k, s.h * k); e = await p.addPicture(ed.slide, s.blob, { ...at, x: at.x + i * 14, y: at.y + i * 14 }, name(i)); }
      else { const bare = !ed.touched && p.slides.length === 1 && !p.readSlide(p.slides[0]).title; let at = ed.at; for (const [i, x] of r.pages.entries()) await ed.photo(++at, [{ blob: x.blob, name: name(i) }], false); if (bare) { p.dropSlide(0); ed.at = 0; } else ed.at++; } } finally { ed.busy = false; }
      if (e) return ed.added(e); ed.picked = null; ed.changed(true); toast(`${n} slide${n === 1 ? '' : 's'} added`);
    },
    async pdf(ed) {
      ed.closePanel(); ed.stopTyping(); const has = Boolean(ed.bytes), at = ed.now, all = ed.pages.length, last = at >= all, r = await ScanIn.open({ title: has ? 'Scan into the PDF' : 'Scan a new PDF', ways: has ? [{ k: 'end', icon: 'i-plus', t: 'At the end', d: `After page ${all}, the last one.` }, ...(last ? [] : [{ k: 'here', icon: 'i-pagebreak', t: `After page ${at}`, d: 'The page you are looking at.' }]), { k: 'start', icon: 'i-up', t: 'At the start', d: 'Before page 1.' }] : [{ k: 'new', icon: 'i-pdf', t: 'Make the PDF', d: 'Every page as it was scanned.' }], also: { t: 'Words you can search and copy', d: 'Reads printed English.' } }); if (!r) return;
      const made = await ScanKit.pdf(r.pages, {}), n = r.pages.length, said = `${n === 1 ? 'The page is' : `${n} pages are`} in.${ScanKit.left(r.left)}`; if (!has) { await ed.load(made); return Editor.markDirty(); }
      return ed.change(async b => { const { PDFDocument } = PdfOps.lib, doc = await PDFDocument.load(b, { ignoreEncryption: true }), add = await PDFDocument.load(await made.arrayBuffer()), i = { start: 0, here: at }[r.way] ?? doc.getPageCount(); (await doc.copyPages(add, add.getPageIndices())).forEach((p, k) => doc.insertPage(i + k, p)); return (await doc.save()).buffer; }, said);
    },
    async form(ed) { const r = await ScanIn.open({ title: 'Scan a paper form', say: 'Find the questions', only: ['doc', 'board', 'photo'], ways: [{ k: 'asks', read: true }] }); if (r) ed.fromText(ScanIn.asks(r.pages), r.left); },
    async text(ed) { ed.closePanel?.(); const r = await ScanIn.open({ title: 'Scan into the text', say: 'Put the words in', ways: [{ k: 'words', read: true }] }); if (!r) return; ed.put(ScanIn.plain(r.pages)); toast(`The words are in. ${ScanIn.check(r)}`); },
    async invoice(ed) { ed.panel(); const r = await ScanIn.open({ title: 'Scan a bill on paper', say: 'Read the bill', only: ['doc', 'receipt'], ways: [{ k: 'bill', read: true }] }); if (r) BillRead.show(ed, r); }
  },
  /** One photo for a form or a tool. @returns a File, or null; `cut` on it says that it is only the page, already straight */
  async photo({ title = 'Take a photo', mode = 'photo', only = ['photo', 'doc', 'id', 'receipt', 'board'], place = '' } = {}) {
    const r = await this.open({ title, mode, only, place, one: true }); if (!r) return null; const at = new Date(), f = new File([r.pages[0].blob], `Photo ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${at.toTimeString().slice(0, 8).replace(/:/g, '.')}.jpg`, { type: r.pages[0].blob.type || 'image/jpeg' }); f.cut = r.pages[0].cut; return f;
  }
};
