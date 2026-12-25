/* Fylunor — writing on a PDF.
 *
 * Highlights, pen, typed text, ticks and boxes are kept as ordinary PDF
 * annotations, each with its own drawing, so every other PDF app shows them.
 * Each one also carries a private note of how it was made (`FyMark`), which is
 * how it can be picked up and changed here after the file has been closed.
 *
 * A mark is measured on the page AS SEEN: from the top left corner, in points,
 * after the page's own rotation. `toUser` is the one place that knows how that
 * maps back to the PDF's own axes.
 */

const PdfMark = {
  get lib() { return PdfOps.lib; },
  KEY: 'FyMark',
  FONT: 'Helvetica, Arial, sans-serif',
  LINE: 1.25,
  n: v => String(+(+v).toFixed(3)),
  rgb: hex => [1, 3, 5].map(i => PdfMark.n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' '),

  /* ---------- the page as seen ---------- */
  view(page) {
    const b = page.getCropBox();
    const turn = ((page.getRotation().angle % 360) + 360) % 360;
    const side = turn % 180 !== 0;
    return { turn, w: side ? b.height : b.width, h: side ? b.width : b.height, m: this.toUser(b, turn) };
  },
  toUser({ x, y, width: w, height: h }, turn) {
    return turn === 90 ? [0, 1, 1, 0, x, y]
      : turn === 180 ? [-1, 0, 0, 1, x + w, y]
      : turn === 270 ? [0, -1, -1, 0, x + w, y + h]
      : [1, 0, 0, -1, x, y + h];
  },
  at: (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]],
  rect(m, [x, y, w, h]) {
    const a = this.at(m, x, y), b = this.at(m, x + w, y + h);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  },

  /* ---------- shapes, shared by the screen and the file ---------- */

  /** One pen stroke as [x,y] then cubic segments, smoothed through midpoints. */
  curve(p, straight) {
    const out = [[p[0], p[1]]];
    if (straight) { for (let i = 2; i < p.length; i += 2) out.push([p[i - 2], p[i - 1], p[i], p[i + 1], p[i], p[i + 1]]); return out; }
    if (p.length <= 2) { out.push([p[0], p[1], p[0] + .01, p[1], p[0] + .01, p[1]]); return out; }
    let cx = p[0], cy = p[1];
    const quad = (qx, qy, x, y) => { out.push([cx + (qx - cx) * 2 / 3, cy + (qy - cy) * 2 / 3, x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, x, y]); cx = x; cy = y; };
    for (let i = 2; i < p.length - 2; i += 2) quad(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    quad(cx, cy, p[p.length - 2], p[p.length - 1]);
    return out;
  },
  /** The lines of a tick or cross, as pen strokes. */
  sign(k) {
    const { x, y, s } = k;
    return k.t === 'tick' ? [[x + s * .12, y + s * .55, x + s * .4, y + s * .84, x + s * .9, y + s * .16]]
      : [[x + s * .16, y + s * .16, x + s * .84, y + s * .84], [x + s * .84, y + s * .16, x + s * .16, y + s * .84]];
  },
  pen: null,
  measure(k) {
    this.pen ||= document.createElement('canvas').getContext('2d');
    this.pen.font = `${k.size}px ${this.FONT}`;
    const lines = String(k.text).split('\n');
    return { lines, w: Math.max(k.size * .4, ...lines.map(l => this.pen.measureText(l).width)), h: lines.length * k.size * this.LINE };
  },
  /** [x, y, w, h] around a mark, without its ink spilling over the edge. */
  box(k) {
    const pad = (x0, y0, x1, y1, p) => [x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p];
    if (k.t === 'hl') return pad(Math.min(...k.rects.map(r => r[0])), Math.min(...k.rects.map(r => r[1])), Math.max(...k.rects.map(r => r[0] + r[2])), Math.max(...k.rects.map(r => r[1] + r[3])), 1);
    if (k.t === 'ink') {
      const all = k.lines.flat(), xs = all.filter((_, i) => !(i % 2)), ys = all.filter((_, i) => i % 2);
      const lo = a => a.reduce((m, v) => Math.min(m, v), Infinity), hi = a => a.reduce((m, v) => Math.max(m, v), -Infinity);
      return pad(lo(xs), lo(ys), hi(xs), hi(ys), k.w / 2 + 1);
    }
    if (k.t === 'text') { const m = this.measure(k); return [k.x, k.y, m.w, m.h]; }
    if (k.t === 'box' || k.t === 'oval') return pad(k.x, k.y, k.x + k.bw, k.y + k.bh, k.w / 2 + .5);
    if (k.t === 'cover' || k.t === 'pic') return [k.x, k.y, k.bw, k.bh];
    if (k.t === 'line' || k.t === 'arrow') return pad(Math.min(k.x, k.x2), Math.min(k.y, k.y2), Math.max(k.x, k.x2), Math.max(k.y, k.y2), k.t === 'arrow' ? this.head(k) : k.w / 2 + 1);
    return [k.x, k.y, k.s, k.s];
  },
  shift(k, dx, dy) {
    if (k.t === 'hl') k.rects = k.rects.map(([x, y, w, h]) => [x + dx, y + dy, w, h]);
    else if (k.t === 'ink') k.lines = k.lines.map(l => l.map((v, i) => v + (i % 2 ? dy : dx)));
    else { k.x += dx; k.y += dy; if (k.x2 !== undefined) { k.x2 += dx; k.y2 += dy; } }
  },
  /** Grow or shrink from the top left corner. */
  grow(k, by) {
    if (k.t === 'text') k.size = Math.min(96, Math.max(5, k.size * by));
    else if (k.bw) { k.bw = Math.max(6, k.bw * by); k.bh = Math.max(6, k.bh * by); }
    else if (k.x2 !== undefined) { k.x2 = k.x + (k.x2 - k.x) * by; k.y2 = k.y + (k.y2 - k.y) * by; }
    else if (k.t === 'ink') { const [x, y] = this.box(k); k.lines = k.lines.map(l => l.map((v, i) => i % 2 ? y + (v - y) * by : x + (v - x) * by)); }
    else if (k.s) k.s = Math.min(200, Math.max(6, k.s * by));
  },

  /** The shapes that are drawn by pulling from one corner to the other. */
  PULL: ['box', 'oval', 'line', 'arrow', 'cover'],
  head: k => 5 + k.w * 2.6,
  /** A straight line, and the two short ones that make it an arrow, as pen strokes. */
  strokes(k) { const l = [[k.x, k.y, k.x2, k.y2]]; if (k.t === 'arrow') { const a = Math.atan2(k.y2 - k.y, k.x2 - k.x), r = this.head(k); l.push([k.x2 - r * Math.cos(a - .5), k.y2 - r * Math.sin(a - .5), k.x2, k.y2, k.x2 - r * Math.cos(a + .5), k.y2 - r * Math.sin(a + .5)]); } return l; },
  round(k) { const rx = k.bw / 2, ry = k.bh / 2, cx = k.x + rx, cy = k.y + ry, q = .5523; return { at: [cx + rx, cy], c: [[rx, ry * q, rx * q, ry, 0, ry], [-rx * q, ry, -rx, ry * q, -rx, 0], [-rx, -ry * q, -rx * q, -ry, 0, -ry], [rx * q, -ry, rx, -ry * q, rx, 0]].map(a => a.map((v, i) => v + (i % 2 ? cy : cx))) }; },

  /** A mark as SVG, for the page on screen. */
  svg(k, i) {
    const n = this.n, own = `data-mark="${i}"`;
    const path = l => this.curve(l, k.t !== 'ink').map((s, j) => j ? `C${s.map(n).join(' ')}` : `M${n(s[0])} ${n(s[1])}`).join('');
    if (k.t === 'hl') return `<g ${own}>${k.rects.map(([x, y, w, h]) => k.style === 'highlight'
      ? `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${k.c}"/>`
      : `<path d="M${n(x)} ${n(this.rule(k, y, h))}h${n(w)}" stroke="${k.c}" stroke-width="${n(Math.max(.8, h * .07))}"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="transparent"/>`).join('')}</g>`;
    if (k.t === 'text') {
      const m = this.measure(k);
      return `<g ${own}><rect x="${n(k.x)}" y="${n(k.y)}" width="${n(m.w)}" height="${n(m.h)}" fill="transparent"/>${m.lines.map((l, j) =>
        `<text x="${n(k.x)}" y="${n(k.y + k.size * (.95 + j * this.LINE))}" font-size="${n(k.size)}" font-family="${this.FONT}" fill="${k.c}" xml:space="preserve">${esc(l)}</text>`).join('')}</g>`;
    }
    if (k.t === 'dot') return `<circle ${own} cx="${n(k.x + k.s / 2)}" cy="${n(k.y + k.s / 2)}" r="${n(k.s * .32)}" fill="${k.c}"/>`;
    if (k.t === 'box') return `<rect ${own} x="${n(k.x)}" y="${n(k.y)}" width="${n(k.bw)}" height="${n(k.bh)}" fill="transparent" stroke="${k.c}" stroke-width="${n(k.w)}"/>`;
    if (k.t === 'oval') return `<ellipse ${own} cx="${n(k.x + k.bw / 2)}" cy="${n(k.y + k.bh / 2)}" rx="${n(k.bw / 2)}" ry="${n(k.bh / 2)}" fill="transparent" stroke="${k.c}" stroke-width="${n(k.w)}"/>`;
    if (k.t === 'cover') return `<rect ${own} x="${n(k.x)}" y="${n(k.y)}" width="${n(k.bw)}" height="${n(k.bh)}" fill="${k.c}"/>`;
    if (k.t === 'pic') return `<image ${own} x="${n(k.x)}" y="${n(k.y)}" width="${n(k.bw)}" height="${n(k.bh)}" href="${esc(k.src)}" preserveAspectRatio="none"/>`;
    const far = k.x2 !== undefined, lines = k.t === 'ink' ? k.lines : far ? this.strokes(k) : this.sign(k), w = k.t === 'ink' || far ? k.w : k.s * .12;
    return `<g ${own} fill="none" stroke="${k.c}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round">${lines.map(l => `<path d="${path(l)}"/>`).join('')}</g>`;
  },
  rule: (k, y, h) => k.style === 'strike' ? y + h * .55 : y + h * .94,

  /* ---------- into the file ---------- */

  /** Words as a picture, for scripts the built-in PDF fonts cannot hold. */
  async picture(doc, lines, size, colour) {
    const m = this.measure({ text: lines.join('\n'), size }), z = 4;
    const c = document.createElement('canvas');
    c.width = Math.ceil(m.w * z) + 4; c.height = Math.ceil(m.h * z);
    const g = c.getContext('2d');
    g.scale(z, z); g.font = `${size}px ${this.FONT}`; g.fillStyle = colour;
    lines.forEach((l, j) => g.fillText(l, 0, size * (.95 + j * this.LINE)));
    const png = await canvasBlob(c, 'image/png');
    return { image: await doc.embedPng(await png.arrayBuffer()), w: c.width / z, h: c.height / z };
  },

  async drawing(doc, k, font) {
    const n = this.n, col = k.c ? this.rgb(k.c) : '0 0 0', res = {};
    const path = l => this.curve(l, k.t !== 'ink').map((s, j) => j ? `${s.map(n).join(' ')} c` : `${n(s[0])} ${n(s[1])} m`).join(' ') + ' S';
    let s = '';
    if (k.t === 'hl') {
      if (k.style === 'highlight') {
        res.ExtGState = { G: { Type: 'ExtGState', BM: 'Multiply' } };
        s = `/G gs ${col} rg ${k.rects.map(r => r.map(n).join(' ') + ' re').join(' ')} f`;
      } else s = `${col} RG ` + k.rects.map(([x, y, w, h]) => `${n(Math.max(.8, h * .07))} w ${n(x)} ${n(this.rule(k, y, h))} m ${n(x + w)} ${n(this.rule(k, y, h))} l S`).join(' ');
    } else if (k.t === 'text') {
      const { lines } = this.measure(k);
      let coded = null;
      try { coded = lines.map(l => font.encodeText(l).toString()); } catch { /* not a Latin script */ }
      if (coded) {
        res.Font = { F: font.ref };
        s = `BT /F ${n(k.size)} Tf ${col} rg ` + coded.map((l, j) => `1 0 0 -1 ${n(k.x)} ${n(k.y + k.size * (.95 + j * this.LINE))} Tm ${l} Tj`).join(' ') + ' ET';
      } else {
        const p = await this.picture(doc, lines, k.size, k.c);
        res.XObject = { P: p.image.ref };
        s = `q ${n(p.w)} 0 0 ${n(-p.h)} ${n(k.x)} ${n(k.y + p.h)} cm /P Do Q`;
      }
    } else if (k.t === 'dot') {
      const r = k.s * .32, cx = k.x + k.s / 2, cy = k.y + k.s / 2, q = r * .5523;
      s = `${col} rg ${n(cx + r)} ${n(cy)} m ` + [[r, q, q, r, 0, r], [-q, r, -r, q, -r, 0], [-r, -q, -q, -r, 0, -r], [q, -r, r, -q, r, 0]]
        .map(a => a.map((v, i) => n(v + (i % 2 ? cy : cx))).join(' ') + ' c').join(' ') + ' f';
    } else if (k.t === 'box') s = `${col} RG ${n(k.w)} w ${[k.x, k.y, k.bw, k.bh].map(n).join(' ')} re S`;
    else if (k.t === 'cover') s = `${col} rg ${[k.x, k.y, k.bw, k.bh].map(n).join(' ')} re f`;
    else if (k.t === 'oval') { const o = this.round(k); s = `${col} RG ${n(k.w)} w ${o.at.map(n).join(' ')} m ${o.c.map(a => a.map(n).join(' ') + ' c').join(' ')} s`; }
    else if (k.t === 'line' || k.t === 'arrow') s = `${col} RG ${n(k.w)} w 1 J 1 j ` + this.strokes(k).map(path).join(' ');
    else if (k.t === 'pic') {
      const raw = Uint8Array.from(atob(k.src.split(',')[1]), c => c.charCodeAt(0)), im = await doc[/^data:image\/png/.test(k.src) ? 'embedPng' : 'embedJpg'](raw);
      res.XObject = { P: im.ref }; s = `q ${n(k.bw)} 0 0 ${n(-k.bh)} ${n(k.x)} ${n(k.y + k.bh)} cm /P Do Q`;
    }
    else s = `${col} RG ${n(k.t === 'ink' ? k.w : k.s * .12)} w 1 J 1 j ` + (k.t === 'ink' ? k.lines : this.sign(k)).map(path).join(' ');
    return { s, res };
  },

  /** Put every mark on its page. `marks` is one list per page. */
  async write(doc, marks) {
    const { PDFHexString, PDFName, StandardFonts } = this.lib;
    if (!marks.some(l => l?.length)) return;
    const ctx = doc.context, font = await doc.embedFont(StandardFonts.Helvetica), pages = doc.getPages();
    for (let i = 0; i < pages.length; i++) {
      if (!marks[i]?.length) continue;
      const { m } = this.view(pages[i]);
      for (const k of marks[i]) {
        let b = this.box(k);
        if (k.t === 'text') b = [b[0] - 1, b[1] - 1, b[2] * 1.06 + 4, b[3] + 2];
        const { s, res } = await this.drawing(doc, k, font);
        const form = ctx.register(ctx.flateStream(s, { Type: 'XObject', Subtype: 'Form', BBox: [b[0], b[1], b[0] + b[2], b[1] + b[3]], Matrix: m, Resources: ctx.obj(res) }));
        const rect = this.rect(m, b), flat = (x, y) => this.at(m, x, y);
        const dict = {
          Type: 'Annot', Rect: rect, F: 4, AP: { N: form }, P: pages[i].ref, ...(k.c ? { C: this.rgb(k.c).split(' ').map(Number) } : {}),
          Subtype: k.t === 'hl' ? { highlight: 'Highlight', underline: 'Underline', strike: 'StrikeOut' }[k.style] : { ink: 'Ink', text: 'FreeText', box: 'Square', cover: 'Square', oval: 'Circle', line: 'Line', arrow: 'Line' }[k.t] || 'Stamp'
        };
        if (k.t === 'hl') dict.QuadPoints = k.rects.flatMap(([x, y, w, h]) => [...flat(x, y), ...flat(x + w, y), ...flat(x, y + h), ...flat(x + w, y + h)]);
        if (k.t === 'ink') dict.InkList = k.lines.map(l => { const o = []; for (let j = 0; j < l.length; j += 2) o.push(...flat(l[j], l[j + 1])); return o; });
        if (k.x2 !== undefined) { dict.L = [...flat(k.x, k.y), ...flat(k.x2, k.y2)]; if (k.t === 'arrow') dict.LE = ['None', 'OpenArrow']; }
        const a = ctx.obj(dict), { src, ...note } = k;
        if (src) a.set(PDFName.of('FyPic'), this.lib.PDFString.of(src));       // letters and digits only, so it is kept as it is
        if (k.t === 'text') {
          a.set(PDFName.of('Contents'), PDFHexString.fromText(k.text));
          a.set(PDFName.of('DA'), this.lib.PDFString.of(`/Helv ${this.n(k.size)} Tf ${this.rgb(k.c)} rg`));
        }
        a.set(PDFName.of(this.KEY), PDFHexString.fromText(JSON.stringify({ ...note, at: rect.map(v => Math.round(v)) })));
        pages[i].node.addAnnot(ctx.register(a));
      }
    }
  },

  /**
   * Take our own marks back off the pages.
   * One that another app has moved since is left where it is, as part of the
   * page: our note of where it was would put it back in the wrong place.
   */
  lift(doc) {
    const { PDFName, PDFDict, PDFArray, PDFRef } = this.lib;
    const key = PDFName.of(this.KEY);
    let found = 0;
    const marks = doc.getPages().map(page => {
      const out = [], list = page.node.Annots?.();
      if (!(list instanceof PDFArray)) return out;
      for (let i = list.size() - 1; i >= 0; i--) {
        const a = doc.context.lookup(list.get(i));
        if (!(a instanceof PDFDict) || !a.has(key)) continue;
        try {
          const { at, ...k } = JSON.parse(a.lookup(key).decodeText()), src = a.lookup(PDFName.of('FyPic'));
          if (k.t === 'pic') { if (!src) continue; k.src = src.asString(); }
          const now = a.lookup(PDFName.of('Rect')).asArray().map(v => v.asNumber());
          if (now.some((v, j) => Math.abs(v - at[j]) > 1.5)) continue;
          out.unshift(k); found++;
          const ref = list.get(i);
          list.remove(i);
          if (ref instanceof PDFRef) doc.context.delete(ref);
        } catch { /* not a note this version can read: leave it on the page */ }
      }
      return out;
    });
    return { marks, found };
  },

  /* ---------- forms ---------- */

  /** @returns names of answers that could not be written */
  async answer(doc, answers) {
    const names = Object.keys(answers);
    if (!names.length) return [];
    const L = this.lib, form = doc.getForm(), font = await doc.embedFont(L.StandardFonts.Helvetica), missed = [];
    for (const name of names) {
      const v = answers[name];
      try {
        const f = form.getField(name);
        if (f instanceof L.PDFCheckBox) { v ? f.check() : f.uncheck(); if (!this.drawn(f)) f.updateAppearances(); }
        else if (f instanceof L.PDFRadioGroup) { try { f.select(v); } catch { f.acroField.setValue(L.PDFName.of(v || 'Off')); } }
        else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList) {
          f.acroField.dict.delete(L.PDFName.of('I'));
          f.acroField.dict.set(L.PDFName.of('V'), L.PDFHexString.fromText(String(v)));
          const said = f.acroField.getOptions().find(o => (o.value || o.display)?.decodeText() === String(v));
          await this.fieldText(doc, f, (said?.display || said?.value)?.decodeText() ?? String(v), font);
        } else if (f instanceof L.PDFTextField) {
          // Letters in separate squares, and hidden ones, are pdf-lib's to draw.
          if (f.isCombed() || f.isPassword()) { f.setText(String(v)); f.updateAppearances(font); }
          else { f.acroField.dict.set(L.PDFName.of('V'), L.PDFHexString.fromText(String(v))); f.acroField.dict.delete(L.PDFName.of('RV')); await this.fieldText(doc, f, String(v), font); }
        }
      } catch (err) { console.warn('Could not fill', name, err); missed.push(name); }
    }
    return missed;
  },
  drawn: f => f.acroField.getWidgets().every(w => w.getAppearances()?.normal),

  /** Draw an answer in its box, at the size and side the form asks for. */
  async fieldText(doc, f, text, font) {
    const ctx = doc.context, ink = c => c.length === 1 ? `${c} g` : c.length === 3 ? `${c.join(' ')} rg` : c.length === 4 ? `${c.join(' ')} k` : '';
    for (const w of f.acroField.getWidgets()) {
      const { width, height } = w.getRectangle(), look = w.getAppearanceCharacteristics(), edge = look?.getBorderColor(), fill = look?.getBackgroundColor(), bw = w.getBorderStyle()?.getWidth() ?? 1;
      const many = f.isMultiline?.(), n = this.n, side = f.acroField.getQuadding?.() || 0;
      const asked = +(w.getDefaultAppearance?.() || f.acroField.getDefaultAppearance?.() || '').match(/([\d.]+)\s+Tf/)?.[1] || 0;
      const back = (fill?.length ? `${ink(fill)} 0 0 ${n(width)} ${n(height)} re f ` : '') + (edge?.length && bw ? `${ink(edge).toUpperCase()} ${n(bw)} w ${n(bw / 2)} ${n(bw / 2)} ${n(width - bw)} ${n(height - bw)} re S ` : '');
      const size = this.fits(text, width, height, many, asked), lines = many ? this.wrap(text, size, width - 6) : [text];
      const res = {}; let s = '';
      const m = this.measure({ text: lines.join('\n'), size }), top = many ? height - 3 : (height + m.h) / 2;
      try {
        const coded = lines.map(l => font.encodeText(l).toString());
        res.Font = { F: font.ref };
        s = `BT /F ${this.n(size)} Tf 0 g ` + coded.map((l, j) => `1 0 0 1 ${n(side ? (width - font.widthOfTextAtSize(lines[j], size)) / (side === 1 ? 2 : 1) - (side === 2 ? 3 : 0) : 3)} ${n(top - size * (.95 + j * this.LINE))} Tm ${l} Tj`).join(' ') + ' ET';
      } catch {
        const p = await this.picture(doc, lines, size, '#000000');
        res.XObject = { P: p.image.ref };
        s = `q ${this.n(p.w)} 0 0 ${this.n(p.h)} ${n(side ? (width - m.w) / (side === 1 ? 2 : 1) - (side === 2 ? 3 : 0) : 3)} ${this.n(top - p.h)} cm /P Do Q`;
      }
      w.setNormalAppearance(ctx.register(ctx.flateStream(`${back}/Tx BMC q 0 0 ${this.n(width)} ${this.n(height)} re W n ${s} Q EMC`,
        { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height], Resources: ctx.obj(res) })));
    }
  },
  /** The size a form asks for, made smaller when the answer would not fit. */
  fits(text, w, h, many, asked) {
    let size = Math.min(asked || (many ? 11 : 12), many ? 18 : Math.max(6, h * .7));
    const over = () => many ? this.wrap(text, size, w - 6).length * size * this.LINE > h - 3 : this.measure({ text, size }).w > w - 6;
    while (size > 5 && over()) size -= .5;
    return size;
  },
  wrap(text, size, room) {
    const out = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (line && this.measure({ text: next, size }).w > room) { out.push(line); line = word; } else line = next;
      }
      out.push(line);
    }
    return out;
  },

  /* ---------- whole-file jobs ---------- */

  async load(bytes) { return this.lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }); },
  async bytes(doc) { return (await doc.save({ updateFieldAppearances: false })).buffer; },

  /** The file as it should be saved: its pages, the marks and the answers. */
  async bake(bytes, marks, answers = {}) {
    if (!marks.some(l => l?.length) && !Object.keys(answers).length) return { bytes, missed: [] };
    const doc = await this.load(bytes);
    const missed = await this.answer(doc, answers);
    await this.write(doc, marks);
    return { bytes: await this.bytes(doc), missed };
  },

  /** Open a file for marking: its pages, with our own marks lifted off. */
  async read(bytes) {
    const { PDFName, PDFNumber } = this.lib;
    const doc = await this.load(bytes);
    const { marks, found } = this.lift(doc);
    const form = doc.catalog.lookup(PDFName.of('AcroForm'));
    const flags = form?.lookup?.(PDFName.of('SigFlags'));
    const signed = flags instanceof PDFNumber && (flags.asNumber() & 1) === 1;
    if (found) { this.prune(doc); bytes = await this.bytes(doc); }
    return { bytes, marks, signed };
  },

  /**
   * Draw marks, answers and other people's comments into the pages themselves,
   * so nothing can be moved or changed afterwards. Links keep working.
   */
  async flatten(bytes, what = 'all') {
    const L = this.lib, N = s => L.PDFName.of(s), doc = await this.load(bytes);
    let done = 0;
    for (const page of doc.getPages()) {
      const list = page.node.Annots?.();
      if (!(list instanceof L.PDFArray)) continue;
      for (let i = 0; i < list.size();) {
        const a = doc.context.lookup(list.get(i));
        const kind = a?.lookup?.(N('Subtype'))?.asString?.();
        if (!a || kind === '/Link' || (what === 'form' && kind !== '/Widget') || (what === 'notes' && kind === '/Widget')) { i++; continue; }
        list.remove(i);
        const flags = a.lookup(N('F'))?.asNumber?.() || 0;
        if (kind === '/Popup' || flags & 2 || flags & 32) continue;
        let ap = a.lookup(N('AP'))?.lookup?.(N('N')), ref = a.lookup(N('AP'))?.get?.(N('N'));
        if (ap instanceof L.PDFDict) { const state = a.lookup(N('AS')); if (!state) continue; ref = ap.get(state); ap = ap.lookup(state); }
        if (!ap?.dict || !(ref instanceof L.PDFRef)) continue;
        const nums = (d, k, or) => d.lookup(N(k))?.asArray?.().map(v => doc.context.lookup(v).asNumber()) || or;
        const r = nums(a, 'Rect'), b = nums(ap.dict, 'BBox'), m = nums(ap.dict, 'Matrix', [1, 0, 0, 1, 0, 0]);
        if (!r || !b) continue;
        const box = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => this.at(m, x, y));
        const x0 = Math.min(...box.map(p => p[0])), x1 = Math.max(...box.map(p => p[0])), y0 = Math.min(...box.map(p => p[1])), y1 = Math.max(...box.map(p => p[1]));
        if (x1 - x0 < .01 || y1 - y0 < .01) continue;
        const sx = Math.abs(r[2] - r[0]) / (x1 - x0), sy = Math.abs(r[3] - r[1]) / (y1 - y0);
        const name = page.node.newXObject('FyFlat', ref);
        page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(sx, 0, 0, sy, Math.min(r[0], r[2]) - x0 * sx, Math.min(r[1], r[3]) - y0 * sy), L.drawObject(name), L.popGraphicsState());
        done++;
      }
    }
    if (what !== 'notes') doc.catalog.delete(N('AcroForm'));
    this.prune(doc);
    return { bytes: await this.bytes(doc), done };
  },

  /** Drop everything no page can reach, so a removed page is really gone. */
  prune(doc) {
    const L = this.lib, ctx = doc.context, seen = new Set(), t = ctx.trailerInfo;
    const todo = [t.Root, t.Info, t.Encrypt, t.ID].filter(Boolean);
    while (todo.length) {
      const o = todo.pop();
      if (o instanceof L.PDFRef) { if (!seen.has(o)) { seen.add(o); const v = ctx.lookup(o); if (v) todo.push(v); } }
      else if (o instanceof L.PDFArray) todo.push(...o.asArray());
      else if (o instanceof L.PDFDict) todo.push(...o.values());
      else if (o?.dict instanceof L.PDFDict) todo.push(...o.dict.values());
    }
    /* Fonts and pictures added in this sitting are only written out on save, so
       their numbers are still empty here and nothing is lost by keeping them. */
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref)) ctx.delete(ref);
  },

  /**
   * Put the pages in a new order.
   * @param plan [{ from, turn }] — a page left out is removed, one named twice
   *             is copied, and { blank: true } adds an empty page
   */
  async arrange(bytes, plan) {
    const L = this.lib, doc = await this.load(bytes), was = this.own(doc);
    const used = new Set(), want = [];
    for (const step of plan) {
      let page;
      if (step.blank) { const like = this.view(was[step.like ?? 0]); page = L.PDFPage.create(doc); page.setSize(like.w, like.h); }
      else if (used.has(step.from)) page = PdfMove.twin(doc, was[step.from], true);
      else { page = was[step.from]; used.add(step.from); }
      if (step.turn) page.setRotation(L.degrees((((page.getRotation().angle + step.turn) % 360) + 360) % 360));
      want.push(page);
    }
    const gone = was.filter((_, i) => !used.has(i));
    this.order(doc, want);
    if (gone.length) { this.marksOf(doc); for (const p of gone) this.forget(doc, p); this.prune(doc); }
    return this.bytes(doc);
  },
  /** Size, turn and resources may be written once on a shared parent. A page
      that moves would leave them behind, so each is given its own first. */
  own(doc) {
    const N = s => this.lib.PDFName.of(s), all = doc.getPages();
    for (const p of all) for (const k of ['MediaBox', 'CropBox', 'Resources', 'Rotate']) { const v = p.node.getInheritableAttribute(N(k)); if (v && !p.node.has(N(k))) p.node.set(N(k), v); }
    return all;
  },
  order(doc, pages) { for (let i = doc.getPageCount() - 1; i >= 0; i--) doc.removePage(i); pages.forEach((p, i) => doc.insertPage(i, p)); },
  /** Bookmarks to pages that are no longer there are let go; the others are kept. */
  marksOf(doc) { if (doc.catalog.get(this.lib.PDFName.of('Outlines'))) PdfDraw.setOutline(doc, PdfDraw.outline(doc)); },
  /** A removed page, and any form boxes that were only on it. */
  forget(doc, page) {
    const L = this.lib, N = s => L.PDFName.of(s), boxes = new Set();
    const list = page.node.Annots?.();
    if (list instanceof L.PDFArray) for (const r of list.asArray()) if (r instanceof L.PDFRef) boxes.add(r);
    const sweep = arr => {
      if (!(arr instanceof L.PDFArray)) return;
      for (let i = arr.size() - 1; i >= 0; i--) {
        const kids = doc.context.lookup(arr.get(i))?.lookup?.(N('Kids'));
        if (kids) { sweep(kids); if (!kids.size()) arr.remove(i); } else if (boxes.has(arr.get(i))) arr.remove(i);
      }
    };
    if (boxes.size) sweep(doc.catalog.lookup(N('AcroForm'))?.lookup?.(N('Fields')));
    boxes.forEach(r => doc.context.delete(r));
    doc.context.delete(page.ref);
  },

  /** Chosen pages as a file of their own, with the bookmarks that belong to them. A form stays one that can be filled.
      @param src the same file already open, when many are cut from it */
  async pick(bytes, list, src = null) {
    src ||= await this.load(bytes); const N = s => this.lib.PDFName.of(s);
    if (bytes && src.catalog.lookup(N('AcroForm'))?.lookup?.(N('Fields'))?.size?.()) return this.arrange(bytes, list.map(from => ({ from })));
    const out = await this.lib.PDFDocument.create(), marks = src.catalog.get(N('Outlines')) ? PdfDraw.outline(src) : [];
    (await out.copyPages(src, list)).forEach(p => out.addPage(p));
    if (marks.length) PdfDraw.setOutline(out, marks.filter(b => list.includes(b.at)).map(b => ({ ...b, at: list.indexOf(b.at) })));
    return this.bytes(out);
  },

  /** Page numbers, drawn into the page. */
  async number(bytes, { place = 'bottom', look = 'n', start = 1, skip = false } = {}) {
    const L = this.lib, doc = await this.load(bytes), font = await doc.embedFont(L.StandardFonts.Helvetica), pages = doc.getPages();
    const last = start + pages.length - 1 - (skip ? 1 : 0);
    pages.forEach((page, i) => {
      if (skip && !i) return;
      const no = start + i - (skip ? 1 : 0), { w, h, m } = this.view(page), size = Math.min(12, Math.max(8, w / 58));
      const say = look === 'of' ? `${no} of ${last}` : look === 'page' ? `Page ${no}` : `${no}`;
      const tw = font.widthOfTextAtSize(say, size), gap = Math.max(20, w * .045);
      const x = place.endsWith('right') ? w - gap - tw : (w - tw) / 2, y = place.startsWith('top') ? gap + size * .7 : h - gap;
      const key = page.node.newFontDictionary('FyNo', font.ref);
      page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.beginText(), L.setFillingRgbColor(.15, .2, .2),
        L.setFontAndSize(key, size), L.setTextMatrix(1, 0, 0, -1, x, y), L.showText(font.encodeText(say)), L.endText(), L.popGraphicsState());
    });
    return this.bytes(doc);
  }
};
