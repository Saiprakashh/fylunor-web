/* Fylunor — a scanned sheet in a document, as it is on the paper.
 *
 *   flow()    the words of a page put down again with the look they have there: their size, thickness and colour,
 *             tables with their columns, joined cells and colours, what stands side by side, logos, stamps and signatures
 *   change()  the scan itself, on which a word is tapped and written anew in the same letters
 *
 * Everything is measured on the page. js/ocr.js reads the words, js/scanwork.js finds the lines of the tables.
 */
const ScanSheet = {
  FACES: { sans: 'Arial, Roboto, Helvetica, sans-serif', serif: '"Noto Serif", Georgia, "Times New Roman", serif' },
  lum: (d, i) => (d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8,

  /** A picture as dots. @returns { d, w, h, c } with the canvas it stands on */
  async dots(blob, most = 1e9) {
    const b = await createImageBitmap(blob), k = Math.min(1, most / Math.max(b.width, b.height)), c = Pic.canvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); b.close?.();
    return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, c };
  },

  /* ================= what a piece of the page is like ================= */
  /** The paper and the ink in a box: the most usual colour, and the colour furthest from it. */
  tone(im, x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(im.w, Math.ceil(x1)); y1 = Math.min(im.h, Math.ceil(y1)); const { d, w } = im, n = new Uint32Array(4096), px = (x1 - x0) * (y1 - y0), s = Math.max(1, Math.round(Math.sqrt(px / 9000))); if (px < 4) return null; let all = 0;
    for (let y = y0; y < y1; y += s) for (let x = x0; x < x1; x += s) { const i = (y * w + x) * 4; n[(d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4]++; all++; }
    let top = 0; for (let k = 1; k < 4096; k++) if (n[k] > n[top]) top = k; const near = (r, g, b, t) => Math.abs((r >> 4) - (t >> 8)) < 2 && Math.abs((g >> 4) - (t >> 4 & 15)) < 2 && Math.abs((b >> 4) - (t & 15)) < 2, bed = [0, 0, 0]; let m = 0; const far = [];
    for (let y = y0; y < y1; y += s) for (let x = x0; x < x1; x += s) { const i = (y * w + x) * 4; if (near(d[i], d[i + 1], d[i + 2], top)) { bed[0] += d[i]; bed[1] += d[i + 1]; bed[2] += d[i + 2]; m++; } }
    for (let c = 0; c < 3; c++) bed[c] = bed[c] / m; for (let y = y0; y < y1; y += s) for (let x = x0; x < x1; x += s) { const i = (y * w + x) * 4, v = Math.abs(d[i] - bed[0]) + Math.abs(d[i + 1] - bed[1]) + Math.abs(d[i + 2] - bed[2]); if (v > 90) far.push([v, i]); }
    far.sort((a, b) => b[0] - a[0]); const take = far.slice(0, Math.max(1, Math.round(far.length * .3))), ink = [0, 1, 2].map(c => take.length ? take.reduce((t, [, i]) => t + d[i + c], 0) / take.length : bed[c]); return { bed, ink, share: far.length / all, own: m / all };
  },
  hex: c => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`,
  /** Ink as it is written down: black for what is nearly black, nothing lost of a real colour. */
  inkOf(c) { const hi = Math.max(...c), lo = Math.min(...c); return hi - lo < 34 ? (hi < 105 ? '' : hi > 205 ? '#ffffff' : this.hex([(hi + lo) / 2, (hi + lo) / 2, (hi + lo) / 2])) : this.hex(c); },
  fillOf(c) { const hi = Math.max(...c), lo = Math.min(...c); return lo > 243 || (hi - lo < 7 && lo > 234) ? '' : this.hex(c.map(v => Math.round(v / 3) * 3)); },

  /** Paper and ink of a word. The paper is looked for round it: thick letters can fill more than half of their own box. */
  look(im, b) {
    const h = b.y1 - b.y0, p = Math.max(3, h * .3), a = this.tone(im, b.x0 - p, b.y0 - p, b.x1 + p, b.y1 + p), t = this.tone(im, b.x0, b.y0, b.x1, b.y1); if (!a || !t) return t; const far = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]); return far(t.bed, a.bed) > 120 && far(t.ink, a.bed) < 120 ? { bed: t.ink, ink: t.bed, share: 1 - t.share, own: t.own } : t;
  },

  /** How many dots high the letters of a word would be in full, from the parts of them it has. */
  em(w) {
    const t = w.text, up = /[\p{Lu}\p{N}bdfhklt()[\]/₹$€£%&@!?|]/u.test(t) ? .72 : /[ij;]/.test(t) ? .7 : /[a-z]/.test(t) ? .53 : 0, down = /[gjpqy()[\]|,;/]/.test(t) ? .2 : 0; return up ? (w.bbox.y1 - w.bbox.y0) / (up + down) : 0;
  },
  /** A word's box drawn in to its ink: the reading engine gives some boxes far too tall. */
  tight(im, w) {
    const b = w.bbox, t = this.look(im, b); if (!t || t.share < .015) return; const x0 = Math.max(0, Math.floor(b.x0)), x1 = Math.min(im.w, Math.ceil(b.x1)), y0 = Math.max(0, Math.floor(b.y0)), y1 = Math.min(im.h, Math.ceil(b.y1)), n = x1 - x0, rows = [], lim = Math.max(60, t.ink.reduce((s, v, c) => s + Math.abs(v - t.bed[c]), 0) * .42);
    for (let y = y0; y < y1; y++) { let k = 0; for (let x = x0; x < x1; x++) { const i = (y * im.w + x) * 4; if (Math.abs(im.d[i] - t.bed[0]) + Math.abs(im.d[i + 1] - t.bed[1]) + Math.abs(im.d[i + 2] - t.bed[2]) > lim) k++; } rows.push(k); }
    const on = k => rows[k] > 0 && rows[k] < n * .93; let a = -1, best = null; for (let k = 0, gap = 0; k <= rows.length; k++) { if (k < rows.length && on(k)) { if (a < 0) a = k; gap = 0; } else if (a >= 0 && (++gap > (y1 - y0) * .16 || k === rows.length)) { const e = k - gap + 1, m = rows.slice(a, e).reduce((p, q) => p + q, 0); if (!best || m > best.m) best = { a, e, m }; a = -1; gap = 0; } } if (best && best.e - best.a > 4) w.bbox = { ...b, y0: y0 + best.a, y1: y0 + best.e };
  },
  mid: v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; },
  pen: null,
  /** The ink of a word drawn into a small picture of a fixed height, to be laid over another one. */
  plate(src, x, y, w, h, bed, ink) {
    const H = 30, W = Math.max(8, Math.min(240, Math.round(w / h * H))), c = this.die ||= Pic.canvas(240, H), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, 240, H); g.drawImage(src, x, y, w, h, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H), k = ink.map((v, i) => v - bed[i]), n = k.reduce((s, v) => s + v * v, 0) || 1; for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(1, ((d[i * 4] - bed[0]) * k[0] + (d[i * 4 + 1] - bed[1]) * k[1] + (d[i * 4 + 2] - bed[2]) * k[2]) / n)); return { o, W, H };
  },
  /** How alike two such pictures are, 1 for the same. */
  alike(a, b) { const n = Math.min(a.o.length, b.o.length); let sa = 0, sb = 0; for (let i = 0; i < n; i++) { sa += a.o[i]; sb += b.o[i]; } sa /= n; sb /= n; let p = 0, q = 0, r = 0; for (let i = 0; i < n; i++) { const u = a.o[i] - sa, v = b.o[i] - sb; p += u * v; q += u * u; r += v * v; } return p / Math.sqrt(q * r || 1); },
  /** The same word in letters of ours, cut to its ink. */
  typed(text, font) {
    this.pen ||= Pic.canvas(900, 90); const g = this.pen.getContext('2d', { willReadFrequently: true }); g.font = font; const m = g.measureText(text), a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent, l = m.actualBoundingBoxLeft, w = m.actualBoundingBoxRight + l; if (w < 3 || w > 880 || a + d < 3) return null; g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 90); g.fillStyle = '#000'; g.fillText(text, l + 2, a + 2); return this.plate(this.pen, 2, 2, w, a + d, [255, 255, 255], [0, 0, 0]);
  },
  /** More than 0 where letters with feet (as in a book) lie better over a word than plain ones. */
  feet(im, words) {
    let s = 0, n = 0; for (const w of [...words].filter(w => w.em > 13 && /^[\p{L}\p{N}.,&'-]{3,14}$/u.test(w.text)).sort((a, b) => b.text.length - a.text.length).slice(0, 4)) { const b = w.bbox, t = this.look(im, b); if (!t) continue; const own = this.plate(im.c, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, t.bed, t.ink), best = f => Math.max(...[400, 700].map(k => { const p = this.typed(w.text, `${k} 48px ${f}`); if (!p) return 0; return p.W === own.W ? this.alike(own, p) : this.alike(own, this.fit(p, own.W)); })); s += (best(this.FACES.serif) - best(this.FACES.sans)) * w.text.length; n += w.text.length; } return n ? s / n : 0;
  },
  fit(p, W) { const o = new Float32Array(W * p.H); for (let y = 0; y < p.H; y++) for (let x = 0; x < W; x++) { const u = (x + .5) / W * p.W - .5, a = Math.max(0, Math.floor(u)), b = Math.min(p.W - 1, a + 1), f = Math.max(0, u - a); o[y * W + x] = p.o[y * p.W + a] * (1 - f) + p.o[y * p.W + b] * f; } return { o, W, H: p.H }; },

  /** More than 0 where bold letters of ours lie better over a word than usual ones. Kept with the word as `fat`. */
  stout(im, words, face = 'sans') {
    let s = 0, n = 0; for (const w of words) {
      const b = w.bbox, long = w.text.length; w.fat = undefined; if (!(w.em > 9) || long > 24 || !/[\p{L}\p{N}]{2}/u.test(w.text)) continue; const t = this.look(im, b); if (!t) continue; const own = this.plate(im.c, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, t.bed, t.ink), [p, q] = [400, 700].map(k => this.typed(w.text, `${k} 48px ${this.FACES[face]}`)); if (!p || !q) continue; const at = v => this.alike(own, v.W === own.W ? v : this.fit(v, own.W));
      if (long > 2) w.fat = at(q) - at(p); else { const ink = v => v.o.reduce((a, c) => a + c, 0) / v.o.length, a = ink(own); w.fat = Math.max(-.15, Math.min(.2, ((a - ink(p)) / Math.max(.02, ink(q) - ink(p)) - 1.12) * .3 + .07)); } // two signs are too few to compare, so their ink is
      s += w.fat * long; n += long;
    } return n ? s / n : null;
  },
  BOLD: .07,

  /* ================= what stands on the page ================= */
  /** Lines round cells, with the cells that are joined because no line stands between them. */
  async tables(source) {
    const plain = await OCR.strips(source) || source, im = plain instanceof Blob ? await this.dots(plain) : { d: plain.getContext('2d').getImageData(0, 0, plain.width, plain.height).data, w: plain.width, h: plain.height }, keep = new Uint8ClampedArray(im.d), got = await ScanKit.run('grid', { d: im.d, w: im.w, h: im.h }, true); if (!got) return [];
    const L = { d: keep, w: im.w, h: im.h }, T = Math.max(3, Math.round(Math.max(im.w, im.h) / 420)); // a line stands where nearly every step along it has a dark dot close by
    const has = (x0, y0, x1, y1) => { const flat = y0 === y1, n = 24; let on = 0; for (let k = 0; k < n; k++) { const u = (k + .5) / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u; let lo = 255; const v = []; for (let q = -T * 3; q <= T * 3; q++) { const X = Math.round(flat ? x : x + q), Y = Math.round(flat ? y + q : y); if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue; const t = this.lum(L.d, (Y * L.w + X) * 4); v.push(t); if (Math.abs(q) <= T + 1) lo = Math.min(lo, t); } v.sort((a, b) => a - b); if (lo < v[v.length * .8 | 0] - 22) on++; } return on / n > .62; };
    return got.grids.map(g => {
      const R = g.ys.length - 1, C = g.xs.length - 1, busy = Array.from({ length: R }, () => new Uint8Array(C)), cells = []; if (R * C > 1200) return null;
      const up = (r, c) => has(g.xs[c], g.ys[r] + (g.ys[r + 1] - g.ys[r]) * .12, g.xs[c], g.ys[r] + (g.ys[r + 1] - g.ys[r]) * .88), on = (r, c) => has(g.xs[c] + (g.xs[c + 1] - g.xs[c]) * .12, g.ys[r], g.xs[c] + (g.xs[c + 1] - g.xs[c]) * .88, g.ys[r]);
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (busy[r][c]) continue; let cs = 1, rs = 1; while (c + cs < C && !busy[r][c + cs] && !up(r, c + cs)) cs++; while (r + rs < R && !Array.from({ length: cs }, (_, k) => k).some(k => busy[r + rs][c + k] || on(r + rs, c + k)) && !Array.from({ length: cs - 1 }, (_, k) => k + 1).some(k => up(r + rs, c + k))) rs++; for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) busy[r + a][c + b] = 1; cells.push({ r, c, rs, cs, open: cs === C && !up(r, 0) && !up(r, C), x0: g.xs[c], x1: g.xs[c + cs], y0: g.ys[r], y1: g.ys[r + rs] }); }
      return { ...g, cells, x0: g.xs[0], x1: g.xs.at(-1), y0: g.ys[0], y1: g.ys.at(-1) };
    }).filter(Boolean);
  },

  /** Logos, stamps, signatures and photos: ink that is not words and not lines. Boxes in the dots of the page. */
  drawings(im, words, tables) {
    const k = Math.min(1, 900 / Math.max(im.w, im.h)), c = Pix.size(im.c, im.w * k, im.h * k), w = c.width, h = c.height, { data: d } = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h), B = 30, bw = Math.ceil(w / B), bh = Math.ceil(h / B), bed = new Float32Array(bw * bh * 3), on = new Uint8Array(w * h);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const v = [[], [], []]; for (let q = y * B; q < Math.min(h, y * B + B); q += 2) for (let p = x * B; p < Math.min(w, x * B + B); p += 2) for (let n = 0; n < 3; n++) v[n].push(d[(q * w + p) * 4 + n]); for (let n = 0; n < 3; n++) { v[n].sort((a, b) => a - b); bed[(y * bw + x) * 3 + n] = Math.max(200, v[n][v[n].length * .8 | 0] || 255); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, p = ((y / B | 0) * bw + (x / B | 0)) * 3; if (bed[p] - d[i] + bed[p + 1] - d[i + 1] + bed[p + 2] - d[i + 2] > 75) on[y * w + x] = 1; }
    const wipe = (x0, y0, x1, y1) => { for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, Math.ceil(y1)); y++) on.fill(0, y * w + Math.max(0, Math.floor(x0)), y * w + Math.min(w, Math.ceil(x1))); };
    for (const t of tables) for (const q of t.cells) { const s = 4; wipe(q.x0 * k - s, q.y0 * k - s, q.x1 * k + s, q.y0 * k + s); wipe(q.x0 * k - s, q.y1 * k - s, q.x1 * k + s, q.y1 * k + s); wipe(q.x0 * k - s, q.y0 * k, q.x0 * k + s, q.y1 * k); wipe(q.x1 * k - s, q.y0 * k, q.x1 * k + s, q.y1 * k); const t = this.tone(im, q.x0 + 6, q.y0 + 6, q.x1 - 6, q.y1 - 6); if (t && this.fillOf(t.bed)) wipe(q.x0 * k, q.y0 * k, q.x1 * k, q.y1 * k); }
    const good = words.filter(x => x.confidence >= (/[\p{L}\p{N}]{3}/u.test(x.text) ? 40 : 60) && (x.bbox.y1 - x.bbox.y0) * k < h / 14); for (const x of good) wipe(x.bbox.x0 * k - 2, x.bbox.y0 * k - 2, x.bbox.x1 * k + 2, x.bbox.y1 * k + 2);
    // Rules drawn across the page are no drawings.
    const rules = []; for (let y = 0; y < h; y++) { let a = -1; for (let x = 0; x <= w; x++) { const v = x < w && (on[y * w + x] || (y + 1 < h && on[(y + 1) * w + x])); if (v) { if (a < 0) a = x; } else { if (a >= 0 && x - a > w * .22) { let e = y; while (e + 1 < h && e - y < 8) { let n = 0; for (let u = a; u < x; u += 3) n += on[(e + 1) * w + u]; if (n < (x - a) / 3 * .6) break; e++; } if (e - y < 7) { const old = rules.find(r => Math.abs(r.y0 * k - y) < 14); if (old) { old.x0 = Math.min(old.x0, a / k); old.x1 = Math.max(old.x1, x / k); } else rules.push({ x0: a / k, x1: x / k, y0: y / k, y1: (e + 1) / k }); wipe(a - 2, y - 2, x + 2, e + 3); } } a = -1; } } }
    const G = Math.max(4, Math.round(w / 90)), fat = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) for (let q = Math.max(0, y - G); q <= Math.min(h - 1, y + G); q += G) fat.fill(1, q * w + Math.max(0, x - G), q * w + Math.min(w, x + G + 1));
    const out = [], seen = new Uint8Array(w * h), todo = []; for (let s = 0; s < fat.length; s++) {
      if (!fat[s] || seen[s]) continue; let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; todo.push(s); seen[s] = 1; while (todo.length) { const p = todo.pop(), x = p % w, y = (p - x) / w; if (on[p]) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } for (const q of [x && p - 1, x + 1 < w && p + 1, y && p - w, y + 1 < h && p + w]) if (q !== false && q >= 0 && fat[q] && !seen[q]) { seen[q] = 1; todo.push(q); } }
      const W = x1 - x0, H = y1 - y0; if (n < 60 || W < w * .025 || H < h * .013 || W * H < w * h * .0007 || ((x0 < 3 || x1 > w - 4 || y0 < 3 || y1 > h - 4) && Math.min(W, H) < w * .03)) continue; out.push({ x0: Math.max(0, (x0 - 2) / k), x1: Math.min(im.w, (x1 + 3) / k), y0: Math.max(0, (y0 - 2) / k), y1: Math.min(im.h, (y1 + 3) / k) });
    }
    return { pics: out.filter(a => !out.some(b => b !== a && a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1)), rules };
  },

  /* ================= the page put down again ================= */
  LH: 1.15,
  /** @param p { blob, words } a page that was read  @returns { html, page } */
  async flow(p) {
    const im = await this.dots(p.blob), o = p.words, sx = im.w / (o.imageWidth || im.w); let words = o.words.map(w => ({ ...w, bbox: { x0: w.bbox.x0 * sx, x1: w.bbox.x1 * sx, y0: w.bbox.y0 * sx, y1: w.bbox.y1 * sx } })); for (const w of words) this.tight(im, w);
    const tables = await this.tables(p.blob), { pics, rules } = this.drawings(im, words, tables), inside = (b, a) => { const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1; };
    // Half a word that was not read, beside the half that was: the whole of it stays a picture.
    for (const q of pics) for (const w of words) { const b = w.bbox, h = b.y1 - b.y0; if (q.y1 - q.y0 < h * 1.7 && Math.min(q.y1, b.y1) - Math.max(q.y0, b.y0) > h * .55 && b.x0 - q.x1 < h * .55 && q.x0 - b.x1 < h * .55) { q.x0 = Math.min(q.x0, b.x0 - 3); q.x1 = Math.max(q.x1, b.x1 + 3); q.y0 = Math.min(q.y0, b.y0 - 2); q.y1 = Math.max(q.y1, b.y1 + 2); } }
    // Writing that a drawing runs into belongs to it whole, or it would be cut through.
    for (let k = 0; k < 2; k++) for (const q of pics) for (const w of words) { const b = w.bbox, x = Math.min(q.x1, b.x1) - Math.max(q.x0, b.x0), y = Math.min(q.y1, b.y1) - Math.max(q.y0, b.y0); if (x > 0 && y > 0 && x * y > (b.x1 - b.x0) * (b.y1 - b.y0) * .25 && b.y1 - b.y0 < (q.y1 - q.y0) * 1.3) { q.x0 = Math.min(q.x0, b.x0 - 3); q.x1 = Math.min(im.w, Math.max(q.x1, b.x1 + 4)); q.y0 = Math.min(q.y0, b.y0 - 2); q.y1 = Math.max(q.y1, b.y1 + 3); } }
    const high = this.mid(words.filter(w => w.confidence > 70).map(w => w.bbox.y1 - w.bbox.y0)), line = w => /^[1lI|i!.'-]$/.test(w.text) && (w.bbox.y1 - w.bbox.y0 < high * .6 || tables.some(t => t.cells.some(c => [c.x0, c.x1].some(x => w.bbox.x0 - 7 < x && w.bbox.x1 + 7 > x && w.bbox.y1 > c.y0 && w.bbox.y0 < c.y1) || (w.bbox.y1 > c.y1 - 5 && w.bbox.y0 < c.y1 && w.bbox.x0 > c.x0 && w.bbox.x1 < c.x1)))); words = words.filter(w => !line(w));
    words = words.filter(w => !pics.some(q => inside(w.bbox, q)) && /[\p{L}\p{M}\p{N}₹$€£%✓✔✗*+&=-]/u.test(w.text) && (/[\p{N}₹]/u.test(w.text) || w.confidence > (w.text.length > 3 ? 22 : 50)));
    const wide = im.w > im.h * 1.08, pt = (wide ? 841.89 : 595.28) / im.w; for (const w of words) w.em = this.em(w); this.now = { im, pt };
    const bits = [], split = l => OcrStruct.lines(l); for (const l of split(words.filter(w => !tables.some(q => inside(w.bbox, q))))) for (const part of OcrStruct.apart(l.words)) bits.push(this.bit(part)); for (const t of tables) { const own = words.filter(w => inside(w.bbox, t)); for (const c of t.cells) { c.lines = split(own.filter(w => inside(w.bbox, c))).map(x => this.bit(x.words)); c.pics = pics.filter(q => inside(q, c)); c.pics.forEach(q => { q.used = true; }); } }
    // Small letters are as the page is; a title can be of its own kind.
    const lot = [...bits, ...tables.flatMap(t => t.cells.flatMap(c => c.lines))], sum = lot.reduce((s, b) => s + b.feet * b.text.length, 0) / (lot.reduce((s, b) => s + (b.feet ? b.text.length : 0), 0) || 1), book = sum > .02; for (const b of lot) { b.face = (b.em > 26 && Math.abs(b.feet) > .05 ? b.feet > 0 : book) ? 'serif' : 'sans'; b.fat = this.stout(im, b.words, b.face); this.heavy(b); }
    // Letters of one size are measured a little different from line to line: they take the size most of them have.
    const many = new Map(); for (const b of lot) many.set(b.size, (many.get(b.size) || 0) + b.text.length); const sizes = [...many].sort((a, b) => b[1] - a[1]); for (const b of lot) { const s = sizes.find(([v, n]) => n > many.get(b.size) && Math.abs(v - b.size) <= Math.max(.5, v * .07)); if (s) b.size = s[0]; }
    const free = pics.filter(q => !q.used), all = [...bits.map(b => ({ ...b, k: 'text' })), ...tables.map(t => ({ k: 'table', x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1, t })), ...free.map(q => ({ k: 'pic', ...q })), ...rules.filter(r => !tables.some(t => r.y1 > t.y0 - im.h / 140 && r.y0 < t.y1 + im.h / 140 && r.x1 > t.x0 && r.x0 < t.x1)).map(r => ({ k: 'rule', ...r }))]; if (!all.length) return { html: '<p><br></p>', page: null };
    const left = Math.min(...all.map(a => a.x0)), right = Math.max(...all.map(a => a.x1)), top = Math.min(...all.map(a => a.y0)), cm = v => Math.max(.5, Math.min(4, Math.floor(v * pt / 28.35 * 100) / 100)), side = { x0: left, x1: Math.max(right, left + im.w * .3) };
    const html = this.stack(all, side, top); this.now = null; return { html, page: { size: 'a4', orient: wide ? 'landscape' : 'portrait', margin: 'custom', sides: { t: cm(top), b: 0, l: cm(left), r: cm(im.w - side.x1) }, bare: true, numbers: false, fit: true } };
  },
  /** A run of words with one look. */
  bit(words) {
    const { im, pt } = this.now, b = { x0: Math.min(...words.map(w => w.bbox.x0)), x1: Math.max(...words.map(w => w.bbox.x1)), y0: Math.min(...words.map(w => w.bbox.y0)), y1: Math.max(...words.map(w => w.bbox.y1)) }, em = this.mid(words.map(w => w.em).filter(Boolean)) || (b.y1 - b.y0) / .92, t = this.look(im, b), foot = this.mid(words.filter(w => /[\p{L}\p{N}]/u.test(w.text)).map(w => w.bbox.y1 - (/[gjpqy()[\]|,;/]/.test(w.text) ? em * .2 : 0))) || b.y1;
    // `up` is where the line of type begins that these letters stand in, a little above them.
    return { ...b, text: words.map(w => w.text).join(' '), em, words, size: Math.max(5, Math.min(90, Math.round(em * pt * 2) / 2)), up: foot - em * .94, ink: t && t.share > .02 ? this.inkOf(t.ink) : '', feet: this.feet(im, words) };
  },
  /** Bold or not is said for a whole line, or for its two parts where one is clearly bolder: "Total: 500". */
  heavy(b) {
    const all = b.words, B = this.BOLD, say = l => { let s = 0, n = 0; for (const w of l) if (w.fat !== undefined) { s += w.fat * w.text.length; n += w.text.length; } return { v: n ? s / n : null, n }; }; let best = null;
    for (let k = 1; k < all.length; k++) { const p = say(all.slice(0, k)), q = say(all.slice(k)); if (p.v === null || q.v === null || p.n < 4 || q.n < 4 || (p.v > B) === (q.v > B) || Math.max(p.v, q.v) < .11 || Math.min(p.v, q.v) > .02) continue; const d = Math.abs(p.v - q.v); if (d > .14 && (!best || d > best.d)) best = { k, d, p: p.v > B, q: q.v > B }; }
    const whole = b.fat !== null && b.fat > B; all.forEach((w, i) => { w.bold = best ? i < best.k ? best.p : best.q : whole; }); b.bold = best ? best.q : whole;
  },
  cut(q, m = 1200) { const { im } = this.now, w = q.x1 - q.x0, h = q.y1 - q.y0, k = Math.min(1, m / Math.max(w, h)), c = Pic.canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im.c, q.x0, q.y0, w, h, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .9); },
  say(b) { let out = '', on = null; for (const w of b.words) { if (w.bold !== on) { out += `${on ? '</b>' : ''}${on === null ? '' : ' '}${w.bold ? '<b>' : ''}`; on = w.bold; } else out += ' '; out += esc(w.text); } return `<span style="${b.face === 'serif' ? "font-family:'Times New Roman',serif;" : ''}font-size:${b.size}pt${b.ink ? `;color:${b.ink}` : ''}">${out}${on ? '</b>' : ''}</span>`; },
  pic(q, room) { return `<img src="${this.cut(q)}" alt="" style="width:${Math.max(3, Math.min(100, Math.round((q.x1 - q.x0) / room * 1000) / 10))}%">`; },

  /** Lines of one column: joined where a sentence runs on, apart where the paper has them apart. @param from where the column begins, in dots  @returns { html, h } with its height in points */
  lines(list, side, from, cell = '') {
    list = [...list].sort((a, b) => a.y0 - b.y0); const { pt } = this.now, out = [], room = side.x1 - side.x0, zero = from * pt; let cur = 0, open = null; const at = b => { if (cell) return cell; const l = b.x0 - side.x0, r = side.x1 - b.x1; if (b.k === 'pic' && l > room * .3 && l > r * 1.6) return 'right'; return r < Math.max(room * .03, (b.em || 0) * .8) && l > room * .2 && l > r * 3 ? 'right' : Math.abs(l - r) < room * .045 && l > room * .05 ? 'center' : ''; };
    const down = y => { const v = Math.max(0, Math.min(144, Math.round(y * pt - zero - cur))); cur += v; return v; };
    for (const b of list) {
      const last = open?.b;
      if (b.k === 'pic') { const al = at(b) || 'left', ind = al === 'left' && b.x0 - side.x0 > room * .03 ? `;margin-left:${Math.round((b.x0 - side.x0) * pt)}pt` : ''; out.push(`<p style="text-align:${al};line-height:1;margin-top:${down(b.y0)}pt;margin-bottom:0pt${ind}">${this.pic(b, room - (ind ? b.x0 - side.x0 : 0))}</p>`); cur += (b.y1 - b.y0) * pt; open = null; continue; }
      if (b.k === 'rule') { const v = down(b.y0 - 10 / pt); if (v > 5) out.push(this.blank(v)); out.push('<hr>'); cur += 20; open = null; continue; }
      const first = b.words[0].bbox, al = at(b), pitch = last ? (b.up - last.up) / b.em : 0, runs = last && !cell && pitch < 1.75 && Math.abs(last.size - b.size) <= Math.max(1, b.size * .12) && last.bold === b.bold && last.ink === b.ink && !al && !open.al && Math.abs(last.x0 - b.x0) < b.em * 1.2 && side.x1 - last.x1 < (first.x1 - first.x0) + b.em * .8 && !/^(?:\d{1,2}[.)]|[•*-])/.test(b.text) && !/[:]$/.test(last.text), size = last && Math.abs(last.size - b.size) <= Math.max(1, b.size * .1) ? last.size : b.size; b.size = size; // letters of one size are measured a little different from line to line
      if (runs) { open.html += ` ${this.say(b)}`; open.b = b; cur += size * this.LH; out[out.length - 1] = `${open.html}</p>`; continue; }
      const ind = !al && b.x0 - side.x0 > b.em * 1.5 ? `;margin-left:${Math.round((b.x0 - side.x0) * pt)}pt` : '', html = `<p style="text-align:${al || 'left'};line-height:${this.LH};margin-top:${down(b.up)}pt;margin-bottom:0pt${ind}">${this.say(b)}`; cur += size * this.LH; open = { html, b, al }; out.push(`${html}</p>`);
    } return { html: out.join(''), h: cur };
  },

  /** Everything from the top down. What stands side by side becomes a table without lines, so that it stays there. */
  stack(all, side, top) {
    const list = [...all].sort((a, b) => a.y0 - b.y0), bands = []; for (const a of list) {
      const h = a.y1 - a.y0, on = bands.at(-1), slack = Math.min(h, on ? on.y1 - on.y0 : h) * .3;
      if (on && a.y0 < on.y1 - slack) { on.l.push(a); on.y1 = Math.max(on.y1, a.y1); } else bands.push({ l: [a], y0: a.y0, y1: a.y1 }); }
    for (const b of bands) b.cols = this.columns(b.l, side); const { pt } = this.now, out = [], room = side.x1 - side.x0; let cur = top * pt, one = [];
    const flush = () => { if (one.length) { const l = this.lines(one, side, cur / pt); out.push(l.html); cur += l.h; one = []; } }, space = y => { const v = Math.round(y * pt - cur); if (v < 3) return; cur += Math.max(5, v); let left = v; while (left >= 3) { const n = Math.min(144, left); out.push(this.blank(n)); left -= n; } };
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i], t = b.l.filter(x => x.k === 'table'); if (b.cols.length < 2 && !t.length) { one.push(...b.l); continue; } flush(); const y0 = Math.min(...b.l.map(x => x.k === 'text' ? x.up : x.y0)); space(t.length ? Math.min(...t.map(x => x.y0)) : y0);
      if (t.length === 1) { const g = this.table(t[0].t, b.l.filter(x => x !== t[0]), side); out.push(g.html); cur += g.h; continue; }
      if (t.length) { for (const x of t) { const g = this.table(x.t, [], side); out.push(g.html); cur += g.h; } one = b.l.filter(x => x.k !== 'table'); flush(); continue; }
      // The bands below with the same columns belong to it: an address beside the numbers of a bill.
      const rows = [b]; while (bands[i + 1] && bands[i + 1].cols.length === b.cols.length && !bands[i + 1].l.some(x => x.k === 'table') && bands[i + 1].cols.every((c, k) => Math.abs(c.x0 - b.cols[k].x0) < room * .035 || Math.abs(c.x1 - b.cols[k].x1) < room * .035)) rows.push(bands[++i]);
      const n = b.cols.length, at = [side.x0]; for (let k = 1; k < n; k++) { const l = Math.max(...rows.map(r => r.cols[k - 1].x1)), r = Math.min(...rows.map(q => q.cols[k].x0)); at.push(l < r ? r - Math.min((r - l) / 2, 4 / pt) : r); } at.push(side.x1); const cols = at.slice(1).map((_, k) => this.lines(rows.flatMap(r => r.cols[k].l), { x0: at[k], x1: at[k + 1] }, y0));
      out.push(`<table class="plain" data-sc><colgroup>${this.shares(at).map(v => `<col style="width:${v}%">`).join('')}</colgroup><tbody><tr>${cols.map(c => `<td>${c.html || '<br>'}</td>`).join('')}</tr></tbody></table>`); cur += Math.max(...cols.map(c => c.h));
    } flush(); return out.join('');
  },
  /** Room of so many points. */
  blank: v => { const s = Math.min(5, v); return `<p style="line-height:1;margin-top:0pt;margin-bottom:${v - s}pt"><span style="font-size:${s}pt"> </span></p>`; },
  shares(at) { const all = at.at(-1) - at[0]; return at.slice(1).map((v, i) => Math.max(3, Math.round((v - at[i]) / all * 1000) / 10)); },
  /** Pieces side by side, when a gap runs down between them. */
  columns(l, side) {
    const s = [...l].filter(x => x.k !== 'rule').sort((a, b) => a.x0 - b.x0), out = []; for (const a of s) { const on = out.at(-1); if (on && a.x0 < on.x1 + (side.x1 - side.x0) * .012) { on.l.push(a); on.x1 = Math.max(on.x1, a.x1); } else out.push({ x0: a.x0, x1: a.x1, l: [a] }); } return out;
  },
  /** A table with its lines. @param beside what stands left or right of it, which becomes one tall cell at its side  @returns { html, h } */
  table(t, beside, side) {
    const { im, pt } = this.now, xs = [...t.xs], l = beside.filter(b => b.x1 < t.x0 + 4), r = beside.filter(b => b.x0 > t.x1 - 4), R = t.ys.length - 1, pad = 1.5 / pt, tall = (list, x0, x1) => `<td data-nb="1"${R > 1 ? ` rowspan="${R}"` : ''}>${this.lines(list, { x0, x1 }, t.y0 + pad).html}</td>`; if (l.length) xs.unshift(side.x0); if (r.length) xs.push(side.x1);
    const w = this.shares(xs), rows = t.ys.slice(1).map((_, y) => t.cells.filter(c => c.r === y).sort((a, b) => a.c - b.c).map(c => {
      const tone = this.tone(im, c.x0 + 5, c.y0 + 5, c.x1 - 5, c.y1 - 5), fill = tone && this.fillOf(tone.bed), L = c.lines, room = c.x1 - c.x0, gap = L.length ? [Math.min(...L.map(b => b.x0)) - c.x0, c.x1 - Math.max(...L.map(b => b.x1))] : [0, 0], al = L.length && gap[0] > room * .08 && Math.abs(gap[0] - gap[1]) < Math.max(room * .13, 8) ? 'center' : L.length && gap[1] < gap[0] * .6 && gap[0] > room * .12 ? 'right' : 'left', off = 3 / pt;
      const got = this.lines([...L.map(b => ({ ...b, k: 'text' })), ...c.pics.map(q => ({ k: 'pic', ...q }))], { x0: c.x0 + off, x1: c.x1 - off }, c.y0 + pad, al); return `<td${c.cs > 1 ? ` colspan="${c.cs}"` : ''}${c.rs > 1 ? ` rowspan="${c.rs}"` : ''} ${c.open && !L.length ? 'data-nb="1" ' : ''}style="text-align:${al}${fill ? `;background-color:${fill}` : ''}">${got.html || '<br>'}</td>`; }).join('')), hs = t.ys.slice(1).map((v, y) => Math.round((v - t.ys[y]) * pt * 10) / 10);
    return { html: `<table data-sc><colgroup>${w.map(v => `<col style="width:${v}%">`).join('')}</colgroup><tbody>${rows.map((h, y) => `<tr data-h="${hs[y]}">${!y && l.length ? tall(l, side.x0, t.x0) : ''}${h}${!y && r.length ? tall(r, t.x1, side.x1) : ''}</tr>`).join('')}</tbody></table>`, h: hs.reduce((a, b) => a + b, 0) };
  },

  /* ================= into a document ================= */
  /** Pieces of a document put in; into an empty one they become all of it. */
  put(ed, list, empty) {
    const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = DocHtml.clean(list.join('<hr class="pb">')); const nodes = [...d.body.children].map(x => document.importNode(x, true)); if (empty) ed.el.replaceChildren(...nodes, ...(nodes.at(-1)?.matches('p') ? [] : [Object.assign(document.createElement('p'), { innerHTML: '<br>' })])); else ed.putBlocks(nodes); DocHtml.rows(ed.el); ed.commit();
  },
  url: b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsDataURL(b); }),
  /** The scan as it is, nothing taken away from it. In an empty document the page takes its shape and it fills it to the edges. */
  async exact(ed, pages, empty) {
    const first = pages[0], whole = empty && pages.every(p => p.mode !== 'receipt' || p.w > p.h * .55), tall = pages.filter(p => p.h >= p.w).length * 2 >= pages.length, k = tall ? 'portrait' : 'landscape', want = Math.max(first.w, first.h) / Math.min(first.w, first.h);
    let size = 'a4', off = .035; if (Math.abs(Math.log(want / 1.4142)) > .02) for (const [id, s] of Object.entries(PAPER_SIZES)) { const o = Math.abs(Math.log(want / (Math.max(s.w, s.h) / Math.min(s.w, s.h)))); if (o < off) { off = o; size = id; } }
    if (whole) ed.setPage({ size, orient: k, margin: 'custom', sides: { t: 0, r: 0, b: 0, l: 0 }, bare: true, numbers: false, fit: true }); const pg = DocHtml.page(ed.page), list = [];
    for (const [i, p] of pages.entries()) { const src = await this.url(p.blob), fit = whole ? Math.min(100, Math.floor((pg.th - 1) * p.w / p.h / pg.tw * 1000) / 10) : p.mode === 'receipt' && p.w < p.h * .8 ? 50 : 100; list.push(`<p style="text-align:center;line-height:1;margin-top:0pt;margin-bottom:0pt"><img src="${src}" alt="Scanned page ${i + 1}" style="width:${fit}%"></p>`); if (p.words) this.know(src, p.words); }
    if (ed.gone) return; if (whole) { const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = DocHtml.clean(list.join('')); ed.el.replaceChildren(...[...d.body.children].map(x => document.importNode(x, true))); ed.commit(); } else this.put(ed, [list.join('')], false);
  },

  /* ================= words on the scan itself ================= */
  on: null, read: new Map(),
  know(src, words) { this.read.delete(src); this.read.set(src, words); while (this.read.size > 6) this.read.delete(this.read.keys().next().value); },
  async edit(ed, img) { const src = await this.change(img.src); if (!src || ed.gone || !img.isConnected) return; img.src = src; ed.commit(); toast('The words are changed'); },

  /** The scan in full, on which a piece of writing is tapped and written anew. @returns the new picture, or null */
  change(src) {
    if (this.on) return Promise.resolve(null);
    return new Promise(async resolve => {
      const el = document.createElement('section'); el.className = 'si ss no-swipe'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Change words'); el.tabIndex = -1;
      el.innerHTML = `<header class="si-top"><button type="button" class="icon-btn" data-ss="leave" aria-label="Close without keeping">${icon('i-close')}</button><b>Change words</b><button type="button" class="icon-btn" data-ss="undo" aria-label="Undo" disabled>${icon('i-undo')}</button><button type="button" class="btn btn-primary ss-done" data-ss="done" disabled>Done</button></header>
        <div class="ss-room"><div class="ss-page"></div></div><div class="ss-foot"><p class="ss-say" role="status">Reading the words</p><div class="si-bar" aria-hidden="true"><i></i></div><form class="ss-form" hidden><input type="text" class="ss-in" aria-label="What it should say" autocomplete="off" spellcheck="false" enterkeyhint="done"><button type="submit" class="btn btn-primary">Put in</button><button type="button" class="btn btn-quiet" data-ss="wipe">Remove</button></form><div class="ss-zoom"><button type="button" class="icon-btn" data-ss="less" aria-label="Smaller">−</button><button type="button" class="icon-btn" data-ss="more" aria-label="Larger">+</button></div></div>`;
      const me = this.on = { el, src, resolve, still: [], hist: [], z: 1, from: document.activeElement }; for (const x of document.body.children) if (!x.inert && !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(x.tagName) && x.id !== 'toast') { x.inert = true; me.still.push(x); }
      me.keys = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.back(); } else if (!el.contains(e.target)) e.stopImmediatePropagation(); }; window.addEventListener('keydown', me.keys, true); document.body.append(el); el.focus({ preventScroll: true }); Ads.sync();
      el.addEventListener('click', e => { const b = e.target.closest('[data-ss],[data-n]'); if (b && !b.disabled) this.press(b); }); el.querySelector('form').addEventListener('submit', e => { e.preventDefault(); this.write(el.querySelector('.ss-in').value); }); this.pinch(el.querySelector('.ss-room'));
      const here = () => this.on === me, say = el.querySelector('.ss-say'), bar = el.querySelector('.si-bar i');
      try {
        const blob = await (await fetch(src)).blob(); me.im = await this.dots(blob); if (!here()) return; const page = el.querySelector('.ss-page'); page.append(me.im.c); let words = this.read.get(src);
        if (!words) { words = await OCR.recognize(blob, (t, p) => { if (here() && typeof p === 'number') { bar.style.width = `${Math.round(p * 100)}%`; say.textContent = `Reading the words · ${Math.round(p * 100)}%`; } }); if (!here()) return; this.know(src, words); }
        me.imageWidth = words.imageWidth || me.im.w; me.words = words.words.filter(w => /[\p{L}\p{M}\p{N}₹$€£%]/u.test(w.text)).map(w => ({ ...w, bbox: { ...w.bbox } })); me.cells = await this.tables(blob).catch(() => []); if (!here()) return; this.pieces(); el.querySelector('.si-bar').hidden = true;
        this.hint();
      } catch (err) { console.warn(err); if (here()) { el.querySelector('.si-bar').hidden = true; say.textContent = 'The words on this picture could not be read.'; } }
    });
  },
  hint() { const { el, bits } = this.on, f = el.querySelector('.ss-form'); f.hidden = true; el.querySelector('.ss-say').hidden = false; el.querySelector('.ss-say').textContent = bits.length ? 'Tap the words you want to change' : 'No printed words were found on this picture.'; },
  /** Where there is writing, piece by piece: a cell, or a part of a line with nothing beside it. */
  pieces() {
    const me = this.on, k = me.im.w / me.imageWidth, own = me.words.map(w => { w.b = w.at || { x0: w.bbox.x0 * k, x1: w.bbox.x1 * k, y0: w.bbox.y0 * k, y1: w.bbox.y1 * k }; return { ...w, bbox: w.b, own: w }; }), of = w => { const x = (w.bbox.x0 + w.bbox.x1) / 2, y = (w.bbox.y0 + w.bbox.y1) / 2; for (const t of me.cells) if (x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1) return t.cells.find(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1) || null; return null; }, by = new Map(); for (const w of own) { const c = of(w); (by.get(c) || by.set(c, []).get(c)).push(w); }
    me.bits = []; for (const [cell, l] of by) for (const line of OcrStruct.lines(l)) for (const part of OcrStruct.apart(line.words)) { const ws = part, b = { x0: Math.min(...ws.map(w => w.bbox.x0)), x1: Math.max(...ws.map(w => w.bbox.x1)), y0: Math.min(...ws.map(w => w.bbox.y0)), y1: Math.max(...ws.map(w => w.bbox.y1)) }; me.bits.push({ ...b, cell, words: ws.map(w => w.own), text: ws.map(w => w.text).join(' ') }); }
    me.bits.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0); const page = me.el.querySelector('.ss-page'), pc = (v, of) => `${(v / of * 100).toFixed(3)}%`; for (const b of page.querySelectorAll('button')) b.remove(); me.bits.forEach((b, i) => { const e = document.createElement('button'), p = Math.max(3, (b.y1 - b.y0) * .18); e.type = 'button'; e.dataset.n = i; e.setAttribute('aria-label', b.text); e.style.cssText = `left:${pc(b.x0 - p, me.im.w)};top:${pc(b.y0 - p, me.im.h)};width:${pc(b.x1 - b.x0 + p * 2, me.im.w)};height:${pc(b.y1 - b.y0 + p * 2, me.im.h)}`; page.append(e); });
  },
  press(b) {
    const me = this.on, a = b.dataset.ss; if (b.dataset.n) return this.pick(+b.dataset.n); if (a === 'leave') return this.leave(); if (a === 'undo') return this.undo(); if (a === 'wipe') return this.write(''); if (a === 'less' || a === 'more') return this.zoom(me.z * (a === 'more' ? 1.5 : 1 / 1.5));
    if (a === 'done') { const src = me.im.c.toDataURL('image/jpeg', .93); this.know(src, { words: me.words.map(w => ({ text: w.text, confidence: w.confidence, bbox: w.b })), imageWidth: me.im.w, imageHeight: me.im.h }); this.close(src); }
  },
  pick(n) {
    const me = this.on, { el } = me, b = me.bits[n]; me.at = n; for (const e of el.querySelectorAll('.ss-page button')) e.classList.toggle('on', +e.dataset.n === n); const f = el.querySelector('.ss-form'), i = f.querySelector('input'); el.querySelector('.ss-say').hidden = true; f.hidden = false; i.value = b.text; i.focus({ preventScroll: true }); const wide = me.el.querySelector('.ss-room').clientWidth, need = wide * .8 / ((b.x1 - b.x0) / me.im.w * wide); if (me.z < 2 && need > 1.6) this.zoom(Math.min(2.4, need)); this.show(b);
  },
  show(b) { const me = this.on, r = me.el.querySelector('.ss-room'), p = me.el.querySelector('.ss-page'), k = p.clientWidth / me.im.w; r.scrollTo({ left: (b.x0 + b.x1) / 2 * k - r.clientWidth / 2, top: (b.y0 + b.y1) / 2 * k - r.clientHeight / 2 }); },
  zoom(z, x, y) { const me = this.on, r = me.el.querySelector('.ss-room'), p = me.el.querySelector('.ss-page'); z = Math.max(1, Math.min(5, z)); const cx = x ?? r.clientWidth / 2, cy = y ?? r.clientHeight / 2, k = z / me.z, l = (r.scrollLeft + cx) * k - cx, t = (r.scrollTop + cy) * k - cy; me.z = z; p.style.width = `${z * 100}%`; r.scrollLeft = l; r.scrollTop = t; },
  pinch(r) {
    let from = null; const far = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); r.addEventListener('touchstart', e => { if (e.touches.length === 2) from = { d: far(e), z: this.on.z }; }, { passive: true }); r.addEventListener('touchmove', e => { if (!from || e.touches.length !== 2) return; e.preventDefault(); const b = r.getBoundingClientRect(); this.zoom(from.z * far(e) / from.d, (e.touches[0].clientX + e.touches[1].clientX) / 2 - b.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - b.top); }, { passive: false }); r.addEventListener('touchend', () => { from = null; });
  },
  async leave() { const me = this.on; if (me.hist.length && !me.sure) { me.sure = true; const s = me.el.querySelector('.ss-say'); me.el.querySelector('.ss-form').hidden = true; s.hidden = false; s.textContent = 'Your changes are not kept yet. Tap Done to keep them, or close again to leave without them.'; return; } this.close(null); },
  back() { const me = this.on; if (!me.el.querySelector('.ss-form').hidden) { me.el.querySelector('input').blur(); for (const e of me.el.querySelectorAll('.on')) e.classList.remove('on'); return this.hint(); } this.leave(); },
  close(got) { const me = this.on; if (!me) return; this.on = null; window.removeEventListener('keydown', me.keys, true); for (const x of me.still) x.inert = false; me.el.remove(); Ads.sync(); me.resolve(got); },
  undo() { const me = this.on, h = me.hist.pop(); if (!h) return; me.im.c.getContext('2d').putImageData(h.dots, h.x, h.y); me.im.d = me.im.c.getContext('2d').getImageData(0, 0, me.im.w, me.im.h).data; me.words = h.words; this.pieces(); this.hint(); me.el.querySelector('[data-ss="undo"]').disabled = !me.hist.length; me.el.querySelector('.ss-done').disabled = !me.hist.length; },

  /** The words of a piece written anew: only what is different is touched. */
  write(text) {
    const me = this.on, b = me.bits[me.at]; if (!b) return; text = text.replace(/\s+/g, ' ').trim(); if (text === b.text) { this.back(); return; } const { im } = me, old = b.words, now = text ? text.split(' ') : [], c = im.c, g = c.getContext('2d', { willReadFrequently: true });
    let a = 0, z = 0; while (a < old.length && a < now.length && old[a].text === now[a]) a++; while (z < old.length - a && z < now.length - a && old[old.length - 1 - z].text === now[now.length - 1 - z]) z++;
    for (const w of old) { w.bbox = w.b; w.em = this.em(w); } const box = l => ({ x0: Math.min(...l.map(w => w.b.x0)), x1: Math.max(...l.map(w => w.b.x1)), y0: Math.min(...l.map(w => w.b.y0)), y1: Math.max(...l.map(w => w.b.y1)) }), like = old.map(w => ({ ...w, bbox: { ...w.b } })); like.forEach(w => { this.tight(im, w); w.em = this.em(w); }); const em = this.mid(like.map(w => w.em).filter(Boolean)) || (b.y1 - b.y0) / .92, tone = this.look(im, b) || { bed: [255, 255, 255], ink: [0, 0, 0] };
    const foot = this.mid(like.filter(w => /[\p{L}\p{N}]/u.test(w.text)).map(w => w.bbox.y1 - (/[gjpqy()[\]|,;/]/.test(w.text) ? em * .2 : 0))) || b.y1 - em * .1, face = this.feet(im, like) > .03 ? 'serif' : 'sans', near = like.slice(Math.max(0, Math.min(a, old.length - 1)), Math.max(a + 1, old.length - z)), fat = this.stout(im, near.some(w => w.text.length > 2) ? near : like, face), bold = fat !== null && fat > this.BOLD, font = `${bold ? 700 : 400} ${em}px ${this.FACES[face]}`;
    g.save(); g.font = font; const set = like.filter(w => w.text.length > 2), k = set.length ? Math.max(.82, Math.min(1.22, this.mid(set.map(w => { const m = g.measureText(w.text); return (w.bbox.x1 - w.bbox.x0) / Math.max(1, m.actualBoundingBoxRight + m.actualBoundingBoxLeft); })))) : 1, gap = old.length > 1 ? Math.max(em * .16, this.mid(old.slice(1).map((w, i) => w.b.x0 - old[i].b.x1))) : g.measureText(' ').width * k;
    // A number keeps its right edge and a heading in the middle of its cell stays there; other writing keeps its left edge.
    const cell = b.cell, pad = cell ? [b.x0 - cell.x0, cell.x1 - b.x1] : [0, 0], mid = cell && pad[0] > (cell.x1 - cell.x0) * .08 && Math.abs(pad[0] - pad[1]) < Math.max((cell.x1 - cell.x0) * .13, 8), right = !mid && ((cell && pad[1] < pad[0] * .6) || (/^[\d.,₹%+-]+$/.test(b.text) && !(cell && pad[0] < pad[1])));
    const wide = l => l.reduce((s, t) => s + g.measureText(t).width * k, 0) + gap * Math.max(0, l.length - 1); let from = a, to = old.length - z, put = now.slice(a, now.length - z); const was = from < to ? box(old.slice(from, to)) : null, grows = !was || Math.abs(wide(put) - (was.x1 - was.x0)) > em * .3; if (grows || mid) { if (mid) { from = 0; to = old.length; put = now; } else if (right) { from = 0; put = now.slice(0, now.length - z); } else { to = old.length; put = now.slice(a); } } if (from === to) { from = Math.max(0, from - 1); put = now.slice(from, now.length - (old.length - to)); }
    const area = box(old.slice(from, to)), P = Math.max(2, em * .1), clip = cell ? { x0: cell.x0 + 4, x1: cell.x1 - 4, y0: cell.y0 + 3, y1: cell.y1 - 3 } : { x0: 0, x1: im.w, y0: 0, y1: im.h }, X0 = Math.max(clip.x0, area.x0 - P), Y0 = Math.max(clip.y0, Math.min(area.y0, foot - em * .8) - P * .6), Y1 = Math.min(clip.y1, Math.max(area.y1, foot + em * .24) + P * .4), X1 = Math.min(clip.x1, area.x1 + P);
    // How far the new words may go: to the edge of the cell or to the next writing on the line.
    const beside = me.bits.filter(q => q !== b && q.y0 < b.y1 && q.y1 > b.y0 && (!cell || q.cell === cell)), most = Math.min(clip.x1, ...beside.filter(q => q.x0 >= b.x1).map(q => q.x0 - em * .4)), least = Math.max(clip.x0, ...beside.filter(q => q.x1 <= b.x0).map(q => q.x1 + em * .4)); let w = wide(put), room = mid ? most - least : right ? area.x1 - least : most - area.x0, s = w > room ? room / w : 1; const x = mid ? (area.x0 + area.x1) / 2 - w * s / 2 : right ? area.x1 - w * s : area.x0, N0 = Math.floor(Math.min(X0, x - 2)), N1 = Math.ceil(Math.max(X1, x + w * s + 2)), top = Math.floor(Y0), low = Math.ceil(Y1);
    me.hist.push({ dots: g.getImageData(N0, top, N1 - N0, low - top), x: N0, y: top, words: me.words.map(q => ({ ...q, bbox: { ...q.bbox }, at: q.b && { ...q.b } })) }); this.wipe(im, Math.floor(X0), top, Math.ceil(X1), low, tone.bed);
    g.fillStyle = `rgb(${tone.ink.map(Math.round).join()})`; g.textBaseline = 'alphabetic'; const fresh = []; let at = x; const ease = s < .72 ? s / .72 : 1; for (const t of put) { const tw = g.measureText(t).width * k * s; g.save(); g.translate(at, foot); g.scale(k * s, ease); g.fillText(t, 0, 0); g.restore(); const up = /[\p{Lu}\p{N}bdfhklt]/u.test(t) ? .72 : .55, dn = /[gjpqy,;()]/.test(t) ? .2 : 0, q = { x0: at, x1: at + tw, y0: foot - em * up * ease, y1: foot + em * dn * ease }; fresh.push({ text: t, confidence: 99, bbox: q, at: q }); at += tw + gap * s; } g.restore();
    const i = me.words.indexOf(old[from]), gone = new Set(old.slice(from, to)); for (const q of me.words) q.at = q.b; me.words.splice(i, 0, ...fresh); me.words = me.words.filter(q => !gone.has(q)); im.d = g.getImageData(0, 0, im.w, im.h).data; me.sure = false; this.pieces(); this.hint(); me.el.querySelector('.ss-in').blur(); me.el.querySelector('[data-ss="undo"]').disabled = false; me.el.querySelector('.ss-done').disabled = false;
  },
  /** Writing taken off: the paper round it is drawn on across the place, with its shade and grain. */
  wipe(im, x0, y0, x1, y1, bed) {
    const g = im.c.getContext('2d'), w = x1 - x0, h = y1 - y0; if (w < 1 || h < 1) return; const o = g.createImageData(w, h), pick = (x, y, dy) => { const s = [0, 0, 0]; let n = 0; for (let q = 0; q < 4; q++) for (let u = -3; u <= 3; u++) { const X = x + u, Y = y + dy * q; if (X < 0 || Y < 0 || X >= im.w || Y >= im.h) continue; const i = (Y * im.w + X) * 4; if (Math.abs(im.d[i] - bed[0]) + Math.abs(im.d[i + 1] - bed[1]) + Math.abs(im.d[i + 2] - bed[2]) > 54) continue; s[0] += im.d[i]; s[1] += im.d[i + 1]; s[2] += im.d[i + 2]; n++; } return n > 5 ? s.map(v => v / n) : bed; };
    for (let x = 0; x < w; x++) { const a = pick(x0 + x, y0, -1), b = pick(x0 + x, y1 - 1, 1); for (let y = 0; y < h; y++) { const f = (y + .5) / h, i = (y * w + x) * 4; for (let c = 0; c < 3; c++) o.data[i + c] = a[c] * (1 - f) + b[c] * f; o.data[i + 3] = 255; } } g.putImageData(o, x0, y0);
  }
};
