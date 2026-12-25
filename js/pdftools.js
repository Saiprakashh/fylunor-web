/* Fylunor — the PDF tools: crop, header and footer, filing numbers, watermark,
 * several pages on a sheet, booklet, poster, page size, letterhead, splitting,
 * mixing, blank pages, details, bookmarks, pictures, text, tables and repair.
 *
 * Every tool draws in the page "as seen": top left is 0,0 however the page is
 * turned inside the file. Words stay words wherever the PDF fonts allow it.
 */

const PdfDraw = {
  get L() { return PdfOps.lib; },
  A4: [595.28, 841.89],
  PAPER: { a4: [595.28, 841.89], a3: [841.89, 1190.55], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] },
  cm: n => n * 72 / 2.54,
  day: (d = new Date()) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
  name: (f, more, ext = 'pdf') => `${ToolKit.base(f.name)}${more ? ` ${more}` : ''}.${ext}`,
  pdf(bytes, name) { return { name, kind: 'pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }; },
  fits(s) { this.enc ||= new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'); return [...s].every(c => { const n = c.charCodeAt(0); return (n >= 32 && n < 127) || (n >= 160 && n < 256) || this.enc.has(c); }); },

  /** Add drawing to a page, over what is there or under it. */
  put(doc, page, ops, under = false) {
    const L = this.L; if (!under) return page.pushOperators(...ops);
    page.node.normalize?.(); const s = doc.context.contentStream(ops), ref = doc.context.register(s), list = page.node.Contents();
    if (list instanceof L.PDFArray) list.insert(0, ref); else page.node.set(L.PDFName.of('Contents'), doc.context.obj([ref, ...(list ? [page.node.get(L.PDFName.of('Contents'))] : [])]));
  },
  see(doc, page, opacity) { return page.node.newExtGState('FyGs', doc.context.obj({ Type: 'ExtGState', ca: opacity, CA: opacity })); },
  /** Words, by the middle of their box. at: { x, y, size, colour, opacity, angle, bold, align: 0|.5|1, under } */
  async words(doc, page, text, at) {
    const L = this.L, { m } = PdfMark.view(page), a = (at.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), share = doc.fy ||= { f: {}, i: {} }, ops = [L.pushGraphicsState(), L.concatTransformationMatrix(...m)];
    if (at.opacity < 1) ops.push(L.setGraphicsState(this.see(doc, page, at.opacity)));
    const rgb = [1, 3, 5].map(i => parseInt(at.colour.slice(i, i + 2), 16) / 255);
    if (this.fits(text)) {
      const key = at.bold ? 'HelveticaBold' : 'Helvetica', font = share.f[key] ||= await doc.embedFont(L.StandardFonts[key]), w = font.widthOfTextAtSize(text, at.size), x = -w * (at.align ?? .5), y = at.size * .36;
      ops.push(L.beginText(), L.setFillingRgbColor(...rgb), L.setFontAndSize(page.node.newFontDictionary('FyF', font.ref), at.size), L.setTextMatrix(c, s, s, -c, at.x + x * c - y * s, at.y + x * s + y * c), L.showText(font.encodeText(text)), L.endText());
    } else {
      const id = [text, at.size, at.colour, at.bold].join('|'), p = share.i[id] ||= await this.shaped(doc, text, at), x = -p.w * (at.align ?? .5), y = p.h / 2;
      ops.push(L.concatTransformationMatrix(c * p.w, s * p.w, s * p.h, -c * p.h, at.x + x * c - y * s, at.y + x * s + y * c), L.drawObject(page.node.newXObject('FyP', p.ref)));
    }
    ops.push(L.popGraphicsState()); this.put(doc, page, ops, at.under);
  },
  /** Hindi, Telugu and the like, joined up properly, as a sharp picture. */
  async shaped(doc, text, { size, colour, bold }) {
    const z = Math.min(8, Math.max(3, 1600 / (size * text.length))), font = `${bold ? 700 : 400} ${size}px "Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif`, c = Pic.canvas(4, 4); let g = c.getContext('2d'); try { await document.fonts.load(font, text); } catch { /* the phone's own font will do */ }
    g.font = font; g.textBaseline = 'middle'; // The last sign of a word can reach past where the word ends, and a low one below its line.
    const b = g.measureText(text), l = Math.max(1, b.actualBoundingBoxLeft + 1), w = l + Math.max(b.width, b.actualBoundingBoxRight) + 1, h = Math.max(size * 1.6, 2 * Math.max(b.actualBoundingBoxAscent, b.actualBoundingBoxDescent) + 2); c.width = Math.ceil(w * z); c.height = Math.ceil(h * z); g = c.getContext('2d'); g.scale(z, z); g.font = font; g.fillStyle = colour; g.textBaseline = 'middle'; g.fillText(text, l, h / 2);
    const im = await doc.embedPng(await (await canvasBlob(c, 'image/png')).arrayBuffer()); return { ref: im.ref, w, h };
  },
  /** A page of one file, to be drawn on a page of another: upright, 0,0 at the bottom left. */
  async leaf(doc, page) {
    const b = page.getCropBox(), { turn, w, h } = PdfMark.view(page), { x, y, width: W, height: H } = b;
    const m = turn === 90 ? [0, -1, 1, 0, -y, W + x] : turn === 180 ? [-1, 0, 0, -1, x + W, y + H] : turn === 270 ? [0, 1, -1, 0, y + H, -x] : [1, 0, 0, 1, -x, -y];
    if (!page.node.Contents()) return { w, h, ref: null };
    return { w, h, ref: (await doc.embedPage(page, { left: x, bottom: y, right: x + W, top: y + H }, m)).ref };
  },
  /** Put a leaf in a box given from the top left of a page that is not turned. */
  lay(page, leaf, { x, y, w, h }, { fill = false, clip = true, under = false, doc } = {}) {
    if (!leaf.ref) return; const L = this.L, k = Math[fill ? 'max' : 'min'](w / leaf.w, h / leaf.h), H = page.getHeight(), X = x + (w - leaf.w * k) / 2, Y = H - y - h + (h - leaf.h * k) / 2;
    this.put(doc, page, [L.pushGraphicsState(), ...(clip ? [L.rectangle(x, H - y - h, w, h), L.clip(), L.endPath()] : []), L.concatTransformationMatrix(k, 0, 0, k, X, Y), L.drawObject(page.node.newXObject('FyL', leaf.ref)), L.popGraphicsState()], under);
  },
  line(page, x, y, w, h, grey = .75) { const L = this.L, H = page.getHeight(); page.pushOperators(L.pushGraphicsState(), L.setLineWidth(.5), L.setStrokingRgbColor(grey, grey, grey), L.rectangle(x, H - y - h, w, h), L.stroke(), L.popGraphicsState()); },
  /** With answers and marks drawn in, because a page laid on another page leaves them behind. */
  async flat(f) { const src = await PdfMark.load(f.bytes); return src.catalog.get(this.L.PDFName.of('AcroForm')) || src.getPages().some(p => p.node.get(this.L.PDFName.of('Annots'))) ? PdfMark.load((await PdfMark.flatten(f.bytes)).bytes) : src; },

  /** "1-3, 5, 9-" → page places from 0 */
  pages(text, n) {
    const out = []; for (const part of String(text).split(/[,;\s]+/).filter(Boolean)) { const m = /^(\d+)?(-)?(\d+)?$/.exec(part); if (!m || (!m[1] && !m[3])) throw new Error(`“${part}” is not a page number. Write pages like 1-3, 5.`); const a = +(m[1] || 1), b = m[2] ? +(m[3] || n) : a; if (a < 1 || b > n || a > n) throw new Error(`This file has ${n} page${n === 1 ? '' : 's'}.`); for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) out.push(i - 1); }
    if (!out.length) throw new Error('Write which pages, like 1-3, 5.'); return out;
  },
  which(v, n) { return v.which === 'some' ? PdfDraw.pages(v.pages, n) : Array.from({ length: n }, (_, i) => i).filter(i => v.which === 'odd' ? i % 2 === 0 : v.which === 'even' ? i % 2 : v.which === 'first' ? i === 0 : v.which === 'rest' ? i > 0 : true); },
  WHICH: [{ id: 'which', type: 'pick', label: 'Which pages', options: [['all', 'All'], ['first', 'First only'], ['rest', 'All but the first'], ['odd', 'Odd'], ['even', 'Even'], ['some', 'Choose']] }, { id: 'pages', type: 'text', label: 'Pages', placeholder: '1-3, 5', value: '1', when: v => v.which === 'some' }],
  INKS: [['#1F2A2A', 'Black'], ['#6B7280', 'Grey'], ['#C62828', 'Red'], ['#1D4ED8', 'Blue'], ['#0F766E', 'Teal']],

  /* ---------- bookmarks ---------- */
  outline(doc) {
    const L = this.L, N = s => L.PDFName.of(s), pages = new Map(doc.getPages().map((p, i) => [p.ref, i])), out = [], seen = new Set(), names = n => { const walk = d => { const list = d?.lookup?.(N('Names')); if (list instanceof L.PDFArray) for (let i = 0; i + 1 < list.size(); i += 2) if (list.lookup(i)?.decodeText?.() === n) return list.lookup(i + 1); for (const k of d?.lookup?.(N('Kids'))?.asArray?.() || []) { const r = walk(doc.context.lookup(k)); if (r) return r; } }; return walk(doc.catalog.lookup(N('Names'))?.lookup?.(N('Dests'))) || doc.catalog.lookup(N('Dests'))?.lookup?.(N(n)); };
    const walk = (it, lvl) => { while (it instanceof L.PDFDict && !seen.has(it) && out.length < 5000) { seen.add(it); let d = it.lookup(N('Dest')) || it.lookup(N('A'))?.lookup?.(N('D')); if (d?.decodeText) d = names(d.decodeText()); if (d instanceof L.PDFDict) d = d.lookup(N('D')); const at = d instanceof L.PDFArray ? pages.get(d.get(0)) : undefined; const t = it.lookup(N('Title'))?.decodeText?.() || ''; if (at !== undefined) out.push({ t, at, lvl }); walk(it.lookup(N('First')), lvl + 1); it = it.lookup(N('Next')); } };
    walk(doc.catalog.lookup(N('Outlines'))?.lookup?.(N('First')), 0); return out;
  },
  setOutline(doc, list) {
    const L = this.L, N = s => L.PDFName.of(s), ctx = doc.context; doc.catalog.delete(N('Outlines')); if (!list.length) return;
    const root = { kids: [], ref: ctx.nextRef() }, open = [root]; for (const b of list) { const lvl = Math.min(b.lvl, open.length - 1), it = { ...b, kids: [], ref: ctx.nextRef() }; open.length = lvl + 1; open[lvl].kids.push(it); open.push(it); }
    const pages = doc.getPages(), all = it => it.kids.reduce((n, k) => n + 1 + all(k), 0), write = (it, up) => it.kids.forEach((k, i) => { const d = ctx.obj({ Title: L.PDFHexString.fromText(k.t), Parent: it.ref, Dest: [pages[k.at].ref, 'Fit'] }); if (i) d.set(N('Prev'), it.kids[i - 1].ref); if (i < it.kids.length - 1) d.set(N('Next'), it.kids[i + 1].ref); if (k.kids.length) { d.set(N('First'), k.kids[0].ref); d.set(N('Last'), k.kids[k.kids.length - 1].ref); d.set(N('Count'), ctx.obj(all(k))); } ctx.assign(k.ref, d); write(k); });
    write(root); ctx.assign(root.ref, ctx.obj({ Type: 'Outlines', First: root.kids[0].ref, Last: root.kids[root.kids.length - 1].ref, Count: all(root) })); doc.catalog.set(N('Outlines'), root.ref); doc.catalog.set(N('PageMode'), N('UseOutlines'));
  }
};

/* =========================================================
   Pages
   ========================================================= */
ToolKit.add({
  'pdf-crop': {
    title: 'Crop pages', sub: 'Cut away the edges, on one page or on all.', takes: 'pdf', sample: 1, go: 'Crop',
    fields: [{ type: 'note', label: 'Drag the corners to what should stay.' }, { id: 'auto', type: 'switch', label: 'Find the white edges for me', hint: 'Every page is cut close to what is on it' }, ...PdfDraw.WHICH],
    async show(job) { if (job.page) return job.page; const pdf = await PdfView.open(job.files[0].bytes.slice()); try { return job.page = (await PdfView.renderPage(pdf, 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } },
    over(job, box, page) {
      const v = job.v; v.box ||= [.06, .06, .88, .88]; if (v.auto) return; box.insertAdjacentHTML('beforeend', '<div class="tk-crop no-swipe" id="tk-crop"><b data-h="0"></b><b data-h="1"></b><b data-h="2"></b><b data-h="3"></b></div>');
      const el = $('#tk-crop'), draw = () => { const [x, y, w, h] = v.box; Object.assign(el.style, { left: `${page.offsetLeft + x * page.offsetWidth}px`, top: `${page.offsetTop + y * page.offsetHeight}px`, width: `${w * page.offsetWidth}px`, height: `${h * page.offsetHeight}px` }); }; draw();
      el.onpointerdown = e => {
        e.preventDefault(); el.setPointerCapture(e.pointerId); const h = e.target.dataset.h, [x, y, w, k] = v.box, sx = e.clientX, sy = e.clientY, hold = (n, a, b) => Math.min(b, Math.max(a, n));
        el.onpointermove = m => { const dx = (m.clientX - sx) / page.offsetWidth, dy = (m.clientY - sy) / page.offsetHeight; if (h === undefined) v.box = [hold(x + dx, 0, 1 - w), hold(y + dy, 0, 1 - k), w, k]; else { const l = h % 2 === 0, t = h < 2, x1 = l ? hold(x + dx, 0, x + w - .05) : x, y1 = t ? hold(y + dy, 0, y + k - .05) : y, x2 = l ? x + w : hold(x + w + dx, x + .05, 1), y2 = t ? y + k : hold(y + k + dy, y + .05, 1); v.box = [x1, y1, x2 - x1, y2 - y1]; } draw(); };
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
      };
    },
    async run([f], v, { say }) {
      const doc = await PdfMark.load(f.bytes), list = PdfDraw.which(v, f.pages), pages = doc.getPages(), pdf = v.auto ? await PdfView.open(f.bytes.slice()) : null; let done = 0;
      try {
        for (const i of list) {
          const p = pages[i], { w, h, m } = PdfMark.view(p); let box = (v.box || [.06, .06, .88, .88]).map((n, k) => n * (k % 2 ? h : w));
          if (pdf) { await say(`Looking at page ${i + 1}`, i / f.pages); const e = PdfDraw.edges((await PdfView.renderPage(pdf, i + 1, { targetWidth: 300 })).canvas); if (!e) continue; const g = 9; box = [Math.max(0, e[0] * w - g), Math.max(0, e[1] * h - g)]; box.push(Math.min(w, e[2] * w + g) - box[0], Math.min(h, e[3] * h + g) - box[1]); }
          const [a, b, c, d] = PdfMark.rect(m, box); p.setCropBox(a, b, c - a, d - b); done++;
        }
      } finally { PdfView.close(pdf); }
      return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'cropped'))], note: `${done} page${done === 1 ? '' : 's'} cropped. What was cut is hidden, not erased. To remove something private, use Black out words.` };
    }
  },
  'pdf-nup': {
    title: 'Pages per sheet', sub: 'Put several pages on one sheet, to save paper.', takes: 'pdf', sample: v => +v.per || 4,
    fields: [{ id: 'per', type: 'pick', label: 'Pages on each sheet', options: [[2, '2'], [4, '4'], [6, '6'], [8, '8'], [9, '9'], [16, '16']] }, { id: 'paper', type: 'pick', label: 'Paper', options: [['a4', 'A4'], ['a3', 'A3'], ['letter', 'Letter'], ['legal', 'Legal']] }, { id: 'down', type: 'pick', label: 'Order', options: [['', 'Across, then down'], ['1', 'Down, then across']] }, { id: 'line', type: 'switch', label: 'A line around each page', value: true }, { id: 'gap', type: 'range', label: 'Space between', min: 0, max: 30, value: 8, say: n => `${n} pt` }],
    async run([f], v, { say }) {
      const src = await PdfDraw.flat(f), out = await PdfDraw.L.PDFDocument.create(), pages = src.getPages(), n = +v.per, one = PdfMark.view(pages[0]), paper = PdfDraw.PAPER[v.paper], M = 18, gap = +v.gap; let best = null;
      for (const [W, H] of [paper, [paper[1], paper[0]]]) for (let c = 1; c <= n; c++) if (n % c === 0) { const r = n / c, w = (W - 2 * M - gap * (c - 1)) / c, h = (H - 2 * M - gap * (r - 1)) / r, k = Math.min(w / one.w, h / one.h); if (w > 0 && h > 0 && (!best || k > best.k + 1e-6)) best = { k, W, H, c, r, w, h }; }
      for (let i = 0; i < pages.length; i += n) { await say(`Sheet ${i / n + 1}`, i / pages.length); const s = out.addPage([best.W, best.H]); for (let j = 0; j < n && i + j < pages.length; j++) { const c = v.down ? Math.floor(j / best.r) : j % best.c, r = v.down ? j % best.r : Math.floor(j / best.c), leaf = await PdfDraw.leaf(out, pages[i + j]), box = { x: M + c * (best.w + gap), y: M + r * (best.h + gap), w: best.w, h: best.h }; PdfDraw.lay(s, leaf, box); if (v.line) { const k = Math.min(box.w / leaf.w, box.h / leaf.h); PdfDraw.line(s, box.x + (box.w - leaf.w * k) / 2, box.y + (box.h - leaf.h * k) / 2, leaf.w * k, leaf.h * k); } } }
      return [PdfDraw.pdf(await out.save(), PdfDraw.name(f, `${n} on a sheet`))];
    }
  },
  'pdf-booklet': {
    title: 'Booklet', sub: 'Pages put in order for printing, folding and stapling.', takes: 'pdf', sample: 4,
    fields: [{ id: 'paper', type: 'pick', label: 'Paper to print on', options: [['a4', 'A4 folded to A5'], ['a3', 'A3 folded to A4'], ['letter', 'Letter folded']] }, { id: 'side', type: 'pick', label: 'Opens from', options: [['', 'The right, like English'], ['1', 'The left, like Urdu']] }, { type: 'note', label: 'Print on both sides and turn on the short edge. Then fold the pile down the middle.' }],
    async run([f], v, { say }) {
      const src = await PdfDraw.flat(f), out = await PdfDraw.L.PDFDocument.create(), pages = src.getPages(), n = Math.ceil(pages.length / 4) * 4, [H, W] = PdfDraw.PAPER[v.paper], M = 14;
      for (let i = 0; i < n / 2; i++) { await say(`Side ${i + 1} of ${n / 2}`, i * 2 / n); const pair = i % 2 ? [i, n - 1 - i] : [n - 1 - i, i]; if (v.side) pair.reverse(); const s = out.addPage([W, H]); for (let k = 0; k < 2; k++) if (pages[pair[k]]) PdfDraw.lay(s, await PdfDraw.leaf(out, pages[pair[k]]), { x: k * W / 2 + M, y: M, w: W / 2 - 2 * M, h: H - 2 * M }); }
      return { files: [PdfDraw.pdf(await out.save(), PdfDraw.name(f, 'booklet'))], note: `${n / 4} sheet${n === 4 ? '' : 's'} of paper, printed on both sides.${n > pages.length ? ` ${n - pages.length} side${n - pages.length === 1 ? ' is' : 's are'} left empty to fill the last sheet.` : ''}` };
    }
  },
  'pdf-poster': {
    title: 'Poster', sub: 'One page made large, over several sheets to join.', takes: 'pdf', sample: 1,
    fields: [{ id: 'size', type: 'pick', label: 'How large', options: [['2,1', '2 sheets'], ['2,2', '4 sheets'], ['3,3', '9 sheets'], ['4,4', '16 sheets']], value: '2,2' }, { id: 'paper', type: 'pick', label: 'Paper', options: [['a4', 'A4'], ['a3', 'A3'], ['letter', 'Letter']] }, { id: 'lap', type: 'range', label: 'Overlap for glue', min: 0, max: 20, value: 8, say: n => `${n} mm` }],
    async show(job) { const pdf = await PdfView.open(job.files[0].bytes.slice()); let c; try { c = (await PdfView.renderPage(pdf, 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } const p = this.plan(job.v, c.width, c.height), g = c.getContext('2d'); g.strokeStyle = '#0F766E'; g.lineWidth = 2; g.setLineDash([8, 6]); for (let i = 1; i < p.c; i++) { g.beginPath(); g.moveTo(c.width * i / p.c, 0); g.lineTo(c.width * i / p.c, c.height); g.stroke(); } for (let i = 1; i < p.r; i++) { g.beginPath(); g.moveTo(0, c.height * i / p.r); g.lineTo(c.width, c.height * i / p.r); g.stroke(); } return c; },
    plan(v, w, h) { const [a, b] = v.size.split(',').map(Number), P = PdfDraw.PAPER[v.paper], lap = PdfDraw.cm(v.lap / 10), M = 14; let best; for (const [W, H] of [P, [P[1], P[0]]]) for (const [c, r] of [[a, b], [b, a]]) { const X = W - 2 * M, Y = H - 2 * M, k = Math.min((c * X - (c - 1) * lap) / w, (r * Y - (r - 1) * lap) / h); if (!best || k > best.k + 1e-6) best = { k, c, r, W, H, X, Y, M, lap }; } return best; },
    async run([f], v) {
      const src = await PdfDraw.flat(f), out = await PdfDraw.L.PDFDocument.create(), L = PdfDraw.L;
      for (const pg of src.getPages()) { const leaf = await PdfDraw.leaf(out, pg), p = this.T(v, leaf); for (let r = 0; r < p.r; r++) for (let c = 0; c < p.c; c++) { const s = out.addPage([p.W, p.H]), x = c * (p.X - p.lap), y = r * (p.Y - p.lap); if (leaf.ref) s.pushOperators(L.pushGraphicsState(), L.rectangle(p.M, p.M, p.X, p.Y), L.clip(), L.endPath(), L.concatTransformationMatrix(p.k, 0, 0, p.k, p.M - x, p.H - p.M + y - leaf.h * p.k), L.drawObject(s.node.newXObject('FyL', leaf.ref)), L.popGraphicsState()); } }
      return [PdfDraw.pdf(await out.save(), PdfDraw.name(f, 'poster'))];
    },
    T(v, leaf) { return this.plan(v, leaf.w, leaf.h); }
  },
  'pdf-size': {
    title: 'Page size', sub: 'Make every page the same size.', takes: 'pdf', sample: 1,
    fields: [{ id: 'paper', type: 'pick', label: 'Size', options: [['a4', 'A4'], ['a3', 'A3'], ['a5', 'A5'], ['letter', 'Letter'], ['legal', 'Legal']] }, { id: 'way', type: 'pick', label: 'Which way up', options: [['', 'As each page is'], ['p', 'Upright'], ['l', 'Sideways']] }, { id: 'fit', type: 'pick', label: 'How it fits', options: [['fit', 'Show the whole page'], ['fill', 'Fill the paper']] }, { id: 'edge', type: 'range', label: 'White edge', min: 0, max: 30, value: 0, say: n => `${n} mm`, when: v => v.fit !== 'fill' }],
    async run([f], v, { say }) {
      const src = await PdfDraw.flat(f), out = await PdfDraw.L.PDFDocument.create(), P = PdfDraw.PAPER[v.paper], e = v.fit === 'fill' ? 0 : PdfDraw.cm(v.edge / 10); let i = 0;
      for (const pg of src.getPages()) { await say(`Page ${++i}`, i / f.pages); const leaf = await PdfDraw.leaf(out, pg), side = v.way ? v.way === 'l' : leaf.w > leaf.h, [W, H] = side ? [P[1], P[0]] : P; PdfDraw.lay(out.addPage([W, H]), leaf, { x: e, y: e, w: W - 2 * e, h: H - 2 * e }, { fill: v.fit === 'fill' }); }
      PdfDraw.setOutline(out, PdfDraw.outline(src)); return [PdfDraw.pdf(await out.save(), PdfDraw.name(f, v.paper.toUpperCase()))];
    }
  },
  'pdf-turn': {
    title: 'Turn pages', sub: 'Pages that came out sideways or upside down.', takes: 'pdf', sample: 1,
    fields: [{ id: 'turn', type: 'pick', label: 'Turn', options: [[90, 'Right'], [270, 'Left'], [180, 'Upside down']] }, ...PdfDraw.WHICH],
    async run([f], v, { sample }) { const list = new Set(sample ? [0] : PdfDraw.which(v, f.pages)); return [PdfDraw.pdf(await PdfMark.arrange(f.bytes, Array.from({ length: f.pages }, (_, i) => ({ from: i, turn: list.has(i) ? +v.turn : 0 }))), PdfDraw.name(f, 'turned'))]; }
  },
  'pdf-order': {
    title: 'Reverse the order', sub: 'The last page comes first.', takes: 'pdf', sample: 0,
    async run([f]) { return [PdfDraw.pdf(await PdfMark.arrange(f.bytes, Array.from({ length: f.pages }, (_, i) => ({ from: f.pages - 1 - i }))), PdfDraw.name(f, 'reversed'))]; }
  },
  'pdf-blank-add': {
    title: 'Add blank pages', sub: 'For notes, or so a chapter starts on the right.', takes: 'pdf', sample: 0,
    fields: [{ id: 'where', type: 'pick', label: 'Where', options: [['end', 'At the end'], ['start', 'At the start'], ['each', 'After every page'], ['after', 'After a page']] }, { id: 'pages', type: 'text', label: 'After which pages', placeholder: '3, 8', value: '1', when: v => v.where === 'after' }, { id: 'n', type: 'number', label: 'How many blank pages', min: 1, max: 50, value: 1 }],
    async run([f], v) { const n = Math.min(50, Math.max(1, Math.round(v.n))), at = v.where === 'after' ? new Set(PdfDraw.pages(v.pages, f.pages)) : null, plan = [], gap = like => { for (let k = 0; k < n; k++) plan.push({ blank: true, like }); }; if (v.where === 'start') gap(0); for (let i = 0; i < f.pages; i++) { plan.push({ from: i }); if (v.where === 'each' || at?.has(i)) gap(i); } if (v.where === 'end') gap(f.pages - 1); return [PdfDraw.pdf(await PdfMark.arrange(f.bytes, plan), PdfDraw.name(f, 'with blanks'))]; }
  },
  'pdf-blank-off': {
    title: 'Remove blank pages', sub: 'Finds the empty pages, as scanners leave them.', takes: 'pdf', sample: 0, go: 'Find and remove',
    fields: [{ id: 'spots', type: 'pick', label: 'What counts as blank', options: [['.0004', 'Nothing on it at all'], ['.004', 'A few specks are fine']], value: '.004' }],
    async run([f], v, { say }) {
      const pdf = await PdfView.open(f.bytes.slice()), gone = [];
      try { for (let i = 1; i <= f.pages; i++) { await say(`Looking at page ${i} of ${f.pages}`, i / f.pages); if (PdfDraw.ink((await PdfView.renderPage(pdf, i, { targetWidth: 240 })).canvas) <= +v.spots) gone.push(i - 1); } } finally { PdfView.close(pdf); }
      if (!gone.length) return { files: [], note: 'There are no blank pages in this file.' }; if (gone.length === f.pages) return { files: [], note: 'Every page looks blank, so nothing was removed.' };
      return { files: [PdfDraw.pdf(await PdfMark.arrange(f.bytes, Array.from({ length: f.pages }, (_, i) => i).filter(i => !gone.includes(i)).map(from => ({ from }))), PdfDraw.name(f, 'no blanks'))], note: `Removed page${gone.length === 1 ? '' : 's'} ${gone.map(i => i + 1).join(', ')}.` };
    }
  },
  'pdf-cut': {
    title: 'Split into files', sub: 'By number of pages, by size, by bookmark or by your own ranges.', takes: 'pdf', sample: 0, go: 'Split',
    fields: job => [{ id: 'by', type: 'pick', label: 'Start a new file', options: [['n', 'Every few pages'], ['range', 'At my ranges'], ['size', 'At a size'], ...(PdfDraw.outline(job.files[0].doc).some(b => !b.lvl) ? [['mark', 'At each bookmark']] : [])] }, { id: 'n', type: 'number', label: 'Pages in each file', min: 1, max: 999, value: 1, when: v => v.by === 'n' }, { id: 'range', type: 'text', label: 'Ranges, one file each', placeholder: '1-3, 4-7, 8-', value: `1-${Math.ceil(job.files[0].pages / 2)}, ${Math.min(job.files[0].pages, Math.ceil(job.files[0].pages / 2) + 1)}-`, when: v => v.by === 'range' }, { id: 'mb', type: 'number', label: 'Largest size, in MB', min: .1, max: 500, step: .1, value: 5, when: v => v.by === 'size' }],
    async run([f], v, { say }) {
      let parts = []; const all = Array.from({ length: f.pages }, (_, i) => i);
      if (v.by === 'n') { const n = Math.max(1, Math.round(v.n)); for (let i = 0; i < f.pages; i += n) parts.push({ list: all.slice(i, i + n) }); } else if (v.by === 'range') parts = v.range.split(/[,;]+/).filter(s => s.trim()).map(s => ({ list: PdfDraw.pages(s.trim(), f.pages) }));
      else if (v.by === 'mark') { const m = PdfDraw.outline(f.doc).filter(b => !b.lvl).sort((a, b) => a.at - b.at).filter((b, i, l) => !i || l[i - 1].at !== b.at); if (m[0].at) m.unshift({ at: 0, t: 'Start' }); parts = m.map((b, i) => ({ list: all.slice(b.at, m[i + 1]?.at ?? f.pages), name: b.t })); }
      else { const top = v.mb * 1e6; let i = 0; while (i < f.pages) { let lo = 1, hi = f.pages - i, best = null; const size = async n => (await PdfMark.pick(f.bytes, all.slice(i, i + n))).byteLength; while (lo <= hi) { const n = best === null && lo === 1 ? hi : lo + hi >> 1; await say(`Measuring from page ${i + 1}`, i / f.pages); if (await size(n) <= top) { best = n; lo = n + 1; } else hi = n - 1; } if (!best) throw new Error(`Page ${i + 1} alone is larger than ${v.mb} MB. Compress the file first.`); parts.push({ list: all.slice(i, i + best) }); i += best; } }
      if (parts.length > 500) throw new Error('That would make more than 500 files. Choose more pages in each.'); const files = [], wide = String(parts.length).length;
      for (const [i, p] of parts.entries()) { await say(`File ${i + 1} of ${parts.length}`, i / parts.length); const a = p.list[0] + 1, b = p.list[p.list.length - 1] + 1; files.push(PdfDraw.pdf(await PdfMark.pick(f.bytes, p.list), p.name ? `${String(i + 1).padStart(wide, '0')} ${p.name.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 70)}.pdf` : PdfDraw.name(f, a === b ? `page ${a}` : `pages ${a}-${b}`))); }
      return files;
    }
  },
  'pdf-mix': {
    title: 'Mix two PDFs', sub: 'For a scan of all the fronts and a scan of all the backs.', takes: 'pdf', two: ['First, the file with the front sides.', 'Now the file with the back sides.'], min: 2, sample: 0,
    fields: [{ id: 'back', type: 'switch', label: 'The second file is in reverse order', hint: 'It is, when the pile was turned over and scanned again', value: true }, { id: 'n', type: 'number', label: 'Pages from each in turn', min: 1, max: 50, value: 1 }],
    async run([a, b], v) {
      const out = await PdfDraw.L.PDFDocument.create(), n = Math.max(1, Math.round(v.n)), A = await out.copyPages(await PdfMark.load(a.bytes), Array.from({ length: a.pages }, (_, i) => i)), B = await out.copyPages(await PdfMark.load(b.bytes), Array.from({ length: b.pages }, (_, i) => v.back ? b.pages - 1 - i : i));
      while (A.length || B.length) { A.splice(0, n).forEach(p => out.addPage(p)); B.splice(0, n).forEach(p => out.addPage(p)); }
      return { files: [PdfDraw.pdf(await out.save(), PdfDraw.name(a, 'both sides'))], note: a.pages === b.pages ? '' : `The files have ${a.pages} and ${b.pages} pages, so the extra ones are at the end.` };
    }
  }
});

/* =========================================================
   On the page
   ========================================================= */
ToolKit.add({
  'pdf-header': {
    title: 'Header and footer', sub: 'The same line at the top or bottom of every page.', takes: 'pdf', sample: 1, go: 'Add to the pages',
    fields: [{ id: 'tl', type: 'text', label: 'Top left', placeholder: 'Nothing' }, { id: 'tc', type: 'text', label: 'Top middle', value: '{file}', placeholder: 'Nothing' }, { id: 'tr', type: 'text', label: 'Top right', placeholder: 'Nothing' }, { id: 'bl', type: 'text', label: 'Bottom left', value: '{date}', placeholder: 'Nothing' }, { id: 'bc', type: 'text', label: 'Bottom middle', placeholder: 'Nothing' }, { id: 'br', type: 'text', label: 'Bottom right', value: 'Page {page} of {pages}', placeholder: 'Nothing', hint: '{page}, {pages}, {date} and {file} are filled in for you.' }, { id: 'size', type: 'range', label: 'Size of the words', min: 6, max: 18, value: 9, say: n => `${n} pt` }, { id: 'ink', type: 'colour', label: 'Colour', options: PdfDraw.INKS }, { id: 'from', type: 'number', label: 'First page number', min: 0, max: 99999, value: 1 }, ...PdfDraw.WHICH],
    async run([f], v, { say, sample }) {
      const doc = await PdfMark.load(f.bytes), list = sample ? [0] : PdfDraw.which(v, f.pages), first = list[0], pages = doc.getPages(), n = f.whole || f.pages, last = +v.from + (sample ? PdfDraw.which(v, n).length : list.length) - 1;
      for (const i of list) { await say(`Page ${i + 1}`, i / f.pages); const p = pages[i], { w, h } = PdfMark.view(p), e = Math.max(18, w * .045); for (const [k, x, al] of [['l', e, 0], ['c', w / 2, .5], ['r', w - e, 1]]) for (const [t, y] of [['t', Math.max(14, h * .03)], ['b', h - Math.max(14, h * .03)]]) { const s = String(v[t + k] || '').replace(/\{page\}/gi, +v.from + list.indexOf(i)).replace(/\{pages\}/gi, last).replace(/\{date\}/gi, PdfDraw.day()).replace(/\{file\}/gi, ToolKit.base(f.name)).trim(); if (s) await PdfDraw.words(doc, p, s, { x, y, size: +v.size, colour: v.ink, align: al }); } }
      return first === undefined ? { files: [], note: 'No page matches that choice.' } : [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'with header'))];
    }
  },
  'pdf-bates': {
    title: 'Filing numbers', sub: 'A running number on every page, across many files. Courts and offices call these Bates numbers.', takes: 'pdf', many: true, sample: 1, go: 'Number the pages',
    fields: job => [...(job.files.length > 1 ? [{ type: 'order', label: 'Order of the files' }] : []), { id: 'pre', type: 'text', label: 'Before the number', value: 'DOC-', placeholder: 'Nothing' }, { id: 'from', type: 'number', label: 'Start at', min: 0, value: 1 }, { id: 'wide', type: 'pick', label: 'Digits', options: [[4, '0001'], [6, '000001'], [8, '00000001']], value: 6 }, { id: 'post', type: 'text', label: 'After the number', placeholder: 'Nothing' }, { id: 'at', type: 'place', label: 'Where on the page', options: [['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right']], value: 'br' }, { id: 'size', type: 'range', label: 'Size', min: 6, max: 18, value: 10, say: n => `${n} pt` }, { id: 'ink', type: 'colour', label: 'Colour', options: PdfDraw.INKS }],
    async run(files, v, { say, sample }) {
      let n = Math.round(+v.from); const out = [], start = n, label = k => `${v.pre}${String(k).padStart(+v.wide, '0')}${v.post}`;
      for (const f of sample ? files.slice(0, 1) : files) { const doc = await PdfMark.load(f.bytes); await say(f.name, out.length / files.length); for (const p of doc.getPages()) { const { w, h } = PdfMark.view(p), e = Math.max(18, w * .04); await PdfDraw.words(doc, p, label(n++), { x: v.at[1] === 'l' ? e : v.at[1] === 'c' ? w / 2 : w - e, y: v.at[0] === 't' ? e : h - e, size: +v.size, colour: v.ink, align: { l: 0, c: .5, r: 1 }[v.at[1]] }); } out.push(PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'numbered'))); }
      return { files: out, note: `Numbered from ${label(start)} to ${label(n - 1)}. Next time, start at ${n}.` };
    }
  },
  'pdf-water': {
    title: 'Watermark', sub: 'Words or a picture across every page.', takes: 'pdf', sample: 1, go: 'Add the watermark',
    fields: [{ id: 'kind', type: 'pick', label: 'Use', options: [['words', 'Words'], ['pic', 'A picture']] }, { id: 'text', type: 'text', label: 'Words', value: 'DRAFT', when: v => v.kind === 'words' }, { id: 'pic', type: 'file', label: 'Picture', when: v => v.kind === 'pic' }, { id: 'how', type: 'pick', label: 'Place', options: [['one', 'Once, across the page'], ['flat', 'Once, straight'], ['all', 'All over the page']] }, { id: 'size', type: 'range', label: 'Size', min: 10, max: 100, value: 60, say: n => `${n}%` }, { id: 'op', type: 'range', label: 'How strong', min: 5, max: 100, value: 18, say: n => `${n}%` }, { id: 'ink', type: 'colour', label: 'Colour', options: PdfDraw.INKS, value: '#C62828', when: v => v.kind === 'words' }, { id: 'under', type: 'switch', label: 'Behind the words of the page', hint: 'A scanned page covers what is behind it' }, ...PdfDraw.WHICH],
    async run([f], v, { say, sample }) {
      const L = PdfDraw.L, doc = await PdfMark.load(f.bytes), pages = doc.getPages(), pic = v.kind === 'pic' ? v.pic && await doc.embedPng(v.pic.bytes) : null; if (v.kind === 'pic' && !pic) { if (sample) return { files: [], note: 'Choose a picture to see it here.' }; throw new Error('Choose the picture first.'); } if (v.kind === 'words' && !v.text.trim()) { if (sample) return { files: [], note: 'Type the words to see them here.' }; throw new Error('Type the words first.'); }
      const helv = await doc.embedFont(L.StandardFonts.HelveticaBold);
      for (const i of sample ? [0] : PdfDraw.which(v, f.pages)) {
        await say(`Page ${i + 1}`, i / f.pages); const p = pages[i], { w, h, m } = PdfMark.view(p), tile = v.how === 'all', angle = v.how === 'flat' ? 0 : tile ? -30 : -Math.atan2(h, w) * 180 / Math.PI, room = (v.how === 'one' ? Math.hypot(w, h) * .86 : w * .96) * v.size / 100 * (tile ? .45 : 1), t = v.text.trim();
        const size = pic ? 0 : Math.min(room / (PdfDraw.fits(t) ? helv.widthOfTextAtSize(t, 1) : t.length * .55), h * .5), tall = pic ? room * v.pic.h / v.pic.w : size * 1.2, spots = tile ? [] : [[w / 2, h / 2]];
        if (tile) for (let r = 0, y = tall; y < h + tall; y += Math.max(tall * 2.2, room * .7), r++) for (let x = r % 2 ? 0 : room * .6; x < w + room; x += room * 1.3) spots.push([x, y]);
        for (const [x, y] of spots) if (pic) { const a = v.how === 'one' ? angle : tile ? angle : 0, c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); PdfDraw.put(doc, p, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setGraphicsState(PdfDraw.see(doc, p, v.op / 100)), L.concatTransformationMatrix(c * room, s * room, s * tall, -c * tall, x - room / 2 * c - tall / 2 * s, y - room / 2 * s + tall / 2 * c), L.drawObject(p.node.newXObject('FyW', pic.ref)), L.popGraphicsState()], v.under); } else await PdfDraw.words(doc, p, t, { x, y, size, colour: v.ink, opacity: v.op / 100, angle, bold: true, under: v.under });
      }
      return [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'watermarked'))];
    }
  },
  'pdf-letterhead': {
    title: 'Put on a letterhead', sub: 'One PDF laid behind or over another.', takes: 'pdf', two: ['First, the pages with the writing.', 'Now the letterhead or background.'], min: 2, sample: 1, go: 'Put them together',
    fields: [{ id: 'over', type: 'pick', label: 'The second file goes', options: [['', 'Behind the writing'], ['1', 'Over the writing']] }, { id: 'rep', type: 'pick', label: 'Which of its pages', options: [['last', 'In turn, then the last again'], ['first', 'Its first page on all'], ['once', 'In turn, then none']] }, ...PdfDraw.WHICH.map(f => f.id === 'which' ? { ...f, label: 'On which pages' } : f)],
    async run([a, b], v, { sample }) {
      const L = PdfDraw.L, doc = await PdfMark.load(a.bytes), back = await PdfDraw.flat(b), bp = back.getPages(), leaves = [];
      for (const [k, i] of (sample ? [0] : PdfDraw.which(v, a.pages)).entries()) { const n = v.rep === 'first' ? 0 : v.rep === 'once' ? k : Math.min(k, bp.length - 1); if (!bp[n]) break; const leaf = leaves[n] ||= await PdfDraw.leaf(doc, bp[n]), p = doc.getPage(i), { w, h, m } = PdfMark.view(p); if (!leaf.ref) continue; PdfDraw.put(doc, p, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), ...(() => { const same = Math.abs(w / h / (leaf.w / leaf.h) - 1) < .04, k = Math.min(w / leaf.w, h / leaf.h), a = same ? w / leaf.w : k, d = same ? h / leaf.h : k; return [L.concatTransformationMatrix(a, 0, 0, -d, (w - leaf.w * a) / 2, h - (h - leaf.h * d) / 2)]; })(), L.drawObject(p.node.newXObject('FyB', leaf.ref)), L.popGraphicsState()], !v.over); }
      return [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(a, 'on letterhead'))];
    }
  },
  'pdf-flat': {
    title: 'Flatten', sub: 'Answers, comments and marks become part of the page, so nobody can change them.', takes: 'pdf', many: true, sample: 0,
    async run(files) { const out = []; let n = 0; for (const f of files) { const r = await PdfMark.flatten(f.bytes); n += r.done; if (r.done) out.push(PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'flat'))); } return { files: out, note: n ? `${n} item${n === 1 ? ' was' : 's were'} drawn into the page${n === 1 ? '' : 's'}.` : 'There are no answers, comments or marks to flatten.' }; }
  }
});

/* =========================================================
   What is inside
   ========================================================= */
ToolKit.add({
  'pdf-details': {
    title: 'Details', sub: 'The title, author and other facts kept inside a PDF.', takes: 'pdf', sample: 0, go: 'Save the details',
    fields: ({ files: [{ doc }] }) => [{ id: 'clear', type: 'switch', label: 'Remove all of it', hint: 'Nothing about who made it or with what program' }, ...[['title', 'Title', doc.getTitle()], ['author', 'Author', doc.getAuthor()], ['subject', 'About', doc.getSubject()], ['keys', 'Search words', doc.getKeywords()]].map(([id, label, value]) => ({ id, type: 'text', label, value: value || '', when: v => !v.clear })), { type: 'note', label: `Made with ${doc.getCreator() || doc.getProducer() || 'a program it does not name'}${doc.getCreationDate() ? ` on ${PdfDraw.day(doc.getCreationDate())}` : ''}.` }],
    async run([f], v) {
      const L = PdfDraw.L, doc = await PdfMark.load(f.bytes); doc.catalog.delete(L.PDFName.of('Metadata'));
      if (v.clear) { doc.context.trailerInfo.Info = undefined; for (const p of doc.getPages()) for (const k of ['Metadata', 'PieceInfo', 'LastModified']) p.node.delete(L.PDFName.of(k)); doc.catalog.delete(L.PDFName.of('PieceInfo')); } else { doc.setTitle(v.title); doc.setAuthor(v.author); doc.setSubject(v.subject); doc.setKeywords(v.keys ? [v.keys] : []); doc.setModificationDate(new Date()); }
      PdfMark.prune(doc); return [PdfDraw.pdf(await PdfMark.bytes(doc), f.name)];
    }
  },
  'pdf-bookmarks': {
    title: 'Bookmarks', sub: 'The list beside a PDF that jumps to its parts.', takes: 'pdf', sample: 0, go: 'Save the bookmarks',
    prepare(job) { job.had = PdfDraw.outline(job.files[0].doc); },
    fields: job => [{ id: 'list', type: 'area', rows: 10, label: 'One on each line, with its page at the end', value: job.had.map(b => `${'  '.repeat(b.lvl)}${b.t} ${b.at + 1}`).join('\n'), placeholder: 'Introduction 1\nFirst part 3\n  A smaller part 4', hint: 'Start a line with two spaces to put it under the one above. Leave it empty to remove all bookmarks.' }],
    async run([f], v) {
      const list = v.list.split('\n').filter(l => l.trim()).map(l => { const m = /^(\s*)(.*\S)\s+(\d+)\s*$/.exec(l.replace(/\t/g, '  ')); if (!m) throw new Error(`“${l.trim()}” has no page number at the end.`); if (+m[3] < 1 || +m[3] > f.pages) throw new Error(`“${l.trim()}”: this file has ${f.pages} page${f.pages === 1 ? '' : 's'}.`); return { t: m[2], at: +m[3] - 1, lvl: m[1].length >> 1 }; });
      const doc = await PdfMark.load(f.bytes); PdfDraw.setOutline(doc, list); PdfMark.prune(doc); return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'bookmarked'))], note: list.length ? `${list.length} bookmark${list.length === 1 ? '' : 's'}.` : 'All bookmarks were removed.' };
    }
  },
  'pdf-attach': {
    title: 'Files inside a PDF', sub: 'Take out files attached to a PDF, or put some in.', takes: 'pdf', sample: 0, go: 'Do it',
    prepare(job) { job.in = PdfDraw.attached(job.files[0].doc); },
    fields: job => [{ type: 'note', label: job.in.length ? `Inside now: ${job.in.map(a => a.name).join(', ')}.` : 'There are no files inside this PDF.' }, { id: 'do', type: 'pick', label: 'What to do', options: [...(job.in.length ? [['out', 'Take them out']] : []), ['in', 'Put files in']] }],
    async run([f], v) {
      if (v.do === 'out') return PdfDraw.attached(f.doc).map(a => ({ name: a.name, blob: new Blob([a.bytes()]), kind: null }));
      const add = await pickFile('*/*', true); if (!add?.length) return { files: [], note: 'No file was chosen.' }; const doc = await PdfMark.load(f.bytes); PdfDraw.attach(doc, await Promise.all(add.map(async x => ({ name: x.name, type: x.type, bytes: new Uint8Array(await x.arrayBuffer()), at: new Date(x.lastModified) }))));
      return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'with files'))], note: `Put in ${add.map(x => x.name).join(', ')}.` };
    }
  },
  'pdf-repair': {
    title: 'Repair', sub: 'For a PDF that will not open, or that other programs complain about.', takes: 'pdf', raw: true, sample: 0,
    async run([f], v, { say }) {
      await say('Reading what is left of it', .3); let out; try { const mod = await PdfSec.run(['--object-streams=generate', '/in.pdf', '/out.pdf'], { '/in.pdf': f.bytes }); out = mod.FS.readFile('/out.pdf'); } catch { try { const doc = await PdfOps.lib.PDFDocument.load(f.bytes, { ignoreEncryption: false, throwOnInvalidObject: false }); if (doc.getPageCount()) out = await doc.save(); } catch { /* said below */ } }
      if (!out) throw new Error('Too much of this file is missing to put it right. If it was sent to you, ask for it to be sent again.');
      const n = await PdfView.pageCount(out.slice()); return { files: [PdfDraw.pdf(out, PdfDraw.name(f, 'repaired'))], note: `${n} page${n === 1 ? '' : 's'} could be read. Look through them: a page that was cut off cannot be brought back.` };
    }
  },
  'pdf-unlock': {
    title: 'Remove a password', sub: 'For a PDF whose password you know.', takes: 'pdf', sample: 0,
    async run([f]) { return f.wasLocked ? [PdfDraw.pdf(f.bytes, PdfDraw.name(f, 'unlocked'))] : { files: [], note: 'This PDF has no password.' }; }
  },
  'pdf-pictures': {
    title: 'Take out pictures', sub: 'Every picture in the PDF, as its own file.', takes: 'pdf', sample: 0, go: 'Take them out',
    fields: [{ id: 'min', type: 'pick', label: 'Leave out small ones', options: [[100, 'Under 100 dots wide'], [0, 'Take everything']] }],
    async run([f], v, { say }) {
      const L = PdfDraw.L, N = s => L.PDFName.of(s), doc = f.doc, ctx = doc.context, list = [], masks = new Set(); let lost = 0;
      for (const [ref, o] of ctx.enumerateIndirectObjects()) if (o instanceof L.PDFRawStream && o.dict.lookup(N('Subtype')) === N('Image')) { const s = o.dict.get(N('SMask')) || o.dict.get(N('Mask')); if (s instanceof L.PDFRef) masks.add(s); list.push([ref, o]); }
      const pics = list.filter(([ref, o]) => !masks.has(ref) && o.dict.lookup(N('ImageMask')) !== L.PDFBool.True), out = []; let i = 0;
      for (const [, o] of pics) {
        const w = o.dict.lookup(N('Width'))?.asNumber?.() || 0, h = o.dict.lookup(N('Height'))?.asNumber?.() || 0; await say(`Picture ${++i} of ${pics.length}`, i / pics.length); if (!w || !h || Math.max(w, h) < +v.min) continue;
        const fl = o.dict.lookup(N('Filter')), only = fl instanceof L.PDFArray ? fl.size() === 1 && fl.lookup(0) : fl, cs = o.dict.lookup(N('ColorSpace')), rgb = cs === N('DeviceRGB') || cs === N('DeviceGray') || (cs instanceof L.PDFArray && cs.lookup(0) === N('ICCBased') && [1, 3].includes(cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.())), num = String(out.length + 1).padStart(String(pics.length).length, '0');
        if (only === N('DCTDecode') && rgb && !o.dict.has(N('SMask')) && !o.dict.has(N('Decode'))) { out.push({ name: `${ToolKit.base(f.name)} picture ${num}.jpg`, kind: 'image', blob: new Blob([o.contents], { type: 'image/jpeg' }) }); continue; }
        try { const one = await L.PDFDocument.create(), p = one.addPage([w, h]), ref = one.context.register(L.PDFObjectCopier.for(ctx, one.context).copy(o)); p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(w, 0, 0, h, 0, 0), L.drawObject(p.node.newXObject('P', ref)), L.popGraphicsState()); const pdf = await PdfView.open(await one.save()); try { const c = (await PdfView.renderPage(pdf, 1, { scale: Math.min(1, 5000 / Math.max(w, h)) })).canvas; out.push({ name: `${ToolKit.base(f.name)} picture ${num}.png`, kind: 'image', blob: await canvasBlob(c, 'image/png') }); } finally { PdfView.close(pdf); } } catch (err) { console.warn(err); lost++; }
      }
      return { files: out, note: out.length ? lost ? `${lost} could not be read.` : '' : 'There are no pictures in this PDF. If it is a drawing, use “PDF to pictures”.' };
    }
  }
});

/* =========================================================
   Into something else
   ========================================================= */
ToolKit.add({
  'pdf-to-pics': {
    title: 'PDF to pictures', sub: 'Every page as a picture.', takes: 'pdf', sample: 0,
    fields: [{ id: 'type', type: 'pick', label: 'Kind', options: [['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']] }, { id: 'dpi', type: 'pick', label: 'Sharpness', options: [[100, 'For a screen'], [200, 'For printing'], [300, 'As sharp as it goes']], value: 200 }, { id: 'long', type: 'switch', label: 'One long picture', hint: 'All the pages under each other' }, ...PdfDraw.WHICH],
    async run([f], v, { say }) {
      const pdf = await PdfView.open(f.bytes.slice()), out = [], cs = [], list = PdfDraw.which(v, f.pages), type = `image/${v.type}`, ext = v.type === 'jpeg' ? 'jpg' : v.type;
      try { for (const [k, i] of list.entries()) { await say(`Page ${i + 1}`, k / list.length); const one = await pdf.getPage(i + 1), vp = one.getViewport({ scale: 1 }), c = (await PdfView.renderPage(pdf, i + 1, { scale: Math.min(+v.dpi / 72, v.long ? Math.min(1400 / vp.width, 14000 / list.length / vp.height) : 5000 / Math.max(vp.width, vp.height)) })).canvas; if (v.long) cs.push(c); else out.push({ name: PdfDraw.name(f, `page ${i + 1}`, ext), kind: 'image', blob: await canvasBlob(c, type, .9) }); } } finally { PdfView.close(pdf); }
      if (v.long) { const w = Math.max(...cs.map(c => c.width)), c = Pic.canvas(w, cs.reduce((n, x) => n + x.height, 0)), g = c.getContext('2d'); let y = 0; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); for (const x of cs) { g.drawImage(x, (w - x.width) / 2, y); y += x.height; } out.push({ name: PdfDraw.name(f, 'long', ext), kind: 'image', blob: await Pic.encode(c, type, .9) }); }
      return out;
    }
  },
  'pdf-to-slides': {
    title: 'PDF to PowerPoint', sub: 'Every page becomes a slide.', takes: 'pdf', sample: 0,
    fields: [{ type: 'note', label: 'The page is a picture on each slide, and its words go into the notes. To change the words themselves, use “PDF to Word”.' }, { id: 'dpi', type: 'pick', label: 'Sharpness', options: [[150, 'Good'], [220, 'Sharper, larger file']] }],
    async run([f], v, { say }) {
      const pdf = await PdfView.open(f.bytes.slice()), slides = []; let W = 0, H = 0; const text = await PdfView.textPages(f.bytes.slice());
      try { for (let i = 1; i <= f.pages; i++) { await say(`Page ${i} of ${f.pages}`, i / f.pages); const r = await PdfView.renderPage(pdf, i, { dpi: +v.dpi }); if (!W) { W = r.width * 96 / 72; H = r.height * 96 / 72; } const k = Math.min(W / r.width, H / r.height); slides.push({ items: [{ kind: 'pic', x: (W - r.width * k) / 2, y: (H - r.height * k) / 2, w: r.width * k, h: r.height * k, blob: await canvasBlob(r.canvas, 'image/jpeg', .86) }], notes: String(text[i - 1]?.text ?? text[i - 1] ?? '') }); } } finally { PdfView.close(pdf); }
      const p = await SlideBuild.make({ w: W, h: H, slides }); try { return [{ name: PdfDraw.name(f, '', 'pptx'), kind: 'deck', blob: await p.save() }]; } finally { p.close(); }
    }
  },
  'pdf-to-text': {
    title: 'PDF to text', sub: 'Only the words.', takes: 'pdf', sample: 0,
    async run([f]) { const t = (await PdfView.extractText(f.bytes.slice())).trim(); return t ? [{ name: PdfDraw.name(f, '', 'txt'), kind: 'text', blob: new Blob([t], { type: 'text/plain' }) }] : { files: [], note: 'There are no words in this PDF, only pictures of them. Use OCR to read those.' }; }
  },
  'pdf-to-sheet': {
    title: 'PDF table to Excel', sub: 'The tables in a PDF, as a spreadsheet you can add up.', takes: 'pdf', sample: 0,
    fields: [...PdfDraw.WHICH, { id: 'one', type: 'switch', label: 'All pages on one sheet', hint: 'For one table that runs over several pages', value: true }],
    async run([f], v) {
      const pages = await PdfView.positionedText(f.bytes.slice()), sheets = []; let any = false;
      for (const i of PdfDraw.which(v, f.pages)) { const rows = PdfDraw.grid(pages[i].items); if (!rows.length) continue; any = true; const s = v.one && sheets[0] || SheetBook.blank(v.one ? 'Sheet 1' : `Page ${i + 1}`), from = s.next || 0; if (!sheets.includes(s)) sheets.push(s); rows.forEach((r, y) => r.forEach((t, x) => { if (t) s.cells[refOf(x, from + y)] = /^[=']/.test(t) ? `'${t}` : t; })); s.next = from + rows.length; }
      if (!any) return { files: [], note: 'There are no words in this PDF. If it is a scan, use “Photo to sheet”.' }; sheets.forEach(s => delete s.next); const content = SheetBook.save({ sheets, at: 0 }), blob = new Blob([content], { type: 'text/csv' });
      return { files: [{ name: ToolKit.base(f.name), kind: 'sheet', blob, content }], note: 'Check it against the PDF: a table without lines can be read wrongly.' };
    }
  },
  'pdf-colours': {
    title: 'Black and white', sub: 'Saves coloured ink, or makes a dark copy for reading at night.', takes: 'pdf', sample: 1,
    fields: [{ id: 'to', type: 'pick', label: 'Make it', options: [['grey', 'Grey'], ['bw', 'Only black and white'], ['dark', 'Light words on dark']] }, { id: 'at', type: 'range', label: 'Darker or lighter', min: 60, max: 230, value: 150, say: n => String(n), when: v => v.to === 'bw' }, { type: 'note', label: 'The pages become pictures, with the words kept so they can still be searched.' }],
    async run([f], v, { say, sample }) {
      const L = PdfDraw.L, out = await L.PDFDocument.create(), pdf = await PdfView.open(f.bytes.slice()), font = await out.embedFont(L.StandardFonts.Helvetica), text = sample ? [] : await PdfView.positionedText(f.bytes.slice());
      try { for (let i = 1; i <= f.pages; i++) { await say(`Page ${i} of ${f.pages}`, i / f.pages); const r = await PdfView.renderPage(pdf, i, { dpi: sample ? 90 : v.to === 'bw' ? 220 : 170 }), g = r.canvas.getContext('2d'), d = g.getImageData(0, 0, r.canvas.width, r.canvas.height), a = d.data; for (let j = 0; j < a.length; j += 4) { let n = a[j] * .299 + a[j + 1] * .587 + a[j + 2] * .114; n = v.to === 'bw' ? n > v.at ? 255 : 0 : v.to === 'dark' ? 24 + (255 - n) * .84 : n; a[j] = a[j + 1] = a[j + 2] = n; } g.putImageData(d, 0, 0); const png = v.to === 'bw', b = await (await canvasBlob(r.canvas, png ? 'image/png' : 'image/jpeg', .82)).arrayBuffer(), im = png ? await out.embedPng(b) : await out.embedJpg(b), p = out.addPage([r.width, r.height]); p.drawImage(im, { x: 0, y: 0, width: r.width, height: r.height }); for (const t of text[i - 1]?.items || []) if (PdfDraw.fits(t.str)) { const w = font.widthOfTextAtSize(t.str, t.size) || 1; p.drawText(t.str, { x: t.x, y: t.y, size: t.width > 0 && w > t.width ? t.size * t.width / w : t.size, font, opacity: 0 }); } } } finally { PdfView.close(pdf); }
      return [PdfDraw.pdf(await out.save(), PdfDraw.name(f, { grey: 'grey', bw: 'black and white', dark: 'dark' }[v.to]))];
    }
  }
});

Object.assign(PdfDraw, {
  /** How much of a picture is not paper, 0 to 1. */
  ink(c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 690) n++; return n / (d.length / 4); },
  /** The box that holds everything on a page, as shares of it. */
  edges(c) { const { width: W, height: H } = c, d = c.getContext('2d').getImageData(0, 0, W, H).data; let l = W, t = H, r = -1, b = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 720) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y; } } return r < 0 ? null : [l / W, t / H, (r + 1) / W, (b + 1) / H]; },
  attached(doc) {
    const L = this.L, N = s => L.PDFName.of(s), out = [], walk = d => { const list = d?.lookup?.(N('Names')); if (list instanceof L.PDFArray) for (let i = 0; i + 1 < list.size(); i += 2) { const s = list.lookup(i + 1), e = s?.lookup?.(N('EF')), st = e?.lookup?.(N('F')) || e?.lookup?.(N('UF')); if (st instanceof L.PDFRawStream) out.push({ ref: list.get(i + 1), name: (s.lookup(N('UF')) || s.lookup(N('F')) || list.lookup(i)).decodeText().split(/[\\/]/).pop(), bytes: () => L.decodePDFRawStream(st).decode() }); } for (const k of d?.lookup?.(N('Kids'))?.asArray?.() || []) walk(doc.context.lookup(k)); };
    walk(doc.catalog.lookup(N('Names'))?.lookup?.(N('EmbeddedFiles'))); return out;
  },
  /** Written by hand, because pdf-lib spoils a name that is not in English letters. */
  attach(doc, list) {
    const L = this.L, N = s => L.PDFName.of(s), ctx = doc.context, T = s => L.PDFHexString.fromText(s), all = this.attached(doc).map(a => ({ name: a.name, ref: a.ref }));
    for (const f of list) {
      let name = f.name, n = 2; while (all.some(a => a.name === name)) name = f.name.replace(/(\.[^.]*)?$/, ` ${n}$1`), n++; const st = ctx.register(ctx.flateStream(f.bytes, { Type: 'EmbeddedFile', Subtype: f.type || 'application/octet-stream', Params: ctx.obj({ Size: f.bytes.length, ModDate: L.PDFString.fromDate(f.at) }) }));
      all.push({ name, ref: ctx.register(ctx.obj({ Type: 'Filespec', F: T(name), UF: T(name), EF: ctx.obj({ F: st, UF: st }) })) });
    }
    all.sort((a, b) => a.name < b.name ? -1 : 1); let names = doc.catalog.lookup(N('Names')); if (!(names instanceof L.PDFDict)) doc.catalog.set(N('Names'), names = ctx.obj({})); names.set(N('EmbeddedFiles'), ctx.obj({ Names: ctx.obj(all.flatMap(a => [T(a.name), a.ref])) }));
  },
  /** Words with places, as rows and columns. A column is a gap that runs down through the rows. */
  grid(items) {
    if (!items.length) return []; const lines = [];
    for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) { const l = lines.find(l => Math.abs(l.y - it.y) < Math.max(2, it.size * .45)); if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] }); }
    for (const l of lines) { l.items.sort((a, b) => a.x - b.x); l.bits = []; for (const it of l.items) { const last = l.bits[l.bits.length - 1], gap = last ? it.x - last.to : 0; if (last && gap < it.size * .9) { last.t += (gap > it.size * .12 && !/\s$/.test(last.t) ? ' ' : '') + it.str; last.to = Math.max(last.to, it.x + it.width); } else l.bits.push({ t: it.str, x: it.x, to: it.x + it.width }); } }
    const rows = lines.filter(l => l.bits.length > 1).flatMap(l => l.bits).sort((a, b) => a.x - b.x), cols = []; for (const b of rows) { const c = cols.find(c => b.x < c.to - 1 && b.to > c.x + 1); if (c) { c.x = Math.min(c.x, b.x); c.to = Math.max(c.to, b.to); } else cols.push({ x: b.x, to: b.to }); } cols.sort((a, b) => a.x - b.x);
    for (let i = 1; i < cols.length;) if (cols[i].x < cols[i - 1].to - 1) { cols[i - 1].to = Math.max(cols[i - 1].to, cols[i].to); cols.splice(i, 1); } else i++;
    return lines.map(l => { const r = Array(Math.max(1, cols.length)).fill(''); for (const b of l.bits) { let k = cols.findIndex(c => b.x < c.to && b.to > c.x); if (k < 0 || l.bits.length === 1 && k < 0) k = 0; r[k] = r[k] ? `${r[k]} ${b.t.trim()}` : b.t.trim(); } return r; });
  }
});
