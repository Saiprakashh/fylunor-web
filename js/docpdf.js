/* Fylunor — a document as a PDF with real pages.
 *
 * The text is laid out here rather than photographed off the screen, so it is
 * sharp at any zoom, can be selected and searched, and the file stays small.
 *
 * The one limit is the PDF's built-in fonts, which know Latin letters only.
 * Everything else — the rupee sign, Telugu, Hindi, emoji — is drawn by the
 * phone's own fonts, which shape it properly, and placed as a sharp picture
 * exactly where the words belong. The words themselves go in behind it, unseen,
 * so they can still be found, copied and read aloud (js/pdfwords.js).
 *
 * Three steps: blocks become lines, lines fall onto pages, pages are drawn.
 * Pictures can only be embedded after that is known, so drawing comes last.
 */
const DocPdf = {
  /* What WinAnsi can hold. A character outside it makes pdf-lib throw. */
  LATIN: /[ -~\u00A0-\u00FF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]/,
  SCALE: 4,                 // 288 dpi for anything drawn as a picture
  ctx: null,

  async build(html, pageSpec, title = 'Document') { return this.buildMany([html], pageSpec, title); },

  /* Pages in Hindi or Telugu are numbered 1 / 2, which needs no English. */
  INDIC: /[\u0900-\u0D7F]{2}/,

  /**
   * Several documents in one file, each with page numbers of its own. They
   * share fonts and pictures, so a logo on a hundred letters is stored once.
   * `onStep` hears about each one, and stops the work by answering false.
   */
  async buildMany(list, pageSpec, title = 'Document', onStep = null) {
    const share = await this.share(), jobs = [];
    for (const [i, html] of list.entries()) {
      const job = await this.layout(html, pageSpec, share), { page } = job;
      // One line. Words too long for it are set smaller rather than cut off.
      const small = (text, wide) => {
        const line = size => this.wrap(job, [{ text, size, font: page.font, color: '#5b6b69' }], 1e5, 1.3)[0], l = line(9);
        return l.w <= wide ? l : line(Math.max(4.5, Math.floor(18 * wide / l.w) / 2));
      };
      // Said now, so that every word that has to be drawn is asked for before the file is written.
      const total = job.pages.length, indic = DocHtml.mostlyIndic(html), kept = new Map(), once = (text, wide) => { const k = `${wide}|${text}`; if (text && !kept.has(k)) kept.set(k, small(text, wide)); return text ? kept.get(k) : null; };
      if (page.headLogo) await this.loadImage(job, page.headLogo);
      const pic = page.headLogo && job.images.get(page.headLogo);
      const edge = job.pages.map((q, n) => {
        const at = q.page, e = DocHtml.edges(at, n, Boolean(n === 0 && job.head)), no = DocHtml.pageSays(at, n, total, indic), top = at.numAt === 'top', mid = at.numAt === 'center', out = { left: at.numAt === 'outer' && DocHtml.isLeft(at, n) };
        if (e.logo && pic && !pic.bad) { const room = Math.max(20, at.mt * .5), h = Math.min(26, Math.max(12, (at.mt - room) * 1.3)), k = Math.min(h / pic.h, 130 / pic.w); out.logo = { im: pic, w: pic.w * k, h: pic.h * k }; }
        out.header = once(e.header, at.tw - (no && top ? 78 : 0) - (out.logo ? out.logo.w + 8 : 0));
        if (mid && no) out.mid = once(e.footer ? `${e.footer}  \u00B7  ${no}` : no, at.tw);
        else { out.footer = once(e.footer, at.tw - (no && !top ? 78 : 0)); out.no = no && !(top && !n && job.head) ? once(no, at.tw) : null; }
        return out;
      });
      jobs.push({ job, edge });
      if (onStep && await onStep(i + 1, list.length) === false) return null;
    }
    const { doc } = share;
    doc.setTitle(title); doc.setCreator('Fylunor'); doc.setProducer('Fylunor');
    const count = re => (list[0].match(re) || []).length, te = count(/[\u0C00-\u0C7F]/g), hi = count(/[\u0900-\u097F]/g);
    if (Math.max(te, hi) > 20) doc.setLanguage(te > hi ? 'te-IN' : 'hi-IN');   // what a screen reader should speak

    // Laying out has now asked for every drawn word there is, so they can go in.
    for (const g of share.glyphs.values()) {
      g.mask = this.shape(doc, g);
      if (!g.mask) g.png = await doc.embedPng(g.canvas.toDataURL('image/png'));
    }
    for (const im of share.images.values()) {
      if (im.bad) continue;
      im.pdf = /^data:image\/png/i.test(im.data) ? await doc.embedPng(im.data) : await doc.embedJpg(im.data);
    }
    const stamps = {};
    for (const x of jobs) for (const p of new Set(x.job.pages.map(q => q.page))) { const mark = !(p.w in stamps) && DocHtml.mark(p); if (mark) stamps[p.w] = await doc.embedPng(mark); else stamps[p.w] ||= null; }
    for (const x of jobs) this.drawPages(x, stamps);
    return doc.save();
  },

  /** What every document in one file has in common. */
  async share() {
    const share = { doc: await PdfOps.lib.PDFDocument.create(), fonts: {}, widths: {}, glyphs: new Map(), images: new Map() };
    await this.loadFonts(share);
    return share;
  },

  drawPages({ job, edge: edges }, stamps) {
    const { doc, pages } = job, { PDFName, PDFString, PDFNumber } = PdfOps.lib;

    // All the sheets first: a line in the contents links to one further on.
    if (job.cover) { const q = job.cover.page; job.cover.draw(doc.addPage([q.w, q.h])); }
    const sheets = pages.map(q => doc.addPage([q.page.w, q.page.h]));
    pages.forEach((lines, n) => {
      const p = sheets[n], { page } = lines, e = edges[n], stamp = stamps[page.w];
      const wide = page.tw, edge = page.border ? DocFrame.inside(page.border) : 0;
      const low = Math.max(30, page.mb * .5 + 8, edge && edge + 13), high = Math.max(20, page.mt * .5, edge && edge + 4);
      job.annots = [];
      if (page.border) DocFrame.pdf(p, page.border, page.w, page.h);
      if (stamp) p.drawImage(stamp, { x: 0, y: 0, width: page.w, height: page.h });
      if (n === 0 && job.head) job.head.draw(p, page.ml, page.h - page.mt);
      // What lies behind the words, the words, and what lies over them.
      for (const at of [-1, 0, 1]) for (const l of lines) if ((l.layer || 0) === at) l.draw(p, page.ml + (l.x || 0), page.h - l.y);
      const over = page.h - high;
      if (e.logo) { p.drawImage(e.logo.im.pdf, { x: page.ml, y: over - 6 - e.logo.h / 2, width: e.logo.w, height: e.logo.h }); }
      if (e.header) this.drawLine(job, p, e.header, page.ml + (e.logo ? e.logo.w + 8 : 0), over, wide);
      if (e.mid) this.drawLine(job, p, e.mid, page.ml, low, wide, 'center');
      if (e.footer) this.drawLine(job, p, e.footer, page.ml, low, wide, e.left ? 'right' : 'left');
      if (e.no) this.drawLine(job, p, e.no, page.ml, page.numAt === 'top' ? over : low, wide, e.left ? 'left' : 'right');
      if (page.lines) {                                   // counted from one again on every page
        let k = 0;
        for (const l of lines) if (l.no && !(++k % page.lines)) {
          const r = { size: 8, font: page.font, color: '#5b6b69' }, t = String(k);
          this.say(job, p, r, t, page.ml + (l.x || 0) - 9 - this.latinWidth(job, r, t), page.h - l.y - l.no);
        }
      }
      if (job.annots.length) {
        p.node.set(PDFName.of('Annots'), doc.context.obj(job.annots.map(a => doc.context.register(doc.context.obj({
          Type: 'Annot', Subtype: 'Link', Rect: a.rect, Border: [0, 0, 0],
          ...(a.to ? { Dest: [sheets[a.to.page].ref, PDFName.of('XYZ'), PDFNumber.of(0), PDFNumber.of(pages[a.to.page].page.h - a.to.y + 12), PDFNumber.of(0)] }
                   : { A: { Type: 'Action', S: 'URI', URI: PDFString.of(a.url) } })
        })))));
      }
    });
    return doc.save();
  },

  /** How many pages it will take, without writing the file. */
  async count(html, pageSpec) { const j = await this.layout(html, pageSpec); return j.pages.length + (j.cover ? 1 : 0); },

  /** How tall each text box comes out, which Word has to be told. */
  async boxes(html, pageSpec) { return (await this.layout(html, pageSpec)).boxes || new Map(); },

  /** Which page everything lands on: each heading, for the contents, and whatever is pointed at. */
  async places(html, pageSpec) {
    const job = await this.layout(html, pageSpec);
    const no = i => DocHtml.pageNo(job.page, i);
    return { heads: job.at.map(a => no(a?.page ?? 0)), ids: new Map([...job.where].map(([id, a]) => [id, no(a.page)])), figs: job.figs.map((_, i) => no(job.where.get(`fg:${i}`)?.page ?? 0)), lost: job.lost };
  },

  async layout(html, pageSpec, share = null) {
    share ||= await this.share();
    const page = DocHtml.page(pageSpec), turned = DocHtml.turned(pageSpec);
    const job = { ...share, page, type: DocHtml.type(page), annots: [], where: new Map() };
    const dom = document.implementation.createHTMLDocument('');
    dom.body.innerHTML = DocHtml.clean(html);
    DocTrack.final(dom.body);                              // a deleted word is never printed
    job.lost = DocRefs.sync(dom.body); DocCite.sync(dom.body, page);

    await this.wantFonts(share, dom, page);
    for (const el of dom.querySelectorAll('img')) await this.loadImage(job, el.getAttribute('src'));
    const parts = DocHtml.sections(dom.body).map(s => ({ ...s, page: s.turn ? turned : page }));
    if (page.cover) job.cover = await DocCover.pdfPlan(job, { ...page, ...(({ w, h }) => ({ w, h }))(parts[0].page) });
    if (page.letterhead?.name || page.letterhead?.logo) job.head = await this.letterhead({ ...job, page: parts[0].page }, page.letterhead);

    /* A table of contents needs page numbers that depend on how long the table
       of contents is. Going round until they stop moving settles it; it takes
       two goes, or three when the contents spill onto another page. */
    job.heads = DocHtml.heads(dom.body); job.at = [];
    job.figs = DocFigs.all(dom.body); job.figs.forEach((n, i) => n.setAttribute('data-fg', i));
    job.notes = [...dom.querySelectorAll('sup.fn')].map(n => n.getAttribute('data-note'));
    job.ends = page.notesAt === 'end';
    const moves = dom.querySelector('ol.toc:not(.refs),.xr[data-as="page"]');
    for (let go = 0; go < 4; go++) {
      const secs = parts.map((s, i) => {
        const width = DocHtml.colWidth(s.page.tw, s.cols);
        job.grow = page.tw / width;                        // words in a shape keep their size in a narrow column, and on a wide page
        job.now = s.page;
        return { cols: s.cols, page: s.page, width, lines: this.blocks(job, dom.body, width, { font: page.font, top: true, kids: s.kids, lead: i > 0 }) };
      });
      if (job.ends && job.notes.length) {                // after the last words, under a short line
        const { lines, width } = secs[secs.length - 1];
        lines.push({ h: 18, gap: true, draw() {} }, { h: 9, keep: true, draw: (p, x, y) => p.drawLine({ start: { x, y }, end: { x: x + Math.min(130, width), y }, thickness: .6, color: this.colour('#8a9a97') }) },
          ...job.notes.flatMap((_, i) => this.noteLines(job, i, width).map(l => ({ h: l.h, draw: l.draw }))));
      }
      job.now = null;
      job.pages = this.paginate(job, secs, job.head?.h || 0);
      const say = () => [...job.at.map(a => a?.page), ...[...job.where].map(([k, a]) => k + a.page)].join(), was = say();
      job.at = []; job.where.clear();
      job.pages.forEach((ls, n) => { for (const l of ls) { if (l.head !== undefined) job.at[l.head] = { page: n, y: l.y }; for (const id of l.ids || []) if (!job.where.has(id)) job.where.set(id, { page: n, y: l.y }); } });
      if (!moves || was === say()) break;
      DocRefs.sync(dom.body, new Map([...job.where].map(([id, a]) => [id, DocHtml.pageNo(page, a.page)])));
    }
    return job;
  },

  /** Name, address and logo across the top of the first page. */
  async letterhead(job, l) {
    const { page } = job, W = page.tw, mid = l.align === 'center';
    let logo = null;
    if (l.logo) {
      await this.loadImage(job, l.logo);
      const im = job.images.get(l.logo);
      if (!im.bad) { const k = Math.min(130 / im.w, 50 / im.h); logo = { im, w: im.w * k, h: im.h * k }; }
    }
    const side = logo && !mid ? logo.w + 14 : 0;
    const colour = DocHtml.hex(l.colour) || '#0b6157';
    const lines = [
      ...(l.name ? this.wrap(job, [{ text: l.name, size: 17, b: true, font: page.font, color: colour }], W - side, 1.25) : []),
      ...DocHtml.headLines(l).flatMap(t => this.wrap(job, [{ text: t, size: 9, font: page.font, color: '#44524f' }], W - side, 1.4))
    ];
    const text = lines.reduce((a, b) => a + b.h, 0);
    const body = mid ? text + (logo ? logo.h + 6 : 0) : Math.max(text, logo?.h || 0);
    return {
      h: body + 28,
      draw: (p, x, y) => {
        if (logo?.im.pdf) p.drawImage(logo.im.pdf, { x: mid ? x + (W - logo.w) / 2 : x, y: mid ? y - logo.h : y - (body + logo.h) / 2, width: logo.w, height: logo.h });
        let cy = mid ? y - (logo ? logo.h + 6 : 0) : y - (body - text) / 2;
        for (const line of lines) { this.drawLine(job, p, line, x + side, cy, W - side, mid ? 'center' : 'left'); cy -= line.h; }
        p.drawRectangle({ x, y: y - body - 11, width: W, height: 1.6, color: this.colour(colour) });
      }
    };
  },

  async loadFonts(job) {
    const { StandardFonts: F } = PdfOps.lib;
    const names = {
      sans:  [F.Helvetica, F.HelveticaBold, F.HelveticaOblique, F.HelveticaBoldOblique],
      serif: [F.TimesRoman, F.TimesRomanBold, F.TimesRomanItalic, F.TimesRomanBoldItalic],
      mono:  [F.Courier, F.CourierBold, F.CourierOblique, F.CourierBoldOblique]
    };
    for (const [k, list] of Object.entries(names)) {
      job.fonts[k] = await Promise.all(list.map(n => job.doc.embedFont(n)));
    }
  },

  /** The styles this document uses that are not in every PDF reader already. */
  async wantFonts(share, dom, page) {
    const keys = new Set([page.font, ...Object.values(page.type || {}).map(t => t.font).filter(Boolean), ...[...dom.querySelectorAll('[style*="font-family"]')].map(e => DocHtml.fontKey(e.style.fontFamily))]);
    const text = dom.body.textContent + dom.body.innerHTML.replace(/<img[^>]*>/g, '') + page.header + page.footer + JSON.stringify([page.first, page.even, { ...page.letterhead, logo: '' }, { ...page.cover, logo: '' }]);
    await Promise.all([...keys].filter(k => DocFonts.OWN[k]).map(async k => {
      try {
        const [f] = await Promise.all([share.fonts[k] || DocFonts.pdf(share.doc, k), DocFonts.ready(k, text)]);
        share.fonts[k] ||= f;
      } catch (err) {                                    // not kept on this device yet, and no way to fetch it
        console.warn('That font could not be read', err);
        share.fonts[k] = share.fonts[/serif$/.test(DocHtml.FONTS[k].css) && !/sans-serif$/.test(DocHtml.FONTS[k].css) ? 'serif' : 'sans'];
      }
    }));
  },

  async loadImage(job, src) {
    if (!src || job.images.has(src)) return;
    const rec = { w: 1, h: 1, data: src };
    job.images.set(src, rec);
    try {
      const img = await DocHtml.loaded(src);
      rec.w = img.naturalWidth || 1; rec.h = img.naturalHeight || 1;
      // PDF holds JPEG and PNG. Anything else is redrawn as PNG.
      if (!/^data:image\/(png|jpe?g)/i.test(src)) {
        const c = document.createElement('canvas');
        c.width = rec.w; c.height = rec.h;
        c.getContext('2d').drawImage(img, 0, 0);
        rec.data = c.toDataURL('image/png');
      }
    } catch { rec.bad = true; }
  },

  /* ---------- measuring ---------- */
  font(job, r) { return job.fonts[r.font || 'sans'][(r.b ? 1 : 0) + (r.i ? 2 : 0)]; },

  /** Latin words, in a font the reader has or in one that goes with the file. */
  say(job, p, r, text, x, y, size = r.size, colour = r.color) {
    const font = this.font(job, r);
    if (font.own) DocFonts.write(p, font, text, x, y, size, this.colour(colour));
    else p.drawText(text, { x, y, size, font, color: this.colour(colour) });
  },

  /* Letter by letter, with no kerning. pdf-lib counts kerning when it measures
     and ignores it when it draws, and the gap showed in underlines. */
  latinWidth(job, r, text) {
    const key = (r.font || 'sans') + (r.b ? 1 : 0) + (r.i ? 2 : 0);
    const cache = job.widths[key] || (job.widths[key] = {});
    const f = this.font(job, r);
    let w = 0;
    for (const ch of text) w += cache[ch] ?? (cache[ch] = f.widthOfTextAtSize(ch, 1000) / 1000);
    return w * r.size;
  },

  cssFont(r, px) {
    return `${r.i ? 'italic ' : ''}${r.b ? '700 ' : ''}${px}px ${DocHtml.FONTS[r.font || 'sans'].css}`;
  },

  measureOther(r, text) {
    if (!this.ctx) this.ctx = document.createElement('canvas').getContext('2d');
    this.ctx.font = this.cssFont(r, r.size * this.SCALE);
    return this.ctx.measureText(text).width / this.SCALE;
  },

  width(job, r, part) { return part.latin ? this.latinWidth(job, r, part.t) : this.measureOther(r, part.t); },

  /** A word split where the script changes, so "₹500" is a picture then text. */
  parts(text, font) {
    const out = [];
    for (const ch of text) {
      const latin = this.LATIN.test(ch) && !(font.own && !font.face.has.has(ch)), last = out[out.length - 1];
      if (last && last.latin === latin) last.t += ch; else out.push({ t: ch, latin });
    }
    return out;
  },

  /** One phone-drawn piece of text, shared between every place it appears. */
  glyph(job, r, text) {
    const key = [text, r.font, r.b, r.i, r.size, r.color].join('|');
    let g = job.glyphs.get(key);
    if (g) return g;
    const px = r.size * this.SCALE, w = this.measureOther(r, text), m = this.ctx.measureText(text);
    const c = document.createElement('canvas');
    // Room for what a tall or a sweeping font draws outside its own line.
    const pad = Math.ceil(Math.max(px * .15, m.actualBoundingBoxLeft + 2, m.actualBoundingBoxRight - w * this.SCALE + 2));
    const up = Math.ceil(Math.max(px * 1.25, m.actualBoundingBoxAscent + 2)), down = Math.ceil(Math.max(px * .6, m.actualBoundingBoxDescent + 2));
    c.width = Math.ceil(w * this.SCALE) + pad * 2; c.height = up + down;
    // Kept in memory, not on the graphics chip: reading back a page of words from
    // there took seconds.
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = this.cssFont(r, px); x.fillStyle = r.color || '#111111';
    x.fillText(text, pad, up);
    g = { canvas: c, color: r.color || '#111111', dx: -pad / this.SCALE, dy: -down / this.SCALE, w: c.width / this.SCALE, h: c.height / this.SCALE };
    job.glyphs.set(key, g);
    return g;
  },

  /**
   * A drawn word is one colour, so only its shape is stored: a grey picture of
   * it, laid over a single dot of that colour. A quarter of the work of a full
   * picture, which a page of Hindi or Telugu needs a hundred of. Emoji have
   * colours of their own and answer null.
   */
  shape(doc, g) {
    const { width, height } = g.canvas, d = g.canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const rgb = [1, 3, 5].map(i => parseInt(g.color.slice(i, i + 2), 16)), a = new Uint8Array(width * height);
    if (rgb.some(Number.isNaN)) return null;
    for (let i = 0, k = 0; i < a.length; i++, k += 4) {
      a[i] = d[k + 3];
      if (a[i] > 200 && Math.abs(d[k] - rgb[0]) + Math.abs(d[k + 1] - rgb[1]) + Math.abs(d[k + 2] - rgb[2]) > 24) return null;
    }
    const kind = { Type: 'XObject', Subtype: 'Image', BitsPerComponent: 8 }, c = doc.context;
    const mask = c.register(c.flateStream(a, { ...kind, ColorSpace: 'DeviceGray', Width: width, Height: height }));
    return c.register(c.stream(new Uint8Array(rgb), { ...kind, ColorSpace: 'DeviceRGB', Width: 1, Height: 1, SMask: mask }));
  },

  /* ---------- inline text to lines ---------- */

  /** The styled runs inside one block. */
  runs(node, base) {
    const out = [];
    const walk = (n, f) => {
      if (n.nodeType === 3) { if (n.nodeValue) out.push({ ...f, text: n.nodeValue }); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') { out.push({ ...f, br: true }); return; }
      if (tag === 'img') { out.push({ ...f, img: n.getAttribute('src'), pct: parseFloat(n.style.width) || 100 }); return; }
      if (n.classList.contains('shp')) { out.push({ ...f, shp: DocShape.read(n) }); return; }
      if (n.classList.contains('tb')) { out.push({ ...f, tab: DocTab.read(n) }); return; }
      if (n.classList.contains('eq')) { out.push({ ...f, eq: n.getAttribute('data-m'), big: DocMath.alone(n) }); return; }
      if (/^(ul|ol|table)$/.test(tag)) return;             // laid out on its own
      const g = { ...f };
      if (n.classList.contains('fn')) { out.push({ ...f, text: n.textContent, note: n.textContent - 1, rise: .36 * f.size, size: f.size * .66, u: false, s: false }); return; }
      if (n.classList.contains('xr')) { out.push({ ...f, text: n.textContent, id: n.getAttribute('data-id'), fig: n.getAttribute('data-fg'), to: n.getAttribute('data-to') }); return; }
      if (tag === 'b') g.b = true;
      if (tag === 'i') g.i = !f.quote;                       // italic inside a quote stands out upright
      if (tag === 'u') g.u = true;
      if (tag === 's') g.s = true;
      if (tag === 'sup' || tag === 'sub') { g.rise = (tag === 'sup' ? .36 : -.16) * f.size; g.size = f.size * .66; }
      if (tag === 'a' && n.getAttribute('href')) { g.link = n.getAttribute('href'); g.color = '#0b6157'; g.u = true; }
      const s = n.style;
      if (s.color) g.color = DocHtml.hex(s.color) || g.color;
      if (s.backgroundColor) g.bg = DocHtml.hex(s.backgroundColor);
      if (s.fontSize) g.size = DocHtml.pt(s.fontSize) || g.size;
      if (s.fontFamily) g.font = DocHtml.fontKey(s.fontFamily) || g.font;
      for (const c of n.childNodes) walk(c, g);
    };
    for (const c of node.childNodes) walk(c, base);
    // The <br> a browser keeps at the end of a block is not a line of its own.
    if (out.length > 1 && out[out.length - 1].br) out.pop();
    return out;
  },

  /** `dent` is { n, w }: the first n lines are w shorter, to go round a tall first letter. */
  wrap(job, runs, width, lh, pre = false, dent = null) {
    const lines = [], full = width;
    let line = null;
    const start = () => { width = full - (dent && lines.length < dent.n ? dent.w : 0); line = { items: [], w: 0, size: 0, tall: 0 }; };
    const end = hard => { this.trim(line); line.hard = hard; lines.push(line); start(); };
    const put = it => {
      if (it.latin === false) this.glyph(job, it.r, it.t);
      line.items.push(it); line.w += it.w;
      line.size = Math.max(line.size, it.r.size);
      if (it.h) line.tall = Math.max(line.tall, it.h);
    };
    start();

    for (const r of runs) {
      if (r.hang) { put({ r, t: '', latin: true, w: -r.hang }); continue; }      // the first line starts further left
      if (r.br) { line.size = Math.max(line.size, r.size); end(true); continue; }
      if (r.tab) { const w = r.size * .7; if (line.w + w > width) end(false); put({ r, tab: r.tab, w }); continue; }
      if (r.img) {
        const im = job.images.get(r.img);
        if (!im || im.bad) continue;
        const w = Math.min(width, width * r.pct / 100);
        const maxH = (job.now || job.page).th * .92;
        const k = Math.min(w / im.w, maxH / im.h);
        if (line.items.length && line.w + im.w * k > width) end(false);
        put({ im, r, w: im.w * k, h: im.h * k });
        continue;
      }
      if (r.shp) {
        const w = Math.min(width, width * r.shp.w / 100), h = w * r.shp.h / 100, k = Math.min(1, (job.now || job.page).th * .92 / h);
        if (line.items.length && line.w + w * k > width + .01) end(false);
        put({ shp: r.shp, said: DocShape.words(job, r.shp, w * k, h * k), r, w: w * k, h: h * k });
        continue;
      }
      if (r.eq) {
        const eq = DocMath.fit(job, r, r.eq, r.big, width);
        // The comma after an equation stays with it.
        if (line.items.length && line.w + eq.w > width) end(false);
        put({ eq, r, w: eq.w });
        continue;
      }
      const chunks = pre
        ? r.text.split(/(\n)/)
        : r.text.split(/([ \t\n]+)/);
      for (const chunk of chunks) {
        if (!chunk) continue;
        if (chunk === '\n' && pre) { line.size = Math.max(line.size, r.size); end(true); continue; }
        if (!pre && /^[ \t\n]+$/.test(chunk)) {
          if (line.items.length) put({ r, space: true, t: ' ', latin: true, w: this.latinWidth(job, r, ' ') });
          continue;
        }
        const parts = this.parts(pre ? chunk.replace(/\t/g, '    ') : chunk, this.font(job, r));
        let total = 0;
        for (const p of parts) { p.w = this.width(job, r, p); total += p.w; }
        // A word can arrive in pieces ("bo" + bold "ld"); only a space is a place to break.
        if (line.items.length && line.w + total > width) {
          let k = line.items.length;
          while (k > 0 && !line.items[k - 1].space) k--;
          const carry = k > 0 ? line.items.splice(k) : [];
          const cw = carry.reduce((a, b) => a + b.w, 0);
          line.w -= cw;
          if (line.items.length) { end(false); carry.forEach(put); }
          else carry.forEach(put);
        }
        for (const p of parts) {
          if (line.w + p.w <= width + .01) { put({ r, t: p.t, latin: p.latin, w: p.w }); continue; }
          // Longer than a whole line, like a web address: break inside it.
          const chars = typeof Intl !== 'undefined' && Intl.Segmenter
            ? [...new Intl.Segmenter().segment(p.t)].map(s => s.segment) : [...p.t];
          let buf = '';
          for (const ch of chars) {
            const w = this.width(job, r, { t: buf + ch, latin: p.latin });
            if (line.w + w > width && (buf || line.items.length)) {
              if (buf) put({ r, t: buf, latin: p.latin, w: this.width(job, r, { t: buf, latin: p.latin }) });
              end(false); buf = ch;
            } else buf += ch;
          }
          if (buf) put({ r, t: buf, latin: p.latin, w: this.width(job, r, { t: buf, latin: p.latin }) });
        }
      }
    }
    if (line.items.length || !lines.length) { this.trim(line); lines.push(line); }
    lines[lines.length - 1].hard = true;
    const fallback = runs[0]?.size || 11;
    for (const l of lines) {
      if (l.items.some(i => i.tab)) { DocTab.fit(l, dent && lines.indexOf(l) < dent.n ? full - dent.w : full); l.hard = true; }
      l.size = l.size || fallback;
      l.h = Math.max(l.size * lh, l.tall ? l.tall + 4 : 0);
      // Shapes in a row line up by their middles, and so do words beside them.
      l.mid = l.items.some(i => i.shp);
      l.base = l.tall && !l.mid ? l.h - 2 : (l.h - l.size) / 2 + l.size * .8;   // baseline, from the top
      const eqs = l.items.filter(i => i.eq);
      if (eqs.length) {                                    // room above and below for a tall equation
        const up = Math.max(0, Math.max(...eqs.map(i => i.eq.u)) + 2 - l.base), down = Math.max(0, Math.max(...eqs.map(i => i.eq.d)) + 2 - (l.h - l.base));
        l.base += up; l.h += up + down;
      }
    }
    return lines;
  },

  /**
   * A first letter three lines tall, standing on the third line. Its top is
   * level with the capitals of the first one.
   */
  dropped(job, r, lh, width, cap, n = 3) {
    const h = r.size * lh, base = (h - r.size) / 2 + r.size * .8;
    const big = { ...r, size: ((n - 1) * h + r.size * .72) / cap, u: false, s: false, bg: null };
    const line = this.wrap(job, [big], 1e4, 1)[0], w = line.w + r.size * .35;
    return w > width * .6 ? null : { n, w, size: big.size, draw: (p, x, y) => this.drawLine(job, p, line, x, y - (n - 1) * h - base + line.base, line.w) };
  },

  trim(line) {
    while (line.items.length && line.items[line.items.length - 1].space) line.w -= line.items.pop().w;
  },

  colour(hex) {
    const n = parseInt((DocHtml.hex(hex) || '#111111').slice(1), 16);
    return PdfOps.lib.rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  },

  /** A word drawn by the phone's own fonts, put where it belongs, with the word itself behind it. */
  stamp(job, p, r, text, x, y, w) {
    const g = this.glyph(job, r, text), at = { x: x + g.dx, y: y + g.dy, width: g.w, height: g.h };
    if (g.png) p.drawImage(g.png, at);
    else if (g.mask) {
      const L = PdfOps.lib;
      p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(at.width, 0, 0, at.height, at.x, at.y), L.drawObject(p.node.newXObject('Word', g.mask)), L.popGraphicsState());
    }
    PdfWords.put(job.doc, p, text, x, y, r.size, w);
  },

  /** yTop is the top of the line, in PDF space, where up is bigger. */
  drawLine(job, p, line, x, yTop, width, align = 'left') {
    if (line.items.some(i => i.tab)) align = 'left';
    const slack = width - line.w;
    const gaps = line.items.filter(i => i.space).length;
    const stretch = align === 'justify' && !line.hard && gaps ? slack / gaps : 0;
    let cx = x + (align === 'center' ? slack / 2 : align === 'right' ? slack : 0);
    const y = yTop - line.base;

    // Highlights first, so a neighbour's colour never covers a letter.
    let hx = cx;
    for (const it of line.items) {
      const w = it.w + (it.space ? stretch : 0);
      if (it.r.bg && !it.im && !it.shp && !it.eq) p.drawRectangle({ x: hx, y: y - it.r.size * .22, width: w + .3, height: it.r.size * 1.16, color: this.colour(it.r.bg) });
      hx += w;
    }

    // Neighbouring letters in one style go down as one string: smaller, and it selects as a sentence.
    let run = null;
    const flush = () => {
      if (run?.t) this.say(job, p, run.r, run.t, run.x, y + (run.r.rise || 0));
      run = null;
    };
    for (const it of line.items) {
      const w = it.w + (it.space ? stretch : 0);
      if (it.tab) {
        flush();
        DocTab.pdf(job, p, it, cx, y);
      } else if (it.shp) {
        flush();
        DocShape.pdf(job, p, it.shp, cx, yTop - (line.h - it.h) / 2, it.w, it.h, it.said);
      } else if (it.eq) {
        flush();
        DocMath.pdf(job, p, it.eq, cx, y, it.r.color);
      } else if (it.im) {
        flush();
        if (it.im.pdf) p.drawImage(it.im.pdf, { x: cx, y: line.mid ? yTop - (line.h + it.h) / 2 : y, width: it.w, height: it.h });
      } else if (it.latin) {
        if (run && run.r === it.r && !stretch) run.t += it.t;
        else { flush(); run = { r: it.r, t: it.t, x: cx }; }
        if (stretch && it.space) flush();
      } else {
        flush();
        this.stamp(job, p, it.r, it.t, cx, y + (it.r.rise || 0), it.w);
      }
      if (!it.im && !it.shp && !it.eq) {
        const rule = dy => p.drawLine({ start: { x: cx, y: y + dy }, end: { x: cx + w, y: y + dy }, thickness: Math.max(.5, it.r.size * .055), color: this.colour(it.r.color) });
        if (it.r.u) rule(-it.r.size * .13);
        if (it.r.s) rule(it.r.size * .27);
        if (it.r.to && job.where?.has(it.r.to)) job.annots.push({ to: job.where.get(it.r.to), rect: [cx, y - it.r.size * .2, cx + w, y + it.r.size * .9] });
        if (it.r.link) job.annots.push({ url: it.r.link, rect: [cx, y - it.r.size * .2, cx + w, y + it.r.size * .9] });
      }
      cx += w;
    }
    flush();
  },

  /* ---------- blocks to lines ---------- */

  /**
   * Every block in `parent` as a flat list of lines, each { h, draw, keep }.
   * `keep` holds a line to the next one: a heading to its paragraph, and no
   * paragraph leaves one line alone at the foot or top of a page.
   */
  blocks(job, parent, width, ctx, depth = 0) {
    const out = [];
    // Two gaps that meet become the larger one, as they do on screen and in Word.
    const gap = h => {
      const last = out.findLast(l => !l.free);           // something loose takes no room
      if (last?.gap) last.h = Math.max(last.h, h);
      else if (h > 0 && (last || ctx.lead)) out.push({ h, gap: true, draw() {} });
    };

    const para = (node, kind, { x = 0, marker = null, last = false, hang = 0 } = {}) => {
      const t = (job.type || DOC_TYPE)[kind], quote = kind === 'blockquote', pre = kind === 'pre';
      const indent = x + DocHtml.pt(node.style?.marginLeft);
      const inset = quote ? 14 : pre ? 9 : 0;
      const w = Math.max(Math.min(40, width), width - indent - inset - (pre ? 9 : 0)); // a narrow column is as wide as it is, or its words stand outside it
      const base = { size: ctx.size && kind === 'p' ? ctx.size : t.size, font: t.font || ctx.font, b: t.bold || ctx.b, i: t.italic, quote, color: (!ctx.ink && t.color) || ctx.ink || '#111111' };
      const lh = parseFloat(node.style?.lineHeight) || t.lh;
      const align = node.style?.textAlign || ctx.align || t.align || 'left';
      const cut = kind === 'p' && node.classList?.contains('drop') && DocHtml.initial(node);
      const runs = this.runs(cut ? cut.rest : node, base);
      const drop = cut && this.dropped(job, { ...(runs[0] || base), text: cut.text }, lh, w, cut.cap);
      const lines = this.wrap(job, hang ? [{ ...base, hang }, ...runs] : runs, w, lh, pre, drop);
      if (drop && lines.length < drop.n) lines[lines.length - 1].under = drop.n * base.size * lh - lines.reduce((a, l) => a + l.h, 0);
      const space = (k, d) => node.style?.[k] ? DocHtml.pt(node.style[k]) : d;
      const head = ctx.top ? job.heads.indexOf(node) : -1;
      // A picture and its caption stay together, and so do a table and the caption over it.
      const named = node.nextElementSibling?.matches('p.caption') || (kind === 'caption' && node.nextElementSibling?.tagName === 'TABLE');
      const id = /^h[1-3]$/.test(kind) ? node.getAttribute('data-id') : hang && node.getAttribute('data-to'), ids = (l, i) => [...(id && !i ? [id] : []), ...l.items.flatMap(it => [...(it.r.id ? [it.r.id] : []), ...(it.r.fig ? [`fg:${it.r.fig}`] : [])])];
      gap(space('marginTop', t.before));
      lines.forEach((l, i) => out.push({
        h: l.h + (l.under > 0 ? l.under : 0) + (pre ? (i === 0 ? 6 : 0) + (i === lines.length - 1 ? 6 : 0) : 0), ...(ctx.top ? { no: l.base + (pre && !i ? 6 : 0) } : {}),
        notes: l.items.filter(it => it.r.note >= 0).map(it => it.r.note), ids: ids(l, i),
        keep: named || /^(h1|h2|h3|title)$/.test(kind) || (lines.length > 2 && (i === 0 || i === lines.length - 2)) || Boolean(drop && i < Math.min(drop.n, lines.length) - 1),
        ...(head >= 0 && i === 0 ? { head } : {}),
        draw: (p, px, py) => {
          const left = px + indent;
          const hh = l.h + (pre ? (i === 0 ? 6 : 0) + (i === lines.length - 1 ? 6 : 0) : 0);
          if (pre) p.drawRectangle({ x: left, y: py - hh, width: w + 18, height: hh + .4, color: this.colour('#eef3f2') });
          if (quote) p.drawRectangle({ x: left, y: py - hh, width: 2.5, height: hh + .4, color: this.colour('#0b6157') });
          if (marker && i === 0) marker(p, left, py, l, base);
          if (drop && !i) drop.draw(p, left, py);
          const dent = drop && i < drop.n ? drop.w : 0;
          this.drawLine(job, p, l, left + inset + dent, py - (pre && i === 0 ? 6 : 0), w - dent, align);
        }
      }));
      gap(last ? 0 : space('marginBottom', t.after));
    };

    const list = (node, level) => {
      const ordered = node.tagName === 'OL', todo = node.classList.contains('todo'), style = ordered && DocHtml.numbers(node);
      const x = 20 * (level + 1);
      let n = parseInt(node.getAttribute('start'), 10) || 1;
      for (const li of node.children) {
        if (li.tagName !== 'LI') { if (/^(UL|OL)$/.test(li.tagName)) list(li, level + 1); continue; }
        const num = n++, done = li.hasAttribute('data-done');
        para(li, 'li', {
          x, marker: (p, left, py, l, base) => {
            const y = py - l.base, s = l.size;
            const ink = this.colour(ctx.ink || '#111111'), green = this.colour('#0b6157');
            if (todo) {
              const b = s * .82, bx = left - b - 6, by = y - s * .1;
              p.drawRectangle({ x: bx, y: by, width: b, height: b, borderWidth: .9, borderColor: green, ...(done ? { color: green } : {}) });
              if (done) {
                const white = this.colour('#ffffff');
                p.drawLine({ start: { x: bx + b * .2, y: by + b * .5 }, end: { x: bx + b * .42, y: by + b * .26 }, thickness: 1.2, color: white });
                p.drawLine({ start: { x: bx + b * .42, y: by + b * .26 }, end: { x: bx + b * .82, y: by + b * .76 }, thickness: 1.2, color: white });
              }
            } else if (ordered) {
              const label = `${DocHtml.label(num, style)}.`;
              const r = { ...base, size: s }, w = this.latinWidth(job, r, label);
              this.say(job, p, r, label, left - w - 6, y, s, ctx.ink || '#111111');
            } else {
              const cy = y + s * .3, cx = left - 10;
              if (level % 3 === 0) p.drawCircle({ x: cx, y: cy, size: s * .16, color: ink });
              else if (level % 3 === 1) p.drawCircle({ x: cx, y: cy, size: s * .15, borderWidth: .8, borderColor: ink });
              else p.drawRectangle({ x: cx - s * .13, y: cy - s * .13, width: s * .26, height: s * .26, color: ink });
            }
          }
        });
        for (const sub of li.children) if (/^(UL|OL)$/.test(sub.tagName)) list(sub, level + 1);
      }
    };

    /* Written from the headings themselves, so it is right even when the words
       were changed after it was put in. */
    const contents = label => {
      gap(4);
      const r = { size: 11, font: ctx.font, color: '#111111' };
      const all = label ? DocFigs.list(parent.ownerDocument.body, label).map(f => ({ lv: 1, text: f.text, at: job.where.get(`fg:${f.el.getAttribute('data-fg')}`) })) : job.heads.map((h, i) => ({ lv: +h.tagName[1], b: h.tagName === 'H1', text: DocHtml.headText(h), at: job.at[i] }));
      all.forEach(f => {
        const x = 16 * (f.lv - 1), room = width - x - 34;
        const lines = this.wrap(job, [{ ...r, b: f.b, text: f.text }], room, 1.6);
        const num = String(DocHtml.pageNo(job.page, f.at?.page ?? 0)), nw = this.latinWidth(job, r, num);
        lines.forEach((l, k) => out.push({
          h: l.h, ...(ctx.top ? { no: l.base } : {}), draw: (p, px, py) => {
            this.drawLine(job, p, l, px + x, py, room);
            const y = py - l.base, end = px + width;
            if (k === lines.length - 1) {
              const dot = this.latinWidth(job, r, '.') * 1.9, from = px + x + l.w + 6;
              for (let d = end - nw - 6; d > from; d -= dot) this.say(job, p, r, '.', d, y, r.size, '#8a9a97');
              this.say(job, p, r, num, end - nw, y);
            }
            if (f.at) job.annots.push({ to: f.at, rect: [px + x, y - 4, end, y + 11] });
          }
        }));
      });
    };

    for (const node of ctx.kids || parent.children) {
      const tag = node.tagName.toLowerCase();
      if (node.classList.contains('refs')) { for (const li of node.querySelectorAll(':scope > li[data-to]')) para(li, 'li', { x: DocCite.HANG, hang: DocCite.HANG }); gap(12); }
      else if (node.classList.contains('toc')) { contents(node.matches('.figs') && node.getAttribute('data-l')); gap(12); }
      else if (node.matches('p.free')) {
        const s = DocShape.read(node.querySelector('.shp')), w = width * s.w / 100, h = w * s.h / 100, said = DocShape.words(job, s, w, h);
        out.push(DocShape.loose(job, s, w, h, width, (p, x, y) => DocShape.pdf(job, p, s, x, y, w, h, said)));
      } else if (node.matches('table.bx.free')) {
        const s = DocShape.read(node), bands = this.table(job, node, width, ctx), h = bands.reduce((a, b) => a + b.h, 0);
        out.push(Object.assign(DocShape.loose(job, s, width * s.w / 100, h, width, (p, x, y) => { for (const b of bands) { b.draw(p, x, y); y -= b.h; } }, bands.flatMap(b => b.notes)), { ids: bands.flatMap(b => b.ids) }));
      }
      else if (tag === 'ul' || tag === 'ol') { list(node, depth); gap(6); }
      else if (tag === 'table') { const sc = node.hasAttribute('data-sc'); if (!sc) gap(4); out.push(...this.table(job, node, width, ctx)); if (!sc) gap(12); }
      else if (tag === 'hr') {
        if (node.matches('.pb,.cb')) out.push({ h: 0, br: true, col: node.classList.contains('cb'), draw() {} });
        else out.push({ h: 20, draw: (p, x, y) => p.drawLine({ start: { x, y: y - 10 }, end: { x: x + width, y: y - 10 }, thickness: .8, color: this.colour('#b9c7c4') }) });
      } else if (DOC_TYPE[tag]) {
        para(node, node.classList.contains('title') ? 'title' : node.classList.contains('subtitle') ? 'subtitle' : node.classList.contains('caption') ? 'caption' : tag);
      }
    }
    return out;
  },

  /**
   * A table as bands. A band is one row, or several that a merged cell ties
   * together, and it knows how to cut itself in two at the foot of a page.
   */
  table(job, node, width, ctx) {
    const bx = node.matches('.bx') ? DocShape.read(node) : null;
    const g = DocHtml.grid(node), plain = node.classList.contains('plain'), sc = !bx && node.hasAttribute('data-sc') ? g.trs.map(r => +r.getAttribute('data-h') || 0) : null, padX = bx ? 8 : sc ? plain ? 0 : 3 : 6, padY = bx ? 7 : sc ? plain ? 0 : 1.5 : 5;
    const from = bx && !bx.free ? width * (1 - bx.w / 100) * ({ center: .5, right: 1 }[bx.at] || 0) : 0;
    if (bx) width *= bx.w / 100;
    const edge = [0];
    for (const w of DocHtml.widths(node, g.cols)) edge.push(edge[edge.length - 1] + w * width);

    const cells = [...g.pos].map(([td, at]) => {
      const head = td.tagName === 'TH', look = DocDesign.look(node, g, td);
      const cell = { r: at.r, rs: at.rs, x: edge[at.c], w: edge[Math.min(g.cols, at.c + at.cs)] - edge[at.c], fill: look ? look.fill : DocHtml.hex(td.style.backgroundColor) || (head ? '#e3efec' : ''), edge: look?.edge || (td.hasAttribute('data-nb') ? {} : undefined) };
      // A cell holds either loose text or blocks. Text is given a paragraph.
      let host = td;
      if (![...td.children].some(k => k.matches('p,h1,h2,h3,ul,ol,blockquote,pre'))) {
        host = td.ownerDocument.createElement('div');
        const q = td.ownerDocument.createElement('p');
        for (const n of td.childNodes) q.append(n.cloneNode(true));
        host.append(q);
      }
      cell.lines = this.blocks(job, host, Math.max(12, cell.w - padX * 2), { ...ctx, top: false, kids: null, lead: Boolean(sc), size: bx ? 0 : 10, ink: bx ? DocShape.on(bx.fill).replace('#111111', '') : look?.ink || ctx.ink, b: look ? look.bold : head || td.hasAttribute('data-sum'), align: td.style.textAlign });
      while (cell.lines.length && cell.lines[cell.lines.length - 1].gap) cell.lines.pop();
      return cell;
    });
    // Rows that came up short still get their boxes.
    g.at.forEach((row, r) => { for (let c = 0; c < g.cols; c++) if (!row[c]) cells.push({ r, rs: 1, x: edge[c], w: edge[c + 1] - edge[c], fill: '', lines: [] }); });

    const tall = c => c.lines.reduce((a, l) => a + l.h, 0) + padY * 2;
    const band = (list, n, head, from0 = 0) => {
      const hs = Array.from({ length: n }, (_, i) => sc ? sc[from0 + i] || 4 : 22);
      for (const c of list) if (c.rs === 1) hs[c.r] = Math.max(hs[c.r], tall(c));
      // What a merged cell still needs is given to the last row it covers.
      for (const c of list) {
        if (c.rs === 1) continue;
        const have = hs.slice(c.r, c.r + c.rs).reduce((a, b) => a + b, 0);
        if (tall(c) > have) hs[c.r + c.rs - 1] += tall(c) - have;
      }
      const top = [0]; for (const h of hs) top.push(top[top.length - 1] + h);
      const size = c => top[Math.min(n, c.r + c.rs)] - top[c.r];
      return {
        h: top[n], head, keep: head, notes: list.flatMap(c => c.lines.flatMap(l => l.notes || [])).sort((a, b) => a - b), ids: list.flatMap(c => c.lines.flatMap(l => l.ids || [])),
        draw: (p, x, y) => {
          for (const c of list) {
            const cy = y - top[c.r], h = size(c);
            if (bx) DocShape.panel(p, bx, x + from, cy, c.w, h); else if (c.edge) { if (c.fill) p.drawRectangle({ x: x + c.x, y: cy - h, width: c.w, height: h, color: this.colour(c.fill) }); } else
            if (!plain || c.fill) p.drawRectangle({ x: x + c.x, y: cy - h, width: c.w, height: h, ...(plain ? {} : { borderWidth: .6, borderColor: this.colour(sc ? '#5f6b69' : '#a9b9b6') }), ...(c.fill ? { color: this.colour(c.fill) } : {}) });
            let ly = cy - padY;
            for (const l of c.lines) { l.draw(p, x + from + c.x + padX, ly); ly -= l.h; }
          }
          // The lines of a design go on last, or the next cell's colour would cover half of them.
          for (const c of list) for (const [k, e] of Object.entries(c.edge || {})) {
            const X = x + c.x, Y = y - top[c.r], B = Y - size(c), flat = k === 't' || k === 'b', v = k === 't' ? Y : B, u = k === 'l' ? X : X + c.w;
            p.drawLine({ start: { x: flat ? X : u, y: flat ? v : Y }, end: { x: flat ? X + c.w : u, y: flat ? v : B }, thickness: e[0], color: this.colour(e[1]) });
          }
        },
        /* Between two rows if any fit; through the first row's words if not. */
        split: room => {
          let k = 0; while (k < n && top[k + 1] <= room) k++;
          const through = k === 0, at = through ? 1 : k, a = [], b = [];
          if (at >= n && !through) return null;
          for (const c of list) {
            const end = c.r + c.rs;
            if (c.r >= at) { b.push({ ...c, r: c.r - at + (through ? 1 : 0) }); continue; }
            if (end <= at && !through) { a.push(c); continue; }
            const space = (through ? room : top[at] - top[c.r]) - padY * 2;
            let used = 0, m = 0;
            while (m < c.lines.length && used + c.lines[m].h <= space) used += c.lines[m++].h;
            a.push({ ...c, rs: at - c.r, lines: c.lines.slice(0, m) });
            b.push({ ...c, r: 0, rs: through ? c.rs : end - at, lines: c.lines.slice(m) });
          }
          if (through && !a.some(c => c.lines.length)) return null;
          return [band(a, at, head, from0), band(b, through ? n : n - at, head, from0 + (through ? 0 : at))];
        }
      };
    };

    if (bx) (job.boxes ||= new Map()).set([...node.ownerDocument.querySelectorAll('table.bx')].indexOf(node), tall(cells[0]));
    const bands = [];
    for (let r = 0; r < g.rows;) {
      let end = r + 1;
      for (let q = r; q < end; q++) for (const c of cells) if (c.r === q) end = Math.max(end, c.r + c.rs);
      const at = r, tr = [...Array(end - r).keys()].map(i => g.trs[at + i]);
      bands.push(band(cells.filter(c => c.r >= at && c.r < end).map(c => ({ ...c, r: c.r - at })), end - r,
        tr.every(t => t.children.length && [...t.children].every(k => k.tagName === 'TH')), at));
      r = end;
    }
    const heads = [];
    for (const b of bands) { if (!b.head) break; heads.push(b); }
    // A table that runs over the page starts the next one with its headings.
    if (heads.length && heads.length < bands.length) for (const b of bands.slice(heads.length)) b.repeat = heads;
    return bands;
  },

  /* ---------- lines to pages ---------- */
  NOTE_GAP: 12,             // above the footnotes, with a short rule in it

  /** One footnote as lines, its number hanging in the margin. */
  noteLines(job, i, width) {
    const cache = job.noteCache ||= new Map(), key = `${i}|${width}`;
    if (cache.has(key)) return cache.get(key);
    const r = { size: 8.5, font: job.page.font, color: '#333f3d' };
    const runs = String(job.notes[i] || '').split('\n').flatMap((t, k) => [...(k ? [{ ...r, br: true }] : []), { ...r, text: t }]);
    cache.set(key, this.wrap(job, runs, width - 15, 1.35).map((l, k) => ({
      h: l.h, draw: (p, x, y) => {
        if (!k) this.say(job, p, r, String(i + 1), x, y - l.base + 2.2, 6.2);
        this.drawLine(job, p, l, x + 15, y, width - 15);
      }
    })));
    return cache.get(key);
  },

  /**
   * Lines into one column until it is full.
   *
   * `st` remembers the place between calls: the next line, the rest of a table
   * row that was cut, and headings to repeat. `cost` says how much of the page
   * a line's footnotes will take from below. `top` means nothing is above, so
   * something too tall for any page is put here rather than nowhere.
   */
  fill(lines, st, height, y, { top, full, cost = () => 0, one = false }) {
    const items = [], notes = [];
    let low = 0, end = y;                              // where the last words stop, without the gap after them
    const need = l => l.h + cost(l.notes, notes);
    const place = l => { items.push({ l, y }); end = y += l.h; if (l.notes?.length) { low += cost(l.notes, notes); notes.push(...l.notes); } };
    const stop = (done = false, brk = false, col = false) => ({ items, notes, y, end, done, brk, col });
    const begun = () => y > 0 || !top;

    if (st.rep) { st.rep.forEach(l => place({ ...l, notes: null })); st.rep = null; }
    while (st.cur || st.i < lines.length) {
      let cur = st.cur;
      if (!cur) {
        const l = lines[st.i];
        if (l.br) { st.i++; if (l.col && one) continue; return stop(false, !l.col, l.col); }
        if (l.gap) { if (y > 0) y += l.h; st.i++; continue; }      // no page starts with a gap

        // Everything that must stay together, up to the first line that need not.
        let all = need(l);
        for (let k = st.i; lines[k]?.keep || lines[k]?.gap; k++) {
          if (!lines[k + 1] || lines[k + 1].br) break;
          all += need(lines[k + 1]);
        }
        if (st.moved !== st.i && begun() && y + low + all > height + .5 && all <= full) {
          st.moved = st.i; st.rep = l.repeat || null;
          return stop();
        }
        cur = l; st.i++;
      }
      st.cur = null;
      if (cur.split && y + low + need(cur) > height + .5) {         // a row taller than what is left
        let cut = cur.split(height - y - low);
        if (cut?.[0].notes?.length) cut = cur.split(height - y - low - cost(cut[0].notes, notes));
        if (cut) { place(cut[0]); st.cur = cut[1]; return stop(); }
        if (begun()) { st.cur = cur; return stop(); }
      }
      if (begun() && y + low + need(cur) > height + .5) { st.cur = cur; return stop(); }
      place(cur);
    }
    return stop(true);
  },

  paginate(job, sections, first = 0) {
    const pages = [], GAP = this.NOTE_GAP;
    let pg, carry = [], paper, full, most, W;
    // Never more than `most` for the notes of one line; the rest runs on overleaf.
    const use = p => { paper = p; full = p.th; W = p.tw; most = full * .4; };
    const tall = i => job.ends ? 0 : this.noteLines(job, i, W).reduce((a, l) => a + l.h, 0);
    const footed = () => pg.foot.length ? pg.foot.reduce((a, l) => a + l.h, GAP) : 0;
    const addNotes = (lines, limit) => {
      for (const l of lines) {
        if (carry.length || footed() + l.h + (pg.foot.length ? 0 : GAP) > limit) carry.push(l); else pg.foot.push(l);
      }
    };
    const open = (share = .7) => {                      // the letterhead shortens page one
      const head = pages.length ? 0 : first;
      pages.push(pg = { list: [], foot: [], y: 0, H: full - head, top: paper.mt + head, page: paper });
      const was = carry; carry = []; addNotes(was, pg.H * share);
    };
    const put = (r, x, from) => { for (const it of r.items) pg.list.push({ draw: it.l.draw, no: it.l.no, layer: it.l.layer, head: it.l.head, ids: it.l.ids, x, y: pg.top + from + it.y }); };
    const notesOf = list => job.ends ? [] : list.flatMap(i => this.noteLines(job, i, W));

    use(sections[0].page); open();
    for (const sec of sections) {
      if (sec.page !== paper) {                          // turned: a new page, unless this one is still empty
        while (carry.length) open(1);
        if (!pg.list.length && !pg.foot.length) pages.pop();
        use(sec.page); open();
      }
      let st = { i: 0, cur: null, rep: null, moved: -1 };
      if (sec.cols === 1) {
        for (;;) {
          const has = pg.foot.length > 0;
          const cost = (list, before) => !list?.length || job.ends ? 0 : Math.min(most, list.reduce((a, i) => a + tall(i), has || before.length ? 0 : GAP));
          const r = this.fill(sec.lines, st, pg.H - footed(), pg.y, { top: !has, full, cost, one: true });
          put(r, 0, 0); pg.y = r.y;
          addNotes(notesOf(r.notes), pg.H - r.end);
          if (r.done) break;
          open();
        }
        continue;
      }

      const side = sec.width + DocHtml.GUTTER;
      for (;;) {
        const from = pg.y, top = from === 0 && !pg.foot.length, base = footed();
        /* All the columns share the notes under them, and a note found in the
           last shortens the first, so this goes round until it holds. */
        let below = 0, H = 0, all, end;
        const run = (h, t = top) => {
          all = []; end = { ...st };
          for (let k = 0; k < sec.cols; k++) {
            const was = all[k - 1]; end = { ...end };
            all.push(was && (was.done || was.brk) ? { items: [], notes: [], y: 0, end: 0, done: was.done, brk: was.brk } : this.fill(sec.lines, end, h, 0, { top: t, full }));
          }
        }, notes = () => all.flatMap(r => r.notes), last = () => all[all.length - 1];
        for (let go = 0; go < 6; go++) {
          H = pg.H - base - below - from;
          run(H);
          const want = notes();
          const h = want.length && !job.ends ? Math.min(most, want.reduce((x, i) => x + tall(i), base ? 0 : GAP)) : 0;
          if (h <= below + .1) break;
          below = h;
        }
        if (!all[0].items.length && !all[0].done && !all[0].brk && !all[0].col) { open(); continue; }
        if (last().done) {                               // the end of the section: make them level
          const keep = [all, end];
          let level = false;
          for (let h = Math.max(12, all.reduce((t, r) => t + r.y, 0) / sec.cols - 12); h < H && !level; h += 3) { run(h, false); level = last().done; }
          if (!level) [all, end] = keep;
        }
        all.forEach((r, k) => put(r, side * k, from));
        pg.y = from + Math.max(...all.map(r => r.y));
        addNotes(notesOf(notes()), pg.H - from - Math.max(...all.map(r => r.end)));
        if (last().done) break;
        st = end; open();
      }
    }
    while (carry.length) open(1);
    // A page break at the very end asks for a page nobody wrote on.
    while (pages.length > 1 && !pages[pages.length - 1].list.length && !pages[pages.length - 1].foot.length) pages.pop();

    return pages.map(q => Object.assign(lined(q), { page: q.page }));
    function lined(q) {
      if (!q.foot.length) return q.list;
      let y = q.top + q.H - q.foot.reduce((a, l) => a + l.h, GAP);
      const out = [...q.list, { y, draw: (p, x, py) => p.drawLine({ start: { x, y: py - 5 }, end: { x: x + 130, y: py - 5 }, thickness: .6, color: DocPdf.colour('#8a9a97') }) }];
      y += GAP;
      for (const l of q.foot) { out.push({ y, draw: l.draw }); y += l.h; }
      return out;
    }
  }
};
