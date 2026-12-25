/* Fylunor — what is really drawn on a PDF page, and changing the words in it.
 *
 * A page is a list of small drawing orders: move here, use this font, show these
 * letters. This reads that list. Two things come out of it:
 *
 *   read(doc, pdf, i)   the lines of words on a page, where they sit, and which
 *                       orders drew them; also ruled lines, boxes and pictures
 *   change(bytes, …)    the same file with some of those lines worded differently
 *
 * A changed line is written where the old one was, in the PDF's own font when that
 * font has every letter that is needed. The old letters are taken out of the file.
 * They are not covered over, so they cannot be found, copied or brought back.
 *
 * pdf.js knows what each letter code means and how wide it is, and this file knows
 * where in the bytes it was written. Both go through the page in the same order,
 * so the first set of letters in one is the first set in the other.
 */
const PdfInk = {
  get L() { return PdfOps.lib; },
  N: s => PdfOps.lib.PDFName.of(s),
  mul: (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]],
  inv(m) { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; },
  num: v => String(+(+v).toFixed(4)),

  /* ================= reading the orders ================= */
  /** The orders in a page's stream: { op, args, a, b }, where a to b are its bytes. */
  orders(u) {
    const out = [], WS = new Set([0, 9, 10, 12, 13, 32]), END = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]), n = u.length;
    let i = 0, args = [], from = -1; const stack = [];
    const push = v => { if (stack.length) stack[stack.length - 1].push(v); else args.push(v); };
    while (i < n) {
      const c = u[i];
      if (WS.has(c)) { i++; continue; }
      if (c === 37) { while (i < n && u[i] !== 10 && u[i] !== 13) i++; continue; }
      if (from < 0) from = i;
      if (c === 40) {
        const s = []; let deep = 1; i++;
        while (i < n && deep) {
          let d = u[i++];
          if (d === 92) {
            d = u[i++]; const k = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[d];
            if (k !== undefined) s.push(k);
            else if (d >= 48 && d <= 55) { let v = d - 48; for (let q = 0; q < 2 && u[i] >= 48 && u[i] <= 55; q++) v = v * 8 + u[i++] - 48; s.push(v & 255); }
            else if (d === 13) { if (u[i] === 10) i++; } else if (d !== 10) s.push(d);
          } else if (d === 40) { deep++; s.push(d); } else if (d === 41) { if (--deep) s.push(d); } else s.push(d);
        }
        push({ s }); continue;
      }
      if (c === 60 && u[i + 1] !== 60) {
        let h = ''; i++; while (i < n && u[i] !== 62) { if (!WS.has(u[i])) h += String.fromCharCode(u[i]); i++; } i++;
        if (h.length % 2) h += '0'; const s = []; for (let q = 0; q < h.length; q += 2) s.push(parseInt(h.slice(q, q + 2), 16)); push({ s }); continue;
      }
      if (c === 60 || c === 62) { i += 2; if (c === 60) stack.push([]); else { const d = stack.pop() || []; push({ dict: d }); } continue; }
      if (c === 91) { stack.push([]); i++; continue; }
      if (c === 93) { const a = stack.pop() || []; push({ list: a }); i++; continue; }
      if (c === 123 || c === 125 || c === 41) { i++; continue; }
      const at = i; i++; while (i < n && !WS.has(u[i]) && !END.has(u[i])) i++;
      const w = String.fromCharCode(...u.subarray(at, i));
      if (c === 47) { push({ name: w.slice(1).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) }); continue; }
      if (/^[+-]?(\d+\.?\d*|\.\d+)/.test(w) || /^[+-]+[\d.]/.test(w)) { push(parseFloat(w.replace(/^[+-]*-/, '-').replace(/^\+/, '')) || 0); continue; }
      if (w === 'true' || w === 'false' || w === 'null') { push(w); continue; }
      if (w === 'BI') {                              // a picture written straight into the page: step over its bytes
        while (i < n && !(u[i] === 73 && u[i + 1] === 68 && WS.has(u[i + 2]))) i++;
        i += 3; while (i < n && !(u[i] === 69 && u[i + 1] === 73 && WS.has(u[i - 1]) && (i + 2 >= n || WS.has(u[i + 2]) || u[i + 2] === 81))) i++;
        i += 2; out.push({ op: 'BI', args: [], a: from, b: i }); args = []; from = -1; continue;
      }
      out.push({ op: w, args, a: from, b: i }); args = []; stack.length = 0; from = -1;
    }
    return out;
  },
  bytesOf(st) {
    const L = this.L;
    if (st instanceof L.PDFRawStream) return L.decodePDFRawStream(st).decode();
    if (st?.getUnencodedContents) return st.getUnencodedContents();
    return new Uint8Array(0);
  },
  /** A page's orders as one run of bytes, however many pieces they are kept in. */
  pageBytes(doc, page) {
    const L = this.L, list = page.node.Contents(); if (!list) return new Uint8Array(0);
    const all = (list instanceof L.PDFArray ? list.asArray().map(r => doc.context.lookup(r)) : [list]).map(s => this.bytesOf(s)), out = new Uint8Array(all.reduce((n, b) => n + b.length + 1, 0));
    let at = 0; for (const b of all) { out.set(b, at); at += b.length; out[at++] = 10; } return out;
  },

  /* ================= what a page holds ================= */
  /** The sets of letters on a page as pdf.js reads them, in the order they are drawn. */
  async letters(pdf, i) {
    const lib = await PdfView.load(), page = await pdf.getPage(i + 1), o = await page.getOperatorList({ annotationMode: lib.AnnotationMode.DISABLE }), out = [];
    o.fnArray.forEach((f, k) => { if (f === lib.OPS.showText) out.push(o.argsArray[k][0]); });
    return out;
  },
  /**
   * Go through a page in the order it is drawn.
   * @returns { shows, rules, boxes, pics, sure } in points from the top left, as the page is seen
   */
  walk(doc, page, letters = null, all = false) {
    const L = this.L, N = this.N, mul = this.mul, seen = this.inv(PdfMark.view(page).m), got = { shows: [], rules: [], boxes: [], pics: [], paints: [], inline: [], owners: new Map() };
    let k = 0;
    const go = (owner, m, deep, base) => {
      const res = n => { const d = owner.res?.lookup?.(N(n)); return d instanceof L.PDFDict ? d : null; }; let path = [], cur = [0, 0];
      let g = { m, Tc: 0, Tw: 0, Tz: 1, TL: 0, Ts: 0, Tr: 0, size: 0, font: null, fill: '0 g', space: '', lw: 1, ...base }; const past = []; let Tlm = [1, 0, 0, 1, 0, 0], tx = 0;
      const line = (x, y) => { Tlm = mul([1, 0, 0, 1, x, y], Tlm); tx = 0; }, raw = o => String.fromCharCode(...owner.bytes.subarray(o.a, o.b));
      const show = (o, list) => {
        const gl = letters ? letters[k++] : null, at = mul(mul([1, 0, 0, 1, tx, 0], Tlm), g.m), s = { owner, a: o.a, b: o.b, op: o.op, args: o.args, strs: list.filter(x => x.s).map(x => x.s), gl, m: at, Tlm, tx, g: { ...g }, n: got.shows.length };
        // How far the letters reach, before the page's own scale.
        let w = 0; if (gl) for (const c of gl) w += typeof c === 'number' ? -c / 1000 * g.size : c.width / 1000 * g.size + g.Tc + (c.isSpace && c.originalCharCode === 32 ? g.Tw : 0);
        s.w = w; tx += w * g.Tz; got.shows.push(s);
      };
      const close = fill => {
        for (const p of path) {
          if (p.box) { const [x, y, w, h] = p.box, a = PdfMark.at(mul(g.m, seen), x, y), b = PdfMark.at(mul(g.m, seen), x + w, y + h), X = Math.min(a[0], b[0]), Y = Math.min(a[1], b[1]), W = Math.abs(a[0] - b[0]), H = Math.abs(a[1] - b[1]); if (fill && H < 3 && W > 8) got.rules.push([X, Y + H / 2, W]); else if (W > 4 && H > 4) got.boxes.push([X, Y, W, H, fill]); }
          else if (!fill) { const a = PdfMark.at(mul(g.m, seen), p[0], p[1]), b = PdfMark.at(mul(g.m, seen), p[2], p[3]); if (Math.abs(a[1] - b[1]) < 1.2 && Math.abs(a[0] - b[0]) > 8) got.rules.push([Math.min(a[0], b[0]), (a[1] + b[1]) / 2, Math.abs(a[0] - b[0])]); else if (Math.abs(a[0] - b[0]) < 1.2 && Math.abs(a[1] - b[1]) > 4) (got.posts ||= []).push([(a[0] + b[0]) / 2, Math.min(a[1], b[1]), Math.abs(a[1] - b[1])]); }
        }
        path = [];
      };
      let pen = []; const quad = (M, P) => { const Q = P.map(([x, y]) => PdfMark.at(mul(M, seen), x, y)), X = Q.map(p => p[0]), Y = Q.map(p => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
      for (const o of owner.orders ||= this.orders(owner.bytes)) {
        const A = o.args, n = j => typeof A[j] === 'number' ? A[j] : 0;
        if (all) {                                    // every shape, and how much of the page it covers
          if (/^[mlcvy]$/.test(o.op)) { for (let j = 0; j + 1 < A.length; j += 2) pen.push([n(j), n(j + 1)]); } else if (o.op === 're') pen.push([n(0), n(1)], [n(0) + n(2), n(1) + n(3)]);
          else if (/^(S|s|f|F|f\*|B|B\*|b|b\*|n)$/.test(o.op)) { if (o.op !== 'n' && pen.length && pen.length < 5e4) got.paints.push({ owner, a: o.a, b: o.b, n: pen.length, box: quad(g.m, pen) }); pen = []; }
          else if (o.op === 'BI') got.inline.push({ owner, a: o.a, b: o.b, box: quad(g.m, [[0, 0], [1, 0], [0, 1], [1, 1]]) });
        }
        switch (o.op) {
          case 'q': past.push({ ...g }); break;
          case 'Q': if (past.length) g = past.pop(); break;
          case 'cm': g.m = mul([n(0), n(1), n(2), n(3), n(4), n(5)], g.m); break;
          case 'w': g.lw = n(0); break;
          case 'gs': { const d = res('ExtGState')?.lookup(N(A[0]?.name || '')), f = d?.lookup?.(N('Font')); if (f instanceof L.PDFArray) { g.font = { name: null, ref: f.get(0), dict: f.lookup(0) }; g.size = f.lookup(1).asNumber(); } break; }
          case 'BT': Tlm = [1, 0, 0, 1, 0, 0]; tx = 0; break;
          case 'Tf': { const d = res('Font'), key = N(A[0]?.name || ''); g.font = { name: A[0]?.name, ref: d?.get(key), dict: d?.lookup(key) }; g.size = n(1); break; }
          case 'Tc': g.Tc = n(0); break; case 'Tw': g.Tw = n(0); break; case 'Tz': g.Tz = n(0) / 100; break;
          case 'TL': g.TL = n(0); break; case 'Ts': g.Ts = n(0); break; case 'Tr': g.Tr = n(0); break;
          case 'Td': line(n(0), n(1)); break; case 'TD': g.TL = -n(1); line(n(0), n(1)); break;
          case 'Tm': Tlm = [n(0), n(1), n(2), n(3), n(4), n(5)]; tx = 0; break; case 'T*': line(0, -g.TL); break;
          case 'Tj': show(o, A); break;
          case "'": line(0, -g.TL); show(o, A); break;
          case '"': g.Tw = n(0); g.Tc = n(1); line(0, -g.TL); show(o, A.slice(2)); break;
          case 'TJ': show(o, A[0]?.list || []); break;
          case 'g': case 'rg': case 'k': g.fill = raw(o); g.space = ''; break;
          case 'cs': g.space = raw(o); g.fill = g.space; break;
          case 'sc': case 'scn': g.fill = `${g.space} ${raw(o)}`; break;
          case 'm': cur = [n(0), n(1)]; path.at0 = cur; break;
          case 'l': path.push([...cur, n(0), n(1)]); cur = [n(0), n(1)]; break;
          case 'c': cur = [n(4), n(5)]; break; case 'v': case 'y': cur = [n(2), n(3)]; break;
          case 're': path.push({ box: [n(0), n(1), n(2), n(3)] }); break;
          case 'h': if (path.at0) { path.push([...cur, ...path.at0]); cur = path.at0; } break;
          case 'S': case 's': close(false); break;
          case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': {
            // A thin filled shape drawn point by point is a line too.
            const pts = path.filter(p => !p.box), all = pts.flatMap(p => [[p[0], p[1]], [p[2], p[3]]]);
            if (pts.length >= 3 && pts.length < 6) { const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); path = path.filter(p => p.box); path.push({ box: [x, y, Math.max(...xs) - x, Math.max(...ys) - y] }); }
            close(true); break;
          }
          case 'n': path = []; break;
          case 'Do': {
            const d = res('XObject'), key = N(A[0]?.name || ''), ref = d?.get(key), x = d?.lookup(key), kind = x?.dict?.lookup(N('Subtype'));
            if (kind === N('Image')) { const a = PdfMark.at(mul(g.m, seen), 0, 0), b = PdfMark.at(mul(g.m, seen), 1, 1), M = g.m; got.pics.push({ ref, x, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])], wide: Math.hypot(M[0], M[1]), high: Math.hypot(M[2], M[3]), m: M, res: d, key: A[0]?.name }); }
            else if (kind === N('Form') && deep < 12) {
              let o2 = got.owners.get(ref); if (!o2) got.owners.set(ref, o2 = { ref, bytes: this.bytesOf(x), res: x.dict.lookup(N('Resources')) || owner.res, dict: x.dict });
              const M = x.dict.lookup(N('Matrix'))?.asArray?.().map(v => doc.context.lookup(v).asNumber()) || [1, 0, 0, 1, 0, 0];
              const { m: _, ...rest } = g; go(o2, mul(M, g.m), deep + 1, rest);
            }
            break;
          }
        }
      }
    };
    const own = { page, bytes: this.pageBytes(doc, page), res: page.node.Resources() }; got.owners.set(page, own);
    go(own, [1, 0, 0, 1, 0, 0], 0, {});
    got.sure = !letters || k === letters.length; got.seen = seen; return got;
  },

  /* ================= fonts ================= */
  /** What is known about a font: its style, and the code of every letter seen in it. */
  font(book, f) {
    const L = this.L, N = this.N, key = f?.ref || f?.dict; if (!key) return null;
    let t = book.get(key); if (t) return t;
    const d = f.dict, type0 = d?.lookup?.(N('Subtype')) === N('Type0'), kid = type0 ? d.lookup(N('DescendantFonts'))?.lookup?.(0) : d, look = kid?.lookup?.(N('FontDescriptor')), name = String(d?.lookup?.(N('BaseFont'))?.asString?.() || '').slice(1), flags = look?.lookup?.(N('Flags'))?.asNumber?.() || 0;
    t = { type0, name, code: new Map(), step: 0, bold: /bold|black|heavy|semi|demi|[-,]bd/i.test(name), italic: /ital|obli/i.test(name) || Boolean(flags & 64), mono: /cour|mono|consol|typewriter/i.test(name) || Boolean(flags & 1), serif: /times|roman|serif|georgia|garamond|cambria|book|palat|minion|century/i.test(name) && !/sans/i.test(name) || Boolean(flags & 2) && !/arial|helvet|calibri|sans/i.test(name) };
    /* A font that was put in whole, or is not in the file at all, has the usual
       letters under the usual numbers, seen or not. */
    const file = ['FontFile', 'FontFile2', 'FontFile3'].some(k => look?.has?.(N(k))), enc = d?.lookup?.(N('Encoding'));
    if (!type0 && !/^[A-Z]{6}\+/.test(name) && d?.lookup?.(N('Subtype')) !== N('Type3') && (enc === N('WinAnsiEncoding') || enc === N('MacRomanEncoding') || (!enc && !file && !/symbol|dingbat/i.test(name)))) {
      const first = d.lookup(N('FirstChar'))?.asNumber?.() ?? 0, wide = d.lookup(N('Widths'))?.asArray?.().map(v => d.context.lookup(v)?.asNumber?.() ?? 0);
      for (let c = 32; c < 127; c++) if (wide ? wide[c - first] > 0 : !file) t.code.set(String.fromCharCode(c), { c, w: wide ? wide[c - first] : null });
    }
    book.set(key, t); return t;
  },
  learn(book, shows) {
    for (const s of shows) {
      const t = this.font(book, s.g.font); if (!t || !s.gl) continue;
      const gl = s.gl.filter(c => typeof c !== 'number'), n = s.strs.reduce((a, x) => a + x.length, 0); if (!gl.length) continue;
      const step = n / gl.length; if (step !== 1 && step !== 2) { t.step = -1; continue; } if (t.step === 0) t.step = step; else if (t.step !== step) { t.step = -1; continue; }
      /* The real codes are read from the file. What pdf.js says about them can differ. */
      const b = s.strs.flat(); gl.forEach((g, i) => { const c = step === 2 ? b[i * 2] * 256 + b[i * 2 + 1] : b[i]; if (g.unicode && [...g.unicode].length === 1 && !/[\uE000-\uF8FF]/.test(g.unicode)) { const was = t.code.get(g.unicode); if (!was || was.w === null) t.code.set(g.unicode, { c, w: g.width }); } });
    }
    for (const t of book.values()) for (const [ch, x] of t.code) if (x.w === null) x.w = this.plain(t).widthOfTextAtSize(ch, 1000);
  },
  /** The nearest of the fonts every PDF reader has. */
  STAND: {},
  plainName: t => t?.mono ? `Courier${t.bold ? 'Bold' : ''}${t.italic ? 'Oblique' : ''}` : t?.serif ? `TimesRoman${t.bold ? 'Bold' : ''}${t.italic ? 'Italic' : ''}` : `Helvetica${t?.bold ? 'Bold' : ''}${t?.italic ? 'Oblique' : ''}`,
  plain(t) { return this.STAND[this.plainName(t)] || this.STAND.Helvetica; },
  async ready() {
    if (this.STAND.Helvetica) return; const L = this.L, d = await L.PDFDocument.create();
    for (const [k, v] of Object.entries(L.StandardFonts)) if (/^(Helvetica|Times|Courier)/.test(k)) this.STAND[k] = await d.embedFont(v);
  },

  /* ================= lines of words ================= */
  say(s) { return (s.gl || []).map((c, i) => typeof c === 'number' ? (-c > 180 && i ? ' ' : '') : c.unicode).join(''); },
  /** @returns { lines, … } where a line is { n, text, parts, x, y, w, h, size, colour, ghost } */
  async read(doc, pdf, i, book = new Map()) {
    await this.ready(); const page = doc.getPage(i), got = this.walk(doc, page, await this.letters(pdf, i)); got.book = book;
    if (!got.sure) return { ...got, lines: [] };
    this.learn(book, got.shows); const bits = [];
    for (const s of got.shows) {
      const text = this.say(s); if (!text) continue; const m = this.mul(s.m, got.seen), wide = Math.hypot(m[0], m[1]), tall = Math.hypot(m[2], m[3]), size = s.g.size * tall; if (!(size > .5)) continue;
      const b = { s, text, x: m[4], y: m[5], w: s.w * s.g.Tz * wide, size, a: Math.atan2(m[1], m[0]) * 180 / Math.PI, ghost: s.g.Tr === 3 || s.g.Tr === 7, m };
      if (!text.trim()) { b.empty = true; } // The same words drawn twice, a hair apart, to look bold: one line that is changed in both places.
      const twin = bits.find(o => o.text === text && Math.abs(o.x - b.x) < size * .12 && Math.abs(o.y - b.y) < size * .12 && o.ghost === b.ghost); if (twin && !b.empty) { (twin.twins ||= []).push(s); continue; }
      bits.push(b);
    }
    const lines = [], flat = bits.filter(b => Math.abs(b.a) < 3);
    for (const b of bits.filter(b => Math.abs(b.a) >= 3 && !b.empty)) lines.push({ bits: [b] });
    flat.sort((p, q) => Math.abs(p.y - q.y) < Math.min(p.size, q.size) * .3 ? p.x - q.x : p.y - q.y); const rows = [];
    for (const b of flat) { const r = rows.find(r => Math.abs(r.y - b.y) < Math.min(r.size, b.size) * .3 && r.ghost === b.ghost); if (r) r.bits.push(b); else rows.push({ y: b.y, size: b.size, ghost: b.ghost, bits: [b] }); }
    for (const r of rows) {
      r.bits.sort((p, q) => p.x - q.x); let l = null, to = 0;
      for (const b of r.bits) { const gap = b.x - to; if (l && gap < b.size * 1.6 && gap > -b.size * .8) l.bits.push(b); else if (!b.empty) lines.push(l = { bits: [b] }); else continue; to = Math.max(l.bits.length > 1 ? to : -1e9, b.x + b.w); }
    }
    for (const l of lines) {
      while (l.bits.length > 1 && l.bits[l.bits.length - 1].empty) l.bits.pop(); let text = '', to = null; l.parts = [];
      for (const b of l.bits) { if (to !== null && b.x - to > b.size * .16 && !/\s$/.test(text) && !/^\s/.test(b.text)) text += ' '; l.parts.push({ from: text.length, b }); text += b.text; to = b.x + b.w; }
      const f = l.bits[0], big = Math.max(...l.bits.map(b => b.size)), end = l.bits[l.bits.length - 1]; Object.assign(l, { text: text.replace(/\s+$/, ''), full: text, size: big, ghost: f.ghost, a: f.a, x: f.x, base: f.y });
      if (Math.abs(f.a) < 3) Object.assign(l, { y: f.y - big * .86, w: end.x + end.w - f.x, h: big * 1.14 });
      else { const c = Math.cos(f.a * Math.PI / 180), s = Math.sin(f.a * Math.PI / 180), P = [[0, big * .25], [0, -big * .86], [f.w, big * .25], [f.w, -big * .86]].map(([u, v]) => [f.x + u * c - v * s, f.y + u * s + v * c]), xs = P.map(p => p[0]), ys = P.map(p => p[1]); Object.assign(l, { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }); }
    }
    // The name of a line is where it comes in the file, so it is the same however the file is opened.
    lines.sort((p, q) => p.bits[0].s.n - q.bits[0].s.n).forEach((l, n) => { l.n = n; }); return { ...got, lines, view: PdfMark.view(page) };
  },

  /* ================= writing it differently ================= */
  /**
   * @param jobs [{ page, n, text, size, colour, paper, plain }]: size is a share of what it was, colour '' keeps it
   * @returns { bytes, missed }
   */
  async change(bytes, jobs, { say = async () => {} } = {}) {
    await this.ready(); const doc = await PdfMark.load(bytes), pdf = await PdfView.open(bytes.slice()), byPage = jobs.reduce((m, j) => m.set(j.page, [...(m.get(j.page) || []), j]), new Map()), book = new Map(), after = [], todo = new Map(); let missed = 0;
    try {
      const reads = new Map(); for (const i of byPage.keys()) reads.set(i, await this.read(doc, pdf, i, book));
      /* A letter that is on another page of the file can be used here too. */
      const lacking = jobs.some(j => reads.get(j.page).lines[j.n]?.bits.some(b => { const t = this.font(book, b.s.g.font); return t && [...j.text].some(c => c !== ' ' && !t.code.has(c)); }));
      if (lacking) for (let i = 0; i < Math.min(doc.getPageCount(), 40); i++) if (!reads.has(i)) await this.read(doc, pdf, i, book);
      let k = 0;
      for (const [i, list] of byPage) {
        await say(`Page ${i + 1}`, k++ / byPage.size); const got = reads.get(i);
        for (const j of list) {
          const l = got.lines[j.n]; if (!l) { missed++; continue; }
          if (l.ghost) { for (const b of l.bits) for (const s of [b.s, ...(b.twins || [])]) this.put(todo, s, this.gone(s)); after.push({ i, l, j }); continue; }
          await this.reword(doc, got, l, j, todo, after, i);
        }
      }
    } finally { PdfView.close(pdf); }
    for (const [owner, edits] of todo) this.rewrite(doc, owner, edits);
    for (const { i, l, j, words } of after) await this.over(doc, doc.getPage(i), l, j, words);
    if (todo.size) PdfMark.prune(doc);
    return { bytes: new Uint8Array(await PdfMark.bytes(doc)), missed };
  },
  put(todo, s, text) { let m = todo.get(s.owner); if (!m) todo.set(s.owner, m = new Map()); m.set(s.a, { a: s.a, b: s.b, text }); },
  /** The start of an order that also moves to the next line. */
  lead(s) { return s.op === "'" ? 'T* ' : s.op === '"' ? `${this.num(s.g.Tw)} Tw ${this.num(s.g.Tc)} Tc T* ` : ''; },
  /** Nothing shown, but the same distance moved, so what follows stays where it is. */
  gone(s) { return `${this.lead(s)}${s.g.size && s.w ? `[${this.num(-s.w * 1000 / s.g.size)}] TJ` : ''}`; },

  async reword(doc, got, l, j, todo, after, page) {
    const old = l.text, text = j.text.replace(/\s*\n\s*/g, ' ').replace(/\s+$/, ''), k = j.size || 1, styled = k !== 1 || j.colour; let p = 0, q = 0;
    while (p < Math.min(old.length, text.length) && old[p] === text[p]) p++; while (q < Math.min(old.length, text.length) - p && old[old.length - 1 - q] === text[text.length - 1 - q]) q++;
    if (!styled && old === text) return;
    /* Words that did not change keep their own look: a bold name stays bold. Those
       before the change are not even written again. */
    const tail = old.length - q, shift = text.length - old.length, cells = l.parts.map((x, i) => ({ b: x.b, a: x.from, e: l.parts[i + 1]?.from ?? old.length })), hit = cells.findLastIndex(c => c.a <= p);
    let last = hit; while (cells[last + 1] && cells[last + 1].a < tail) last++;
    const from = styled ? 0 : hit, parts = l.parts.slice(from), start = parts[0].from, own = c => ({ b: c.b, t: old.slice(c.a, c.e) }), mid = cells.slice(hit, last + 1), runs = [...cells.slice(from, hit).map(own), ...this.looks(old.slice(mid[0].a, mid[mid.length - 1].e), text.slice(mid[0].a, mid[mid.length - 1].e + shift), mid.map(c => ({ b: c.b, a: c.a - mid[0].a }))), ...cells.slice(last + 1).map(own)];
    const s0 = parts[0].b.s, g = s0.g, wideOf = parts[0].b.m, sx = Math.hypot(wideOf[0], wideOf[1]) * g.Tz, others = got.lines.filter(o => o !== l && Math.abs(o.base - l.base) < l.size * .5 && o.x > l.x + l.w - 1).map(o => o.x - l.size * .5), up = Math.abs(l.a) > 3, room = (up ? 1e4 : (others.length ? Math.min(...others) : got.view.w - Math.min(24, Math.max(8, l.x))) - parts[0].b.x) / sx;
    let out = '', wide = 0, pictured = false; const colour = j.colour ? `${PdfMark.rgb(j.colour)} rg` : '';
    const pieces = []; for (const r of runs) if (r.t) pieces.push(...await this.piece(doc, got, r.b.s, r.t, k, j, s0));
    for (const x of pieces) wide += x.w;
    const fit = wide > room && room > 0 ? Math.max(.62, room / wide) : 1, shown = wide * fit; let now = 0;
    const back = s0.tx, sizeOf = this.num;
    if (pieces.length) {
      if (fit !== 1) out += `${this.num(g.Tz * fit * 100)} Tz `;
      for (const x of pieces) {
        const c = colour || (x.fill !== g.fill || pieces.some(y => y.fill !== g.fill) ? x.fill : '');
        if (x.pic) {
          pictured = true; const nm = this.lend(doc, s0.owner, 'XObject', 'FyP', x.pic.ref), M = this.mul([1, 0, 0, 1, back + now * fit * g.Tz, 0], s0.Tlm);
          out += `ET q ${M.map(this.num).join(' ')} cm ${this.num(x.pic.w * g.Tz * fit)} 0 0 ${this.num(x.pic.h)} 0 ${this.num(x.size * .36 + g.Ts - x.pic.h / 2)} cm /${nm} Do Q BT ${s0.Tlm.map(this.num).join(' ')} Tm ${g.font.name ? `/${g.font.name}` : ''} ${sizeOf(g.size)} Tf [${this.num(-(back / g.Tz / fit + now + x.w) * 1000 / g.size)}] TJ `;
        } else out += `${c ? `${c} ` : ''}/${x.font} ${sizeOf(x.size)} Tf ${x.tj} TJ `;
        now += x.w;
      }
      if (fit !== 1) out += `${this.num(g.Tz * 100)} Tz `;
      if (g.font.name) out += `/${g.font.name} ${sizeOf(g.size)} Tf `; if (colour || pieces.some(y => y.fill !== g.fill)) out += `${g.fill} `;
    }
    out += `[${this.num(-(s0.w - shown) * 1000 / g.size)}] TJ`; this.put(todo, s0, this.lead(s0) + out);
    for (const s of parts[0].b.twins || []) if (s.owner === s0.owner && !pictured) this.put(todo, s, this.lead(s) + out); else this.put(todo, s, this.gone(s));
    for (const x of parts.slice(1)) for (const s of [x.b.s, ...(x.b.twins || [])]) this.put(todo, s, this.gone(s));
    if (pictured) after.push({ i: page, l: { ...l, x: parts[0].b.x, w: shown * sx }, j: { ...j, text: text.slice(start) }, words: true });
  },
  /** Which look each word of a changed stretch takes: a word that stayed keeps its own, and a new one takes that of the word it stands in for. */
  looks(old, text, cells) {
    if (cells.length === 1) return [{ b: cells[0].b, t: text }]; const cut = s => { let at = 0; return (s.match(/\s+|\S+/g) || []).map(t => ({ t, at: (at += t.length) - t.length })); }, A = cut(old), B = cut(text), of = i => cells.findLast(c => c.a <= i) || cells[0], W = B.length + 1, L = new Uint16Array((A.length + 1) * W);
    for (let i = A.length - 1; i >= 0; i--) for (let k = B.length - 1; k >= 0; k--) L[i * W + k] = A[i].t === B[k].t ? L[(i + 1) * W + k + 1] + (/\S/.test(A[i].t) ? 3 : 1) : Math.max(L[(i + 1) * W + k], L[i * W + k + 1]);
    const out = [], add = (c, t) => { const l = out[out.length - 1]; if (l?.b === c.b) l.t += t; else out.push({ b: c.b, t }); }; let i = 0, k = 0, gone = [], came = [];
    const flush = () => { came.forEach((x, n) => add(of(gone.length ? gone[Math.min(n, gone.length - 1)].at : Math.max(0, (A[i]?.at ?? old.length) - 1)), x.t)); gone = []; came = []; };
    while (i < A.length || k < B.length) {
      if (i < A.length && k < B.length && A[i].t === B[k].t && L[i * W + k] >= Math.max(L[(i + 1) * W + k], L[i * W + k + 1])) { flush(); [...A[i].t].reduce((at, c) => { add(of(at), c); return at + c.length; }, A[i].at); i++; k++; }
      else if (k >= B.length || (i < A.length && L[(i + 1) * W + k] >= L[i * W + k + 1])) gone.push(A[i++]); else came.push(B[k++]);
    }
    flush(); return out;
  },
  /** Letters as orders: in the font they were in, or the nearest one, or drawn by the phone. */
  async piece(doc, got, s, t, k, j, s0) {
    const f = this.font(got.book, s.g.font), g = s.g, ratio = g.size * Math.hypot(s.m[2], s.m[3]) / (s0.g.size * Math.hypot(s0.m[2], s0.m[3]) || 1), size = s0.g.size * ratio * k, Tc = s0.g.Tc, out = [], hex = (c, n) => c.toString(16).padStart(n * 2, '0');
    const same = f && f.step > 0 && !j.plain && s.g.font.name && (s.owner === s0.owner || s.g.font.ref) && [...t].every(c => c === ' ' || c === '\u00a0' || f.code.has(c));
    if (same) {
      const font = s.owner === s0.owner ? s.g.font.name : this.lend(doc, s0.owner, 'Font', 'FyF', s.g.font.ref); let tj = '', run = '', w = 0; const sp = f.code.get(' ');
      for (const c of t) { const x = f.code.get(c) || (c === '\u00a0' && sp); if (x) { run += hex(x.c, f.step); w += x.w / 1000 * size + Tc + (f.step === 1 && x.c === 32 ? s0.g.Tw : 0); } else { if (run) tj += `<${run}>`; run = ''; tj += '-260'; w += .26 * size; } }
      if (run) tj += `<${run}>`; return [{ font, size, tj: `[${tj}]`, w, fill: g.fill }];
    }
    /* A PDF often carries only the letters it used. The words that can be written with them stay as they were, and only the others change font. */
    const has = w => w && [...w].every(c => c === '\u00a0' || f.code.has(c)); if (f && f.step > 0 && !j.plain && s.g.font.name && (s.owner === s0.owner || s.g.font.ref) && t.split(' ').some(has) && t.split(' ').some(w => w && !has(w))) { const cut = []; for (const w of t.match(/ *[^ ]+ */g)) { const ok = has(w.trim()), was = cut[cut.length - 1]; if (was?.ok === ok) was.t += w; else cut.push({ ok, t: w }); } for (const c of cut) out.push(...await this.piece(doc, got, s, c.t, k, j, s0)); return out; }
    /* English and Hindi in one line: only the Hindi has to be drawn as a picture. */
    if (!PdfDraw.fits(t) && t.split(/\s+/).some(w => w && PdfDraw.fits(w))) { const cut = []; for (const w of t.match(/\s*\S+\s*/g)) { const ok = PdfDraw.fits(w.trim()), was = cut[cut.length - 1]; if (was?.ok === ok) was.t += w; else cut.push({ ok, t: w }); } for (const c of cut) out.push(...await this.piece(doc, got, s, c.t, k, j, s0)); return out; }
    if (PdfDraw.fits(t)) {
      const key = this.plainName(f), std = (doc.fyStd ||= {})[key] ||= await doc.embedFont(this.L.StandardFonts[key]), font = this.lend(doc, s0.owner, 'Font', 'FyF', std.ref);
      return [{ font, size, tj: `[${std.encodeText(t).toString()}]`, w: std.widthOfTextAtSize(t, size) + [...t].length * Tc + t.split(' ').length * s0.g.Tw - s0.g.Tw, fill: g.fill }];
    }
    const pic = await PdfDraw.shaped(doc, t.trim(), { size, colour: j.colour || this.hex(g.fill), bold: f?.bold }); out.push({ pic, size, w: pic.w + size * .1, fill: g.fill }); return out;
  },
  /** A colour order as #rrggbb, near enough for ink. */
  hex(fill) {
    const v = (String(fill).match(/-?[\d.]+(?=[\s\d.]*\s*(?:g|rg|k|sc|scn)\s*$)/g) || String(fill).match(/[\d.]+/g) || ['0']).map(Number), h = n => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, '0');
    if (v.length === 1) return `#${h(v[0]).repeat(3)}`; if (v.length === 3) return `#${v.map(h).join('')}`; if (v.length === 4) return `#${[0, 1, 2].map(i => h((1 - v[i]) * (1 - v[3]))).join('')}`; return '#000000';
  },
  /** Give a page, or a piece that pages share, the use of a font or picture. */
  lend(doc, owner, kind, tag, ref) {
    const L = this.L, N = this.N; let res = owner.res;
    if (!(res instanceof L.PDFDict)) { res = owner.res = doc.context.obj({}); (owner.page?.node || owner.dict).set(N('Resources'), res); }
    let d = res.lookup(N(kind)); if (!(d instanceof L.PDFDict)) res.set(N(kind), d = doc.context.obj({}));
    for (const [key, v] of d.entries()) if (v === ref) return key.asString().slice(1);
    let n = 1; while (d.has(N(`${tag}${n}`))) n++; d.set(N(`${tag}${n}`), ref); return `${tag}${n}`;
  },
  rewrite(doc, owner, edits) {
    const list = [...edits.values()].sort((a, b) => a.a - b.a), src = owner.bytes, bits = []; let at = 0;
    for (const e of list) { bits.push(src.subarray(at, e.a), Uint8Array.from(` ${e.text} `, c => c.charCodeAt(0))); at = e.b; } bits.push(src.subarray(at));
    const out = new Uint8Array(bits.reduce((n, b) => n + b.length, 0)); let p = 0; for (const b of bits) { out.set(b, p); p += b.length; }
    if (owner.page) owner.page.node.set(this.N('Contents'), doc.context.register(doc.context.flateStream(out)));
    else { const keep = {}; for (const [k, v] of owner.dict.entries()) if (!/^\/(Length|Filter|DecodeParms)$/.test(k.asString())) keep[k.asString().slice(1)] = v; keep.Resources = owner.dict.get(this.N('Resources')) || owner.res; doc.context.assign(owner.ref, doc.context.flateStream(out, keep)); }
  },
  /** On a scan the words are a picture: the place is painted like the paper and written on. */
  async over(doc, page, l, j, words) {
    const L = this.L, { m, h } = PdfMark.view(page), helv = this.STAND.Helvetica, own = PdfDraw.fits(l.text) ? l.w / (helv.widthOfTextAtSize(l.text, 1) || 1) : l.size, fit = Math.min(l.size * 1.5, Math.max(l.size * .6, own)), size = fit * (j.size || 1), rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
    if (!words) {
      const pad = fit * .14, top = l.base - fit * .82, foot = l.base + fit * .3; page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setFillingRgbColor(...rgb(j.paper || '#FFFFFF')), L.rectangle(l.x - pad, top, l.w + pad * 2, foot - top), L.fill(), L.popGraphicsState());
      if (!j.text.trim()) return; const room = Math.max(l.w, PdfMark.view(page).w - l.x - 12); let s = size; if (PdfDraw.fits(j.text)) s = Math.min(size, size * room / (helv.widthOfTextAtSize(j.text, size) || 1));
      return PdfDraw.words(doc, page, j.text, { x: l.x, y: l.base - s * .36, size: s, colour: j.colour || '#1A1A1A', align: 0 });
    }
    page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...this.mul([1, 0, 0, -1, 0, h], m))); PdfWords.put(doc, page, j.text, l.x, h - l.base, size, l.w); page.pushOperators(L.popGraphicsState());
  }
};
