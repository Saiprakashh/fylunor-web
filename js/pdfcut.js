/* Fylunor — taking things out of a PDF for good.
 *
 * A black box drawn over words hides nothing: the words are still in the file, and
 * anyone can copy them out. So the box is the last thing drawn here, not the first:
 *
 *   letters    each letter under a mark leaves the page's own orders. The letters
 *              beside it stay real letters, in their own font, in their own place
 *   pictures   the dots under a mark are painted over inside the picture itself
 *   drawings   a shape that lies under a mark is not drawn any more
 *   the rest   form answers, comments and links under a mark go, and so does the
 *              same wording in bookmarks, file facts and descriptions
 *
 * The result is opened again and read. A page that still has a letter under a mark,
 * or that cannot be read surely, is made into a picture with the mark painted in,
 * because then there is nothing underneath. If even that does not come out clean,
 * no file is given.
 *
 * Marks are [x, y, w, h] in points from the top left of the page as it is seen.
 */
const PdfCut = {
  get L() { return PdfOps.lib; },
  N: s => PdfOps.lib.PDFName.of(s),

  /* ================= finding ================= */
  /** Where each letter of a line is: [x0, y0, x1, y1] for every place in l.full. */
  places(l, seen) {
    const out = []; for (const { from, b } of l.parts) { while (out.length < from) out.push(null); for (const c of this.letters(b.s, seen)) for (let k = 0; k < c.t.length; k++) out.push(c.box); } return out;
  },
  /** The letters of one order, each with its corners on the page. */
  letters(s, seen) {
    const M = PdfInk.mul(s.m, seen), g = s.g, out = []; let x = 0;
    (s.gl || []).forEach((c, i) => {
      if (typeof c === 'number') { if (-c > 180 && i) out.push({ i, t: ' ', num: true, box: null }); x += -c / 1000 * g.size; return; }
      const w = c.width / 1000 * g.size, at = (u, v) => PdfMark.at(M, u * g.Tz, v * g.size + g.Ts), P = [at(x, -.24), at(x + w, -.24), at(x, .86), at(x + w, .86)], X = P.map(p => p[0]), Y = P.map(p => p[1]);
      out.push({ i, t: c.unicode || '', box: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)], in: [.25, .5, .75].flatMap(u => [.08, .36, .62].map(v => at(x + w * u, v))), w }); x += w + g.Tc + (c.isSpace && c.originalCharCode === 32 ? g.Tw : 0);
    });
    return out;
  },
  /** The lines of a page in reading order, whichever way they can be had. */
  async page(doc, pdf, i, book) {
    let got = null; try { got = await PdfInk.read(doc, pdf, i, book); } catch (err) { console.warn('Page', i + 1, 'could not be taken apart', err); }
    const v = PdfMark.view(doc.getPage(i)); let lines;
    if (got?.sure) lines = got.lines.filter(l => l.text.trim()).map(l => ({ text: l.text, x: l.x, y: l.y, h: l.h, at: this.places(l, got.seen) }));
    else {
      const seen = PdfInk.inv(v.m); lines = (await PdfView.wordsOn(await pdf.getPage(i + 1))).items.filter(t => t.str?.trim()).map(t => { const [a, b, c, d, e, f] = t.transform, l = Math.hypot(a, b) || 1, H = Math.hypot(c, d) || l, n = [...t.str].length, box = k => { const P = [[0, -.24], [1, -.24], [0, .86], [1, .86]].map(([u, z]) => { const q = (k + u) / n * (t.width || 0); return PdfMark.at(seen, e + a / l * q + c * z, f + b / l * q + d * z); }), X = P.map(p => p[0]), Y = P.map(p => p[1]); return [Math.min(...X) - H * .2, Math.min(...Y), Math.max(...X) + H * .2, Math.max(...Y)]; }, at = []; [...t.str].forEach((ch, k) => { for (const _ of ch) at.push(box(k)); }); return { text: t.str, x: at[0][0], y: at[0][1], h: at[0][3] - at[0][1], at }; });
    }
    lines.sort((p, q) => Math.abs(p.y - q.y) < Math.min(p.h, q.h) * .4 ? p.x - q.x : p.y - q.y);
    const area = v.w * v.h, scan = got?.pics?.some(p => p.box[2] * p.box[3] > area * .4) || false;
    return { lines, sure: Boolean(got?.sure), scan, empty: !lines.length, w: v.w, h: v.h };
  },
  /** What is wanted, as a pattern: spaces may be a line's end, and a number may have gaps in it. */
  words(t, { whole = false, exact = false } = {}) {
    const s = String(t).trim().replace(/\s+/g, ' '), dig = /^\+?[\d\s()-]{5,}$/.test(s), q = c => c.replace(/[.*+?^${}()|[\]\\\-/]/g, '\\$&'), body = dig ? [...s.replace(/[\s()-]/g, '')].map(q).join('[\\s()-]{0,2}') : s.split(' ').map(q).join('\\s+');
    return new RegExp(whole ? `(?<![\\p{L}\\p{M}\\p{N}])${body}(?![\\p{L}\\p{M}\\p{N}])` : body, exact ? 'gu' : 'giu');
  },
  /** Every place on a page where a pattern is found: { text, boxes }, one box for each line it runs over. */
  hits(page, re, ok = () => true) {
    let S = ''; const map = []; page.lines.forEach((l, k) => { if (k) { S += '\n'; map.push(null); } for (let c = 0; c < l.text.length; c++) map.push([k, c]); S += l.text; });
    const out = [];
    for (const m of S.matchAll(re)) {
      if (!m[0] || !ok(m[0])) continue; const by = new Map();
      for (let c = m.index; c < m.index + m[0].length; c++) { const p = map[c], b = p && page.lines[p[0]].at[p[1]]; if (!b) continue; const o = by.get(p[0]); if (o) { o[0] = Math.min(o[0], b[0]); o[1] = Math.min(o[1], b[1]); o[2] = Math.max(o[2], b[2]); o[3] = Math.max(o[3], b[3]); } else by.set(p[0], [...b]); }
      if (by.size) out.push({ text: m[0].replace(/\s+/g, ' '), boxes: [...by.values()].map(([a, b, c, d]) => [a - .3, b, c - a + .6, d - b]) });
    }
    return out;
  },
  digits: s => s.replace(/\D/g, ''),
  luhn(s) { const d = this.digits(s); let n = 0; for (let i = 0; i < d.length; i++) { let v = +d[d.length - 1 - i]; if (i % 2 && (v *= 2) > 9) v -= 9; n += v; } return d.length >= 13 && n % 10 === 0; },
  /** The last digit of an Aadhaar number is worked out from the others, so other long numbers can be told apart from one. */
  verhoeff(s) { const D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'], P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258']; let c = 0; [...this.digits(s)].reverse().forEach((n, i) => { c = +D[c][+P[i % 8][+n]]; }); return c === 0; },
  /** Private things that can be told by their shape. */
  KINDS: {
    phones: ['Phone numbers', () => Work.shape('phones')],
    emails: ['Emails and UPI', () => /[\w.+-]+@[\w-]+(?:\.[\w-]+)*/gu],
    ids: ['ID numbers', () => /(?<![\w])(?:[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}|[A-Z]{5}\d{4}[A-Z]|\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]|[A-PR-WY][1-9]\d{6}|[A-Z]{3}\d{7})(?![\w])/gu, s => /^\d/.test(s) && /^[\d -]+$/.test(s) ? PdfCut.verhoeff(s) : true],
    money: ['Cards and accounts', () => /(?<![\w.,/-])(?:\d(?:[ -]?\d){12,18}|\d{9,18}|[A-Z]{4}0[A-Z\d]{6})(?![\w]|[.,]\d)/gu, s => { const d = PdfCut.digits(s); return /[A-Z]/.test(s) || !/[ -]/.test(s) && !(d.length === 10 && /^[6-9]/.test(d)) && !(d.length === 12 && PdfCut.verhoeff(d)) || PdfCut.luhn(s); }],
    dates: ['Dates', () => Work.shape('dates')],
    amounts: ['Amounts', () => Work.shape('amounts')]
  },

  /* ================= taking out ================= */
  over: (b, m) => b[0] < m[0] + m[2] && b[2] > m[0] && b[1] < m[1] + m[3] && b[3] > m[1],
  under(c, marks) { return Boolean(c.box) && marks.some(m => this.over(c.box, m) && (c.in || []).some(([x, y]) => x > m[0] && x < m[0] + m[2] && y > m[1] && y < m[1] + m[3])); },
  /** A page's own copy of the pieces it shares with other pages, so only this page changes. */
  alone(doc, page) {
    const L = this.L, N = this.N, copy = (res, deep) => { const r = res.clone(doc.context), X = r.lookup(N('XObject')); if (X instanceof L.PDFDict && deep < 12) { const nx = X.clone(doc.context); for (const [k, v] of X.entries()) { const st = doc.context.lookup(v); if (!(st instanceof L.PDFRawStream) || st.dict.lookup(N('Subtype')) !== N('Form')) continue; const one = L.PDFRawStream.of(st.dict.clone(doc.context), st.contents), in2 = one.dict.lookup(N('Resources')); if (in2 instanceof L.PDFDict) one.dict.set(N('Resources'), copy(in2, deep + 1)); nx.set(k, doc.context.register(one)); } r.set(N('XObject'), nx); } return r; };
    const res = page.node.Resources(); if (res) page.node.set(N('Resources'), copy(res, 0));
  },
  /** One order again, without the letters under the marks. What follows stays where it was. */
  less(s, gone) {
    const gl = s.gl, codes = s.strs.flat(), n = gl.filter(c => typeof c !== 'number').length, step = codes.length / n, g = s.g; if (step !== 1 && step !== 2) return PdfInk.gone(s);
    let out = '', run = '', move = 0, k = 0; const flush = () => { if (run) { out += `<${run}>`; run = ''; } }, shift = () => { if (move) { flush(); out += PdfInk.num(move); move = 0; } };
    gl.forEach((c, i) => {
      if (typeof c === 'number') { move += c; return; } const code = codes.slice(k, k += step);
      if (gone.has(i)) move -= c.width + (g.size ? (g.Tc + (c.isSpace && c.originalCharCode === 32 ? g.Tw : 0)) * 1000 / g.size : 0); else { shift(); run += code.map(v => v.toString(16).padStart(2, '0')).join(''); }
    });
    if (move) { flush(); out += PdfInk.num(move); } flush(); return `${PdfInk.lead(s)}[${out}] TJ`;
  },
  /** The dots of a picture under the marks, painted over in the picture. */
  async paint(doc, x, polys, colour) {
    const L = this.L, N = this.N, d = x.dict, num = k => d.lookup(N(k))?.asNumber?.() || 0, W = num('Width'), H = num('Height'), soft = d.lookup(N('SMask')); if (!W || !H || d.lookup(N('ImageMask')) === L.PDFBool.True || d.has(N('Mask')) || soft?.dict?.has(N('Matte'))) return null;
    const z = Math.min(1, Math.sqrt(24e6 / (W * H))), w = Math.max(1, Math.round(W * z)), h = Math.max(1, Math.round(H * z)), fill = (g, a, b, c) => { g.fillStyle = c; for (const p of polys) { g.beginPath(); p.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u * a, (1 - v) * b)); g.closePath(); g.fill(); g.lineWidth = 2; g.strokeStyle = c; g.stroke(); } };
    const c = await PdfCompress.bitmap(doc, x, w, h); fill(c.getContext('2d'), w, h, colour); const px = c.getContext('2d').getImageData(0, 0, w, h).data, two = num('BitsPerComponent') === 1 || px.every((v, i) => i % 4 === 3 || v < 12 || v > 243); let next;
    if (two) { const row = Math.ceil(w / 8), bits = new Uint8Array(row * h); for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) if (px[(y * w + q) * 4 + 1] > 127) bits[y * row + (q >> 3)] |= 128 >> (q & 7); next = doc.context.flateStream(bits, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceGray', BitsPerComponent: 1 }); }
    else next = doc.context.stream(new Uint8Array(await (await canvasBlob(c, 'image/jpeg', .9)).arrayBuffer()), { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' });
    // What can be seen through is a drawing of the thing too: a signature's outline says as much as its ink.
    if (soft instanceof L.PDFRawStream) { const sw = soft.dict.lookup(N('Width')).asNumber(), sh = soft.dict.lookup(N('Height')).asNumber(), m = await PdfCompress.bitmap(doc, soft, sw, sh); fill(m.getContext('2d'), sw, sh, '#FFFFFF'); const a = m.getContext('2d').getImageData(0, 0, sw, sh).data, one = new Uint8Array(sw * sh); for (let i = 0; i < one.length; i++) one[i] = a[i * 4]; next.dict.set(N('SMask'), doc.context.register(doc.context.flateStream(one, { Type: 'XObject', Subtype: 'Image', Width: sw, Height: sh, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }))); }
    return next;
  },
  /** Comments, form answers and links under a mark. Their wording is remembered, so it can be looked for elsewhere. */
  notes(doc, page, marks, said) {
    const L = this.L, N = this.N, list = page.node.Annots?.(); if (!(list instanceof L.PDFArray)) return 0; const seen = PdfInk.inv(PdfMark.view(page).m), text = o => o?.decodeText?.()?.trim(); let n = 0;
    const under = d => { const r = PdfMove.nums(doc, d.lookup(N('Rect'))); if (r?.length !== 4) return false; const a = PdfMark.at(seen, r[0], r[1]), b = PdfMark.at(seen, r[2], r[3]), q = [Math.min(a[0], b[0]) + .5, Math.min(a[1], b[1]) + .5, Math.max(a[0], b[0]) - .5, Math.max(a[1], b[1]) - .5]; return marks.some(m => this.over(q, m)); }, gone = new Set();
    for (let i = 0; i < list.size();) {
      const ref = list.get(i), d = doc.context.lookup(ref); if (!(d instanceof L.PDFDict) || !(under(d) || gone.has(d.get(N('Parent'))) || gone.has(d.get(N('IRT'))))) { i++; continue; }
      list.remove(i); gone.add(ref); n++; for (const k of ['Contents', 'T']) if (d.lookup(N('Subtype')) !== N('Widget')) { const t = text(d.lookup(N(k))); if (t && k === 'Contents') said.add(t); }
      if (d.lookup(N('Subtype')) === N('Widget')) for (let f = d, deep = 0; f instanceof L.PDFDict && deep < 8; f = f.lookup(N('Parent')), deep++) { const t = text(f.lookup(N('V'))); if (t) said.add(t); for (const k of ['V', 'DV', 'RV', 'I']) f.delete(N(k)); f.delete(N('AP')); for (const r of f.lookup(N('Kids'))?.asArray?.() || []) { const o = doc.context.lookup(r); if (o instanceof L.PDFDict && !o.has(N('T'))) o.delete(N('AP')); } if (f.has(N('T'))) break; }
    }
    return n;
  },
  /** The same wording kept anywhere else in the file: bookmarks, titles, descriptions, links. */
  scrub(doc, said) {
    const L = this.L, all = [...said].flatMap(t => [t, ...t.split(/\n/)]).map(t => t.replace(/\s+/g, ' ').trim()).filter(t => t.length > 3 && /[\p{L}\p{N}]/u.test(t)).sort((a, b) => b.length - a.length); if (!all.length) return 0; const re = new RegExp([...new Set(all)].slice(0, 400).map(t => this.words(t, { whole: true }).source).join('|'), 'giu'), SAY = new Set(['Title', 'Author', 'Subject', 'Keywords', 'Contents', 'RC', 'Subj', 'Alt', 'ActualText', 'E', 'TU', 'URI', 'Desc', 'UF', 'F', 'Creator'].map(k => this.N(k))); let n = 0;
    const fix = o => { if (!(o instanceof L.PDFString || o instanceof L.PDFHexString)) return null; let t; try { t = o.decodeText(); } catch { return null; } const s = t.replace(re, '…'); if (s === t) return null; n++; return L.PDFHexString.fromText(s); };
    const walk = (o, deep) => { if (deep > 60) return; if (o?.dict instanceof L.PDFDict) o = o.dict; if (o instanceof L.PDFArray) for (let i = 0; i < o.size(); i++) walk(o.get(i), deep + 1); else if (o instanceof L.PDFDict) for (const [k, v] of o.entries()) { const f = SAY.has(k) && fix(v); if (f) o.set(k, f); else if (!(v instanceof L.PDFRef)) walk(v, deep + 1); } };
    for (const [, o] of [...doc.context.enumerateIndirectObjects()]) walk(o, 0); const info = doc.context.trailerInfo.Info; if (info) walk(doc.context.lookup(info) || info, 0); return n;
  },
  /** A page as one picture, with the marks painted in, and the other words kept so they can be searched. */
  /** Every page as one picture. With `mute` its words go too, so nothing can be selected or copied. */
  async photos(bytes, { say = async () => {}, mute = false } = {}) {
    const doc = await PdfMark.load(bytes), pdf = await PdfView.open(bytes.slice()), n = PdfMark.own(doc).length;
    try { for (let i = 0; i < n; i++) { await say(`Page ${i + 1} of ${n}`, i / n); await this.photo(doc, i, pdf, [], { colour: '#000000', mute }); } } finally { PdfView.close(pdf); }
    doc.catalog.delete(this.N('AcroForm')); PdfMark.prune(doc); return { bytes: await PdfMark.bytes(doc), n };
  },
  async photo(doc, i, pdf, marks, { colour, dpi = 200, change, text = pdf, from = i + 1, mute }) {
    const L = this.L, N = this.N, page = doc.getPage(i), v = PdfMark.view(page), c = (await PdfView.renderPage(pdf, from, { dpi: Math.min(dpi, 5200 / Math.max(v.w, v.h) * 72) })).canvas, g = c.getContext('2d'), k = c.width / v.w; g.fillStyle = colour; for (const m of marks) g.fillRect(m[0] * k - 1, m[1] * k - 1, m[2] * k + 2, m[3] * k + 2); change?.(g, c.width, c.height);
    const im = await doc.embedJpg(await (await canvasBlob(c, 'image/jpeg', .86)).arrayBuffer()), items = mute ? [] : (await PdfView.wordsOn(await text.getPage(from))).items, seen = PdfInk.inv(v.m); page.node.set(N('Resources'), doc.context.obj({})); page.node.delete(N('Contents'));
    const list = page.node.Annots?.(); if (list instanceof L.PDFArray) for (let q = 0; q < list.size();) if (doc.context.lookup(list.get(q))?.lookup?.(N('Subtype')) === N('Link')) q++; else list.remove(q);
    PdfDraw.put(doc, page, [L.pushGraphicsState(), L.concatTransformationMatrix(...v.m), L.concatTransformationMatrix(v.w, 0, 0, -v.h, 0, v.h), L.drawObject(page.node.newXObject('FyP', im.ref)), L.popGraphicsState()]);
    page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...PdfInk.mul([1, 0, 0, -1, 0, v.h], v.m)));
    for (const t of items) { if (!t.str?.trim()) continue; const M = PdfInk.mul(t.transform, seen), size = Math.hypot(M[2], M[3]), a = Math.atan2(M[1], M[0]); if (Math.abs(a) > .05) continue; let x = M[4]; const one = t.width / Math.max(1, t.str.length); for (const w of t.str.match(/\s*\S+/g) || []) { const W = w.length * one, b = [x - one, M[5] - size, x + W + one, M[5] + size * .3]; if (!marks.some(m => this.over(b, m))) PdfWords.put(doc, page, w, x, v.h - M[5], size, W); x += W; } }
    page.pushOperators(L.popGraphicsState());
  },
  /**
   * @param marks  a list of boxes for each page
   * @param o      { colour, label, clean: also take out what the file says about itself, bare: no boxes drawn }
   * @returns { bytes, photos: pages that became pictures, letters, hidden, said }
   */
  async apply(bytes, marks, o = {}) {
    const photo = new Set(); let out;
    for (let turn = 0; turn < 3; turn++) { out = await this.once(bytes, marks, { colour: '#000000', ...o }, photo); const bad = o.bare ? [] : await this.left(out.bytes, marks, o.label); if (!bad.length) return { ...out, photos: [...photo].sort((a, b) => a - b) }; if (bad.every(i => photo.has(i))) break; for (const i of bad) photo.add(i); }
    throw new Error('Something was still readable under a mark, so no file was made. Your file has not been changed.');
  },
  async once(bytes, marks, o, photo) {
    const L = this.L, N = this.N, doc = await PdfMark.load(bytes), pdf = await PdfView.open(bytes.slice()), said = new Set(o.words || []), pages = PdfMark.own(doc), todo = marks.map((m, i) => m?.length ? i : -1).filter(i => i >= 0); let letters = 0;
    try {
      for (const [k, i] of todo.entries()) {
        await o.say?.(`Page ${i + 1}`, k / todo.length * .8); const page = pages[i], list = marks[i], v = PdfMark.view(page), wide = list.map(m => [m[0] - .5, m[1] - .5, m[2] + 1, m[3] + 1]); this.notes(doc, page, list, said); for (const key of ['Thumb', 'PieceInfo', 'Metadata']) page.node.delete(N(key));
        if (!photo.has(i)) {
          this.alone(doc, page); let got = null; try { got = PdfInk.walk(doc, page, await PdfInk.letters(pdf, i), true); } catch (err) { console.warn(err); } let ok = Boolean(got?.sure);
          if (ok) {
            const edits = new Map(), pics = new Map(), lost = list.map(() => ({ t: '', x: null }));
            for (const s of got.shows) { const cs = this.letters(s, got.seen), hit = cs.filter(c => !c.num && this.under(c, list)); if (!hit.length) continue; if (s.g.font?.dict?.lookup?.(N('Subtype')) === N('Type3')) { ok = false; break; } letters += hit.length;
              for (const c of hit) { const m = lost[list.findIndex(m => this.under(c, [m]))]; m.t += (m.x !== null && (c.box[0] - m.x > (c.box[3] - c.box[1]) * .15 || c.box[0] < m.x - 20) && !/\s$/.test(m.t) ? ' ' : '') + c.t; m.x = c.box[2]; } PdfInk.put(edits, s, this.less(s, new Set(hit.map(c => c.i)))); }
            for (const m of lost) said.add(m.t.trim());
            const small = p => p.n > 5 && p.box[2] - p.box[0] < 60 && p.box[3] - p.box[1] < 60 && list.some(m => { const w = Math.min(p.box[2], m[0] + m[2]) - Math.max(p.box[0], m[0]), h = Math.min(p.box[3], m[1] + m[3]) - Math.max(p.box[1], m[1]); return w > 0 && h > 0 && w * h > .25 * (p.box[2] - p.box[0]) * (p.box[3] - p.box[1]); });   // a letter drawn as a shape
            for (const p of got.paints) if (small(p) || list.some(m => p.box[0] > m[0] - 1.5 && p.box[1] > m[1] - 1.5 && p.box[2] < m[0] + m[2] + 1.5 && p.box[3] < m[1] + m[3] + 1.5)) PdfInk.put(edits, p, 'n'); else if (p.n > 60 && list.some(m => this.over(p.box, m)) && !(p.box[2] - p.box[0] > v.w * .9 && p.box[3] - p.box[1] > v.h * .9)) ok = false;
            for (const b of got.inline) if (list.some(m => this.over(b.box, m))) { if (list.some(m => b.box[0] > m[0] - 1.5 && b.box[1] > m[1] - 1.5 && b.box[2] < m[0] + m[2] + 1.5 && b.box[3] < m[1] + m[3] + 1.5)) PdfInk.put(edits, b, ''); else ok = false; }
            // Words kept beside the letters, for reading aloud and copying.
            for (const own of got.owners.values()) for (const x of own.orders || []) if (x.op === 'BDC' && x.args[1]?.dict?.some(a => /^(ActualText|Alt|E)$/.test(a?.name || ''))) PdfInk.put(edits, { owner: own, a: x.a, b: x.b }, '/Span BMC');
            for (const p of got.pics) { const hit = list.filter(m => this.over([p.box[0], p.box[1], p.box[0] + p.box[2], p.box[1] + p.box[3]], m)); if (!hit.length) continue; const back = PdfInk.inv(p.m), id = pics.get(p.res) || new Map(); pics.set(p.res, id); const e = id.get(p.key) || { x: p.x, polys: [] }; id.set(p.key, e); for (const m of hit) e.polys.push([[m[0], m[1]], [m[0] + m[2], m[1]], [m[0] + m[2], m[1] + m[3]], [m[0], m[1] + m[3]]].map(([a, b]) => PdfMark.at(back, ...PdfMark.at(v.m, a, b)))); }
            if (ok) for (const [res, by] of pics) for (const [key, e] of by) { const next = await this.paint(doc, e.x, e.polys, o.bare ? '#FFFFFF' : o.colour).catch(err => { console.warn(err); return null; }); if (!next) { ok = false; break; } res.set(N(key), doc.context.register(next)); }
            if (ok) for (const [own, e] of edits) PdfInk.rewrite(doc, own, e);
          }
          if (!ok) { photo.add(i); for (const l of (await PdfView.wordsOn(await pdf.getPage(i + 1))).items) { const M = PdfInk.mul(l.transform || [1, 0, 0, 1, 0, 0], PdfInk.inv(v.m)), H = Math.hypot(M[2], M[3]); if (l.str?.trim() && list.some(m => this.over([M[4], M[5] - H * .7, M[4] + l.width, M[5]], m) && l.width < m[2] * 1.3)) said.add(l.str); } }
        }
        if (photo.has(i)) await this.photo(doc, i, pdf, wide, o);
        if (!o.bare) for (const m of list) { page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...v.m), L.setFillingRgbColor(...[1, 3, 5].map(q => parseInt(o.colour.slice(q, q + 2), 16) / 255)), L.rectangle(...m), L.fill(), L.popGraphicsState()); if (o.label) await PdfDraw.words(doc, page, o.label, { x: m[0] + m[2] / 2, y: m[1] + m[3] / 2, size: Math.max(3, Math.min(m[3] * .62, m[2] / (o.label.length * .62), 14)), colour: /^#F/i.test(o.colour) ? '#000000' : '#FFFFFF', align: .5 }); }
      }
      await o.say?.('Looking in the rest of the file', .85); const hidden = o.bare ? 0 : this.scrub(doc, said); if (o.clean) PdfHidden.take(doc, { facts: true, files: true, old: true }); else if (!o.bare && doc.catalog.has(N('Metadata'))) doc.catalog.delete(N('Metadata'));
      PdfMark.prune(doc); return { bytes: new Uint8Array(await PdfMark.bytes(doc)), letters, hidden, said };
    } finally { PdfView.close(pdf); }
  },
  /** The pages where a letter can still be read under a mark. */
  async left(bytes, marks, label = '') {
    const doc = await PdfMark.load(bytes), pdf = await PdfView.open(bytes.slice()), bad = [];
    try { for (let i = 0; i < marks.length; i++) { if (!marks[i]?.length) continue; const got = PdfInk.walk(doc, doc.getPage(i), await PdfInk.letters(pdf, i)), in2 = marks[i].map(m => [m[0] + .3, m[1] + .3, m[2] - .6, m[3] - .6]); if (!got.sure || got.shows.some(s => !(label && PdfInk.say(s).trim() === label.trim()) && this.letters(s, got.seen).some(c => c.t.trim() && !c.num && this.under(c, in2)))) bad.push(i); } } finally { PdfView.close(pdf); } return bad;
  }
};

/** What a PDF carries that is not seen on its pages. */
const PdfHidden = {
  N: s => PdfOps.lib.PDFName.of(s),
  KINDS: { facts: 'Who made it, when and with what', notes: 'Comments and marks', files: 'Files inside it', words: 'Words that are there but not seen', layers: 'Layers that are switched off', scripts: 'Small programs', links: 'Links', marks: 'Bookmarks', old: 'What other programs left in it' },
  /** Every dictionary in the file, those inside others too. */
  each(doc, fn) { const L = PdfOps.lib, seen = new Set(), go = (o, deep) => { if (o?.dict instanceof L.PDFDict) o = o.dict; if (deep > 40 || !(o instanceof L.PDFDict || o instanceof L.PDFArray) || seen.has(o)) return; seen.add(o); if (o instanceof L.PDFDict) fn(o); for (const v of o instanceof L.PDFDict ? o.values() : o.asArray()) if (!(v instanceof L.PDFRef)) go(v, deep + 1); }; for (const [, o] of doc.context.enumerateIndirectObjects()) go(o, 0); },
  notesOf(doc, page) { const L = PdfOps.lib, l = page.node.Annots?.(); return l instanceof L.PDFArray ? l.asArray().map(r => [r, doc.context.lookup(r)]).filter(([, d]) => d instanceof L.PDFDict).map(([r, d]) => ({ r, d, kind: d.lookup(this.N('Subtype'))?.asString?.().slice(1) })) : []; },
  /** The layers that are off when the file is opened. */
  off(doc) { const L = PdfOps.lib, o = doc.catalog.lookup(this.N('OCProperties')), d = o?.lookup?.(this.N('D')), out = new Set(); if (!d) return out; const all = o.lookup(this.N('OCGs'))?.asArray?.() || []; if (d.lookup(this.N('BaseState')) === this.N('OFF')) for (const r of all) out.add(r); for (const r of d.lookup(this.N('OFF'))?.asArray?.() || []) out.add(r); for (const r of d.lookup(this.N('ON'))?.asArray?.() || []) out.delete(r); return out; },
  /** The orders that draw what is not seen: { words, layers }, each { owner, a, b, s } */
  unseen(doc, page, letters, off) {
    const L = PdfOps.lib, got = PdfInk.walk(doc, page, letters, true), { w, h } = PdfMark.view(page), out = { words: [], layers: [], say: '', sure: got.sure }, hide = v => { const d = v && doc.context.lookup(v); if (!d) return false; if (off.has(v)) return true; const g = d.lookup?.(this.N('OCGs')), l = g instanceof L.PDFArray ? g.asArray() : g ? [d.get(this.N('OCGs'))] : []; return l.length > 0 && l.every(r => off.has(r)); };
    for (const s of got.shows) { const cs = PdfCut.letters(s, got.seen).filter(c => c.box && c.t.trim()); if (!cs.length) continue; if (s.g.Tr === 3 || s.g.Tr === 7 || cs.every(({ box: b }) => b[2] < 0 || b[3] < 0 || b[0] > w || b[1] > h || b[3] - b[1] < .8)) { out.words.push(s); if (out.say.length < 400) out.say += `${PdfInk.say(s)} `; } }
    if (off.size) for (const own of got.owners.values()) {
      const P = own.res?.lookup?.(this.N('Properties')), X = own.res?.lookup?.(this.N('XObject')), stack = [], byA = new Map(got.shows.filter(s => s.owner === own).map(s => [s.a, s]));
      for (const o of own.orders || []) {
        if (o.op === 'BDC' || o.op === 'BMC') stack.push(o.op === 'BDC' && o.args[0]?.name === 'OC' && hide(P?.get?.(this.N(o.args[1]?.name || '')))); else if (o.op === 'EMC') stack.pop();
        else if (/^(Tj|TJ|'|"|S|s|f|F|f\*|B|B\*|b|b\*|Do|sh|BI)$/.test(o.op) && (stack.some(Boolean) || o.op === 'Do' && hide(X?.lookup?.(this.N(o.args[0]?.name || ''))?.dict?.get(this.N('OC'))))) out.layers.push({ owner: own, a: o.a, b: o.b, s: byA.get(o.a), op: o.op });
      }
    }
    return out;
  },
  async report(bytes) {
    const L = PdfOps.lib, N = this.N, doc = await PdfMark.load(bytes), r = {}, add = (k, say, n = 1) => { const x = r[k] ||= { n: 0, say: [] }; x.n += n; if (say && !x.say.includes(say) && x.say.length < 12) x.say.push(say); };
    for (const [k, v] of [['By', doc.getAuthor()], ['Titled', doc.getTitle()], ['About', doc.getSubject()], ['Search words', doc.getKeywords()], ['Made with', (doc.getCreator() || doc.getProducer() || '').replace(/\s*\(?https?:\S+/g, '')], ['On', doc.getCreationDate() && PdfDraw.day(doc.getCreationDate())], ['Changed on', doc.getModificationDate() && PdfDraw.day(doc.getModificationDate())]]) if (v) add('facts', `${k} ${v}`);
    if (doc.catalog.has(N('Metadata'))) add('facts', 'A second copy of these facts');
    for (const a of PdfDraw.attached(doc)) add('files', a.name); const off = this.off(doc), pages = PdfMark.own(doc), pdf = await PdfView.open(bytes.slice());
    try {
      for (const [i, p] of pages.entries()) {
        for (const { d, kind } of this.notesOf(doc, p)) { if (kind === 'Link') { const u = d.lookup(N('A'))?.lookup?.(N('URI'))?.decodeText?.(); add('links', u); } else if (kind === 'FileAttachment') add('files', d.lookup(N('FS'))?.lookup?.(N('UF'))?.decodeText?.() || 'A pinned file'); else if (kind && !/Widget|Popup/.test(kind)) add('notes', d.lookup(N('Contents'))?.decodeText?.()?.slice(0, 80)); }
        const u = this.unseen(doc, p, await PdfInk.letters(pdf, i), off); if (u.words.length) add('words', u.say.replace(/\s+/g, ' ').trim().slice(0, 90), u.words.length); if (u.layers.length) add('layers', '', u.layers.length);
      }
    } finally { PdfView.close(pdf); }
    if (off.size) for (const x of off) add('layers', doc.context.lookup(x)?.lookup?.(N('Name'))?.decodeText?.(), 0);
    const b = PdfDraw.outline(doc); if (b.length) add('marks', '', b.length); this.each(doc, d => { const s = d.lookup(N('S')); if (s === N('JavaScript') || s === N('Launch')) add('scripts', s === N('Launch') ? 'One that opens another program' : 'JavaScript'); if (d.has(N('PieceInfo')) || d.has(N('Thumb'))) add('old'); });
    return r;
  },
  /** Take the chosen kinds out of an open file. Those that are drawn need the page's letters, so they are done in `clean`. */
  take(doc, on) {
    const L = PdfOps.lib, N = this.N, cat = doc.catalog, names = cat.lookup(N('Names'));
    if (on.facts) { doc.context.trailerInfo.Info = undefined; this.each(doc, d => { for (const k of ['Metadata', 'LastModified']) d.delete(N(k)); }); }
    if (on.old) this.each(doc, d => { for (const k of ['PieceInfo', 'Thumb', 'SpiderInfo']) d.delete(N(k)); });
    if (on.files) { names?.delete?.(N('EmbeddedFiles')); cat.delete(N('AF')); cat.delete(N('Collection')); }
    if (on.scripts) { names?.delete?.(N('JavaScript')); const bad = d => d instanceof L.PDFDict && [N('JavaScript'), N('Launch')].includes(d.lookup(N('S'))); if (bad(cat.lookup(N('OpenAction')))) cat.delete(N('OpenAction')); this.each(doc, d => { d.delete(N('AA')); for (const k of ['A', 'Next']) if (bad(d.lookup(N(k)))) d.delete(N(k)); }); }
    if (on.marks) { cat.delete(N('Outlines')); if (cat.lookup(N('PageMode')) === N('UseOutlines')) cat.delete(N('PageMode')); }
    if (on.notes || on.links || on.files) for (const p of doc.getPages()) { const l = p.node.Annots?.(); for (const { r, kind } of this.notesOf(doc, p)) if (kind === 'Link' ? on.links : kind === 'FileAttachment' ? on.files : kind !== 'Widget' && on.notes) { const i = l.indexOf(r); if (i >= 0) l.remove(i); } }
  },
  async clean(bytes, on, say = async () => {}) {
    const doc = await PdfMark.load(bytes), pages = PdfMark.own(doc); let missed = 0;
    if (on.words || on.layers) { const pdf = await PdfView.open(bytes.slice()), off = this.off(doc); try { for (const [i, p] of pages.entries()) { await say(`Page ${i + 1}`, i / pages.length); PdfCut.alone(doc, p); const u = this.unseen(doc, p, await PdfInk.letters(pdf, i), off), edits = new Map(); if (!u.sure) { missed++; continue; } if (on.words) for (const s of u.words) PdfInk.put(edits, s, PdfInk.gone(s)); if (on.layers) for (const x of u.layers) PdfInk.put(edits, x, x.s ? PdfInk.gone(x.s) : /^(Do|sh|BI)$/.test(x.op) ? '' : 'n'); for (const [own, e] of edits) PdfInk.rewrite(doc, own, e); } } finally { PdfView.close(pdf); } }
    if (on.layers) { const L = PdfOps.lib, N = this.N, O = doc.catalog.lookup(N('OCProperties')), off = this.off(doc), sift = a => { if (a instanceof L.PDFArray) for (let i = a.size() - 1; i >= 0; i--) if (off.has(a.get(i))) a.remove(i); else sift(a.lookup(i)); }, D = O?.lookup?.(N('D')); if (O) { for (const k of ['OFF', 'ON', 'Order', 'Locked', 'AS']) sift(D?.lookup?.(N(k))); if (D?.lookup(N('BaseState')) === N('OFF')) D.delete(N('BaseState')); const all = O.lookup(N('OCGs')); sift(all); if (!all?.size?.()) doc.catalog.delete(N('OCProperties')); } }
    this.take(doc, on); PdfMark.prune(doc); return { bytes: new Uint8Array(await PdfMark.bytes(doc)), missed };
  }
};

/* Older callers ask for words by name (js/privacy.js). */
const Redact = {
  async run(bytes, phrases, { caseSensitive = false, onProgress } = {}) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), doc = await PdfMark.load(b), pdf = await PdfView.open(b.slice()), book = new Map(), marks = [], res = phrases.map(p => String(p).trim()).filter(Boolean).map(p => PdfCut.words(p, { exact: caseSensitive })); let found = 0;
    try { for (let i = 0; i < pdf.numPages; i++) { onProgress?.({ stage: 'Looking for the words', progress: i / pdf.numPages * .4 }); const p = await PdfCut.page(doc, pdf, i, book); marks[i] = []; for (const re of res) for (const h of PdfCut.hits(p, re)) { found++; marks[i].push(...h.boxes); } } } finally { PdfView.close(pdf); }
    if (!found) return { found: 0, blob: null }; const out = await PdfCut.apply(b, marks, { say: async (stage, p) => onProgress?.({ stage, progress: .4 + p * .6 }) }), text = (await PdfJobs.words(out.bytes)).join('\n'), left = phrases.filter((p, i) => res[i]?.test(text));
    if (left.length) throw new Error(`These words could still be read afterwards: ${left.join(', ')}. Nothing has been saved.`);
    return { found, pages: marks.map((m, i) => m.length ? i + 1 : 0).filter(Boolean), mode: out.photos.length && out.photos.length === marks.length ? 'raster' : 'rebuild', blob: new Blob([out.bytes], { type: 'application/pdf' }) };
  }
};
