/* Fylunor — what the picture tools are made of (js/pictools.js, js/pichand.js).
 *
 * Everything works on a canvas and on this device. A large photo is gone through
 * in bands, so a phone never has to hold it twice.
 *
 *   opening    img, free            one picture at a time when there are many
 *   sizes      size, sharpen
 *   files      save, fit, png8, gif, bmp, tiff, ico, dpi
 *   looks      light, soften
 *   facts      PicFacts             what a photo says about itself
 */

const Pix = {
  TYPES: [['', 'The same kind'], ['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']],
  EXT: { jpeg: 'jpg', png: 'png', webp: 'webp' },
  s: (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`,

  /* ---------- opening ---------- */
  /** Kinds the phone cannot show are turned into ones it can. */
  async usual(blob, name = '') {
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer()), tag = (a, b) => String.fromCharCode(...head.slice(a, b)), as = () => blob instanceof File ? blob : new File([blob], name, { type: blob.type });
    if (OpenFile.HEIC.test(name) || (tag(4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1)/.test(tag(8, 12)))) { const g = await OpenFile.heic(as()); if (!g) throw new Error(`${name} is an iPhone photo (HEIC). It opens in the Fylunor app on an Android phone, but not in this browser.`); return g; }
    if (/\.svg$/i.test(name) || /svg/.test(blob.type)) return await OpenFile.svg(as()) || blob;
    if (OpenFile.TIFF.test(name) || /^(II\*\0|MM\0\*)/.test(tag(0, 4))) { const { blob: b } = await TiffRead.pdf(as()), pdf = await PdfView.open(new Uint8Array(await b.arrayBuffer())); try { return canvasBlob((await PdfView.renderPage(pdf, 1, { targetWidth: 2400 })).canvas, 'image/jpeg', .95); } finally { PdfView.close(pdf); } }
    return blob;
  },
  /** The picture of a file, opened again when it had been let go. */
  async img(f) { return f.img ||= await ToolKit.decode(f.seen || f.blob); },
  /** With many photos open at once a phone runs out of memory, so only a few stay. */
  free(f, n = 9) { if (n > 3 && f.img?.close) { f.img.close(); f.img = null; } },
  kind: f => /png/.test(f.blob.type) ? 'png' : /webp/.test(f.blob.type) ? 'webp' : /gif|svg|icon|bmp/.test(f.blob.type) ? 'png' : 'jpeg',
  /** The most dots a picture made here may have. */
  room: (w, h) => Math.min(1, 12000 / Math.max(w, h), Math.sqrt(5e7 / (w * h))),
  ctx(c) { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return g; },

  /* ---------- sizes ---------- */
  /** A picture at another size. Halved step by step, so thin lines do not break up. */
  size(src, w, h, crisp = false) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); let cur = src, cw = src.width, ch = src.height; const down = w < cw * .98, up = w > cw * 1.02;
    while (cw > w * 2.2 && ch > h * 2.2) { const n = Pic.canvas(cw / 2, ch / 2); this.ctx(n).drawImage(cur, 0, 0, n.width, n.height); cur = n; cw = n.width; ch = n.height; }
    while (up && w > cw * 2.2) { const n = Pic.canvas(cw * 2, ch * 2); this.ctx(n).drawImage(cur, 0, 0, n.width, n.height); cur = n; cw = n.width; ch = n.height; }
    const c = Pic.canvas(w, h); this.ctx(c).drawImage(cur, 0, 0, w, h); if (crisp && (down || up)) this.sharpen(c, up ? .55 : .28); return c;
  },
  /** Go through a canvas in bands: fn(data, width, rows, first row). `pad` rows above and below are there to look at. */
  bands(c, fn, pad = 0) {
    const g = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height, step = Math.max(64, Math.floor(3e6 / W));
    let keep = null;                                         // the rows above, as they were before they were changed
    for (let y = 0; y < H; y += step) {
      const n = Math.min(step, H - y), a = Math.min(pad, y), b = Math.min(pad, H - y - n), im = g.getImageData(0, y - a, W, n + a + b), d = im.data; if (a && keep) d.set(keep.subarray(keep.length - a * W * 4));
      const old = pad ? d.slice() : d, out = g.createImageData(W, n); fn(old, out.data, W, n, y, a, n + a + b); if (pad) keep = old.slice(0, (a + n) * W * 4); g.putImageData(out, 0, y);
    }
    return c;
  },
  sharpen(c, k) {
    return this.bands(c, (s, o, W, n, y0, a, rows) => {
      const q = W * 4; for (let y = 0; y < n; y++) { const r = (y + a) * q, up = y + a ? -q : 0, dn = y + a < rows - 1 ? q : 0; for (let x = 0; x < W; x++) { const p = r + x * 4, l = x ? -4 : 0, e = x < W - 1 ? 4 : 0, t = y * q + x * 4; for (let i = 0; i < 3; i++) { const v = s[p + i], m = (s[p + up + i] + s[p + dn + i] + s[p + l + i] + s[p + e + i]) / 4, z = Math.max(-40, Math.min(40, (v - m) * k * 2)); o[t + i] = v + z; } o[t + 3] = s[p + 3]; } }
    }, 1);
  },
  /** A softened copy, by making it small and large again: quick, and the same on every phone. */
  soften(src, r) { const k = Math.max(1, r / 1.6), s = this.size(src, Math.max(2, src.width / k), Math.max(2, src.height / k)), m = this.size(s, Math.max(2, s.width / 2), Math.max(2, s.height / 2)), c = Pic.canvas(src.width, src.height); const b = Pic.canvas(s.width, s.height); this.ctx(b).drawImage(m, 0, 0, b.width, b.height); this.ctx(c).drawImage(b, 0, 0, c.width, c.height); return c; },

  /* ---------- files ---------- */
  clear(c) { const s = this.size(c, Math.min(160, c.width), Math.min(160, c.height)), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; },
  flat(c, back = '#FFFFFF') { const d = Pic.canvas(c.width, c.height), g = d.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, d.width, d.height); g.drawImage(c, 0, 0); return d; },
  async encode(c, type, q = .92) { const b = await Pic.encode(c, `image/${type}`, q); if (b.type && b.type !== `image/${type}`) throw new Error(`This browser cannot make ${type === 'webp' ? 'WebP' : type.toUpperCase()} files. Choose JPG.`); return b; },
  name: (f, tail, ext) => `${ToolKit.base(f.name)}${tail ? ` ${tail}` : ''}.${ext}`,
  /** @param type '' keeps the kind it had. What can be seen through stays so, as a PNG. */
  fine: false,       // more jobs follow: hardly anything may be lost yet
  async save(c, f, type, tail, { q = .92, back = '#FFFFFF', dpi = 0 } = {}) {
    if (this.fine) q = Math.max(q, .98);
    let t = type || this.kind(f); if (!type && t === 'jpeg' && this.clear(c)) t = 'png'; if (t === 'jpeg') c = this.flat(c, back);
    let blob = await this.encode(c, t, q); if (dpi) blob = await this.dpi(blob, dpi); return { name: this.name(f, tail, this.EXT[t]), kind: 'image', blob };
  },
  /** How many dots there are to an inch, which is what gives a picture a size on paper. */
  async dpi(blob, dpi) {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (b[0] === 0xFF && b[3] === 0xE0 && b[6] === 0x4A) { b[13] = 1; b[14] = b[16] = dpi >> 8; b[15] = b[17] = dpi & 255; return new Blob([b], { type: blob.type }); }
    if (b[0] === 0x89) { const c = this.chunk('pHYs', (() => { const u = new Uint8Array(9), v = new DataView(u.buffer), n = Math.round(dpi / .0254); v.setUint32(0, n); v.setUint32(4, n); u[8] = 1; return u; })()); return new Blob([b.subarray(0, 33), c, b.subarray(33)], { type: blob.type }); }
    return blob;
  },
  /**
   * The best-looking file under a size. The quality goes down first, then the number of dots:
   * a smaller clear picture is better than a large one that has gone to blocks.
   * @returns { blob, ok, w, h, q }
   */
  async fit(c, { top, type = 'jpeg', shrink = true, floor = .5, tell } = {}) {
    let cur = c, k = 1, last = null; const at = (cv, blob, q, ok) => ({ blob, ok, w: cv.width, h: cv.height, q });
    if (type === 'png') {
      const whole = await this.encode(c, 'png'); if (whole.size <= top) return at(c, whole, 1, true);
      for (let i = 0; i < 9; i++) { for (const n of i ? [96] : [256, 128, 64]) { const b = await this.png8(cur, n); await tell?.(); last = at(cur, b, n, b.size <= top); if (last.ok) return last; } if (!shrink) break; k *= Math.max(.3, Math.min(.88, Math.sqrt(top / last.blob.size) * .96)); if (c.width * k < 24) break; cur = this.size(c, c.width * k, c.height * k); } return last;
    }
    const low = shrink ? floor : .02;
    for (let i = 0; i < 8; i++) {
      let hi = .95, b = await this.encode(cur, type, hi); await tell?.(); if (b.size <= top) return at(cur, b, hi, true);
      let lo = low, bl = await this.encode(cur, type, lo), best = bl.size <= top ? at(cur, bl, lo, true) : null, sh = b.size; await tell?.();
      // Sizes follow quality closely enough to guess where the right one is, so a few tries do.
      for (let j = 0, sl = bl.size; best && j < 5 && best.blob.size < top * .93; j++) { const t = Math.max(.15, Math.min(.85, Math.log(top / sl) / Math.log(sh / sl))), q = lo + (hi - lo) * (j < 2 ? t : (t + .5) / 2), n = await this.encode(cur, type, q); await tell?.(); if (n.size <= top) { best = at(cur, n, q, true); lo = q; sl = n.size; } else { hi = q; sh = n.size; } if (hi - lo < .012) break; }
      if (best) return best; last = at(cur, bl, lo, false); if (!shrink) return last; k *= Math.max(.25, Math.min(.9, Math.sqrt(top / bl.size) * .97)); if (c.width * k < 16) return last; cur = this.size(c, c.width * k, c.height * k);
    }
    return last;
  },

  /* ---------- few colours: small PNGs, GIFs and the colours of a picture ---------- */
  /** The colours that stand for a picture best. `ds` is a list of picture data. */
  palette(ds, n, clear = false) {
    const count = new Map(); let total = 0; const sum = ds.reduce((a, d) => a + d.length / 4, 0), step = Math.max(1, Math.floor(sum / 260000)) * 4;
    for (const d of ds) for (let i = 0; i < d.length; i += step) { if (d[i + 3] < (clear ? 128 : 8)) continue; const k = (d[i] >> 3) << 15 | (d[i + 1] >> 3) << 10 | (d[i + 2] >> 3) << 5 | (clear ? 31 : d[i + 3] >> 3), e = count.get(k); if (e) { e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2]; e[4] += d[i + 3]; } else count.set(k, [1, d[i], d[i + 1], d[i + 2], d[i + 3]]); total++; }
    const pts = [...count.values()].map(e => [e[1] / e[0], e[2] / e[0], e[3] / e[0], e[4] / e[0], e[0]]); if (!pts.length) return [[0, 0, 0, 255, 0]];
    const W = [.8, 1, .55, 1.2], box = l => { let best = 0, ax = 0, n = 0; for (const p of l) n += p[4]; for (let a = 0; a < 4; a++) { let m = 0, v = 0; for (const p of l) m += p[a] * p[4]; m /= n; for (const p of l) v += (p[a] - m) ** 2 * p[4]; v *= W[a] ** 2; if (v > best) { best = v; ax = a; } } return { l, v: best, ax, n }; };
    const boxes = [box(pts)];
    while (boxes.length < n) { let i = -1, v = 1; boxes.forEach((b, j) => { if (b.l.length > 1 && b.v > v) { v = b.v; i = j; } }); if (i < 0) break; const { l, ax, n: all } = boxes[i]; let m = 0; for (const p of l) m += p[ax] * p[4]; m /= all; const a = l.filter(p => p[ax] <= m), b = l.filter(p => p[ax] > m); if (!a.length || !b.length) { boxes[i].v = 0; continue; } boxes.splice(i, 1, box(a), box(b)); }
    return boxes.map(({ l, n }) => { const c = [0, 0, 0, 0]; for (const p of l) for (let a = 0; a < 4; a++) c[a] += p[a] * p[4]; return [...c.map(x => Math.round(x / n)), n]; }).sort((a, b) => b[4] - a[4]);
  },
  /** Every dot as the number of its nearest colour, the rounding passed on to the dots beside it. */
  index(d, W, H, pal, { dither = 1, hole = -1 } = {}) {
    const out = new Uint8Array(W * H), memo = new Int16Array(1 << 18).fill(-1), n = pal.length, near = (r, g, b, a) => { const k = (r >> 3) << 13 | (g >> 3) << 8 | (b >> 3) << 3 | a >> 5; if (memo[k] >= 0) return memo[k]; let best = 0, v = 1e9; for (let i = 0; i < n; i++) { if (i === hole) continue; const c = pal[i], q = (c[0] - r) ** 2 * .64 + (c[1] - g) ** 2 + (c[2] - b) ** 2 * .36 + (c[3] - a) ** 2 * 1.4; if (q < v) { v = q; best = i; } } return memo[k] = best; };
    let e0 = new Float32Array((W + 2) * 3), e1 = new Float32Array((W + 2) * 3); const lim = v => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let y = 0; y < H; y++) { e1.fill(0); for (let x = 0; x < W; x++) { const p = (y * W + x) * 4, a = d[p + 3]; if (hole >= 0 && a < 128) { out[y * W + x] = hole; continue; } const q = (x + 1) * 3, r = lim(d[p] + e0[q]), g = lim(d[p + 1] + e0[q + 1]), b = lim(d[p + 2] + e0[q + 2]), i = near(r | 0, g | 0, b | 0, hole >= 0 ? 255 : a), c = pal[i]; out[y * W + x] = i; if (!dither || a < 8) continue; const er = (r - c[0]) * dither, eg = (g - c[1]) * dither, eb = (b - c[2]) * dither; for (const [E, o, k] of [[e0, q + 3, .4375], [e1, q - 3, .1875], [e1, q, .3125], [e1, q + 3, .0625]]) { E[o] += er * k; E[o + 1] += eg * k; E[o + 2] += eb * k; } } [e0, e1] = [e1, e0]; }
    return out;
  },
  chunk(tag, body) { const u = new Uint8Array(12 + body.length), v = new DataView(u.buffer); v.setUint32(0, body.length); for (let i = 0; i < 4; i++) u[4 + i] = tag.charCodeAt(i); u.set(body, 8); v.setUint32(8 + body.length, crc32(u.subarray(4, 8 + body.length))); return u; },
  zip: async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()),
  /** A PNG with up to 256 colours: a third of the size or less, and hard to tell apart. */
  async png8(c, n = 256) {
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, pal = this.palette([d], n).sort((a, b) => a[3] - b[3]), ix = this.index(d, W, H, pal, { dither: n > 100 ? .7 : .85 }), bits = pal.length > 16 ? 8 : pal.length > 4 ? 4 : 2, row = Math.ceil(W * bits / 8), raw = new Uint8Array((row + 1) * H);
    for (let y = 0; y < H; y++) for (let x = 0, o = y * (row + 1) + 1; x < W; x++) if (bits === 8) raw[o + x] = ix[y * W + x]; else raw[o + (x * bits >> 3)] |= ix[y * W + x] << 8 - bits - (x * bits & 7);
    const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, W); v.setUint32(4, H); head[8] = bits; head[9] = 3; const see = pal.filter(p => p[3] < 255).length;
    return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), this.chunk('IHDR', head), this.chunk('PLTE', new Uint8Array(pal.flatMap(p => p.slice(0, 3)))), ...(see ? [this.chunk('tRNS', new Uint8Array(pal.map(p => p[3]).slice(0, pal.findLastIndex(p => p[3] < 255) + 1)))] : []), this.chunk('IDAT', await this.zip(raw)), this.chunk('IEND', new Uint8Array(0))], { type: 'image/png' });
  },
  /** @param frames [{ c: canvas, ms }], all one size */
  async gif(frames, { loop = true, tell } = {}) {
    const W = frames[0].c.width, H = frames[0].c.height, parts = [new TextEncoder().encode('GIF89a'), new Uint8Array([W & 255, W >> 8, H & 255, H >> 8, 0x70, 0, 0])]; if (loop) parts.push(new Uint8Array([33, 255, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0]));
    for (const [i, f] of frames.entries()) {
      await tell?.(i, frames.length); const d = f.c.getContext('2d').getImageData(0, 0, W, H).data; let see = false; for (let p = 3; p < d.length; p += 4) if (d[p] < 128) { see = true; break; }
      const pal = this.palette([d], see ? 255 : 256, true); const hole = see ? pal.push([0, 0, 0, 0, 0]) - 1 : -1, ix = this.index(d, W, H, pal, { dither: .75, hole }), t = Math.max(2, Math.round(f.ms / 10)), bits = Math.max(2, Math.ceil(Math.log2(pal.length))), table = new Uint8Array(3 << bits); pal.forEach((p, k) => table.set(p.slice(0, 3), k * 3));
      parts.push(new Uint8Array([33, 249, 4, (see ? 2 : 1) << 2 | (see ? 1 : 0), t & 255, t >> 8, Math.max(0, hole), 0, 44, 0, 0, 0, 0, W & 255, W >> 8, H & 255, H >> 8, 0x80 | bits - 1]), table, new Uint8Array([bits]), this.lzw(ix, bits), new Uint8Array([0]));
    }
    parts.push(new Uint8Array([59])); return new Blob(parts, { type: 'image/gif' });
  },
  lzw(ix, bits) {
    const stop = 1 << bits, out = []; let size = bits + 1, next = stop + 2, acc = 0, have = 0, map = new Map(), block = []; const put = c => { acc |= c << have; have += size; while (have >= 8) { block.push(acc & 255); acc >>>= 8; have -= 8; if (block.length === 255) { out.push(255, ...block); block = []; } } };
    put(stop); let cur = ix[0]; for (let i = 1; i < ix.length; i++) { const k = cur << 8 | ix[i], c = map.get(k); if (c !== undefined) { cur = c; continue; } put(cur); if (next < 4096) { map.set(k, next); if (next === 1 << size && size < 12) size++; next++; } else { put(stop); map = new Map(); size = bits + 1; next = stop + 2; } cur = ix[i]; }
    put(cur); put(stop + 1); if (have) block.push(acc & 255); if (block.length) out.push(block.length, ...block); return new Uint8Array(out);
  },
  bmp(c) { const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, row = W * 3 + 3 & ~3, u = new Uint8Array(54 + row * H), v = new DataView(u.buffer); u[0] = 66; u[1] = 77; v.setUint32(2, u.length, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true); v.setInt32(18, W, true); v.setInt32(22, H, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true); v.setUint32(34, row * H, true); v.setUint32(38, 7874, true); v.setUint32(42, 7874, true); for (let y = 0; y < H; y++) for (let x = 0, o = 54 + (H - 1 - y) * row, p = y * W * 4; x < W; x++, p += 4) { u[o++] = d[p + 2]; u[o++] = d[p + 1]; u[o++] = d[p]; } return new Blob([u], { type: 'image/bmp' }); },
  /** Packed without loss, the way printers and archives ask for it. */
  async tiff(c, dpi = 300) {
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, rgb = new Uint8Array(W * H * 3); for (let i = 0, o = 0; i < d.length; i += 4) { rgb[o++] = d[i]; rgb[o++] = d[i + 1]; rgb[o++] = d[i + 2]; }
    const body = await this.zip(rgb), tags = [[256, 4, 1, W], [257, 4, 1, H], [258, 3, 3, 0], [259, 3, 1, 8], [262, 3, 1, 2], [273, 4, 1, 0], [277, 3, 1, 3], [278, 4, 1, H], [279, 4, 1, body.length], [282, 5, 1, 0], [283, 5, 1, 0], [296, 3, 1, 2]], ifd = 8, more = ifd + 2 + tags.length * 12 + 4, u = new Uint8Array(more + 6 + 16 + (more + 22 & 1)), v = new DataView(u.buffer); u.set([73, 73, 42, 0]); v.setUint32(4, ifd, true); v.setUint16(ifd, tags.length, true);
    const at = { 258: more, 282: more + 6, 283: more + 14, 273: u.length }; tags.forEach(([t, ty, n, x], i) => { const o = ifd + 2 + i * 12; v.setUint16(o, t, true); v.setUint16(o + 2, ty, true); v.setUint32(o + 4, n, true); const val = at[t] ?? x; if (ty === 3 && n === 1) v.setUint16(o + 8, val, true); else v.setUint32(o + 8, val, true); }); for (let i = 0; i < 3; i++) v.setUint16(more + i * 2, 8, true); for (const o of [more + 6, more + 14]) { v.setUint32(o, dpi, true); v.setUint32(o + 4, 1, true); }
    return new Blob([u, body], { type: 'image/tiff' });
  },
  /** The small picture of a website or a program, in every size they ask for. */
  async ico(c) { const s = Math.max(c.width, c.height), sq = Pic.canvas(s, s); this.ctx(sq).drawImage(c, (s - c.width) / 2, (s - c.height) / 2); const list = []; for (const n of [16, 32, 48, 64, 128, 256]) list.push([n, new Uint8Array(await (await this.encode(this.size(sq, n, n, true), 'png')).arrayBuffer())]); const h = new Uint8Array(6 + list.length * 16), v = new DataView(h.buffer); v.setUint16(2, 1, true); v.setUint16(4, list.length, true); let at = h.length; list.forEach(([n, b], i) => { const o = 6 + i * 16; h[o] = h[o + 1] = n & 255; v.setUint16(o + 4, 1, true); v.setUint16(o + 6, 32, true); v.setUint32(o + 8, b.length, true); v.setUint32(o + 12, at, true); at += b.length; }); return new Blob([h, ...list.map(l => l[1])], { type: 'image/x-icon' }); },

  /* ---------- light and colour ---------- */
  /** What a picture lacks, measured from a small copy: how dark, how light, how tinted. */
  measure(src) {
    const s = this.size(src, Math.min(240, src.width), Math.max(1, Math.min(240, src.width) * src.height / src.width)), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data, H = new Uint32Array(256); let n = 0, m = 0; const t = [0, 0, 0]; let tn = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; H[y | 0]++; n++; m += y; if (y > 30 && y < 235 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 70) { t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; tn++; } }
    const at = q => { let c = 0; for (let i = 0; i < 256; i++) { c += H[i]; if (c >= n * q) return i; } return 255; }; const g = tn > n * .08 ? (t[0] + t[1] + t[2]) / 3 / tn : 0; return { lo: at(.004), hi: at(.996), mid: n ? m / n : 128, tint: g ? t.map(x => Math.max(.88, Math.min(1.14, 1 + (g / (x / tn) - 1) * .6))) : [1, 1, 1] };
  },
  /**
   * @param o auto, bright, contrast, warm, tint, colour, dark (shadows), high (bright parts), crisp: −100…100;
   *          look: '' | 'grey' | 'sepia' | 'pencil' | 'page' | 'two'; edge: 0…100 (darker corners); fade 0…100
   */
  light(c, o) {
    const W = c.width, H = c.height, z = k => (+o[k] || 0) / 100;
    if (o.look === 'page') { Cleanup.whiten(c, 1); } else if (o.look === 'pencil') this.pencil(c);
    const m = o.auto ? this.measure(c) : null; if (m) { m.lo = Math.min(m.lo * .72, 46); m.hi = Math.max(m.hi + (255 - m.hi) * .28, 205); } const L = [0, 1, 2].map(ch => { const t = new Float32Array(256); for (let i = 0; i < 256; i++) { let x = i / 255; if (m) { x = Math.max(0, Math.min(1, (x - m.lo / 255) / Math.max(.3, (m.hi - m.lo) / 255))) * m.tint[ch]; const mid = Math.max(.12, Math.min(.88, (m.mid - m.lo) / Math.max(60, m.hi - m.lo))), p = Math.max(.7, Math.min(1.08, Math.log(.47) / Math.log(mid))); x = Math.pow(Math.max(0, x), p); } x *= 1 + (ch === 0 ? .22 : ch === 2 ? -.22 : 0) * z('warm') + (ch === 1 ? -.16 : .06) * z('tint'); const b = z('bright'); x = b >= 0 ? 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 1 + b * 1.3) : Math.pow(Math.max(0, x), 1 - b * 1.3); const k = z('contrast'); if (k) { const s = x < .5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x); x += (s - x) * (k > 0 ? k * 1.25 : k * .9); } const f = z('fade'); if (f) x = x * (1 - f * .32) + f * .17; t[i] = Math.max(0, Math.min(1, x)) * 255; } return t; });
    const sat = 1 + (z('colour') > 0 ? z('colour') * 1.1 : z('colour')), dark = z('dark'), high = z('high'), edge = z('edge'), grey = /^(grey|two)$/.test(o.look), sep = o.look === 'sepia'; let lo = null, lw = 0, lh = 0;
    // Shadows are lifted by how dark the place is, not the dot, so a face in shade keeps its shape.
    if (dark || high) { const s = this.soften(this.size(c, Math.min(200, W), Math.max(2, Math.min(200, W) * H / W)), 9), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data; lw = s.width; lh = s.height; lo = new Float32Array(lw * lh); for (let i = 0; i < lo.length; i++) lo[i] = (.299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]) / 255; }
    this.bands(c, (s, out, w, n, y0) => {
      for (let y = 0; y < n; y++) {
        const Y = y + y0, fy = lo ? Math.min(lh - 1.001, Math.max(0, (Y + .5) / H * lh - .5)) : 0, j = fy | 0, v = fy - j, ey = (Y / H - .5) * 2;
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4; let r = L[0][s[p]], g = L[1][s[p + 1]], b = L[2][s[p + 2]];
          if (lo) { const fx = Math.min(lw - 1.001, Math.max(0, (x + .5) / w * lw - .5)), i = fx | 0, u = fx - i, q = j * lw + i, a = (lo[q] * (1 - u) + lo[q + 1] * u) * (1 - v) + (lo[q + lw] * (1 - u) + lo[q + lw + 1] * u) * v; let k = 1; if (dark) { const t = Math.max(0, 1 - a / .62); k += dark * t * t * 1.9; } if (high) { const t = Math.max(0, (a - .45) / .55); k += high * t * .55; } r *= k; g *= k; b *= k; }
          let l = .299 * r + .587 * g + .114 * b; if (grey) r = g = b = l; else if (sep) { r = Math.min(255, l * 1.09 + 14); g = l * .97 + 5; b = l * .76; } else if (sat !== 1) { r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
          if (o.look === 'two') r = g = b = l > 138 ? 255 : 0;
          if (edge) { const ex = (x / w - .5) * 2, t = Math.max(0, (ex * ex + ey * ey - .35) / 1.65), k = 1 - edge * t * .95; r *= k; g *= k; b *= k; }
          out[p] = r; out[p + 1] = g; out[p + 2] = b; out[p + 3] = s[p + 3];
        }
      }
    });
    const k = z('crisp'); if (k > 0) this.sharpen(c, k * 1.5 * Math.max(1, Math.min(1.8, Math.max(W, H) / 2600))); else if (k < 0) { const b = this.soften(c, -k * Math.max(W, H) / 170 + 1), g = c.getContext('2d'); g.globalAlpha = Math.min(1, -k * 1.6); g.drawImage(b, 0, 0); g.globalAlpha = 1; }
    return c;
  },
  /** Like a drawing: what is darker than what is round it becomes a line. */
  pencil(c) { const W = c.width, H = c.height, b = this.soften(c, Math.max(2, Math.max(W, H) / 260)), g2 = b.getContext('2d', { willReadFrequently: true }); return this.bands(c, (s, o, w, n, y0) => { const q = g2.getImageData(0, y0, w, n).data; for (let i = 0; i < o.length; i += 4) { const a = .299 * s[i] + .587 * s[i + 1] + .114 * s[i + 2], m = .299 * q[i] + .587 * q[i + 1] + .114 * q[i + 2], t = Math.min(1, (a + 6) / (m + 6)), v = 255 * Math.pow(t, 3.2) * (.82 + .18 * a / 255); o[i] = o[i + 1] = o[i + 2] = Math.min(255, v + 6); o[i + 3] = s[i + 3]; } }); },

  /* ---------- shapes ---------- */
  round(g, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); } g.closePath(); },
  /** Where the plain edge of a picture ends, in shares. Null when there is none. */
  trim(src) {
    const c = this.size(src, Math.min(900, src.width), Math.max(1, Math.min(900, src.width) * src.height / src.width)), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, same = (p, q) => Math.abs(d[p] - q[0]) + Math.abs(d[p + 1] - q[1]) + Math.abs(d[p + 2] - q[2]) + Math.abs(d[p + 3] - q[3]) < 42 || (d[p + 3] < 12 && q[3] < 12);
    const px = (x, y) => (y * W + x) * 4, line = (n, at) => { const q = [...d.slice(at(0), at(0) + 4)]; let bad = 0; for (let i = 0; i < n; i++) if (!same(at(i), q)) bad++; return bad <= n * .006 ? q : null; }, near = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 48;
    const run = (n, max, at) => { const first = line(n, i => at(0, i)); if (!first) return 0; let k = 1; while (k < max && near(line(n, i => at(k, i)), first)) k++; return k; };
    const t = run(W, H - 2, (k, i) => px(i, k)), b = run(W, H - 2 - t, (k, i) => px(i, H - 1 - k)), l = run(H, W - 2, (k, i) => px(k, i)), r = run(H, W - 2 - l, (k, i) => px(W - 1 - k, i)); if (t + b >= H - 3 || l + r >= W - 3) return null; return t + b + l + r ? { x: l / W, y: t / H, w: 1 - (l + r) / W, h: 1 - (t + b) / H } : null;
  },
  /** The corners of a sheet of paper or a card on a table, or null when it is not clear. */
  paper(src) { const k = Math.min(1, 700 / Math.max(src.width, src.height)), c = Pic.canvas(src.width * k, src.height * k); this.ctx(c).drawImage(src, 0, 0, c.width, c.height); const whole = this.apart(c); if (whole) return whole; const q = Cleanup.corners(Cleanup.gray(c)); if (!q) return null; const a = ['tl', 'tr', 'br', 'bl'].map(n => q[n]); return a.every(p => p[0] < .02 || p[0] > .98 || p[1] < .02 || p[1] > .98) ? null : a; },
  /** Everything that is not the table, when that is one four-sided thing. A card with a dark band keeps its band this way. */
  apart(big) {
    const k = Math.min(1, 420 / Math.max(big.width, big.height)), c = k < 1 ? this.size(big, big.width * k, big.height * k) : big, W = c.width, H = c.height, d = this.ctx(c).getImageData(0, 0, W, H).data, bg = new Uint8Array(W * H), todo = [];
    const edge = [[], [], []]; for (let x = 0; x < W; x += 2) for (const y of [0, H - 1]) for (let q = 0; q < 3; q++) edge[q].push(d[(y * W + x) * 4 + q]); for (let y = 0; y < H; y += 2) for (const x of [0, W - 1]) for (let q = 0; q < 3; q++) edge[q].push(d[(y * W + x) * 4 + q]);
    const mid = edge.map(e => e.sort((a, b) => a - b)[e.length >> 1]), far = i => Math.max(Math.abs(d[i * 4] - mid[0]), Math.abs(d[i * 4 + 1] - mid[1]), Math.abs(d[i * 4 + 2] - mid[2]));
    const put = i => { if (!bg[i] && far(i) < 42) { bg[i] = 1; todo.push(i); } };
    for (let x = 0; x < W; x++) { put(x); put((H - 1) * W + x); } for (let y = 0; y < H; y++) { put(y * W); put(y * W + W - 1); }
    while (todo.length) { const i = todo.pop(), x = i % W; if (x) put(i - 1); if (x < W - 1) put(i + 1); if (i >= W) put(i - W); if (i < W * (H - 1)) put(i + W); }
    let best = null; for (let s = 0; s < bg.length; s++) { if (bg[s]) continue; const e = { n: 0, rim: 0, tl: 1e9, tr: -1e9, br: -1e9, bl: 1e9, p: [] }; bg[s] = 2; todo.push(s); while (todo.length) { const i = todo.pop(), x = i % W, y = (i - x) / W; e.n++; if (!x || !y || x === W - 1 || y === H - 1) e.rim++; if (x + y < e.tl) { e.tl = x + y; e.p[0] = [x, y]; } if (x - y > e.tr) { e.tr = x - y; e.p[1] = [x + 1, y]; } if (x + y > e.br) { e.br = x + y; e.p[2] = [x + 1, y + 1]; } if (x - y < e.bl) { e.bl = x - y; e.p[3] = [x, y + 1]; } for (const [j, ok] of [[i - 1, x], [i + 1, x < W - 1], [i - W, y], [i + W, y < H - 1]]) if (ok && !bg[j]) { bg[j] = 2; todo.push(j); } } if (!best || e.n > best.n) best = e; }
    if (!best || best.rim > (W + H) * .02 || best.n < W * H * .1) return null; const p = best.p, area = Math.abs(p.reduce((n, a, i) => n + a[0] * p[(i + 1) % 4][1] - p[(i + 1) % 4][0] * a[1], 0)) / 2;
    return best.n / area > .93 && best.n / area < 1.06 ? p.map(([x, y]) => [x / W, y / H]) : null;
  },
  hex: l => `#${l.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase(),
  warp(src, q, most = 3200) { const k = Math.min(1, most / Math.max(src.width, src.height)), c = Pic.canvas(src.width * k, src.height * k); this.ctx(c).drawImage(src, 0, 0, c.width, c.height); return Cleanup.flatten(c, { tl: q[0], tr: q[1], br: q[2], bl: q[3] }) || c; }
};

/* =========================================================
   What a photo says about itself
   ========================================================= */
const PicFacts = {
  /** The part of the file that holds the facts: { at, end, kind, box } in the file's bytes. */
  where(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (i, n = 4) => String.fromCharCode(...b.subarray(i, i + n));
    if (b[0] === 0xFF && b[1] === 0xD8) { let i = 2; while (i + 4 <= b.length && b[i] === 0xFF) { const m = b[i + 1]; if (m === 0xDA || m === 0xD9) break; if (m === 0xFF) { i++; continue; } const n = v.getUint16(i + 2); if (m === 0xE1 && tag(i + 4) === 'Exif') return { at: i + 10, end: i + 2 + n, kind: 'jpeg', box: i }; i += 2 + n; } }
    else if (b[0] === 0x89) for (let i = 8; i + 12 <= b.length;) { const n = v.getUint32(i); if (tag(i + 4) === 'eXIf') return { at: i + 8, end: i + 8 + n, kind: 'png', box: i }; i += 12 + n; }
    else if (tag(0) === 'RIFF') for (let i = 12; i + 8 <= b.length;) { const n = v.getUint32(i + 4, true); if (tag(i) === 'EXIF') { const o = tag(i + 8) === 'Exif' ? 6 : 0; return { at: i + 8 + o, end: i + 8 + n, kind: 'webp', box: i }; } i += 8 + n + (n & 1); }
    return null;
  },
  SIZE: { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 },
  read(b) {
    const w = this.where(b), out = { list: [], turn: 0 }; if (!w) return out; const t = b.subarray(w.at, w.end), v = new DataView(t.buffer, t.byteOffset, t.byteLength), le = t[0] === 0x49, u2 = o => v.getUint16(o, le), u4 = o => v.getUint32(o, le);
    const ifd = at => { const m = new Map(); if (!at || at + 2 > t.length) return m; const n = Math.min(300, u2(at)); for (let i = 0; i < n; i++) { const o = at + 2 + i * 12; if (o + 12 > t.length) break; const ty = u2(o + 2), c = u4(o + 4), s = (this.SIZE[ty] || 1) * c, p = s > 4 ? u4(o + 8) : o + 8; if (p + s > t.length || s > 1e5) continue; m.set(u2(o), ty === 2 ? new TextDecoder().decode(t.subarray(p, p + c)).replace(/\0.*$/s, '').trim() : ty === 5 || ty === 10 ? Array.from({ length: c }, (_, k) => u4(p + k * 8) / (u4(p + k * 8 + 4) || 1)) : ty === 3 ? Array.from({ length: Math.min(c, 64) }, (_, k) => u2(p + k * 2)) : ty === 4 ? Array.from({ length: Math.min(c, 64) }, (_, k) => u4(p + k * 4)) : t.subarray(p, p + c)); } return m; };
    try {
      const a = ifd(u4(4)), e = ifd(a.get(0x8769)?.[0]), g = ifd(a.get(0x8825)?.[0]), put = (k, l, x) => { if (x) out.list.push([k, l, String(x).slice(0, 90)]); }; out.turn = a.get(0x112)?.[0] || 0;
      const deg = (q, r) => q?.length > 2 ? (q[0] + q[1] / 60 + q[2] / 3600) * (/[SW]/i.test(r) ? -1 : 1) : null, la = deg(g.get(2), g.get(1)), lo = deg(g.get(4), g.get(3)); if (la !== null && lo !== null && (la || lo)) { out.place = [la, lo]; put('place', 'The place', `${Math.abs(la).toFixed(5)}° ${la < 0 ? 'south' : 'north'}, ${Math.abs(lo).toFixed(5)}° ${lo < 0 ? 'west' : 'east'}`); } out.hid = !out.place && (g.has(2) || g.has(4)); if (g.get(6)?.length && !out.hid) put('place', 'Height above the sea', `${Math.round(g.get(6)[0])} m`);
      const when = e.get(0x9003) || e.get(0x9004) || a.get(0x132), m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(when || ''); if (m && +m[2]) { out.when = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]); put('when', 'Taken', out.when.toLocaleString(undefined, { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })); }
      const mk = a.get(0x10F) || '', md = a.get(0x110) || ''; put('camera', 'Camera or phone', md.toLowerCase().startsWith(mk.toLowerCase().split(' ')[0] || '\0') ? md : `${mk} ${md}`.trim()); put('camera', 'Lens', e.get(0xA434)); put('camera', 'Serial number', e.get(0xA431)); const f = e.get(0x829D)?.[0], x = e.get(0x829A)?.[0], iso = e.get(0x8827)?.[0]; put('camera', 'Settings', [f && `f/${+f.toFixed(1)}`, x && (x < .5 ? `1/${Math.round(1 / x)} s` : `${+x.toFixed(1)} s`), iso && `ISO ${iso}`].filter(Boolean).join(', '));
      put('notes', 'Program', a.get(0x131)); put('notes', 'Made by', a.get(0x13B)); put('notes', 'Rights', a.get(0x8298)); put('notes', 'Description', a.get(0x10E));
    } catch (err) { console.warn('These facts could not be read', err); }
    return out;
  },
  /** The place taken out, everything else left. @returns null when this cannot be done surely */
  noPlace(src) {
    const got = FileTools.strip(src), w = this.where(src); if (!got || !w || w.kind !== 'jpeg') return null; const b = src.slice(), t = b.subarray(w.at, w.end), v = new DataView(t.buffer, t.byteOffset, t.byteLength), le = t[0] === 0x49, u2 = o => v.getUint16(o, le), u4 = o => v.getUint32(o, le);
    try {
      const at = u4(4), n = u2(at); for (let i = 0; i < n; i++) { const o = at + 2 + i * 12; if (u2(o) !== 0x8825) continue; const g = u4(o + 8), c = u2(g); for (let j = 0; j < c; j++) { const q = g + 2 + j * 12, s = (this.SIZE[u2(q + 2)] || 1) * u4(q + 4); if (s > 4 && u4(q + 8) + s <= t.length) t.fill(0, u4(q + 8), u4(q + 8) + s); } t.fill(0, g, g + 2 + c * 12); v.setUint16(o, 0xEA1C, le); v.setUint16(o + 2, 7, le); v.setUint32(o + 4, 4, le); v.setUint32(o + 8, 0, le); }
    } catch { return null; }
    // The same place is often written a second time, in the notes of editing programs.
    const parts = [b.subarray(0, 2)], V = new DataView(b.buffer); let i = 2; while (i + 4 <= b.length && b[i] === 0xFF && b[i + 1] !== 0xDA) { const n = V.getUint16(i + 2), id = String.fromCharCode(...b.subarray(i + 4, i + 8)); if (!(b[i + 1] === 0xE1 && id !== 'Exif') && b[i + 1] !== 0xED) parts.push(b.subarray(i, i + 2 + n)); i += 2 + n; } parts.push(b.subarray(i));
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return this.read(out).place ? null : out;
  },
  /** A name and the rights, written into a JPG that has nothing else in it. */
  sign(b, who) {
    if (b[0] !== 0xFF) return b; const turn = this.read(b).turn || 1, enc = new TextEncoder(), a = enc.encode(`${who}\0`), c = enc.encode(`© ${who}\0`), n = 3, head = 8 + 2 + n * 12 + 4, body = new Uint8Array(head + a.length + c.length), v = new DataView(body.buffer); body.set([77, 77, 0, 42]); v.setUint32(4, 8); v.setUint16(8, n);
    const e = (i, t, ty, c2, x) => { const o = 10 + i * 12; v.setUint16(o, t); v.setUint16(o + 2, ty); v.setUint32(o + 4, c2); if (ty === 3) v.setUint16(o + 8, x); else v.setUint32(o + 8, x); }; const word = (i, t, u, at) => { if (u.length > 4) { e(i, t, 2, u.length, at); body.set(u, at); } else { e(i, t, 2, u.length, 0); body.set(u, 10 + i * 12 + 8); } }; e(0, 0x112, 3, 1, turn); word(1, 0x13B, a, head); word(2, 0x8298, c, head + a.length);
    const seg = new Uint8Array(10 + body.length); seg.set([0xFF, 0xE1, seg.length - 2 >> 8, seg.length - 2 & 255, 69, 120, 105, 102, 0, 0]); seg.set(body, 10); const w = this.where(b), V = new DataView(b.buffer, b.byteOffset), rest = w ? [b.subarray(2, w.box), b.subarray(w.box + 2 + V.getUint16(w.box + 2))] : [b.subarray(2)], out = new Uint8Array(2 + seg.length + rest.reduce((s, r) => s + r.length, 0)); out.set([0xFF, 0xD8]); out.set(seg, 2); let o = 2 + seg.length; for (const r of rest) { out.set(r, o); o += r.length; } return out;
  }
};
