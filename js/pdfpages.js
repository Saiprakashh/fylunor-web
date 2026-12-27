/* Fylunor — Tools → PDF pages: cut, turn, straighten, size and lay out pages.
 *
 *   PdfMove    changes a page where it is, so its links, form boxes, notes and
 *              bookmarks stay alive and stay in the right place
 *   PageKit   what the tools below share: finding edges, tilt, folds, blank pages
 *
 * A tool that only changes pages works on the pages themselves. A tool that puts
 * several pages on one sheet draws them, so there links cannot be kept.
 *
 * Places are in points from the top left of the page as it is seen.
 */

const MM = 72 / 25.4;

const PdfMove = {
  get L() { return PdfOps.lib; },
  N: s => PdfOps.lib.PDFName.of(s),
  nums(doc, o) { const a = o instanceof this.L.PDFArray ? o.asArray().map(v => doc.context.lookup(v)?.asNumber?.()) : []; return a.length && a.every(Number.isFinite) ? a : null; },

  /**
   * Give a page a new size, W by H, with what was on it drawn k times as large
   * from x, y and turned by `angle` about its middle. What the old page did not
   * show stays unseen.
   * @returns how a point of the old page becomes one of the new, in the file's own terms
   */
  apply(doc, page, { W, H, k = 1, x = 0, y = 0, angle = 0 }) {
    const L = this.L, { mul, inv } = PdfInk, { m, turn, w, h } = PdfMark.view(page), b = page.getCropBox(), side = turn % 180 !== 0, box = { x: 0, y: 0, width: side ? H : W, height: side ? W : H };
    const a = angle * Math.PI / 180, c = Math.cos(a) * k, s = Math.sin(a) * k, cx = w / 2, cy = h / 2, S = [c, s, -s, c, x + k * cx - (c * cx - s * cy), y + k * cy - (s * cx + c * cy)], M = mul(mul(inv(m), S), PdfMark.toUser(box, turn));
    if (page.node.Contents()) {
      page.node.normalize(); const list = page.node.Contents(), put = ops => doc.context.register(doc.context.contentStream(ops));
      page.node.set(this.N('Contents'), doc.context.obj([put([L.pushGraphicsState(), L.concatTransformationMatrix(...M), L.rectangle(b.x, b.y, b.width, b.height), L.clip(), L.endPath()]), ...list.asArray(), put([L.popGraphicsState()])]));
    }
    this.size(page, box); this.notes(doc, page, M, k); return M;
  },
  size(page, { x, y, width, height }) { page.setMediaBox(x, y, width, height); page.setCropBox(x, y, width, height); for (const n of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(this.N(n)); },
  /** Links, form boxes and notes go where the page went. */
  notes(doc, page, M, k) {
    const list = page.node.Annots?.(); if (!(list instanceof this.L.PDFArray)) return; const ctx = doc.context, at = PdfMark.at, pts = n => { const o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push(...at(M, n[i], n[i + 1])); return o; };
    for (const r of list.asArray()) {
      const d = ctx.lookup(r); if (!(d instanceof this.L.PDFDict)) continue; const q = this.nums(doc, d.lookup(this.N('Rect')));
      // About its middle: a box cannot lean, so on a straightened page it keeps its shape.
      if (q?.length === 4) { const [X, Y] = at(M, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2), a = Math.abs(q[2] - q[0]) * k / 2, b = Math.abs(q[3] - q[1]) * k / 2; d.set(this.N('Rect'), ctx.obj([X - a, Y - b, X + a, Y + b])); }
      for (const key of ['QuadPoints', 'Vertices', 'L', 'CL']) { const n = this.nums(doc, d.lookup(this.N(key))); if (n) d.set(this.N(key), ctx.obj(pts(n))); }
      const ink = d.lookup(this.N('InkList')); if (ink instanceof this.L.PDFArray) d.set(this.N('InkList'), ctx.obj(ink.asArray().map(l => pts(this.nums(doc, ctx.lookup(l)) || []))));
      const da = d.lookup(this.N('DA')) || d.lookup(this.N('Parent'))?.lookup?.(this.N('DA')), t = da?.decodeText?.(); if (t && k !== 1) d.set(this.N('DA'), this.L.PDFString.of(t.replace(/([\d.]+)(\s+Tf)/, (_, n, e) => `${+(n * k).toFixed(2)}${e}`)));
    }
  },
  /** Bookmarks and links that point at a place on a page still find it. @param to  page → (x, y) => { ref, M } */
  dests(doc, to) {
    if (!to.size) return; const L = this.L, num = v => { const n = doc.context.lookup(v)?.asNumber?.(); return Number.isFinite(n) ? n : null; }, O = n => L.PDFNumber.of(+n.toFixed(2));
    const fix = a => {
      const how = a.lookup(1)?.asString?.(), go = to.get(a.get(0)), g = i => i < a.size() ? num(a.get(i)) : null; let x = null, y = null; if (how === '/XYZ') [x, y] = [g(2), g(3)]; else if (/^\/FitB?H$/.test(how)) y = g(2); else if (/^\/FitB?V$/.test(how)) x = g(2); else if (how === '/FitR') [x, y] = [g(2), g(5)];
      const { ref, M } = go(x, y); a.set(0, ref); if (!M) return; const p = PdfMark.at(M, x ?? 0, y ?? 0);
      if (how === '/XYZ') { if (x !== null) a.set(2, O(p[0])); if (y !== null) a.set(3, O(p[1])); } else if (/^\/FitB?H$/.test(how) && y !== null) a.set(2, O(p[1])); else if (/^\/FitB?V$/.test(how) && x !== null) a.set(2, O(p[0]));
      else if (how === '/FitR') { const q = PdfMark.at(M, g(4) ?? 0, g(3) ?? 0); a.set(2, O(p[0])); a.set(5, O(p[1])); a.set(4, O(q[0])); a.set(3, O(q[1])); }
    };
    const walk = o => { if (o instanceof L.PDFArray) { if (o.size() > 1 && to.has(o.get(0)) && o.lookup(1) instanceof L.PDFName) fix(o); else for (const v of o.asArray()) if (v instanceof L.PDFArray || v instanceof L.PDFDict) walk(v); } else if (o instanceof L.PDFDict) for (const v of o.values()) if (v instanceof L.PDFArray || v instanceof L.PDFDict) walk(v); };
    for (const [, o] of doc.context.enumerateIndirectObjects()) walk(o);
  },
  /** The same page once more. Its words and pictures are shared, not kept twice. @param notes  its links and notes too */
  twin(doc, page, notes) {
    const one = this.bare(doc, page), list = notes && page.node.Annots?.(); if (list instanceof this.L.PDFArray && list.size()) one.node.set(this.N('Annots'), doc.context.obj(list.asArray().map(r => { const d = doc.context.lookup(r); if (!(d instanceof this.L.PDFDict)) return r; const c = d.clone(); c.set(this.N('P'), one.ref); c.delete(this.N('Popup')); c.delete(this.N('Parent')); return doc.context.register(c); }))); return one;
  },
  bare(doc, page) {
    page.node.normalize?.(); const n = page.node.clone(), all = page.node.Contents(); if (all instanceof this.L.PDFArray) n.set(this.N('Contents'), doc.context.obj(all.asArray())); for (const k of ['Annots', 'B', 'AA', 'Thumb', 'StructParents', 'Metadata']) n.delete(this.N(k)); return this.L.PDFPage.of(n, doc.context.register(n), doc);
  },
  /** Changes some pages where they are. each(page, i) → what apply() needs, or null to leave the page. */
  async pages(bytes, list, each, { say, also } = {}) {
    const doc = await PdfMark.load(bytes), all = PdfMark.own(doc), to = new Map(); let done = 0;
    for (const [k, i] of list.entries()) { if (k % 20 === 0) await say?.(`Page ${i + 1}`, k / list.length); const how = await each(all[i], i); if (!how) continue; const M = this.apply(doc, all[i], how); to.set(all[i].ref, () => ({ ref: all[i].ref, M })); also?.(doc, all[i], how); done++; }
    this.dests(doc, to); return { bytes: new Uint8Array(await PdfMark.bytes(doc)), done };
  },
  /** Lines, squares or dots to write on, in a box of the page. */
  rule(doc, page, [x, y, w, h], look) {
    if (!look || w < 20 || h < 20) return; const L = this.L, { m } = PdfMark.view(page), g = (look === 'lines' ? 8 : 5) * MM, ops = [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setLineWidth(.6), L.setStrokingRgbColor(.68, .75, .75)];
    if (look === 'dots') { ops.push(L.setLineWidth(1.7), L.setStrokingRgbColor(.5, .62, .61), L.setLineCap(1)); for (let Y = y; Y <= y + h + .1; Y += g) for (let X = x; X <= x + w + .1; X += g) ops.push(L.moveTo(X, Y), L.lineTo(X + .01, Y)); }
    else { const W = look === 'squares' ? Math.floor(w / g + .01) * g : w, H = Math.floor(h / g + .01) * g; for (let Y = look === 'squares' ? y : y + g; Y <= y + H + .1; Y += g) ops.push(L.moveTo(x, Y), L.lineTo(x + W, Y)); if (look === 'squares') for (let X = x; X <= x + W + .1; X += g) ops.push(L.moveTo(X, y), L.lineTo(X, y + H)); }
    ops.push(L.stroke(), L.popGraphicsState()); page.pushOperators(...ops);
  }
};

const PageKit = {
  size: ([w, h]) => `${Math.round(w / MM)} × ${Math.round(h / MM)} mm`,
  s: (n, one, more) => PdfJobs.s(n, one, more),
  /** Pages laid out once and used for every picture and for the file itself. */
  src(f) { return f.laid ||= PdfDraw.flat(f); },
  async open(job) { if (!job.pdf) { job.opening ||= PdfView.open(job.files[0].bytes.slice()); const pdf = await job.opening; if (job !== ToolKit.job) PdfView.close(pdf); job.pdf = pdf; } return job.pdf; },
  async page(job, i, wide = 520) { return (await PdfView.renderPage(await this.open(job), i + 1, { targetWidth: wide, own: true })).canvas; },
  peek: (bytes, wide) => ToolKit.picture(new Blob([bytes], { type: 'application/pdf' }), wide),
  /** One page changed, as a picture. */
  async one(job, each, opt) { const f = job.files[0], i = job.at || 0, solo = new Uint8Array(await PdfMark.pick(null, [i], f.doc)); return this.peek((await PdfMove.pages(solo, [0], p => each(p, i), opt)).bytes); },
  has: (job, i = job.at || 0) => { try { return PdfDraw.which(job.v, job.files[0].pages).includes(i); } catch { return false; } },
  named(job, say = '') { const n = job.files[0].pages, i = job.at || 0, t = `Page ${i + 1}${n > 1 ? ` of ${n}` : ''}`; return `${t}${!PageKit.has(job) ? ', stays as it is' : say ? `, ${say}` : ''}`; },
  order(list) { const say = n => n === null ? 'blank' : n + 1; return list.length > 14 ? `${list.slice(0, 11).map(say).join(', ')} … ${say(list[list.length - 1])}` : list.map(say).join(', '); },
  tell: text => `<p class="tk-hint tk-note" role="status">${text}</p>`,

  /* ---------- looking at a page ---------- */
  /** Where there is ink: not the paper, not a speck, not the dark strip a scanner leaves. */
  ink(c) {
    const { g, w, h } = Cleanup.gray(c), paper = Cleanup.percentile({ g }, .9), d = new Uint8Array(w * h), rows = new Uint32Array(h), cols = new Uint32Array(w); let n = 0; for (let i = 0; i < g.length; i++) d[i] = Math.abs(g[i] - paper) > 26 ? 1 : 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i] && d[i - 1] + d[i + 1] + d[i - w] + d[i + w] + d[i - w - 1] + d[i - w + 1] + d[i + w - 1] + d[i + w + 1] > 1) { rows[y]++; cols[x]++; n++; } }
    return { d, w, h, rows, cols, n };
  },
  /** How far each edge is from what is on the page, as shares: left, top, right, bottom. */
  edges(c) {
    const { rows, cols, w, h, n } = this.ink(c); if (!n) return null;
    const from = (a, len, back) => { const at = i => a[back ? a.length - 1 - i : i] || 0; let i = 0; const strip = a.length * .05; for (let k = 0; k < strip; k++) if (at(k) > len * .6) i = k + 1; for (; i < a.length; i++) if (at(i) && at(i) + at(i + 1) + at(i + 2) + at(i + 3) + at(i + 4) > 5) return i / a.length; return null; };
    const e = [from(cols, h), from(rows, w), from(cols, h, true), from(rows, w, true)]; return e.some(x => x === null) || e[0] + e[2] >= 1 || e[1] + e[3] >= 1 ? null : e;
  },
  /** Nothing to read and nothing drawn, but for specks. A short line, a stamp or a signature is not nothing. */
  async empty(pdf, i) { if ((await PdfView.wordsOn(await pdf.getPage(i + 1))).items.some(t => t.str?.trim())) return false; return this.full((await PdfView.renderPage(pdf, i + 1, { targetWidth: 420, own: true })).canvas) < .0006; },
  /** The share of a page that has ink, leaving out its very edge. */
  full(c) { const { d, w, h } = this.ink(c), mx = Math.round(w * .04), my = Math.round(h * .04); let n = 0; for (let y = my; y < h - my; y++) for (let x = mx; x < w - mx; x++) { const i = y * w + x; if (d[i] && d[i - 1] + d[i + 1] + d[i - w] + d[i + w] > 0) n++; } return n / (w * h); },
  fine: null,
  /** How far lines lean, in degrees; 0 when it is too little or cannot be told. */
  tilt(c) {
    this.fine ||= Object.assign(Object.create(Cleanup), { MAX_SKEW_DEG: 14, SKEW_STEP_DEG: .2 }); const small = Cleanup.downscale(Cleanup.gray(c), 620), paper = Cleanup.percentile(small, .9), dark = Cleanup.percentile(small, .05), r = this.fine.estimateSkew(small, Math.max(24, Math.min(paper - 12, (paper + dark) / 2)));
    return r.confidence > .05 && Math.abs(r.degrees) >= .3 && Math.abs(r.degrees) < 13.9 ? r.degrees : 0;
  },
  /** Where the fold of an open book is, as a share of the way across. */
  fold(c, down) {
    const { g, w, h } = Cleanup.gray(c), n = down ? h : w, m = down ? w : h, sum = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum[down ? y : x] += 255 - g[y * w + x];
    const a = Math.floor(n * .4), b = Math.ceil(n * .6), s = i => (sum[i - 1] + sum[i] + sum[i + 1]) / 3 / m, mid = n / 2, all = []; for (let i = a; i < b; i++) all.push(s(i)); const sorted = [...all].sort((x, y) => x - y), low = sorted[Math.floor(all.length * .2)], top = Math.max(...all), usual = sorted[Math.floor(all.length * .75)];
    // A shadow down the middle is darker than any column of words beside it.
    if (top > 60 && top > usual * 2.2) return (a + all.indexOf(top) + .5) / n;
    let best = null; for (let i = 0; i < all.length;) { if (all[i] > low + 1.5) { i++; continue; } let j = i; while (j < all.length && all[j] <= low + 1.5) j++; const at = a + (i + j - 1) / 2, score = (j - i) - Math.abs(at - mid) * .35; if (!best || score > best.score) best = { score, at, i: a + i, j: a + j }; i = j; }
    return !best ? .5 : best.i <= mid && best.j >= mid && best.j - best.i > n * .15 ? .5 : (best.at + .5) / n;
  },
  /** How a page has to be turned to be read: 0, 90, 180 or 270, or null when it cannot be told. */
  async upright(pdf, i) {
    const p = await pdf.getPage(i + 1), vp = p.getViewport({ scale: 1 }), lib = await PdfView.load(), { items } = await p.getTextContent(), way = { 0: 0, 90: 0, 180: 0, 270: 0 };
    for (const t of items) { if (!t.str?.trim()) continue; const m = lib.Util.transform(vp.transform, t.transform), a = Math.atan2(m[1], m[0]) * 180 / Math.PI; way[(Math.round(a / 90) * 90 + 360) % 360] += t.str.length; }
    const all = Object.values(way).reduce((a, b) => a + b, 0); if (all > 20) { const [d, n] = Object.entries(way).sort((a, b) => b[1] - a[1])[0]; return n > all * .6 ? (360 - +d) % 360 : null; }
    const c = (await PdfView.renderPage(pdf, i + 1, { targetWidth: 1100, own: true })).canvas, small = Pic.canvas(420, Math.round(420 * c.height / c.width)); small.getContext('2d').drawImage(c, 0, 0, small.width, small.height); const { rows, cols, n } = this.ink(small); if (n < 60) return null;
    const jump = (a, len) => { let s = 0; for (let k = 1; k < a.length; k++) s += (a[k] - a[k - 1]) ** 2; return s / len; }, side = jump(cols, small.height) > jump(rows, small.width) * 1.3, tries = side ? [90, 270, 0, 180] : [0, 180, 90, 270], score = []; // Only the fullest strip is read, which is quick.
    for (const [k, t] of tries.entries()) { if (k === 2 && Math.max(...score.map(s => s.good)) >= 5) break; const got = await OCR.recognize(await canvasBlob(this.strip(this.spin(c, t)), 'image/jpeg', .9)), good = (got.words || []).filter(x => x.confidence > 75 && /^[a-z]{3,}[.,;:]?$/i.test(x.text)).length; score.push({ t, good }); if (good >= 14) break; }
    score.sort((a, b) => b.good - a.good); return score[0].good >= 5 && score[0].good > (score[1]?.good || 0) * 2 ? score[0].t : null;
  },
  strip(c, tall = 380) {
    if (c.height <= tall * 1.3) return c; const small = Pic.canvas(200, Math.round(200 * c.height / c.width)); small.getContext('2d').drawImage(c, 0, 0, small.width, small.height); const { rows } = this.ink(small), n = Math.round(tall * small.height / c.height); let sum = 0, best = 0, at = 0; for (let y = 0; y < rows.length; y++) { sum += rows[y] - (rows[y - n] || 0); if (sum > best) { best = sum; at = Math.max(0, y - n + 1); } }
    const o = Pic.canvas(c.width, tall); o.getContext('2d').drawImage(c, 0, -Math.min(c.height - tall, Math.round(at * c.height / small.height))); return o;
  },
  spin(c, t) { if (!t) return c; const side = t % 180 !== 0, o = Pic.canvas(side ? c.height : c.width, side ? c.width : c.height), g = o.getContext('2d'); g.translate(o.width / 2, o.height / 2); g.rotate(t * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); return o; },

  /* ---------- what is on a sheet ---------- */
  GUIDE: '#0F766E',
  guide(c, lines, tags = []) {
    const g = c.getContext('2d'), z = c.width / 400; g.lineWidth = 2 * z; g.strokeStyle = this.GUIDE; g.setLineDash([7 * z, 5 * z]); for (const [a, b, x, y] of lines) { g.beginPath(); g.moveTo(a * c.width, b * c.height); g.lineTo(x * c.width, y * c.height); g.stroke(); } g.setLineDash([]); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${15 * z}px system-ui, sans-serif`;
    for (const [x, y, t] of tags) { g.fillStyle = this.GUIDE; g.beginPath(); g.arc(x * c.width, y * c.height, 15 * z, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(t, x * c.width, y * c.height + z); } return c;
  },
  /** Short lines at the edge of the paper to cut along. */
  ticks(sheet, xs, ys, [l, t, r, b], len = 11) {
    const L = PdfDraw.L, H = sheet.getHeight(), ops = [L.pushGraphicsState(), L.setLineWidth(.5), L.setStrokingRgbColor(.35, .35, .35)], ln = (a, c, x, y) => ops.push(L.moveTo(a, H - c), L.lineTo(x, H - y)); for (const x of xs) { ln(x, t - 3 - len, x, t - 3); ln(x, b + 3, x, b + 3 + len); } for (const y of ys) { ln(l - 3 - len, y, l - 3, y); ln(r + 3, y, r + 3 + len, y); }
    ops.push(L.stroke(), L.popGraphicsState()); sheet.pushOperators(...ops);
  },
  /** Cut where a file would grow past a size. */
  async bySize(f, mb, say) {
    const top = mb * 1e6, all = Array.from({ length: f.pages }, (_, i) => i), doc = f.doc || await PdfMark.load(f.bytes), out = [], wide = b => b.byteLength; let i = 0;
    while (i < f.pages) { let lo = 1, hi = f.pages - i, best = null; while (lo <= hi) { const n = best === null && lo === 1 ? hi : lo + hi >> 1; await say(`Measuring from page ${i + 1}`, i / f.pages); const b = await PdfMark.pick(f.bytes, all.slice(i, i + n), doc); if (wide(b) <= top) { best = { n, b }; lo = n + 1; } else hi = n - 1; } if (!best) throw new Error(`Page ${i + 1} alone is larger than ${mb} MB. Compress the file first.`); const a = i + 1, z = i + best.n; out.push(PdfDraw.pdf(best.b, PdfDraw.name(f, a === z ? `page ${a}` : `pages ${a}-${z}`))); i += best.n; if (out.length > 500) throw new Error('That would make more than 500 files. Choose a larger size.'); }
    return out;
  },

  PAPER: [['a4', 'A4'], ['a3', 'A3'], ['a5', 'A5'], ['letter', 'Letter'], ['legal', 'Legal']],
  mm: (id, label, value, more = {}) => ({ id, type: 'number', label, min: 0, max: 500, value, ...more }),
  range: (id, label, value, max, more = {}) => ({ id, type: 'range', label, min: 0, max, value, say: n => `${n} mm`, ...more }),

  /**
   * A tool that finds pages and then asks. What it found is chosen already, and a
   * tap leaves a page in or takes it out, because only the person knows for sure.
   */
  finder(title, sub, { options, ask, look, find, word }) {
    return {
      title, sub, takes: 'pdf', sample: 0, one: true, each: true, autoGo: 'Find and remove them',
      autoFields: () => [{ id: 'how', type: 'pick', label: ask, options }],
      async auto(f, v, { say }) {
        const seen = [], pdf = await PdfView.open(f.bytes.slice()); try { for (let i = 0; i < f.pages; i++) { if (i % 3 === 0) await say(`Page ${i + 1} of ${f.pages}`, i / f.pages); seen.push(await look(pdf, i)); } } finally { PdfView.close(pdf); }
        const gone = new Set(find(seen, v.how).map(x => x.i)); if (!gone.size) return { files: [], note: `No ${word} pages were found.` }; if (gone.size === f.pages) return { files: [], note: `Every page looks ${word}, so nothing was taken out.` };
        return { files: [PdfDraw.pdf(await PdfMark.arrange(f.bytes, seen.flatMap((_, i) => gone.has(i) ? [] : [{ from: i }])), PdfDraw.name(f, `without ${word} pages`))], note: `${PdfJobs.s(gone.size, `${word} page`)} taken out: ${PdfJobs.span([...gone].map(i => i + 1))}.` };
      },
      own(job) {
        const b = PdfBoard.start(job), v = job.v; v.how ||= options[0][0]; b.chose = () => this.bar(job);
        ToolKit.show(`${ToolKit.head(title, `${job.files[0].name} · ${PdfJobs.s(job.files[0].pages, 'page')}`)}
          <div class="tk-row" style="margin-top:var(--s3)"><span class="tk-label" id="pg-ask">${esc(ask)}</span><div class="tk-chips" role="group" aria-labelledby="pg-ask">${options.map(([k, l]) => `<button class="chip${k === v.how ? ' on' : ''}" data-tk="own" data-o="how" data-v="${k}" aria-pressed="${k === v.how}">${l}</button>`).join('')}</div></div>
          ${PdfBoard.html('Looking at the pages')}
          <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="pb-go" disabled>Looking</button></div>`);
        this.paint(job); if (job.seen) this.bar(job); else this.scan(job);
      },
      paint(job) { PdfBoard.paint(job, { mark: c => { const t = job.why?.get(c.from); return t ? { badge: t, say: t } : {}; } }); },
      async scan(job) {
        const f = job.files[0], pdf = await PageKit.open(job), seen = [], here = () => job === ToolKit.job && $('#pb-say');
        for (let i = 0; i < f.pages; i++) { if (!here()) return; if (i % 3 === 0) { $('#pb-say').textContent = `Looking at page ${i + 1} of ${f.pages}`; await new Promise(r => setTimeout(r)); } seen.push(await look(pdf, i)); }
        if (!here()) return; job.seen = seen; this.choose(job);
      },
      choose(job) { const got = find(job.seen, job.v.how), b = job.board; job.why = new Map(got.map(x => [x.i, x.why || ''])); b.on = new Set(got.map(x => b.cards[x.i])); this.paint(job); this.bar(job); const el = got.length && $(`#pb-grid [data-i="${got[0].i}"]`), g = $('#pb-grid'); if (el) g.scrollTop = Math.max(0, el.offsetTop - g.clientHeight / 2 + el.offsetHeight / 2); },
      bar(job) { const b = job.board, n = b.on.size, go = $('#pb-go'), el = $('#pb-say'); if (!el || !job.seen) return; el.textContent = n === b.cards.length ? 'Every page is chosen. A PDF needs at least one page.' : n ? `To take out: page${n === 1 ? '' : 's'} ${PdfJobs.span(b.cards.map((c, i) => b.on.has(c) ? i + 1 : 0).filter(Boolean))}. Tap a page to keep it.` : `No ${word} pages were found. You can still tap pages to take them out.`; go.disabled = !n || n === b.cards.length; go.textContent = n ? `Take out ${PdfJobs.s(n, 'page')}` : 'Nothing to take out'; },
      act(job, o, el) { if (o !== 'how') return; job.v.how = el.dataset.v; $$('#tk [data-o="how"]').forEach(x => { const on = x === el; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); if (job.seen) this.choose(job); },
      async run([f]) { const b = ToolKit.job.board, gone = b.cards.flatMap((c, i) => b.on.has(c) ? [i + 1] : []); return { files: [PdfDraw.pdf(await PdfMark.arrange(f.bytes, b.cards.filter(c => !b.on.has(c)).map(c => ({ from: c.from }))), PdfDraw.name(f, word === 'blank' ? 'no blanks' : 'no repeats'))], note: `Taken out: page${gone.length === 1 ? '' : 's'} ${PdfJobs.span(gone)}. ${PdfJobs.s(f.pages - gone.length, 'page')} left.` }; }
    };
  }
};

/* =========================================================
   The page itself: its edges, which way up, its size
   ========================================================= */
ToolKit.add({
  'pdf-crop': {
    title: 'Crop pages', sub: 'Cut away the edges, on one page or on all.', takes: 'pdf', each: true, sample: 1, go: 'Crop',
    fields: job => [
      { id: 'how', type: 'pick', label: 'How', options: [['drag', 'By hand'], ['auto', 'White edges'], ['mm', 'In millimetres'], ...(ToolKit.T['pdf-crop'].cut(job) ? [['back', 'Undo a crop']] : [])], hint: v => ({ drag: 'Drag the corners to what should stay.', auto: 'The empty edges are found and cut.', mm: 'How much to cut from each side.', back: 'Brings back what an earlier crop hid.' }[v.how]) },
      { id: 'same', type: 'switch', label: 'The same cut on every page', hint: 'So the pages do not jump about while reading', value: true, when: v => v.how === 'auto' }, PageKit.range('gap', 'Space to leave around', 4, 30, { when: v => v.how === 'auto' }),
      ...[['t', 'From the top, mm'], ['b', 'From the bottom, mm'], ['l', 'From the left, mm'], ['r', 'From the right, mm']].map(([k, l]) => PageKit.mm(`mm_${k}`, l, 10, { when: v => v.how === 'mm' })),
      { id: 'flip', type: 'switch', label: 'Mirror it on even pages', hint: 'For a book, where the wide edge changes sides', when: v => v.how === 'drag' || v.how === 'mm' }, ...PdfDraw.WHICH],
    cut: job => job.files[0].doc.getPages().some(p => { const a = p.getMediaBox(), b = p.getCropBox(); return a.width - b.width > 1 || a.height - b.height > 1; }),
    views: job => job.files[0].pages, named: job => PageKit.named(job, job.v.how === 'auto' && job.empty ? 'empty' : ''),
    /** What is cut from each side of a page, in points: left, top, right, bottom. */
    async side(job, i) { job.edge ||= []; if (job.edge[i] === undefined) { const { w, h } = PdfMark.view(job.files[0].doc.getPage(i)), e = PageKit.edges(await PageKit.page(job, i, 300)); job.edge[i] = e && [e[0] * w, e[1] * h, e[2] * w, e[3] * h]; } return job.edge[i]; },
    async least(job, list, say) { let least = null; for (const [k, i] of list.entries()) { await say?.(`Looking at page ${i + 1}`, k / list.length * .8); const e = await this.side(job, i); if (e) least = least ? least.map((n, j) => Math.min(n, e[j])) : [...e]; } return least; },
    /** What stays of page i, in points, or null when it is left alone. */
    async keep(job, i, v, page, all) {
      const { w, h } = PdfMark.view(page); let [x, y, W, H] = [0, 0, w, h];
      if (v.how === 'auto') { const e = v.same ? all : await this.side(job, i); if (!e) return null; const g = v.gap * MM, c = e.map(n => Math.max(0, n - g)); [x, y, W, H] = [c[0], c[1], w - c[0] - c[2], h - c[1] - c[3]]; }
      else if (v.how === 'mm') { const m = k => (+v[`mm_${k}`] || 0) * MM; [x, y, W, H] = [m('l'), m('t'), w - m('l') - m('r'), h - m('t') - m('b')]; } else { const b = v.box || [.03, .03, .94, .94]; [x, y, W, H] = [b[0] * w, b[1] * h, b[2] * w, b[3] * h]; }
      if (v.flip && v.how !== 'auto' && i % 2) x = w - x - W; if (W < 20 || H < 20) throw new Error(`That would leave nothing of page ${i + 1}.`); return [x, y, W, H];
    },
    async show(job) {
      const { v, files: [f] } = job, i = job.at || 0, page = f.doc.getPage(i), { w, h } = PdfMark.view(page), on = PageKit.has(job); job.now = null; job.empty = false;
      if (on && v.how === 'back') { const solo = await PdfMark.pick(null, [i], f.doc), d = await PdfMark.load(solo), p = d.getPage(0), m = p.getMediaBox(); p.setCropBox(m.x, m.y, m.width, m.height); return PageKit.peek(await PdfMark.bytes(d)); }
      if (on) { let all = null; if (v.how === 'auto' && v.same) { const list = PdfDraw.which(v, f.pages), k = Math.ceil(list.length / 40); all = await this.least(job, list.filter((_, n) => n % k === 0)); } const b = await this.keep(job, i, v, page, all); job.empty = !b; if (b) job.now = [b[0] / w, b[1] / h, b[2] / w, b[3] / h]; }
      return PageKit.page(job, i);
    },
    over(job, box, page) {
      const v = job.v, hand = v.how === 'drag', turned = hand && v.flip && (job.at || 0) % 2; if (!job.now) return; v.box ||= [.03, .03, .94, .94]; box.insertAdjacentHTML('beforeend', `<div class="tk-crop no-swipe${hand ? '' : ' is-still'}" id="tk-crop">${hand ? '<b data-h="0"></b><b data-h="1"></b><b data-h="2"></b><b data-h="3"></b>' : ''}</div>`);
      const el = $('#tk-crop'), mirror = b => turned ? [1 - b[0] - b[2], b[1], b[2], b[3]] : b, draw = () => { const [x, y, w, h] = hand ? mirror(v.box) : job.now; Object.assign(el.style, { left: `${page.offsetLeft + x * page.offsetWidth}px`, top: `${page.offsetTop + y * page.offsetHeight}px`, width: `${w * page.offsetWidth}px`, height: `${h * page.offsetHeight}px` }); }; draw(); if (!hand) return;
      el.onpointerdown = e => {
        e.preventDefault(); el.setPointerCapture(e.pointerId); const h = e.target.dataset.h, [x, y, w, k] = mirror(v.box), sx = e.clientX, sy = e.clientY, hold = (n, a, b) => Math.min(b, Math.max(a, n));
        el.onpointermove = m => { const dx = (m.clientX - sx) / page.offsetWidth, dy = (m.clientY - sy) / page.offsetHeight; let b; if (h === undefined) b = [hold(x + dx, 0, 1 - w), hold(y + dy, 0, 1 - k), w, k]; else { const l = h % 2 === 0, t = h < 2, x1 = l ? hold(x + dx, 0, x + w - .05) : x, y1 = t ? hold(y + dy, 0, y + k - .05) : y, x2 = l ? x + w : hold(x + w + dx, x + .05, 1), y2 = t ? y + k : hold(y + k + dy, y + .05, 1); b = [x1, y1, x2 - x1, y2 - y1]; } v.box = mirror(b); draw(); };
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
      };
    },
    async run([f], v, { say }) {
      const job = ToolKit.job?.files[0] === f ? ToolKit.job : { files: [f] }, doc = await PdfMark.load(f.bytes), list = PdfDraw.which(v, f.pages), pages = doc.getPages(); let done = 0; v.how ||= 'drag';
      const all = v.how === 'auto' && v.same ? await this.least(job, list, say) : null;
      for (const [k, i] of list.entries()) {
        const p = pages[i]; if (v.how === 'back') { const m = p.getMediaBox(), c = p.getCropBox(); if (m.width - c.width > 1 || m.height - c.height > 1) { p.setCropBox(m.x, m.y, m.width, m.height); done++; } continue; }
        if (v.how === 'auto' && !v.same) await say(`Looking at page ${i + 1}`, k / list.length); const b = await this.keep(job, i, v, p, all); if (!b) continue; const [a, t, c, d] = PdfMark.rect(PdfMark.view(p).m, b); p.setCropBox(a, t, c - a, d - t); done++;
      }
      if (!done) return { files: [], note: v.how === 'back' ? 'None of these pages were cropped.' : 'These pages are empty, so there was nothing to crop to.' };
      return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, v.how === 'back' ? 'whole pages' : 'cropped'))], note: v.how === 'back' ? `${PdfJobs.s(done, 'page')} shown whole again.` : `${PdfJobs.s(done, 'page')} cropped. What was cut is hidden, not erased, and “Undo a crop” brings it back. To remove something private, use Black out words.` };
    }
  },

  'pdf-turn': {
    title: 'Turn pages', sub: 'Pages that came out sideways or upside down.', takes: 'pdf', sample: 0, one: true, each: true, autoGo: 'Turn them',
    autoFields: job => [{ id: 'how', type: 'pick', label: 'Turn', options: [['find', 'The wrong ones, so all can be read'], ['90', 'Right'], ['270', 'Left'], ['180', 'Half turn']], hint: v => v.how === 'find' || !v.how ? 'Each page is read to see which way up it is. A page that cannot be told is left as it is.' : '' }, ...PdfDraw.WHICH.map(x => ({ ...x, when: v => v.how !== 'find' && (!x.when || x.when(v)) }))],
    async auto(f, v, { say }) {
      const turn = new Map(), unsure = []; if (v.how === 'find') { const pdf = await PdfView.open(f.bytes.slice()); try { for (let i = 0; i < f.pages; i++) { await say(`Reading page ${i + 1} of ${f.pages}`, i / f.pages); const t = await PageKit.upright(pdf, i); if (t === null) unsure.push(i + 1); else if (t) turn.set(i, t); } } finally { PdfView.close(pdf); } } else for (const i of PdfDraw.which(v, f.pages)) turn.set(i, +v.how);
      const more = unsure.length ? ` Not sure about ${PdfJobs.span(unsure)}: check by eye.` : ''; if (!turn.size) return { files: [], note: `Every page that could be read is the right way up.${more}` };
      return { files: [PdfDraw.pdf(await PdfMark.arrange(f.bytes, Array.from({ length: f.pages }, (_, i) => ({ from: i, turn: turn.get(i) || 0 }))), PdfDraw.name(f, 'turned'))], note: `Turned ${PdfJobs.span([...turn.keys()].map(i => i + 1))}.${more}` };
    },
    own(job) {
      const b = PdfBoard.start(job); b.chose = () => this.bar(job); const [f] = job.files; job.shape ||= f.doc.getPages().map(p => { const { w, h } = PdfMark.view(p); return w > h; }); const both = job.shape.some(x => x !== job.shape[0]);
      ToolKit.show(`${ToolKit.head(this.title, `${f.name} · ${PdfJobs.s(f.pages, 'page')}`)}
        <button class="btn btn-ghost pg-find" data-tk="own" data-o="find">${icon('i-search')} Find the wrong ones and turn them</button>
        <div class="tk-chips pb-pick">${[['all', 'All'], ['odd', 'Odd'], ['even', 'Even'], ...(both ? [['wide', 'Wide ones'], ['tall', 'Tall ones']] : []), ['none', 'None']].map(([o, l]) => `<button class="chip" data-tk="own" data-o="${o}">${l}</button>`).join('')}</div>
        ${PdfBoard.html()}
        <div class="pp-tools pb-tools pg-four" role="toolbar" aria-label="Turn">${[['undo', 'i-undo', 'Undo'], ['left', 'i-turn-l', 'Left'], ['right', 'i-turn-r', 'Right'], ['half', 'i-flip', 'Half turn']].map(([o, ic, l]) => `<button type="button" data-tk="own" data-o="${o}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="pb-go">Save</button></div>`);
      PdfBoard.paint(job); this.bar(job);
    },
    bar(job, say) { const b = job.board, el = $('#pb-say'), n = b.on.size, t = b.cards.filter(c => c.turn).length; if (!el) return; el.textContent = say || (n ? `${PdfJobs.s(n, 'page')} chosen.` : t ? `${PdfJobs.s(t, 'page')} turned.` : 'Tap pages to choose them. With none chosen, all of them turn.'); $('.pb-tools [data-o="undo"]').disabled = !b.past.length; $('#pb-go').disabled = !t; },
    async act(job, o) {
      const b = job.board, draw = say => { PdfBoard.paint(job); this.bar(job, say); }, pick = { all: () => true, none: () => false, odd: (_, i) => i % 2 === 0, even: (_, i) => i % 2, wide: (_, i) => job.shape[i], tall: (_, i) => !job.shape[i] }[o]; if (job.busy) return;
      if (pick) { b.on = new Set(b.cards.filter(pick)); return draw(); } if (o === 'undo') { PdfBoard.undo(job); return draw(); }
      if (o === 'find') {
        const pdf = await PageKit.open(job), here = () => job === ToolKit.job && $('#pb-say'), unsure = [], hit = [], list = b.on.size ? b.cards.filter(c => b.on.has(c)) : b.cards; job.busy = true; $('.pg-find').disabled = true;
        try { for (const c of list) { if (!here()) return; $('#pb-say').textContent = `Reading page ${c.from + 1} of ${b.cards.length}`; await new Promise(r => setTimeout(r)); const t = await PageKit.upright(pdf, c.from); if (t === null) unsure.push(c.from + 1); else if (t !== c.turn) hit.push([c, t]); } } finally { job.busy = false; if (here()) $('.pg-find').disabled = false; }
        if (!here()) return; if (hit.length) { PdfBoard.keep(job); for (const [c, t] of hit) c.turn = t; b.on.clear(); } return draw(`${hit.length ? `Turned ${PdfJobs.span(hit.map(([c]) => c.from + 1))}.` : 'Every page that could be read is the right way up.'}${unsure.length ? ` Not sure about ${PdfJobs.span(unsure)}: check ${unsure.length === 1 ? 'it' : 'them'} yourself.` : ''}`);
      }
      PdfBoard.keep(job); for (const c of b.on.size ? b.on : b.cards) c.turn = (c.turn + { left: 270, right: 90, half: 180 }[o]) % 360; draw();
    },
    async run([f]) { const c = ToolKit.job.board.cards, n = c.filter(x => x.turn).length; return { files: [PdfDraw.pdf(await PdfMark.arrange(f.bytes, c.map(x => ({ from: x.from, turn: x.turn }))), PdfDraw.name(f, 'turned'))], note: `${PdfJobs.s(n, 'page')} turned.` }; }
  },

  'pdf-straight': {
    title: 'Straighten pages', sub: 'For scans that came out a little crooked.', takes: 'pdf', each: true, sample: 1, go: 'Straighten',
    fields: [{ id: 'how', type: 'pick', label: 'How', options: [['auto', 'Find the tilt for me'], ['hand', 'By hand']], hint: v => v.how === 'auto' ? 'Each page is looked at by itself, and turned only as much as it needs.' : 'Turn it until the words follow the lines.' }, { id: 'deg', type: 'range', label: 'Turn by', min: -15, max: 15, step: .1, value: 0, say: n => `${n > 0 ? '+' : ''}${(+n).toFixed(1)}°`, when: v => v.how === 'hand' }, ...PdfDraw.WHICH],
    views: job => job.files[0].pages, named: job => PageKit.named(job, job.v.how === 'auto' && job.lean !== undefined ? job.lean ? `turned ${Math.abs(job.lean).toFixed(1)}°` : 'already straight' : ''),
    async lean(job, i) { job.leans ||= []; return job.leans[i] ??= PageKit.tilt(await PageKit.page(job, i, 620)); },
    async show(job) {
      const i = job.at || 0, { v } = job; job.lean = undefined; if (!PageKit.has(job)) return PageKit.page(job, i); const deg = v.how === 'hand' ? +v.deg : -(job.lean = await this.lean(job, i)); const c = deg ? await PageKit.one(job, p => this.turned(p, deg)) : await PageKit.page(job, i);
      const g = c.getContext('2d'); g.strokeStyle = 'rgba(15,118,110,.3)'; g.lineWidth = 1; for (let y = c.height / 12; y < c.height; y += c.height / 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); } return c;
    },
    turned(p, angle) { const { w, h } = PdfMark.view(p); return { W: w, H: h, angle }; },
    async run([f], v, { say }) {
      const job = ToolKit.job, list = PdfDraw.which(v, f.pages), deg = []; for (const [k, i] of list.entries()) { if (v.how === 'auto') await say(`Looking at page ${i + 1}`, k / list.length); deg[i] = v.how === 'hand' ? +v.deg : -(await this.lean(job, i)); }
      const todo = list.filter(i => deg[i]); if (!todo.length) return { files: [], note: v.how === 'hand' ? 'Choose how far to turn the pages first.' : 'These pages are straight already.' }; const r = await PdfMove.pages(f.bytes, todo, (p, i) => this.turned(p, deg[i])); return { files: [PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'straight'))], note: `${PdfJobs.s(r.done, 'page')} straightened: ${PdfJobs.span(todo.map(i => i + 1))}.` };
    }
  },

  'pdf-size': {
    title: 'Page size', sub: 'Make every page the same size.', takes: 'pdf', each: true, sample: 1,
    fields: job => [{ type: 'html', html: job => PageKit.tell(esc(ToolKit.T['pdf-size'].now(job))) }, { id: 'paper', type: 'pick', label: 'Size', options: [...PageKit.PAPER, ...(ToolKit.T['pdf-size'].kinds(job.files[0]).length > 1 ? [['big', 'The largest page'], ['first', 'Like page 1']] : []), ['own', 'My size']] }, PageKit.mm('own_w', 'Width, mm', 210, { min: 20, max: 5000, when: v => v.paper === 'own' }), PageKit.mm('own_h', 'Height, mm', 297, { min: 20, max: 5000, when: v => v.paper === 'own' }),
      { id: 'way', type: 'pick', label: 'Which way up', options: [['', 'As each page is'], ['p', 'Upright'], ['l', 'Sideways']], when: v => v.paper !== 'own' }, { id: 'fit', type: 'pick', label: 'How it fits', options: [['fit', 'Show the whole page'], ['fill', 'Fill the paper'], ['real', 'Same size, new paper']], hint: v => v.fit === 'fill' ? 'A little of two edges may be cut.' : v.fit === 'real' ? 'What is on the page is not made larger or smaller.' : '' }, { id: 'at', type: 'pick', label: 'Where on the paper', options: [['', 'In the middle'], ['top', 'At the top']], when: v => v.fit !== 'fill' }, PageKit.range('edge', 'White edge', 0, 30, { when: v => v.fit === 'fit' }), ...PdfDraw.WHICH],
    kinds(f) { if (f.kinds) return f.kinds; const m = new Map(); for (const p of f.doc.getPages()) { const { w, h } = PdfMark.view(p), k = `${Math.round(w)}x${Math.round(h)}`, o = m.get(k) || { w, h, n: 0 }; o.n++; m.set(k, o); } return f.kinds = [...m.values()].sort((a, b) => b.n - a.n); },
    call({ w, h }) { const [a, b] = [Math.min(w, h), Math.max(w, h)], hit = Object.entries(PdfDraw.PAPER).find(([, [x, y]]) => Math.abs(x - a) < 3 && Math.abs(y - b) < 3); return `${hit ? hit[0].length === 2 ? hit[0].toUpperCase() : hit[0][0].toUpperCase() + hit[0].slice(1) : PageKit.size([w, h])}${w > h && hit ? ' sideways' : ''}`; },
    now(job) { const k = this.kinds(job.files[0]); return k.length === 1 ? `Every page is ${this.call(k[0])} now.` : `Now: ${k.slice(0, 4).map(x => `${this.call(x)} on ${PdfJobs.s(x.n, 'page')}`).join(', ')}${k.length > 4 ? ` and ${k.length - 4} more sizes` : ''}.`; },
    views: job => job.files[0].pages, named: job => PageKit.named(job),
    want(v, f, one) {
      let P = PdfDraw.PAPER[v.paper]; if (v.paper === 'own') { const a = [+v.own_w * MM, +v.own_h * MM]; if (!(a[0] >= 40 && a[1] >= 40)) throw new Error('Give a width and a height of at least 20 mm.'); return a; } if (v.paper === 'big') { const k = this.kinds(f).reduce((a, b) => b.w * b.h > a.w * a.h ? b : a); P = [Math.min(k.w, k.h), Math.max(k.w, k.h)]; } if (v.paper === 'first') { const k = PdfMark.view(f.doc.getPage(0)); if (!v.way) return [k.w, k.h]; P = [Math.min(k.w, k.h), Math.max(k.w, k.h)]; }
      return (v.way ? v.way === 'l' : one.w > one.h) ? [P[1], P[0]] : P;
    },
    fit(v, f, page) {
      const one = PdfMark.view(page), [W, H] = this.want(v, f, one), e = v.fit === 'fit' ? (+v.edge || 0) * MM : 0, w = W - 2 * e, h = H - 2 * e, k = v.fit === 'real' ? 1 : Math[v.fit === 'fill' ? 'max' : 'min'](w / one.w, h / one.h); if (Math.abs(W - one.w) < .6 && Math.abs(H - one.h) < .6 && !e) return null;
      return { W, H, k, x: (W - one.w * k) / 2, y: v.at === 'top' && v.fit !== 'fill' ? e : (H - one.h * k) / 2 };
    },
    show(job) { return PageKit.has(job) ? PageKit.one(job, p => this.fit(job.v, job.files[0], p)) : PageKit.page(job, job.at || 0); },
    async run([f], v, { say }) {
      f.doc ||= await PdfMark.load(f.bytes); const r = await PdfMove.pages(f.bytes, PdfDraw.which(v, f.pages), p => this.fit(v, f, p), { say }); if (!r.done) return { files: v.quiet ? [PdfDraw.pdf(f.bytes, f.name)] : [], note: 'The pages have that size already.' };
      return { files: [PdfDraw.pdf(r.bytes, PdfDraw.name(f, { big: 'one size', first: 'one size', own: 'new size' }[v.paper] || (v.paper.length === 2 ? v.paper.toUpperCase() : v.paper)))], note: `${PdfJobs.s(r.done, 'page')} changed${r.done < f.pages ? `, ${f.pages - r.done} left as they were` : ''}. Links, form boxes and bookmarks still work.` };
    }
  },

  'pdf-margin': {
    title: 'Add margins', sub: 'Room for binding, punched holes or your own notes.', takes: 'pdf', each: true, sample: 1, go: 'Add the margin',
    fields: [{ id: 'what', type: 'pick', label: 'What for', options: [['bind', 'Binding or holes'], ['notes', 'Writing notes'], ['all', 'All round'], ['own', 'Each side']] },
      { id: 'side', type: 'pick', label: 'Which side', options: [['l', 'Left'], ['r', 'Right'], ['t', 'Top']], when: v => v.what === 'bind' }, PageKit.range('bind', 'How wide', 15, 50, { when: v => v.what === 'bind' }), { id: 'flip', type: 'switch', label: 'Change sides on even pages', hint: 'For printing on both sides of the paper', value: true, when: v => v.what === 'bind' && v.side !== 't' },
      { id: 'where', type: 'pick', label: 'Where', options: [['r', 'Right'], ['l', 'Left'], ['b', 'Below'], ['t', 'Above']], when: v => v.what === 'notes' }, PageKit.range('note', 'How wide', 70, 150, { min: 20, when: v => v.what === 'notes' }), { id: 'look', type: 'pick', label: 'To write on', options: [['', 'Empty'], ['lines', 'Lines'], ['squares', 'Squares'], ['dots', 'Dots']], value: 'lines', when: v => v.what === 'notes' }, PageKit.range('all', 'How wide', 15, 60, { when: v => v.what === 'all' }),
      ...[['t', 'Top, mm'], ['b', 'Bottom, mm'], ['l', 'Left, mm'], ['r', 'Right, mm']].map(([k, l]) => PageKit.mm(`o_${k}`, l, 10, { max: 300, when: v => v.what === 'own' })), { id: 'paper', type: 'pick', label: 'The paper', options: [['', 'Stays the same size'], ['1', 'Grows']], hint: v => v.paper ? 'What is on the page stays as large as it was.' : 'What is on the page gets a little smaller.' }, ...PdfDraw.WHICH],
    views: job => job.files[0].pages, named: job => PageKit.named(job),
    room(v, i) { const o = { l: 0, r: 0, t: 0, b: 0 }, n = x => Math.max(0, +x || 0) * MM; if (v.what === 'bind') o[v.flip && v.side !== 't' && i % 2 ? v.side === 'l' ? 'r' : 'l' : v.side] = n(v.bind); else if (v.what === 'notes') o[v.where] = n(v.note); else for (const k in o) o[k] = n(v.what === 'all' ? v.all : v[`o_${k}`]); return o; },
    fit(v, i, page) {
      const { w, h } = PdfMark.view(page), o = this.room(v, i), a = w - o.l - o.r, b = h - o.t - o.b; if (!(o.l + o.r + o.t + o.b)) return null; if (v.paper) return { W: w + o.l + o.r, H: h + o.t + o.b, x: o.l, y: o.t, o }; if (a < w * .2 || b < h * .2) throw new Error('That leaves too little of the page. Make the margin narrower, or let the paper grow.');
      const k = Math.min(a / w, b / h), pad = v.what === 'notes' ? 0 : .5; return { W: w, H: h, k, x: o.l + (a - w * k) * (v.what === 'notes' && v.where === 'l' ? 1 : pad), y: o.t + (b - h * k) * (v.what === 'notes' && v.where === 't' ? 1 : pad), o, kw: w * k, kh: h * k };
    },
    lines(v) { return v.what === 'notes' && v.look ? { also: (doc, page, h) => { const g = 6 * MM, { W, H, x, y } = h, w = h.kw || W - h.o.l - h.o.r, t = h.kh || H - h.o.t - h.o.b; PdfMove.rule(doc, page, { r: [x + w + g, g, W - x - w - 2 * g, H - 2 * g], l: [g, g, x - 2 * g, H - 2 * g], b: [g, y + t + g, W - 2 * g, H - y - t - 2 * g], t: [g, g, W - 2 * g, y - 2 * g] }[v.where], v.look); } } : {}; },
    show(job) { return PageKit.has(job) ? PageKit.one(job, (p, i) => this.fit(job.v, i, p), this.lines(job.v)) : PageKit.page(job, job.at || 0); },
    async run([f], v, { say }) { const r = await PdfMove.pages(f.bytes, PdfDraw.which(v, f.pages), (p, i) => this.fit(v, i, p), { say, ...this.lines(v) }); return r.done ? { files: [PdfDraw.pdf(r.bytes, PdfDraw.name(f, v.what === 'notes' ? 'with room for notes' : 'with margins'))], note: `${PdfJobs.s(r.done, 'page')} changed. Links, form boxes and bookmarks still work.` } : { files: [], note: 'Choose how wide the margin should be first.' }; }
  },

  'pdf-halve': {
    title: 'Split double pages', sub: 'For a book scanned two pages at a time.', takes: 'pdf', each: true, sample: 1, go: 'Split the pages',
    fields: job => { const mixed = new Set(job.files[0].doc.getPages().map(p => { const { w, h } = PdfMark.view(p); return w > h; })).size > 1; return [
      { id: 'into', type: 'pick', label: 'Cut each page into', options: [['2', 'Left and right'], ['1', 'Top and bottom'], ['4', 'Four'], ['own', 'My grid']] }, PageKit.mm('cols', 'Across', 2, { min: 1, max: 8, when: v => v.into === 'own' }), PageKit.mm('rows', 'Down', 3, { min: 1, max: 12, when: v => v.into === 'own' }),
      { id: 'find', type: 'switch', label: 'Find the fold for me', hint: 'On every page by itself', value: true, when: v => v.into === '1' || v.into === '2' }, { id: 'pos', type: 'range', label: 'Where to cut', min: 20, max: 80, step: .5, value: 50, say: n => `${n}%`, when: v => !v.find && (v.into === '1' || v.into === '2') }, PageKit.range('gut', 'Cut away at the fold', 0, 25),
      { id: 'order', type: 'pick', label: 'Which comes first', options: [['', v2(job) ? 'Top' : 'Left'], ['1', v2(job) ? 'Bottom' : 'Right'], ...(job.v.into === '2' || !job.v.into ? [['book', 'It is a printed booklet']] : [])], hint: v => v.order === 'book' ? 'Sheets of a folded booklet, put back into reading order.' : '', when: v => v.into === '1' || v.into === '2' },
      { id: 'skip', type: 'switch', label: 'Leave single pages whole', hint: 'Such as a cover scanned by itself', value: mixed, when: v => v.into === '1' || v.into === '2' }, ...PdfDraw.WHICH]; function v2(j) { return j.v.into === '1'; } },
    views: job => job.files[0].pages, named: job => PageKit.named(job, job.parts ? job.parts.length > 1 ? `becomes ${job.parts.length} pages` : 'stays whole' : ''),
    changed(job, k) { if (k === 'into' && job.v.into !== '2' && job.v.order === 'book') job.v.order = ''; },
    async fold(job, i, down) { const key = `${i}${down}`; job.folds ||= {}; return job.folds[key] ??= PageKit.fold(await PageKit.page(job, i, 400), down); },
    /** The boxes a page is cut into, in the order they are read. */
    async cut(job, i, v, page) {
      const { w, h } = PdfMark.view(page), two = v.into === '1' || v.into === '2', down = v.into === '1'; if (two && v.skip && (down ? h <= w : w <= h)) return [[0, 0, w, h]];
      const C = two ? down ? 1 : 2 : v.into === '4' ? 2 : Math.min(8, Math.max(1, Math.round(+v.cols) || 1)), R = two ? down ? 2 : 1 : v.into === '4' ? 2 : Math.min(12, Math.max(1, Math.round(+v.rows) || 1)), at = two ? v.find ? await this.fold(job, i, down) : v.pos / 100 : 0, g = v.gut * MM / 2, xs = Array.from({ length: C + 1 }, (_, k) => two && !down && k === 1 ? at * w : k * w / C), ys = Array.from({ length: R + 1 }, (_, k) => two && down && k === 1 ? at * h : k * h / R), out = [];
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const x = xs[c] + (c ? g : 0), y = ys[r] + (r ? g : 0); out.push([x, y, xs[c + 1] - (c < C - 1 ? g : 0) - x, ys[r + 1] - (r < R - 1 ? g : 0) - y]); } if (out.some(b => b[2] < 15 || b[3] < 15)) throw new Error('The pieces would be too small.'); return two && v.order === '1' ? out.reverse() : out;
    },
    async show(job) {
      const i = job.at || 0, { v } = job, c = await PageKit.page(job, i), page = job.files[0].doc.getPage(i), { w, h } = PdfMark.view(page); job.parts = null; if (!PageKit.has(job)) return c; const b = job.parts = await this.cut(job, i, v, page); if (b.length < 2) return c;
      const lines = []; for (const [x, y, a, d] of b) { if (x > 1) lines.push([x / w, y / h, x / w, (y + d) / h]); if (x + a < w - 1) lines.push([(x + a) / w, y / h, (x + a) / w, (y + d) / h]); if (y > 1) lines.push([x / w, y / h, (x + a) / w, y / h]); if (y + d < h - 1) lines.push([x / w, (y + d) / h, (x + a) / w, (y + d) / h]); } return PageKit.guide(c, lines, v.order === 'book' ? [] : b.map(([x, y, a, d], k) => [(x + a / 2) / w, (y + d / 2) / h, k + 1]));
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, doc = await PdfMark.load(f.bytes), all = PdfMark.own(doc), pick = new Set(PdfDraw.which(v, f.pages)), out = [], to = new Map(), L = PdfDraw.L; let done = 0;
      for (const [i, page] of all.entries()) {
        const { m } = PdfMark.view(page); if (i % 4 === 0) await say(`Page ${i + 1} of ${f.pages}`, i / f.pages); const b = pick.has(i) ? await this.cut(job, i, v, page) : [null]; if (b.length < 2) { out.push([page]); continue; } done++;
        const rects = b.map(x => PdfMark.rect(m, x)), parts = b.map((_, k) => k ? PdfMove.twin(doc, page) : page), near = (x, y) => { let best = 0, d = Infinity; rects.forEach(([a, c, e, g], k) => { const q = Math.hypot(Math.max(a - x, 0, x - e), Math.max(c - y, 0, y - g)); if (q < d) { d = q; best = k; } }); return best; };
        const notes = page.node.Annots?.(); if (notes instanceof L.PDFArray) { const share = parts.map(() => []); for (const r of notes.asArray()) { const d = doc.context.lookup(r), q = d && PdfMove.nums(doc, d.lookup(PdfMove.N('Rect'))), k = q?.length === 4 ? near((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) : 0; share[k].push(r); if (k && d?.has(PdfMove.N('P'))) d.set(PdfMove.N('P'), parts[k].ref); } share.forEach((l, k) => { if (l.length) parts[k].node.set(PdfMove.N('Annots'), doc.context.obj(l)); else parts[k].node.delete(PdfMove.N('Annots')); }); }
        parts.forEach((p, k) => { const [a, c, d, e] = rects[k]; PdfMove.size(p, { x: a, y: c, width: d - a, height: e - c }); }); to.set(page.ref, (x, y) => ({ ref: parts[x === null && y === null ? 0 : near(x ?? rects[0][0], y ?? rects[0][3])].ref })); out.push(parts);
      }
      if (!done) return { files: [], note: 'These are all single pages, so nothing was cut. Turn off “Leave single pages whole” to cut them anyway.' };
      PdfMove.dests(doc, to); let pages = out.flat(), note = '';
      if (v.order === 'book') { const n = pages.length; if (out.some(p => p.length !== 2) || n % 4) throw new Error('A booklet has two pages on every side and both sides of every sheet. This file does not, so choose Left or Right instead.'); const back = []; out.forEach(([a, b], i) => { const [x, y] = i % 2 ? [i, n - 1 - i] : [n - 1 - i, i]; back[x] = a; back[y] = b; }); pages = back; note = ' They are in reading order.'; }
      PdfMark.order(doc, pages); return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'single pages'))], note: `${PdfJobs.s(f.pages, 'page')} became ${pages.length}.${note}` };
    }
  }
});

/* =========================================================
   Several pages on a sheet
   ========================================================= */
ToolKit.add({
  'pdf-nup': {
    title: 'Pages per sheet', sub: 'Put several pages on one sheet, to save paper.', takes: 'pdf', each: true, sample: 1,
    fields: [{ id: 'mode', type: 'pick', label: 'What goes on a sheet', options: [['', 'Pages in order'], ['same', 'One page many times'], ['notes', 'Pages with lines for notes']], hint: v => v.mode === 'same' ? 'For tickets, cards, labels and slips.' : '' },
      { id: 'per', type: 'pick', label: 'Pages on each sheet', options: [['2', '2'], ['4', '4'], ['6', '6'], ['8', '8'], ['9', '9'], ['12', '12'], ['16', '16'], ['real', 'At real size'], ['own', 'My grid']], hint: v => v.per === 'real' ? 'As many as the paper holds, not made smaller.' : '', when: v => v.mode !== 'notes' }, { id: 'few', type: 'pick', label: 'Pages on each sheet', options: [['3', '3'], ['2', '2'], ['4', '4']], when: v => v.mode === 'notes' },
      PageKit.mm('cols', 'Across', 3, { min: 1, max: 12, when: v => v.per === 'own' && v.mode !== 'notes' }), PageKit.mm('rows', 'Down', 3, { min: 1, max: 20, when: v => v.per === 'own' && v.mode !== 'notes' }),
      { id: 'paper', type: 'pick', label: 'Paper', options: PageKit.PAPER }, { id: 'way', type: 'pick', label: 'Which way up', options: [['', 'Best fit'], ['p', 'Upright'], ['l', 'Sideways']], when: v => v.mode !== 'notes' }, { id: 'down', type: 'pick', label: 'Order', options: [['', 'Across, then down'], ['1', 'Down, then across'], ['r', 'From the right']], when: v => !v.mode },
      { id: 'line', type: 'switch', label: 'A line around each page', value: true }, { id: 'marks', type: 'switch', label: 'Marks for cutting', when: v => v.mode !== 'notes' }, { id: 'num', type: 'switch', label: 'The page number under each', when: v => v.mode !== 'same' }, PageKit.range('gap', 'Space between', 3, 20), PageKit.range('edge', 'Edge of the paper', 7, 30), ...PdfDraw.WHICH],
    list(f, v) { return PdfDraw.which(v, f.pages); },
    /** How a sheet is divided: the best of the ways that are allowed. */
    grid(v, one) {
      const P = PdfDraw.PAPER[v.paper], M = v.edge * MM, gap = v.gap * MM, foot = v.num && v.mode !== 'same' ? 13 : 0; if (v.mode === 'notes') { const [W, H] = P, r = +v.few, h = (H - 2 * M - gap * (r - 1)) / r; return { W, H, c: 1, r, w: (W - 2 * M) * .47, h, n: r, M, gap, foot, x: M, y: M }; }
      let best = null; for (const [W, H] of v.way ? [v.way === 'l' ? [P[1], P[0]] : P] : [P, [P[1], P[0]]]) {
        const X = W - 2 * M, Y = H - 2 * M, tries = []; if (v.per === 'real') { const c = Math.floor((X + gap + .5) / (one.w + gap)), r = Math.floor((Y + gap + .5) / (one.h + foot + gap)); if (c > 0 && r > 0) tries.push([c, r]); } else if (v.per === 'own') tries.push([Math.max(1, Math.round(+v.cols) || 1), Math.max(1, Math.round(+v.rows) || 1)]); else for (let c = 1; c <= +v.per; c++) if (+v.per % c === 0) tries.push([c, +v.per / c]);
        for (const [c, r] of tries) { const real = v.per === 'real', w = real ? one.w : (X - gap * (c - 1)) / c, h = real ? one.h + foot : (Y - gap * (r - 1)) / r, k = Math.min(w / one.w, (h - foot) / one.h); if (w < 8 || h - foot < 8) continue; const score = real ? c * r : k; if (!best || score > best.score + 1e-6) best = { score, W, H, c, r, w, h, n: c * r, M, gap, foot, x: (W - c * w - gap * (c - 1)) / 2, y: (H - r * h - gap * (r - 1)) / 2 }; }
      }
      if (!best) throw new Error(v.per === 'real' ? 'This page is larger than the paper. Choose larger paper, or a number of pages.' : 'There is no room for that many. Use less space, or fewer pages.'); return best;
    },
    plan(f, v) { const list = this.list(f, v), g = this.grid(v, PdfMark.view(f.doc.getPage(list[0]))), out = []; if (v.mode === 'same') for (const i of list) out.push(Array(g.n).fill(i)); else for (let i = 0; i < list.length; i += g.n) out.push(list.slice(i, i + g.n)); return { g, sheets: out }; },
    views(job) { try { return this.plan(job.files[0], job.v).sheets.length; } catch { return 1; } },
    named(job) { try { const { g, sheets } = this.plan(job.files[0], job.v); return sheets.length > 1 ? `Sheet ${(job.at || 0) + 1} of ${sheets.length}${job.v.per === 'real' || job.v.mode === 'same' ? `, ${g.n} on it` : ''}` : `1 sheet, ${sheets[0].length} on it`; } catch { return ''; } },
    async build(f, v, sheets, g, say) {
      const src = await PageKit.src(f), out = await PdfDraw.L.PDFDocument.create(), pages = src.getPages(); for (const [k, set] of sheets.entries()) {
        if (k % 5 === 0) await say?.(`Sheet ${k + 1} of ${sheets.length}`, k / sheets.length); const s = out.addPage([g.W, g.H]);
        for (const [j, i] of set.entries()) {
          let c = v.down === '1' ? Math.floor(j / g.r) : j % g.c; const r = v.down === '1' ? j % g.r : Math.floor(j / g.c); if (v.down === 'r') c = g.c - 1 - c; const leaf = await PdfDraw.leaf(out, pages[i]), box = { x: g.x + c * (g.w + g.gap), y: g.y + r * (g.h + g.gap), w: g.w, h: g.h - g.foot }, z = Math.min(box.w / leaf.w, box.h / leaf.h), w = leaf.w * z, h = leaf.h * z; PdfDraw.lay(s, leaf, box);
          if (v.line) PdfDraw.line(s, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h); if (g.foot) await PdfDraw.words(out, s, String(i + 1), { x: box.x + box.w / 2, y: box.y + (box.h + h) / 2 + 8, size: 8, colour: '#444444' }); if (v.mode === 'notes') PdfMove.rule(out, s, [box.x + g.w + 6 * MM, box.y, g.W - g.M - box.x - g.w - 6 * MM, g.h], 'lines');
        }
        if (v.marks && v.mode !== 'notes') { const xs = new Set(), ys = new Set(), put = (o, n) => o.add(+n.toFixed(2)); for (let c = 0; c < g.c; c++) { put(xs, g.x + c * (g.w + g.gap)); put(xs, g.x + c * (g.w + g.gap) + g.w); } for (let r = 0; r < g.r; r++) { put(ys, g.y + r * (g.h + g.gap)); put(ys, g.y + r * (g.h + g.gap) + g.h); } PageKit.ticks(s, xs, ys, [g.x, g.y, g.x + g.c * g.w + g.gap * (g.c - 1), g.y + g.r * g.h + g.gap * (g.r - 1)], Math.min(12, Math.max(4, g.M - 5))); }
      }
      return out.save();
    },
    async show(job) { const f = job.files[0], { g, sheets } = this.plan(f, job.v); return PageKit.peek(await this.build(f, job.v, [sheets[Math.min(job.at || 0, sheets.length - 1)]], g), g.W > g.H ? 760 : 560); },
    async run([f], v, { say }) { const { g, sheets } = this.plan(f, v); return { files: [PdfDraw.pdf(await this.build(f, v, sheets, g, say), PdfDraw.name(f, v.mode === 'same' ? `${g.n} copies on a sheet` : v.mode === 'notes' ? 'with lines for notes' : `${g.n} on a sheet`))], note: v.mode === 'same' ? `${g.n} on each of ${PdfJobs.s(sheets.length, 'sheet')}.${v.per === 'real' ? ' Print at 100%, not “fit to page”, to keep the real size.' : ''}` : `${PdfJobs.s(this.list(f, v).length, 'page')} on ${PdfJobs.s(sheets.length, 'sheet')}.` }; }
  },

  'pdf-booklet': {
    title: 'Booklet', sub: 'Pages put in order for printing, folding and stapling.', takes: 'pdf', each: true, sample: 1,
    fields: job => [{ id: 'paper', type: 'pick', label: 'Paper to print on', options: [['a4', 'A4 folded to A5'], ['a3', 'A3 folded to A4'], ['letter', 'Letter folded'], ['legal', 'Legal folded']] },
      { id: 'print', type: 'pick', label: 'Your printer', options: [['', 'Prints both sides'], ['long', 'Turns on the long edge'], ['hand', 'Prints one side']], hint: v => ({ '': 'Choose “turn on the short edge” when you print.', long: 'For a printer that can only turn on the long edge.', hand: 'Two files: print the fronts, put the pile back in turned over, then print the backs.' }[v.print || '']) },
      ...(job.files[0].pages > 24 ? [{ id: 'kind', type: 'pick', label: 'How it is made', options: [['', 'One fold, stapled'], ['sew', 'Small booklets, sewn or glued']] }, { id: 'n', type: 'number', label: 'Sheets in each small booklet', min: 1, max: 12, value: 4, when: v => v.kind === 'sew' }] : []),
      { id: 'side', type: 'pick', label: 'Opens from', options: [['', 'The right, like English'], ['1', 'The left, like Urdu']] }, ...(job.files[0].pages % 4 ? [{ id: 'fill', type: 'pick', label: 'Empty pages go', options: [['', 'At the end'], ['back', 'Before the last page']], hint: v => v.fill ? 'So the last page is the back cover.' : '' }] : []),
      PageKit.range('fold', 'Space at the fold', 5, 25), PageKit.range('edge', 'Space at the edges', 5, 20), PageKit.range('push', 'For a thick pile, move the inner pages in', 0, 8, { step: .5 }), { id: 'marks', type: 'switch', label: 'Show where to fold' }],
    /** The two pages of every side, in printing order. */
    sides(n, v) {
      const total = Math.ceil(n / 4) * 4, list = Array.from({ length: n }, (_, i) => i), empty = Array(total - n).fill(null); if (v.fill === 'back' && empty.length && n > 1) list.splice(n - 1, 0, ...empty); else list.push(...empty); const per = v.kind === 'sew' ? Math.max(1, Math.round(+v.n) || 4) * 4 : total, out = [];
      for (let a = 0; a < total; a += per) { const set = list.slice(a, a + per), m = set.length; for (let i = 0; i < m / 2; i++) { const pair = i % 2 ? [set[i], set[m - 1 - i]] : [set[m - 1 - i], set[i]]; if (v.side) pair.reverse(); out.push({ pair, sheet: a / 4 + (i >> 1), back: i % 2 === 1, in: m > 4 ? (i >> 1) / (m / 4 - 1) : 0 }); } } return out;
    },
    views(job) { return this.sides(job.files[0].pages, job.v).length; }, named(job) { const a = this.sides(job.files[0].pages, job.v), s = a[Math.min(job.at || 0, a.length - 1)]; return `Sheet ${s.sheet + 1} of ${a.length / 2}, ${s.back ? 'back' : 'front'}`; },
    async build(f, v, sides, say) {
      const src = await PageKit.src(f), out = await PdfDraw.L.PDFDocument.create(), L = PdfDraw.L, pages = src.getPages(), [H, W] = PdfDraw.PAPER[v.paper], e = v.edge * MM, g = v.fold * MM / 2;
      for (const [i, d] of sides.entries()) {
        if (i % 5 === 0) await say?.(`Side ${i + 1} of ${sides.length}`, i / sides.length); const s = out.addPage([W, H]), push = d.in * v.push * MM; for (let k = 0; k < 2; k++) if (d.pair[k] !== null) PdfDraw.lay(s, await PdfDraw.leaf(out, pages[d.pair[k]]), { x: (k ? W / 2 + g : e) + (k ? -push : push), y: e, w: W / 2 - e - g, h: H - 2 * e }, { clip: false });
        if (v.marks) s.pushOperators(L.pushGraphicsState(), L.setLineWidth(.5), L.setStrokingRgbColor(.45, .45, .45), L.setDashPattern([3, 3], 0), L.moveTo(W / 2, 0), L.lineTo(W / 2, 14), L.moveTo(W / 2, H), L.lineTo(W / 2, H - 14), L.stroke(), L.popGraphicsState()); if (v.print === 'long' && d.back) s.setRotation(L.degrees(180));
      }
      return out.save();
    },
    async show(job) { const f = job.files[0], a = this.sides(f.pages, job.v), s = a[Math.min(job.at || 0, a.length - 1)]; return PageKit.peek(await this.build(f, { ...job.v, print: '' }, [s]), 760); },
    async run([f], v, { say }) {
      const all = this.sides(f.pages, v), sheets = all.length / 2, left = all.flatMap(s => s.pair).filter(p => p === null).length, note = `${PdfJobs.s(sheets, 'sheet')} of paper.${left ? ` ${left === 1 ? 'One page is' : `${left} pages are`} left empty to fill the last sheet.` : ''}`;
      if (v.print === 'hand') return { files: [PdfDraw.pdf(await this.build(f, v, all.filter(s => !s.back), say), PdfDraw.name(f, 'booklet fronts')), PdfDraw.pdf(await this.build(f, v, all.filter(s => s.back).reverse(), say), PdfDraw.name(f, 'booklet backs'))], note: `${note} The backs are last one first, so the pile only has to be turned over.` };
      return { files: [PdfDraw.pdf(await this.build(f, v, all, say), PdfDraw.name(f, 'booklet'))], note: `${note} Print on both sides and turn on the ${v.print === 'long' ? 'long' : 'short'} edge.${v.kind === 'sew' ? ` Fold every ${PdfJobs.s(Math.max(1, Math.round(+v.n) || 4), 'sheet')} together.` : ' Fold the pile down the middle.'}` };
    }
  },

  'pdf-poster': {
    title: 'Poster', sub: 'One page made large, over several sheets to join.', takes: 'pdf', each: true, sample: 1,
    END: { a3: [841.89, 1190.55], a2: [1190.55, 1683.78], a1: [1683.78, 2383.94], a0: [2383.94, 3370.39] },
    fields: job => [{ id: 'by', type: 'pick', label: 'How large', options: [['n', 'Number of sheets'], ['end', 'Finished size'], ['real', 'As large as it is']], hint: v => v.by === 'real' ? 'For a plan or drawing larger than your printer’s paper.' : '' }, { id: 'size', type: 'pick', label: 'Sheets', options: [['2,1', '2'], ['2,2', '4'], ['2,3', '6'], ['3,3', '9'], ['3,4', '12'], ['4,4', '16'], ['5,5', '25']], value: '2,2', when: v => v.by === 'n' }, { id: 'end', type: 'pick', label: 'Finished size', options: [['a3', 'A3'], ['a2', 'A2'], ['a1', 'A1'], ['a0', 'A0']], value: 'a2', when: v => v.by === 'end' }, { id: 'paper', type: 'pick', label: 'Paper in your printer', options: [['a4', 'A4'], ['a3', 'A3'], ['letter', 'Letter'], ['legal', 'Legal']] },
      PageKit.range('lap', 'Overlap for glue', 8, 20), { id: 'marks', type: 'switch', label: 'Cutting marks and sheet numbers', value: true }, ...(job.files[0].pages > 1 ? PdfDraw.WHICH : [])],
    plan(v, w, h) {
      const P = PdfDraw.PAPER[v.paper], lap = v.lap * MM, M = 7 * MM; let best = null; const end = v.by === 'end' && this.END[v.end], big = v.by === 'real' ? 1 : end && Math.min((w > h ? end[1] : end[0]) / w, (w > h ? end[0] : end[1]) / h);
      for (const [W, H] of [P, [P[1], P[0]]]) { const X = W - 2 * M, Y = H - 2 * M, need = (len, side) => Math.max(1, Math.ceil((len * big - lap - .5) / (side - lap))); if (big) { const c = need(w, X), r = need(h, Y); if (!best || c * r < best.c * best.r) best = { k: big, c, r, W, H, X, Y, M, lap }; } else { const [a, b] = v.size.split(',').map(Number); for (const [c, r] of [[a, b], [b, a]]) { const k = Math.min((c * X - (c - 1) * lap) / w, (r * Y - (r - 1) * lap) / h); if (!best || k > best.k + 1e-6) best = { k, c, r, W, H, X, Y, M, lap }; } } }
      if (best.c * best.r > 100) throw new Error(`That would take ${best.c * best.r} sheets. Choose a smaller size.`); return best;
    },
    of(job) { try { return PdfDraw.which(job.v, job.files[0].pages); } catch { return [0]; } }, views(job) { return this.of(job).length; },
    named(job) { try { const list = this.of(job), { w, h } = PdfMark.view(job.files[0].doc.getPage(list[Math.min(job.at || 0, list.length - 1)])), p = this.plan(job.v, w, h); return `${PdfJobs.s(p.c * p.r, 'sheet')}, ${Math.round(w * p.k / MM / 10)} × ${Math.round(h * p.k / MM / 10)} cm`; } catch { return ''; } },
    async show(job) { const list = this.of(job), i = list[Math.min(job.at || 0, list.length - 1)], c = await PageKit.page(job, i), { w, h } = PdfMark.view(job.files[0].doc.getPage(i)), p = this.plan(job.v, w, h), lines = [], tags = [], X = (p.X - p.lap) / p.k / w, Y = (p.Y - p.lap) / p.k / h; for (let n = 1; n < p.c; n++) lines.push([n * X, 0, n * X, 1]); for (let n = 1; n < p.r; n++) lines.push([0, n * Y, 1, n * Y]); if (p.c * p.r <= 30) for (let r = 0; r < p.r; r++) for (let q = 0; q < p.c; q++) tags.push([Math.min(.97, (q + .5) * X), Math.min(.97, (r + .5) * Y), r * p.c + q + 1]); return PageKit.guide(c, lines, tags); },
    async run([f], v, { say }) {
      const src = await PageKit.src(f), out = await PdfDraw.L.PDFDocument.create(), L = PdfDraw.L, list = PdfDraw.which(v, f.pages), wide = list.length > 1; let made = 0;
      for (const [n, i] of list.entries()) {
        const leaf = await PdfDraw.leaf(out, src.getPage(i)), p = this.plan(v, leaf.w, leaf.h); await say(`Page ${i + 1}`, n / list.length);
        for (let r = 0; r < p.r; r++) for (let c = 0; c < p.c; c++) {
          const s = out.addPage([p.W, p.H]), x = c * (p.X - p.lap), y = r * (p.Y - p.lap); made++; if (leaf.ref) s.pushOperators(L.pushGraphicsState(), L.rectangle(p.M, p.M, p.X, p.Y), L.clip(), L.endPath(), L.concatTransformationMatrix(p.k, 0, 0, p.k, p.M - x, p.H - p.M + y - leaf.h * p.k), L.drawObject(s.node.newXObject('FyL', leaf.ref)), L.popGraphicsState());
          if (v.marks) { const xs = [p.M, p.M + p.X], ys = [p.M, p.M + p.Y]; if (c && p.lap) xs.push(p.M + p.lap); if (r && p.lap) ys.push(p.M + p.lap); PageKit.ticks(s, xs, ys, [p.M, p.M, p.M + p.X, p.M + p.Y], 10); await PdfDraw.words(out, s, `${wide ? `Page ${i + 1}, sheet` : 'Sheet'} ${r * p.c + c + 1} of ${p.r * p.c} (row ${r + 1}, place ${c + 1})`, { x: p.W / 2, y: p.H - 9, size: 7, colour: '#6B7280' }); }
        }
      }
      return { files: [PdfDraw.pdf(await out.save(), PdfDraw.name(f, 'poster'))], note: `${PdfJobs.s(made, 'sheet')}. Print at 100%, not “fit to page”.${v.lap ? ' The second mark on a sheet shows how far the one before it covers.' : ''}` };
    }
  },

  'pdf-long': {
    title: 'One long page', sub: 'Pages joined into one, to scroll without a break.', takes: 'pdf', each: true, sample: 1, go: 'Join the pages',
    fields: job => [{ id: 'side', type: 'pick', label: 'Join them', options: [['', 'One under the other'], ['1', 'Side by side']] }, ...(job.files[0].pages > 2 ? [{ id: 'by', type: 'pick', label: 'Pages in each long page', options: [['', 'All of them'], ['n', 'A few']] }, { id: 'n', type: 'number', label: 'How many', min: 2, max: 100, value: 2, when: v => v.by === 'n' }] : []), { id: 'even', type: 'switch', label: 'Make them equally wide', hint: 'When the pages are of different sizes', value: true }, PageKit.range('gap', 'Space between', 0, 30), { id: 'line', type: 'switch', label: 'A line between pages' }, ...PdfDraw.WHICH],
    MOST: 14300,                                       // a PDF page cannot be longer than this
    plan(f, v) {
      const list = PdfDraw.which(v, f.pages), side = Boolean(v.side), gap = v.gap * MM, size = list.map(i => { const { w, h } = PdfMark.view(f.doc.getPage(i)); return side ? [h, w] : [w, h]; }), wide = Math.max(...size.map(s => s[0])), most = v.by === 'n' ? Math.max(2, Math.round(+v.n) || 2) : Infinity, out = []; let one = null;
      list.forEach((i, k) => { const z = v.even ? wide / size[k][0] : 1, a = size[k][0] * z, b = size[k][1] * z; if (!one || one.p.length >= most || one.len + gap + b > this.MOST) out.push(one = { p: [], len: 0, wide: 0 }); else one.len += gap; one.p.push({ i, a, b, at: one.len }); one.len += b; one.wide = Math.max(one.wide, a); }); return out;
    },
    views(job) { try { return this.plan(job.files[0], job.v).length; } catch { return 1; } }, named(job) { try { const all = this.plan(job.files[0], job.v), o = all[Math.min(job.at || 0, all.length - 1)]; return `${all.length > 1 ? `${(job.at || 0) + 1} of ${all.length}: page` : 'Page'}${o.p.length > 1 ? 's' : ''} ${PdfJobs.span(o.p.map(x => x.i + 1))}`; } catch { return ''; } },
    async build(f, v, plan, say) { const src = await PageKit.src(f), L = PdfDraw.L, out = await L.PDFDocument.create(); for (const [k, o] of plan.entries()) { await say?.(`Long page ${k + 1}`, k / plan.length); const W = v.side ? o.len : o.wide, H = v.side ? o.wide : o.len, s = out.addPage([W, H]); for (const [j, { i, a, b, at }] of o.p.entries()) { const w = v.side ? b : a, h = v.side ? a : b, x = v.side ? at : (W - w) / 2, y = v.side ? (H - h) / 2 : at; PdfDraw.lay(s, await PdfDraw.leaf(out, src.getPage(i)), { x, y, w, h }); if (v.line && j) { const g = v.gap * MM / 2, p = at - g; s.pushOperators(L.pushGraphicsState(), L.setLineWidth(.8), L.setStrokingRgbColor(.6, .65, .65), ...(v.side ? [L.moveTo(p, 0), L.lineTo(p, H)] : [L.moveTo(0, H - p), L.lineTo(W, H - p)]), L.stroke(), L.popGraphicsState()); } } } return out.save(); },
    async show(job) { const f = job.files[0], all = this.plan(f, job.v), o = all[Math.min(job.at || 0, all.length - 1)], few = { ...o, p: o.p.slice(0, 3) }; if (o.p.length > 3) few.len = o.p[2].at + o.p[2].b; return PageKit.peek(await this.build(f, job.v, [few]), job.v.side ? 900 : 360); },
    async run([f], v, { say }) { const plan = this.plan(f, v), n = plan.reduce((s, o) => s + o.p.length, 0); return { files: [PdfDraw.pdf(await this.build(f, v, plan, say), PdfDraw.name(f, 'long'))], note: `${PdfJobs.s(n, 'page')} in ${PdfJobs.s(plan.length, 'long page')}.${plan.length > 1 && v.by !== 'n' ? ' A PDF page can only be five metres long, so it was cut there.' : ''} It is for reading and sending, not for printing.` }; }
  }
});

/* =========================================================
   Which pages, and in what order
   ========================================================= */
ToolKit.add({
  'pdf-cut': {
    ...ToolKit.T['pdf-split'], title: 'Split into files', sub: 'By number of pages, by size, by bookmark or by your own ranges.', one: true,
    WAYS: [...ToolKit.T['pdf-split'].WAYS.slice(1), ToolKit.T['pdf-split'].WAYS[0]],
    own(job) { job.v.by ||= 'cut'; return ToolKit.T['pdf-split'].own.call(this, job); }
  },

  'pdf-mix': {
    title: 'Mix two PDFs', sub: 'For a scan of all the fronts and a scan of all the backs.', takes: 'pdf', two: ['First, the file with the front sides.', 'Now the file with the back sides.'], min: 2, sample: 0, go: 'Mix them',
    fields: [{ id: 'back', type: 'switch', label: 'The second file is in reverse order', hint: 'It is, when the pile was turned over and scanned again', value: true }, { id: 'n', type: 'number', label: 'Pages in turn from the first', min: 1, max: 50, value: 1 }, { id: 'm', type: 'number', label: 'Pages in turn from the second', min: 1, max: 50, value: 1 },
      { type: 'html', html: job => { const [a, b] = job.files, l = ToolKit.T['pdf-mix'].plan(a.pages, b.pages, job.v), say = x => `${x.f ? 'back' : 'front'} ${x.i + 1}`; return PageKit.tell(`Order: ${l.slice(0, 6).map(say).join(', ')}${l.length > 6 ? ` … ${say(l[l.length - 1])}` : ''}.${a.pages !== b.pages ? ` The files have ${a.pages} and ${b.pages} pages, so check that no page was missed.` : ''}`); } }],
    plan(a, b, v) { const n = Math.max(1, Math.round(+v.n) || 1), m = Math.max(1, Math.round(+v.m) || 1), A = Array.from({ length: a }, (_, i) => ({ f: 0, i })), B = Array.from({ length: b }, (_, i) => ({ f: 1, i: v.back ? b - 1 - i : i })), out = []; while (A.length || B.length) out.push(...A.splice(0, n), ...B.splice(0, m)); return out; },
    async run([a, b], v) {
      const doc = await PdfMark.load(a.bytes), A = PdfMark.own(doc), other = await PdfDraw.flat(b), B = await doc.copyPages(other, other.getPageIndices()), plan = this.plan(a.pages, b.pages, v), marks = [[a, 0], [b, 1]].flatMap(([f, k]) => PdfDraw.outline(f.doc || other).map(x => ({ ...x, at: plan.findIndex(p => p.f === k && p.i === x.at) }))).sort((x, y) => x.at - y.at);
      PdfMark.order(doc, plan.map(p => (p.f ? B : A)[p.i])); PdfDraw.setOutline(doc, marks); return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(a, 'both sides'))], note: a.pages === b.pages ? `${PdfJobs.s(plan.length, 'page')}.` : `The files have ${a.pages} and ${b.pages} pages, so the extra ones are at the end.` };
    }
  },

  'pdf-swap': {
    title: 'Replace pages', sub: 'Put corrected pages in place of old ones.', takes: 'pdf', two: ['First, the PDF to change.', 'Now the PDF with the new pages.'], min: 2, sample: 0, go: 'Replace them',
    fields: job => [{ id: 'a', type: 'text', label: 'Old pages to take out of the first PDF', placeholder: '3 or 3-5', value: job.files[1].pages === 1 || job.files[0].pages === 1 ? '1' : `1-${Math.min(job.files[0].pages, job.files[1].pages)}` }, { id: 'b', type: 'text', label: 'New pages to put there from the second', placeholder: '1 or 1-3', value: job.files[1].pages === 1 ? '1' : `1-${job.files[1].pages}` }, { type: 'html', html: job => `<p class="tk-hint tk-note" role="status" id="pg-swap">${esc(ToolKit.T['pdf-swap'].say(job))}</p>` }],
    plan([a, b], v) {
      const old = [...new Set(PdfDraw.pages(v.a, a.pages))], add = PdfDraw.pages(v.b, b.pages), out = [], gone = new Set(old); const one = old.length === add.length, first = Math.min(...old); for (let i = 0; i < a.pages; i++) { if (one && gone.has(i)) out.push({ f: 1, i: add[old.indexOf(i)] }); else { if (!one && i === first) out.push(...add.map(i => ({ f: 1, i }))); if (!gone.has(i)) out.push({ f: 0, i }); } } return { out, old, add };
    },
    say(job) { try { const { out, old, add } = this.plan(job.files, job.v); return `Page${old.length === 1 ? '' : 's'} ${PdfJobs.span(old.map(i => i + 1))} of ${job.files[0].name} will be page${add.length === 1 ? '' : 's'} ${PdfJobs.span(add.map(i => i + 1))} of ${job.files[1].name}. ${PdfJobs.s(out.length, 'page')} in all.`; } catch (err) { return err.message; } },
    shown(job) { $('#tk').addEventListener('input', () => { const p = $('#pg-swap'); if (p && job === ToolKit.job) p.textContent = this.say(job); }); },
    async run([a, b], v) {
      const { out, old, add } = this.plan([a, b], v), doc = await PdfMark.load(a.bytes), A = PdfMark.own(doc), src = await PdfDraw.flat(b), used = new Set(out.filter(p => p.f).map(p => p.i)), list = [...used], got = new Map((await doc.copyPages(src, list)).map((p, k) => [list[k], p])), had = new Set(), marks = PdfDraw.outline(doc).map(m => { const k = old.indexOf(m.at), at = out.findIndex(p => k >= 0 ? p.f && p.i === add[Math.min(k, add.length - 1)] : !p.f && p.i === m.at); return { ...m, at }; }).filter(m => m.at >= 0);
      const pages = out.map(p => { if (!p.f) return A[p.i]; const g = got.get(p.i); if (had.has(p.i)) return PdfMove.twin(doc, g); had.add(p.i); return g; }); PdfMark.order(doc, pages); PdfDraw.setOutline(doc, marks); for (const i of old) PdfMark.forget(doc, A[i]); PdfMark.prune(doc);
      return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(a, 'updated'))], note: `${PdfJobs.s(old.length, 'page')} replaced by ${add.length}. The file has ${PdfJobs.s(out.length, 'page')} now.` };
    }
  },

  'pdf-order': {
    title: 'Change the order', sub: 'Last page first, fronts and backs, or move pages.', takes: 'pdf', each: true, sample: 0, go: 'Save the new order',
    fields: job => [{ id: 'how', type: 'pick', label: 'New order', options: [['rev', 'Last page first'], ['fb', 'Fronts, then backs'], ['mix', 'Fronts and backs together'], ['move', 'Move pages'], ['rep', 'Several copies']], hint: v => ({ rev: 'For a pile that was scanned from the bottom.', fb: 'To print both sides on a printer that prints one.', mix: 'For one scan with all the fronts first and then all the backs.', move: 'For moving pages by hand, use Organise.', rep: 'The same pages again and again in one file.' }[v.how]) },
      { id: 'back', type: 'switch', label: 'The backs are last one first', hint: 'As they are when the pile is turned over', value: true, when: v => v.how === 'fb' || v.how === 'mix' }, { id: 'pages', type: 'text', label: 'Pages to move', placeholder: '5-7', value: String(job.files[0].pages), when: v => v.how === 'move' }, { id: 'to', type: 'number', label: 'Put them after page', hint: '0 puts them first', min: 0, max: job.files[0].pages, value: 0, when: v => v.how === 'move' },
      { id: 'n', type: 'number', label: 'How many copies', min: 2, max: 100, value: 2, when: v => v.how === 'rep' }, { id: 'each', type: 'pick', label: 'In this order', options: [['', '1 2 3, 1 2 3'], ['1', '1 1, 2 2, 3 3']], when: v => v.how === 'rep' }, { type: 'html', html: job => `<p class="tk-hint tk-note" role="status" id="pg-order">${esc(ToolKit.T['pdf-order'].say(job))}</p>` }],
    plan(n, v) {
      const all = Array.from({ length: n }, (_, i) => i); if (v.how === 'fb') { const b = all.filter(i => i % 2); if (n % 2) b.push(null); return [...all.filter(i => i % 2 === 0), ...(v.back ? b.reverse() : b)]; } if (v.how === 'mix') { const h = Math.ceil(n / 2), b = all.slice(h); if (v.back) b.reverse(); return all.slice(0, h).flatMap((i, k) => b[k] === undefined ? [i] : [i, b[k]]); }
      if (v.how === 'move') { const go = [...new Set(PdfDraw.pages(v.pages, n))], to = Math.min(n, Math.max(0, Math.round(+v.to) || 0)), rest = i => !go.includes(i); return [...all.slice(0, to).filter(rest), ...go, ...all.slice(to).filter(rest)]; } if (v.how === 'rep') { const k = Math.min(100, Math.max(2, Math.round(+v.n) || 2)); if (k * n > 5000) throw new Error('That would make more than 5,000 pages.'); return v.each ? all.flatMap(i => Array(k).fill(i)) : Array.from({ length: k }, () => all).flat(); } return all.reverse();
    },
    say(job) { try { const l = this.plan(job.files[0].pages, job.v); return `New order: ${PageKit.order(l)}.${job.v.how === 'rep' ? ` ${l.length} pages.` : ''}`; } catch (err) { return err.message; } },
    shown(job) { $('#tk').addEventListener('input', () => { const p = $('#pg-order'); if (p && job === ToolKit.job) p.textContent = this.say(job); }); },
    async run([f], v) { const l = this.plan(f.pages, v), blank = l.includes(null); if (v.how !== 'rep' && l.length === f.pages && l.every((p, i) => p === i)) return { files: [], note: 'That is the order they are in already.' }; return { files: [PdfDraw.pdf(await PdfMark.arrange(f.bytes, l.map(from => from === null ? { blank: true, like: f.pages - 1 } : { from })), PdfDraw.name(f, { rev: 'reversed', fb: 'fronts then backs', mix: 'both sides', move: 'new order', rep: `${v.n} copies` }[v.how] || 'reversed'))], note: `${v.how === 'fb' ? `Print pages 1 to ${Math.ceil(f.pages / 2)}, turn the pile over, then print the rest.${blank ? ' One blank page was added for the last back.' : ''}` : ''}` }; }
  },

  'pdf-blank-add': {
    title: 'Add blank pages', sub: 'For notes, or so a chapter starts on the right.', takes: 'pdf', each: true, sample: 0, go: 'Add them',
    fields: job => [{ id: 'where', type: 'pick', label: 'Where', options: [['end', 'At the end'], ['start', 'At the start'], ['each', 'After every page'], ['after', 'After some pages'], ...(ToolKit.T['pdf-blank-add'].left(job.files[0]).length ? [['right', 'So chapters start on the right']] : []), ...(job.files[0].pages % 2 ? [['odd', 'To make the count even']] : [])], hint: v => v.where === 'right' ? 'A chapter is a main bookmark of this PDF.' : v.where === 'odd' ? 'So the next thing printed starts on a new sheet.' : '' }, { id: 'pages', type: 'text', label: 'After which pages', placeholder: '3, 8', value: '1', when: v => v.where === 'after' }, { id: 'n', type: 'number', label: 'How many blank pages', min: 1, max: 50, value: 1, when: v => !/^(right|odd)$/.test(v.where) }, { id: 'look', type: 'pick', label: 'What is on them', options: [['', 'Nothing'], ['lines', 'Lines'], ['squares', 'Squares'], ['dots', 'Dots']] }],
    /** Chapters that start on a left-hand page, counting the blanks put in before them. */
    left(f) { const out = []; let more = 0; for (const at of [...new Set(PdfDraw.outline(f.doc).filter(b => !b.lvl).map(b => b.at))].sort((a, b) => a - b)) if ((at + more) % 2) { out.push(at); more++; } return out; },
    async run([f], v) {
      const n = Math.min(50, Math.max(1, Math.round(v.n) || 1)), at = v.where === 'after' ? new Set(PdfDraw.pages(v.pages, f.pages)) : null, plan = [], gap = (like, k = n) => { for (; k > 0; k--) plan.push({ blank: true, like }); }, before = v.where === 'right' ? new Set(this.left(f)) : null; if (v.where === 'start') gap(0);
      for (let i = 0; i < f.pages; i++) { if (before?.has(i)) gap(i, 1); plan.push({ from: i }); if (v.where === 'each' || at?.has(i)) gap(i); } if (v.where === 'end') gap(f.pages - 1); if (v.where === 'odd' && f.pages % 2) gap(f.pages - 1, 1); let bytes = await PdfMark.arrange(f.bytes, plan);
      if (v.look) { const doc = await PdfMark.load(bytes), e = 12 * MM; plan.forEach((p, i) => { if (p.blank) { const page = doc.getPage(i), { w, h } = PdfMark.view(page); PdfMove.rule(doc, page, [e, e, w - 2 * e, h - 2 * e], v.look); } }); bytes = await PdfMark.bytes(doc); } const put = plan.flatMap((p, i) => p.blank ? [i + 1] : []);
      return { files: [PdfDraw.pdf(bytes, PdfDraw.name(f, 'with blanks'))], note: `${PdfJobs.s(put.length, 'blank page')} added, at ${PdfJobs.span(put.slice(0, 40))}${put.length > 40 ? ' and further on' : ''}. ${plan.length} pages in all.` };
    }
  },

  'pdf-blank-off': PageKit.finder('Remove blank pages', 'Finds the empty pages, as scanners leave them.', {
    word: 'blank', ask: 'What counts as blank', options: [['speck', 'Scanner specks are fine'], ['none', 'Nothing on it at all'], ['num', 'Only a page number']],
    async look(pdf, i) { const p = await pdf.getPage(i + 1), text = (await PdfView.wordsOn(p)).items.map(t => t.str || '').join('').trim(); return { text, ink: PageKit.full((await PdfView.renderPage(pdf, i + 1, { targetWidth: 420, own: true })).canvas) }; },
    find: (seen, how) => seen.flatMap((s, i) => (how === 'none' ? !s.text && s.ink === 0 : how === 'speck' ? !s.text && s.ink < .0012 : s.text.length < 14 && /^[\s\-–—|.()\d/ofpagePAGE]*$/.test(s.text) && s.ink < .0016) ? [{ i, why: 'blank' }] : [])
  }),

  'pdf-same': PageKit.finder('Remove repeated pages', 'Finds a page that is in the file twice.', {
    word: 'repeated', ask: 'What counts as the same', options: [['same', 'Exactly the same'], ['near', 'Nearly the same']],
    async look(pdf, i) { const p = await pdf.getPage(i + 1), text = (await PdfView.wordsOn(p)).items.map(t => t.str || '').join(' ').replace(/\s+/g, ' ').trim(), c = (await PdfView.renderPage(pdf, i + 1, { targetWidth: 300, own: true })).canvas, z = Pic.canvas(40, 56), g = z.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 40, 56); return { text, wide: c.width / c.height, pic: Cleanup.gray(z).g, ink: PageKit.full(c) }; },
    find(seen, how) {
      const out = [], kept = [], far = (a, b) => { let d = 0, top = 0; for (let k = 0; k < a.length; k++) { const x = Math.abs(a[k] - b[k]); d += x; if (x > top) top = x; } return [d / a.length, top]; }; // An empty page is not a repeat: that is Remove blank pages.
      seen.forEach((s, i) => { if (s.ink < .0004 && !s.text) return; const as = kept.find(k => { const o = seen[k]; if (Math.abs(o.wide - s.wide) > .02) return false; const [d, top] = far(o.pic, s.pic); return how === 'same' ? o.text === s.text && d < .6 && top < 22 : (o.text === s.text || !o.text || !s.text) && d < 5; }); if (as === undefined) kept.push(i); else out.push({ i, why: `same as ${as + 1}` }); }); return out;
    }
  })
});
