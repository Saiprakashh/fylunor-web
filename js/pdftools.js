/* Fylunor — what the PDF tools share for drawing on a page, and the tools that make
 * something else out of a PDF: pictures, slides, text and tables. Moving and cutting
 * pages is in js/pdfpages.js. Headers, watermarks and safety are in js/pdfmarks.js,
 * js/pdfinside.js, js/pdfblack.js and js/pdfcut.js.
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
  /** A page of one file, to be drawn on a page of another: upright, 0,0 at the bottom left.
      Written by hand, because pdf-lib brings the fonts and pictures over again for every page. */
  async leaf(doc, page) {
    const L = this.L, N = k => L.PDFName.of(k), b = page.getCropBox(), { turn, w, h } = PdfMark.view(page), { x, y, width: W, height: H } = b, src = page.node.context;
    const m = turn === 90 ? [0, -1, 1, 0, -y, W + x] : turn === 180 ? [-1, 0, 0, -1, x + W, y + H] : turn === 270 ? [0, 1, -1, 0, y + H, -x] : [1, 0, 0, 1, -x, -y];
    const all = page.node.Contents(), streams = all instanceof L.PDFArray ? all.asArray().map(r => src.lookup(r)).filter(Boolean) : all ? [all] : []; if (!streams.length) return { w, h, ref: null };
    doc.fyLeaf ||= new Map(); const had = doc.fyLeaf.get(page.node); if (had) return had;
    doc.fyFrom ||= new Map(); let copy = doc.fyFrom.get(src); if (!copy) doc.fyFrom.set(src, copy = L.PDFObjectCopier.for(src, doc.context));
    const res = page.node.Resources(), group = page.node.get(N('Group')), head = { Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: [x, y, x + W, y + H], Matrix: m }; let form;
    if (streams.length === 1 && streams[0] instanceof L.PDFRawStream) { form = L.PDFRawStream.of(doc.context.obj(head), streams[0].contents); for (const k of ['Filter', 'DecodeParms']) { const v = streams[0].dict.get(N(k)); if (v) form.dict.set(N(k), copy.copy(v)); } }
    else { const parts = streams.map(s => s instanceof L.PDFRawStream ? L.decodePDFRawStream(s).decode() : s.getUnencodedContents()), one = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0)); let at = 0; for (const p of parts) { one.set(p, at); at += p.length; one[at++] = 10; } form = doc.context.flateStream(one, head); }
    if (res) form.dict.set(N('Resources'), copy.copy(res)); if (group) form.dict.set(N('Group'), copy.copy(group));
    const leaf = { w, h, ref: doc.context.register(form) }; doc.fyLeaf.set(page.node, leaf); return leaf;
  },
  /** Put a leaf in a box given from the top left of a page that is not turned. */
  lay(page, leaf, { x, y, w, h }, { fill = false, clip = true, under = false, doc } = {}) {
    if (!leaf.ref) return; const L = this.L, k = Math[fill ? 'max' : 'min'](w / leaf.w, h / leaf.h), H = page.getHeight(), X = x + (w - leaf.w * k) / 2, Y = H - y - h + (h - leaf.h * k) / 2;
    this.put(doc, page, [L.pushGraphicsState(), ...(clip ? [L.rectangle(x, H - y - h, w, h), L.clip(), L.endPath()] : []), L.concatTransformationMatrix(k, 0, 0, k, X, Y), L.drawObject(page.node.newXObject('FyL', leaf.ref)), L.popGraphicsState()], under);
  },
  line(page, x, y, w, h, grey = .75) { const L = this.L, H = page.getHeight(); page.pushOperators(L.pushGraphicsState(), L.setLineWidth(.5), L.setStrokingRgbColor(grey, grey, grey), L.rectangle(x, H - y - h, w, h), L.stroke(), L.popGraphicsState()); },
  /** With answers and marks drawn in, because a page laid on another page leaves them behind. */
  async flat(f) { const N = k => this.L.PDFName.of(k), src = await PdfMark.load(f.bytes), drawn = p => p.node.Annots?.()?.asArray?.().some(r => { const a = src.context.lookup(r); return a && a.lookup?.(N('Subtype')) !== N('Link'); }); return src.catalog.get(N('AcroForm')) || src.getPages().some(drawn) ? PdfMark.load((await PdfMark.flatten(f.bytes)).bytes) : src; },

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
   Into something else
   ========================================================= */
ToolKit.add({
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
  },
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
