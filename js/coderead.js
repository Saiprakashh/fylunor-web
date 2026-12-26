/* Fylunor — reading QR codes and barcodes from a picture.
 *
 * Worked out here, on the phone: no picture and no code is sent anywhere, and it
 * works with no internet. A phone that has a reader of its own (BarcodeDetector)
 * is asked as well, since that one also knows the square and stacked kinds.
 *
 * A picture is { d: grey bytes, w, h }. Every answer is
 *   { kind: 'QR' | 'EAN-13' | …, text, box: [[x, y] × 4] }
 * and nothing is answered that did not pass its own check: a QR code its repair
 * bytes, a shop barcode its last digit. A kind without a check has to be read the
 * same on two different lines.
 */
const CodeRead = {
  /* Repair bytes in each block, and blocks, for QR sizes 1 to 40. ISO/IEC 18004, table 9. */
  EC: {
    L: [[7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30], [1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25]],
    M: [[10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28], [1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49]],
    Q: [[13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30], [1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68]],
    H: [[17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30], [1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81]]
  },
  LEVEL: ['M', 'L', 'H', 'Q'],
  MASK: [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0],
  spots(v) { if (v < 2) return []; const n = (v / 7 | 0) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6]; for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p); return out; },

  /* ================= the picture ================= */
  /** Greys of a canvas, or of a part of one. */
  grey(c, x = 0, y = 0, w = c.width, h = c.height) { const p = c.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h).data, d = new Uint8Array(w * h); for (let i = 0, o = 0; i < d.length; i++, o += 4) { const a = p[o + 3]; d[i] = a === 255 ? (p[o] * 77 + p[o + 1] * 151 + p[o + 2] * 28) >> 8 : 255 - (255 - ((p[o] * 77 + p[o + 1] * 151 + p[o + 2] * 28) >> 8)) * a / 255; } return { d, w, h }; },
  half(im) { const w = im.w >> 1, h = im.h >> 1, d = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * 2 * im.w + x * 2; d[y * w + x] = (im.d[o] + im.d[o + 1] + im.d[o + im.w] + im.d[o + im.w + 1] + 2) >> 2; } return { d, w, h }; },
  flip: im => ({ d: im.d.map(v => 255 - v), w: im.w, h: im.h }),
  /** Dark or light, judged against what is round each part, so a shadow over half the code does no harm. */
  dark(im, whole = false) {
    const { d, w, h } = im, out = new Uint8Array(w * h);
    if (whole || w < 48 || h < 48) {
      const hist = new Uint32Array(256); for (const v of d) hist[v]++; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let a = 0, n = 0, best = -1, t = 128;
      for (let i = 0; i < 256; i++) { n += hist[i]; if (!n) continue; const m = d.length - n; if (!m) break; a += i * hist[i]; const q = a / n - (sum - a) / m, k = n * m * q * q; if (k > best) { best = k; t = i; } }
      for (let i = 0; i < d.length; i++) out[i] = d[i] <= t ? 1 : 0; return out;
    }
    const B = 8, bw = Math.ceil(w / B), bh = Math.ceil(h / B), bp = new Float32Array(bw * bh);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const x0 = Math.min(i * B, w - B), y0 = Math.min(j * B, h - B); let s = 0, lo = 255, hi = 0; for (let y = y0; y < y0 + B; y++) for (let x = x0, o = y * w + x0; x < x0 + B; x++, o++) { const v = d[o]; s += v; if (v < lo) lo = v; if (v > hi) hi = v; }
      let m = s / 64; if (hi - lo <= 24) { m = lo / 2; if (i && j) { const near = (bp[(j - 1) * bw + i] + 2 * bp[j * bw + i - 1] + bp[(j - 1) * bw + i - 1]) / 4; if (lo < near) m = near; } } bp[j * bw + i] = m;
    }
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const a = Math.max(2, Math.min(i, bw - 3)), b = Math.max(2, Math.min(j, bh - 3)); let s = 0, n = 0; for (let y = b - 2; y <= b + 2; y++) for (let x = a - 2; x <= a + 2; x++) if (x >= 0 && y >= 0 && x < bw && y < bh) { s += bp[y * bw + x]; n++; } const t = s / n;
      for (let y = j * B, y1 = Math.min(h, y + B); y < y1; y++) for (let x = i * B, x1 = Math.min(w, x + B), o = y * w + x; x < x1; x++, o++) out[o] = d[o] <= t ? 1 : 0;
    }
    return out;
  },

  /* ================= QR: finding it ================= */
  ratio(r) { const s = r[0] + r[1] + r[2] + r[3] + r[4]; if (s < 7) return 0; const m = s / 7, t = m * .62; return Math.abs(r[0] - m) < t && Math.abs(r[1] - m) < t && Math.abs(r[2] - 3 * m) < 3 * t && Math.abs(r[3] - m) < t && Math.abs(r[4] - m) < t ? m : 0; },
  /** The five runs through a point along one direction, and where their middle is. */
  through(b, w, h, x, y, dx, dy, most) {
    const at = k => { const X = Math.round(x + dx * k), Y = Math.round(y + dy * k); return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : b[Y * w + X]; }, r = [0, 0, 0, 0, 0]; if (at(0) !== 1) return null;
    let i = 0; while (at(-i) === 1 && r[2] <= most) { r[2]++; i++; } let a = i; for (; at(-a) === 0 && r[1] <= most; a++) r[1]++; for (; at(-a) === 1 && r[0] <= most; a++) r[0]++;
    let j = 1; while (at(j) === 1 && r[2] <= most * 2) { r[2]++; j++; } let c = j; for (; at(c) === 0 && r[3] <= most; c++) r[3]++; for (; at(c) === 1 && r[4] <= most; c++) r[4]++;
    const m = this.ratio(r); return m ? { m, mid: (j - i) / 2 } : null;
  },
  /** The square eyes in three corners of a code. */
  eyes(b, w, h, step = 1) {
    const out = [], add = (x, y, m) => { for (const e of out) if (Math.abs(e.x - x) < e.m * 2 && Math.abs(e.y - y) < e.m * 2 && Math.abs(e.m - m) < Math.max(1.5, e.m * .5)) { const n = e.n; e.x = (e.x * n + x) / (n + 1); e.y = (e.y * n + y) / (n + 1); e.m = (e.m * n + m) / (n + 1); e.n++; return; } if (out.length < 400) out.push({ x, y, m, n: 1 }); };
    for (let y = step >> 1; y < h; y += step) {
      const r = [0, 0, 0, 0, 0]; let s = 0; const o = y * w;
      const test = x => {
        const m = this.ratio(r); if (!m) return; const cx = x - r[4] - r[3] - r[2] / 2, up = this.through(b, w, h, cx, y, 0, 1, m * 12); if (!up) return; const cy = y + up.mid; const side = this.through(b, w, h, cx, cy, 1, 0, m * 12); if (!side || side.m > up.m * 2.2 || up.m > side.m * 2.2) return;
        const X = Math.round(cx) + side.mid; if (!this.through(b, w, h, X, cy, .7071, .7071, m * 14) && !this.through(b, w, h, X, cy, .7071, -.7071, m * 14)) return; add(X + .5, cy + .5, (up.m + side.m) / 2);
      };
      for (let x = 0; x < w; x++) {
        if (b[o + x]) { if (s & 1) s++; r[s]++; }
        else if (s & 1) r[s]++;
        else if (s < 4) { if (r[s] || s) r[++s]++; }
        else { test(x); r[0] = r[2]; r[1] = r[3]; r[2] = r[4]; r[3] = 1; r[4] = 0; s = 3; }
      }
      if (s === 4) test(w);
    }
    return out.filter(e => e.n > 1 || step > 1 || e.m < 1.6);
  },
  /** Which three belong to one code, likeliest first. */
  threes(eyes) {
    const worth = e => Math.min(2, e.n / e.m) + Math.min(e.m, 12) * .02, E = [...eyes].sort((a, b) => worth(b) - worth(a)).slice(0, 22), out = [], D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { if (Math.max(E[i].m, E[j].m) > 1.9 * Math.min(E[i].m, E[j].m)) continue; for (let k = j + 1; k < E.length; k++) {
      const t = [E[i], E[j], E[k]], lo = Math.min(t[0].m, t[1].m, t[2].m), hi = Math.max(t[0].m, t[1].m, t[2].m); if (hi > lo * 1.9) continue; const d = [D(t[1], t[2]), D(t[0], t[2]), D(t[0], t[1])], q = d.indexOf(Math.max(...d)), A = t[q]; let [B, C] = t.filter(e => e !== A); const ab = D(A, B), ac = D(A, C), bc = d[q];
      if (Math.min(ab, ac) < lo * 8.5) continue; const skew = Math.abs(ab - ac) / Math.max(ab, ac), off = Math.abs(bc - Math.hypot(ab, ac)) / bc; if (skew > .5 || off > .26) continue; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0) [B, C] = [C, B];
      out.push({ A, B, C, bad: skew + off * 2 + (hi / lo - 1) * .6 - Math.min(20, A.n + B.n + C.n) * .004 });
    } }
    return out.sort((a, b) => a.bad - b.bad).slice(0, 60);
  },
  /** From four places in the code to four in the picture. */
  bend(from, to) {
    const M = []; for (let i = 0; i < 4; i++) { const [x, y] = from[i], [u, v] = to[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
    for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-9) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < 8; r++) if (r !== c) { const k = M[r][c] / M[c][c]; if (k) for (let j = c; j < 9; j++) M[r][j] -= k * M[c][j]; } }
    const a = M.map((r, i) => r[8] / r[i]); return (x, y) => { const z = a[6] * x + a[7] * y + 1; return [(a[0] * x + a[1] * y + a[2]) / z, (a[3] * x + a[4] * y + a[5]) / z]; };
  },
  /** The squares that are the same in every code of a size: [x, y, dark]. */
  fixed(v) {
    const kept = (this.had ||= {})[v]; if (kept) return kept; const n = v * 4 + 17, out = [];
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const X = cx + x, Y = cy + y; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const d = Math.max(Math.abs(x), Math.abs(y)); out.push([X, Y, d !== 2 && d !== 4]); }
    for (let i = 8; i < n - 8; i++) out.push([i, 6, i % 2 === 0], [6, i, i % 2 === 0]);
    const s = this.spots(v), L = s.length - 1; for (let i = 0; i <= L; i++) for (let j = 0; j <= L; j++) { if ((!i && !j) || (!i && j === L) || (i === L && !j)) continue; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) out.push([s[i] + x, s[j] + y, Math.max(Math.abs(x), Math.abs(y)) !== 1]); }
    return this.had[v] = out;
  },
  /** How well a guess fits those squares: how much darker the dark ones are. */
  fit(im, map, list) { const { d, w, h } = im; let a = 0, b = 0, n = 0, m = 0; for (const [x, y, on] of list) { const [X, Y] = map(x + .5, y + .5), i = X | 0, j = Y | 0; if (i < 0 || j < 0 || i >= w || j >= h) { if (on) { a += 255; n++; } else m++; continue; } const v = d[j * w + i]; if (on) { a += v; n++; } else { b += v; m++; } } return b / (m || 1) - a / (n || 1); },

  /** One code from three eyes, or null. */
  one(im, b, { A, B, C }, deep = true) {
    const { w, h } = im, turn = (P, Q) => { let a = Math.atan2(Q.y - P.y, Q.x - P.x); a -= Math.round(a / (Math.PI / 2)) * Math.PI / 2; return Math.cos(a); }, m = (A.m * turn(A, B) + A.m * turn(A, C) + B.m * turn(A, B) + C.m * turn(A, C)) / 4, ab = Math.hypot(A.x - B.x, A.y - B.y), ac = Math.hypot(A.x - C.x, A.y - C.y), v0 = Math.round(((ab + ac) / 2 / m + 7 - 17) / 4), tries = [], vs = [v0, v0 + 1, v0 - 1, v0 + 2, v0 - 2, v0 + 3, v0 - 3].filter(v => v > 0 && v < 41).slice(0, v0 > 8 ? 7 : v0 > 4 ? 5 : 3);
    for (const v of vs) {
      const n = v * 4 + 17, ux = [(B.x - A.x) / (n - 7), (B.y - A.y) / (n - 7)], uy = [(C.x - A.x) / (n - 7), (C.y - A.y) / (n - 7)], one = Math.hypot(...ux) / 2 + Math.hypot(...uy) / 2, list = this.fixed(v);
      const from = [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], v > 1 ? [n - 6.5, n - 6.5] : [n - 3.5, n - 3.5]], k = from[3][0] - 3.5, guess = [A.x + (ux[0] + uy[0]) * k, A.y + (ux[1] + uy[1]) * k], start = [[A.x, A.y], [B.x, B.y], [C.x, C.y]]; let D = [guess];
      if (v > 1) {   // the small square near the fourth corner says how the paper leans
        const R = Math.min(n * .16, 9) * one, q = Math.max(1, one * .5), hits = [];
        for (let y = -R; y <= R; y += q) for (let x = -R; x <= R; x += q) { const X = guess[0] + x, Y = guess[1] + y; if (X < 0 || Y < 0 || X >= w || Y >= h || !b[(Y | 0) * w + (X | 0)]) continue; let s = 0; for (let j = -2; j <= 2 && s > j * 5 - 6; j++) for (let i = -2; i <= 2; i++) { const p = Math.round(X + ux[0] * i + uy[0] * j - .5), r = Math.round(Y + ux[1] * i + uy[1] * j - .5); if (p >= 0 && r >= 0 && p < w && r < h && b[r * w + p] === (Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0)) s++; } if (s > 19) hits.push([s - Math.hypot(x, y) / R * 2, X, Y]); }
        hits.sort((p, r) => r[0] - p[0]); for (const [, X, Y] of hits) if (D.length < 4 && D.slice(1).every(o => Math.hypot(o[0] - X, o[1] - Y) > one * 2)) D.push([X, Y]);
      }
      let best = null; for (const d of D) { const P = [...start, d], map = this.bend(from, P); if (!map) continue; const s = this.fit(im, map, list); if (!best || s > best.s) best = { s, P, map }; } if (!best || best.s < 12) continue; const eyes = list.eyes ||= list.slice(0, 192), rest = list.rest ||= list.slice(192), sure = k => { const a = this.fit(im, best.map, eyes); return a > 14 && this.fit(im, best.map, rest) > a * k; }; if (!sure(.12)) continue;
      // Moved a little at a time to where the known squares fit best.
      for (const z of deep ? [1, .5, .25] : [.5]) for (let round = 0; round < 3; round++) { let better = false; for (const i of [3, 1, 2, 0]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const P = best.P.map(p => p); P[i] = [P[i][0] + dx * z * one, P[i][1] + dy * z * one]; const map = this.bend(from, P); if (!map) continue; const s = this.fit(im, map, list); if (s > best.s + .05) { best = { s, P, map }; better = true; } } if (!better) break; }
      if (sure(.4)) tries.push({ v, n, one, ...best });
    }
    tries.sort((p, q) => q.s - p.s);
    for (const t of tries.slice(0, 3)) {
      const { n, v } = t, P = t.P, maps = [t.map];
      // The smallest size has no small square, so where its fourth corner is has to be tried.
      if (v === 1 && deep) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2]]) { const q = this.bend([[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], [n - 3.5, n - 3.5]], [P[0], P[1], P[2], [P[3][0] + x * t.one, P[3][1] + y * t.one]]); if (q) maps.push(q); }
      for (const map of maps) {
      const g = new Uint8Array(n * n); let out = false; for (let y = 0; y < n && !out; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [i, j, z] of [[.5, .5, 2], [.3, .5, 1], [.7, .5, 1], [.5, .3, 1], [.5, .7, 1]]) { const [X, Y] = map(x + i, y + j), a = X | 0, c = Y | 0; if (a >= 0 && c >= 0 && a < w && c < h) s += b[c * w + a] * z; } g[y * n + x] = s > 2 ? 1 : 0; }
      const got = this.squares(g, n, v) || this.squares(this.mirror(g, n), n, v); if (got) return { kind: 'QR', ...got, box: [[0, 0], [n, 0], [n, n], [0, n]].map(p => map(...p)) };
      }
    }
    return null;
  },
  mirror(g, n) { const o = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[x * n + y] = g[y * n + x]; return o; },

  /* ================= QR: what it says ================= */
  squares(g, n, v) {
    const at = (x, y) => g[y * n + x], first = [], second = []; for (let i = 0; i <= 5; i++) first.push(at(8, i)); first.push(at(8, 7), at(8, 8), at(7, 8)); for (let i = 9; i < 15; i++) first.push(at(14 - i, 8)); for (let i = 0; i < 8; i++) second.push(at(n - 1 - i, 8)); for (let i = 8; i < 15; i++) second.push(at(8, n - 15 + i));
    const num = l => l.reduce((s, b, i) => s | b << i, 0), F = this.forms ||= Array.from({ length: 32 }, (_, d) => { let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; return (d << 10 | r) ^ 0x5412; }), bits = x => { let c = 0; for (; x; x &= x - 1) c++; return c; };
    const seen = new Set(), list = []; for (const f of [num(first), num(second)]) for (let d = 0; d < 32; d++) { const e = bits(f ^ F[d]); if (e < 4) list.push([e, d]); } list.sort((a, b) => a[0] - b[0]);
    for (const [, d] of list) { if (seen.has(d)) continue; seen.add(d); const got = this.words(g, n, v, this.LEVEL[d >> 3], d & 7); if (got) return got; if (seen.size > 2) break; } return null;
  },
  words(g, n, v, level, mask) {
    const own = (this.owned ||= {})[v] ||= (() => { const o = new Uint8Array(n * n); for (const [x, y] of this.fixed(v)) o[y * n + x] = 1; for (let i = 0; i < 9; i++) { o[8 * n + i] = 1; o[i * n + 8] = 1; } for (let i = 0; i < 8; i++) { o[8 * n + n - 1 - i] = 1; o[(n - 1 - i) * n + 8] = 1; } if (v > 6) for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = i / 3 | 0; o[b * n + a] = 1; o[a * n + b] = 1; } return o; })();
    const M = this.MASK[mask], raw = []; let cur = 0, k = 0;
    for (let right = n - 1; right > 0; right -= 2) { if (right === 6) right = 5; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1 & 2) === 0 ? n - 1 - i : i; if (own[y * n + x]) continue; cur = cur << 1 | (g[y * n + x] ^ (M(x, y) ? 1 : 0)); if (++k === 8) { raw.push(cur); cur = 0; k = 0; } } }
    const [ecs, counts] = this.EC[level], ec = ecs[v - 1], blocks = counts[v - 1], total = raw.length, short = blocks - total % blocks, len = total / blocks | 0, B = Array.from({ length: blocks }, (_, i) => ({ d: [], e: [], n: len - ec + (i < short ? 0 : 1) })); let p = 0;
    for (let i = 0; i <= len - ec; i++) for (const q of B) if (i < q.n) q.d.push(raw[p++]); for (let i = 0; i < ec; i++) for (const q of B) q.e.push(raw[p++]);
    const data = []; let fixed = 0; for (const q of B) { const w = Uint8Array.from([...q.d, ...q.e]), f = this.mend(w, ec); if (f < 0) return null; fixed += f; for (let i = 0; i < q.n; i++) data.push(w[i]); }
    const got = this.say(data, v); return got && { ...got, v, level, fixed };
  },
  GF: (() => { const e = new Uint8Array(512), l = new Uint8Array(256); let x = 1; for (let i = 0; i < 255; i++) { e[i] = x; l[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; } for (let i = 255; i < 512; i++) e[i] = e[i - 255]; return { e, l }; })(),
  /** Puts right what a stain spoiled. @returns how many bytes were put right, or -1 when it is too much */
  mend(w, ec) {
    const { e, l } = this.GF, mul = (a, b) => a && b ? e[l[a] + l[b]] : 0, n = w.length, check = () => { const s = new Uint8Array(ec); let bad = false; for (let i = 0; i < ec; i++) { let v = 0; for (let j = 0; j < n; j++) v = mul(v, e[i]) ^ w[j]; s[i] = v; if (v) bad = true; } return bad ? s : null; };
    const s = check(); if (!s) return 0; let C = [1], B = [1], L = 0, m = 1, b = 1;
    for (let i = 0; i < ec; i++) { let d = s[i]; for (let j = 1; j <= L; j++) d ^= mul(C[j] || 0, s[i - j]); if (!d) { m++; continue; } const T = C.slice(), k = mul(d, e[255 - l[b]]); while (C.length < B.length + m) C.push(0); for (let j = 0; j < B.length; j++) C[j + m] ^= mul(k, B[j]); if (2 * L <= i) { L = i + 1 - L; B = T; b = d; m = 1; } else m++; }
    if (L > ec >> 1) return -1; const O = new Uint8Array(ec); for (let i = 0; i < ec; i++) for (let j = 0; j <= Math.min(i, L); j++) O[i] ^= mul(C[j] || 0, s[i - j]); let hit = 0;
    for (let i = 0; i < n; i++) { const inv = (255 - (n - 1 - i) % 255) % 255; let v = 0; for (let j = 0; j <= L; j++) v ^= C[j] ? e[(l[C[j]] + inv * j) % 255] : 0; if (v) continue; let num = 0, den = 0; for (let j = 0; j < ec; j++) if (O[j]) num ^= e[(l[O[j]] + inv * j) % 255]; for (let j = 1; j <= L; j += 2) if (C[j]) den ^= e[(l[C[j]] + inv * (j - 1)) % 255]; if (!den) return -1; w[i] ^= num ? e[(l[num] - l[den] + 255 + (255 - inv)) % 255] : 0; hit++; }
    return hit === L && !check() ? hit : -1;
  },
  AN: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:',
  /** Bytes to words. */
  say(data, v) {
    let p = 0; const all = data.length * 8, take = k => { let r = 0; if (p + k > all) { p = all + 1; return 0; } for (let i = 0; i < k; i++, p++) r = r << 1 | data[p >> 3] >> (7 - (p & 7)) & 1; return r; }, size = m => ({ 1: [10, 12, 14], 2: [9, 11, 13], 4: [8, 16, 16], 8: [8, 10, 12] }[m][v < 10 ? 0 : v < 27 ? 1 : 2]);
    let text = '', eci = 0, gs = false, part = null, bytes = []; const flush = () => { if (bytes.length) { text += this.letters(Uint8Array.from(bytes), eci); bytes = []; } };
    while (p + 4 <= all) {
      const m = take(4); if (!m) break;
      if (m === 7) { flush(); const a = take(8); eci = a < 128 ? a : a < 192 ? (a & 63) << 8 | take(8) : (a & 31) << 16 | take(16); continue; } if (m === 3) { part = { i: take(4) + 1, n: take(4) + 1, id: take(8) }; continue; } if (m === 5) { gs = true; continue; } if (m === 9) { gs = true; take(8); continue; } if (![1, 2, 4, 8].includes(m)) return null;
      let k = take(size(m)); if (p > all) return null; if (m !== 4) flush();
      if (m === 4) { if (p + k * 8 > all) return null; while (k--) bytes.push(take(8)); }
      else if (m === 1) { while (k >= 3) { const x = take(10); if (x > 999) return null; text += String(x).padStart(3, '0'); k -= 3; } if (k) { const x = take(k === 2 ? 7 : 4); text += String(x).padStart(k, '0'); } }
      else if (m === 2) { let s = ''; while (k >= 2) { const x = take(11); if (x > 2024) return null; s += this.AN[x / 45 | 0] + this.AN[x % 45]; k -= 2; } if (k) s += this.AN[take(6)] || ''; text += gs ? s.replace(/%%|%/g, c => c === '%%' ? '%' : '\x1d') : s; }
      else { const o = []; while (k--) { let x = take(13); x = (x / 0xC0 | 0) << 8 | x % 0xC0; x += x < 0x1F00 ? 0x8140 : 0xC140; o.push(x >> 8, x & 255); } try { text += new TextDecoder('shift_jis').decode(Uint8Array.from(o)); } catch { return null; } }
      if (p > all) return null;
    }
    flush(); return { text, ...(part && { part }), ...(gs && { gs }) };
  },
  letters(u, eci) { const by = c => { try { return new TextDecoder(c, { fatal: true }).decode(u); } catch { return null; } }, C = { 1: 'iso-8859-1', 3: 'iso-8859-1', 20: 'shift_jis', 25: 'utf-16be', 26: 'utf-8', 28: 'big5', 29: 'gb18030', 30: 'euc-kr' }[eci]; return (C && by(C)) ?? by('utf-8') ?? new TextDecoder('windows-1252').decode(u); },

  /** Every QR code in a picture. */
  qr(im, { fast = false, most = 30, whole = false } = {}) {
    const b = this.dark(im, whole), eyes = this.eyes(b, im.w, im.h, fast ? 2 : 1), out = [], used = new Set(); let tries = 0;
    for (const t of this.threes(eyes)) { if (used.has(t.A) || used.has(t.B) || used.has(t.C)) continue; if (++tries > (fast ? 5 : 40)) break; const got = this.one(im, b, t, !fast || tries < 3); if (!got) continue; out.push(got); used.add(t.A).add(t.B).add(t.C); if (out.length >= most) break; }
    return out;
  },

  /* ================= barcodes ================= */
  E: ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(s => [...s].map(Number)),
  FIRST: [0, 11, 13, 14, 19, 25, 28, 21, 22, 26],
  C128: '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232'.match(/.{6}/g).map(s => [...s].map(Number)),
  C39: { 0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', $: 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn' },
  ITF: ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'],
  BAR: { 0: 'nnnnnww', 1: 'nnnnwwn', 2: 'nnnwnnw', 3: 'wwnnnnn', 4: 'nnwnnwn', 5: 'wnnnnwn', 6: 'nwnnnnw', 7: 'nwnnwnn', 8: 'nwwnnnn', 9: 'wnnwnnn', '-': 'nnnwwnn', $: 'nnwwnnn', ':': 'wnnnwnw', '/': 'wnwnnnw', '.': 'wnwnwnn', '+': 'nnwnwnw', A: 'nnwwnwn', B: 'nwnwnnw', C: 'nnnwnww', D: 'nnnwwwn' },
  /** The last digit a shop number should have. */
  digit(s) { let n = 0; for (let i = s.length - 1, k = 3; i >= 0; i--, k = 4 - k) n += +s[i] * k; return (10 - n % 10) % 10; },

  /** The widths along a line, light first, to a part of a pixel. */
  runs(im, x0, y0, x1, y1, far = 1.5) {
    const { d, w, h } = im, len = Math.round(Math.hypot(x1 - x0, y1 - y0)); if (len < 40) return null; const ux = (x1 - x0) / len, uy = (y1 - y0) / len, p = new Float32Array(len), px = -uy * far, py = ux * far;
    for (let i = 0; i < len; i++) { let s = 0, n = 0; const X = x0 + ux * i, Y = y0 + uy * i; for (let k = -1; k <= 1; k++) { const a = X + px * k, b = Y + py * k, xi = a | 0, yi = b | 0; if (a < 0 || b < 0 || xi >= w - 1 || yi >= h - 1) continue; const fx = a - xi, fy = b - yi, o = yi * w + xi; s += (d[o] * (1 - fx) + d[o + 1] * fx) * (1 - fy) + (d[o + w] * (1 - fx) + d[o + w + 1] * fx) * fy; n++; } p[i] = n ? s / n : 255; }
    // The line between dark and light follows the light along the way.
    const W = Math.max(12, Math.min(60, len >> 4)), lo = new Float32Array(len), hi = new Float32Array(len), slide = (out, better) => { const q = []; let head = 0; for (let i = 0; i < len + W; i++) { if (i < len) { while (q.length > head && !better(p[q[q.length - 1]], p[i])) q.pop(); q.push(i); } const c = i - W; if (c >= 0) { while (q[head] < c - W) head++; out[c] = p[q[head]]; } } }; slide(lo, (a, b) => a < b); slide(hi, (a, b) => a > b);
    const r = [], at = []; let last = 0, on = false; for (let i = 0; i < len; i++) { const range = hi[i] - lo[i], t = (hi[i] + lo[i]) / 2, now = range > 22 && p[i] < t; if (now !== on) { let e = i; if (i) { const a = p[i - 1] - t, b = p[i] - t; if (a * b < 0) e = i - 1 + a / (a - b) + .5 - .5; } r.push(e - last); at.push(e); last = e; on = now; } } r.push(len - last); at.push(len);
    return r.length < 20 ? null : { r, at, x0, y0, ux, uy };
  },
  near(r, i, table, units, most = .24) { const k = table[0].length; let s = 0; for (let j = 0; j < k; j++) s += r[i + j]; if (!(s > 0)) return -1; const m = s / units; let best = -1, low = Infinity; for (let t = 0; t < table.length; t++) { let e = 0; for (let j = 0; j < k; j++) { const q = Math.abs(r[i + j] / m - table[t][j]); if (q > .85) { e = Infinity; break; } e += q; } if (e < low) { low = e; best = t; } } return low / units < most ? best : -1; },
  /** Narrow and wide in a group: told apart by the widest step between them. */
  wide(r, i, k, w) { const l = []; for (let j = 0; j < k; j++) l.push(r[i + j]); const s = [...l].sort((a, b) => b - a); if (s[w - 1] < s[w] * 1.35 || s[0] > s[w - 1] * 2 || s[w] > s[k - 1] * 2.4) return ''; return l.map(x => x >= s[w - 1] ? 'w' : 'n').join(''); },

  /** What one line says: [{ kind, text, a, b, sure }]. */
  line(r) {
    const out = [], N = r.length, put = (kind, text, a, b, sure = true) => out.push({ kind, text, a, b, sure });
    for (let i = 1; i < N - 6; i += 2) {
      const lead = r[i - 1], g = (r[i] + r[i + 1] + r[i + 2]) / 3;
      /* shop numbers */
      if (lead > g * 3.5 && Math.max(r[i], r[i + 1], r[i + 2]) < Math.min(r[i], r[i + 1], r[i + 2]) * 2.6) {
        for (const [runs, mods, half] of [[59, 95, 6], [43, 67, 4]]) {
          if (i + runs >= N + 0 || r[i + runs] === undefined || r[i + runs] < g * 3.5) continue; let sum = 0; for (let j = 0; j < runs; j++) sum += r[i + j]; const m = sum / mods; if (Math.abs(g - m) > m * .45) continue; let s = '', par = 0, ok = true;
          for (let d = 0; d < half && ok; d++) { const o = i + 3 + d * 4, l = this.near(r, o, this.E, 7), rev = this.near(r, o, this.ER ||= this.E.map(x => [...x].reverse()), 7), fit = (t, q) => q < 0 ? 9 : [0, 1, 2, 3].reduce((e, j) => e + Math.abs(r[o + j] / ((r[o] + r[o + 1] + r[o + 2] + r[o + 3]) / 7) - t[q][j]), 0); if (l < 0 && rev < 0) ok = false; else if (fit(this.E, l) <= fit(this.ER, rev)) s += l; else { s += rev; par |= 1 << (half - 1 - d); } }
          for (let d = 0; d < half && ok; d++) { const l = this.near(r, i + 3 + half * 4 + 5 + d * 4, this.E, 7); if (l < 0) ok = false; else s += l; } if (!ok) continue;
          if (half === 6) { const f = this.FIRST.indexOf(par); if (f < 0) continue; s = f + s; } else if (par) continue; if (this.digit(s.slice(0, -1)) !== +s.at(-1)) continue; half === 6 ? s[0] === '0' ? put('UPC-A', s.slice(1), i, i + runs) : put('EAN-13', s, i, i + runs) : put('EAN-8', s, i, i + runs);
        }
        if (i + 33 < N && r[i + 33] > g * 3.5) { let sum = 0; for (let j = 0; j < 33; j++) sum += r[i + j]; const m = sum / 51; if (Math.abs(g - m) < m * .4) { let s = '', par = 0, ok = true; for (let d = 0; d < 6 && ok; d++) { const o = i + 3 + d * 4, l = this.near(r, o, this.E, 7), rev = this.near(r, o, this.ER ||= this.E.map(x => [...x].reverse()), 7), T = r[o] + r[o + 1] + r[o + 2] + r[o + 3], fit = (t, q) => q < 0 ? 9 : [0, 1, 2, 3].reduce((e, j) => e + Math.abs(r[o + j] / (T / 7) - t[q][j]), 0); if (l < 0 && rev < 0) ok = false; else if (fit(this.E, l) <= fit(this.ER, rev)) s += l; else { s += rev; par |= 1 << (5 - d); } }
          if (ok) for (const sys of [0, 1]) { const c = [56, 52, 50, 49, 44, 38, 35, 42, 41, 37].indexOf(sys ? 63 - par : par); if (c < 0) continue; const z = s[5], full = sys + (z < '3' ? s.slice(0, 2) + z + '0000' + s.slice(2, 5) : z === '3' ? s.slice(0, 3) + '00000' + s.slice(3, 5) : z === '4' ? s.slice(0, 4) + '00000' + s[4] : s.slice(0, 5) + '0000' + z); if (this.digit(full) === c) { put('UPC-E', full + c, i, i + 33, false); break; } } } }
      }
      /* parcels and tickets */
      if (lead > g * 2.6 && i + 25 < N) {
        const go = this.near(r, i, this.C128, 11); if (go > 102 && go < 106) {
          const L = [go]; let o = i + 6, end = 0, one = (r[i] + r[i + 1] + r[i + 2] + r[i + 3] + r[i + 4] + r[i + 5]) / 11; while (o + 5 < N) { let s = 0; for (let j = 0; j < 6; j++) s += r[o + j]; if (Math.abs(s / 11 - one) > one * .3) break; one = one * .6 + s / 11 * .4; const c = this.near(r, o, this.C128, 11); if (c < 0) { const S = [2, 3, 3, 1, 1, 1]; if (S.every((x, j) => Math.abs(r[o + j] / (s / 11) - x) < .8)) end = o + 7; break; } L.push(c); o += 6; }
          if (end && L.length > 2) { const c = L.pop(); if (L.reduce((s, x, k) => s + x * (k || 1), 0) % 103 === c) { let set = 'ABC'[go - 103], t = '', shift = ''; for (const x of L.slice(1)) { const S = shift || set; shift = ''; if (S === 'C') { if (x < 100) t += String(x).padStart(2, '0'); else if (x === 100) set = 'B'; else if (x === 101) set = 'A'; else if (x === 102) t += '\x1d'; } else if (x < 96) t += String.fromCharCode(S === 'A' ? x < 64 ? x + 32 : x - 64 : x + 32); else if (x === 98) shift = S === 'A' ? 'B' : 'A'; else if (x === 99) set = 'C'; else if (x === 100) { if (S === 'A') set = 'B'; } else if (x === 101) { if (S === 'B') set = 'A'; } else if (x === 102) t += '\x1d'; } if (t) t[0] === '\x1d' ? put('GS1-128', t.slice(1), i, end) : put('Code 128', t, i, end); } }
        }
      }
      /* offices and factories */
      if (i + 29 < N && lead > r[i] * 2.6 && this.wide(r, i, 9, 3) === this.C39['*']) {
        const T = this.T39 ||= new Map(Object.entries(this.C39).map(([k, x]) => [x, k])); let o = i + 10, t = '', end = 0; while (o + 8 < N + 1) { const c = T.get(this.wide(r, o, 9, 3)); if (c === undefined) break; if (c === '*') { end = o + 9; break; } t += c; if (r[o + 9] > (r[o] + r[o + 1] + r[o + 2] + r[o + 3]) * 1.6) break; o += 10; } if (end && t.length > 1) put('Code 39', t, i, end, false);
      }
      /* cartons */
      if (i + 21 < N && lead > r[i] * 5 && [1, 2, 3].every(j => r[i + j] < r[i] * 1.8 && r[i + j] > r[i] * .55)) {
        const T = this.ITF, n = (r[i] + r[i + 1] + r[i + 2] + r[i + 3]) / 4; let o = i + 4, t = '', end = 0; while (o + 2 < N) { if (r[o] > n * 1.6 && r[o + 1] < n * 1.6 && r[o + 2] < n * 1.6 && (r[o + 3] === undefined || r[o + 3] > n * 5)) { end = o + 3; break; } if (o + 9 >= N) break; const a = T.indexOf(this.wide([r[o], r[o + 2], r[o + 4], r[o + 6], r[o + 8]], 0, 5, 2)), b = T.indexOf(this.wide([r[o + 1], r[o + 3], r[o + 5], r[o + 7], r[o + 9]], 0, 5, 2)); if (a < 0 || b < 0) break; t += `${a}${b}`; o += 10; } if (end && t.length > 5) { const good = t.length === 14 && this.digit(t.slice(0, -1)) === +t.at(-1); put(t.length === 14 && good ? 'ITF-14' : 'ITF', t, i, end, good); }
      }
      /* libraries and laboratories */
      if (i + 23 < N && lead > r[i] * 3) {
        const T = this.TB ||= new Map(Object.entries(this.BAR).map(([k, x]) => [x, k])), read = o => T.get(this.wide(r, o, 7, 2)) ?? T.get(this.wide(r, o, 7, 3)), a = read(i); if (/^[A-D]$/.test(a || '')) { let o = i + 8, t = '', end = 0; while (o + 6 < N) { const c = read(o); if (c === undefined) break; if (/[A-D]/.test(c)) { end = o + 7; break; } t += c; o += 8; } if (end && t.length > 3) put('Codabar', t, i, end, false); }
      }
    }
    return out;
  },
  /** Every barcode, from lines laid across the picture. */
  bars(im, { fast = false, turn = 0 } = {}) {
    const { w, h } = im, found = new Map(), hit = (got, L, back) => { for (const g of got) { const n = L.r.length, a = back ? n - 1 - g.b : g.a - 1, b = back ? n - 1 - g.a : g.b - 1, p = k => { const t = L.at[Math.max(0, k)] ?? 0; return [L.x0 + L.ux * t, L.y0 + L.uy * t]; }, key = `${g.kind}|${g.text}`, had = found.get(key) || { kind: g.kind, text: g.text, n: 0, sure: g.sure, ends: [] }; had.n++; had.ends.push(back ? [p(b), p(a)] : [p(a), p(b)]); found.set(key, had); } };
    const across = (deg, count) => { const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), R = Math.abs(w * ux) + Math.abs(h * uy), S = Math.abs(w * uy) + Math.abs(h * ux); for (let k = 0; k < count; k++) { const s = ((k + .5) / count - .5) * S * .94, cx = w / 2 - uy * s, cy = h / 2 + ux * s; let lo = -R / 2, hi = R / 2; for (const [c, u, m] of [[cx, ux, w - 1], [cy, uy, h - 1]]) if (Math.abs(u) > 1e-6) { const p = -c / u, q = (m - c) / u; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } else if (c < 0 || c > m) { hi = lo; } if (hi - lo < 60) continue; const L = this.runs(im, cx + ux * lo, cy + uy * lo, cx + ux * hi, cy + uy * hi); if (!L) continue; hit(this.line(L.r), L, false); const back = [...L.r].reverse(); hit(this.line(back.length % 2 ? back : [0, ...back]), back.length % 2 ? L : { ...L, r: [...L.r, 0] }, true); } };
    if (fast) { across(0, 13); across(90, 7); if (turn) across(turn, 9); } else { const c = Math.min(60, Math.max(20, h / 14 | 0)); across(0, c); across(90, Math.min(60, Math.max(20, w / 14 | 0))); if (![...found.values()].some(f => f.sure || f.n > 1)) for (const d of [12, -12, 24, -24, 36, -36, 45, -45, 57, -57, 69, -69, 80, -80]) { across(d, 26); if ([...found.values()].some(f => f.sure || f.n > 1)) break; } }
    const good = [...found.values()].filter(f => f.n > (f.sure ? fast ? 0 : 1 : fast ? 1 : 2)); return good.filter(f => !good.some(o => o !== f && !f.sure && o.sure && o.n >= f.n)).map(f => { const a = f.ends[0], b = f.ends.at(-1); return { kind: f.kind, text: f.text, n: f.n, weak: !f.sure, box: [a[0], a[1], b[1], b[0]] }; });
  },

  /* ================= both ================= */
  /** A frame from the camera: quick, and asked again many times a second. */
  quick(im, turn = 0) { const q = this.qr(im, { fast: true, most: 6 }); return q.length ? q : this.bars(im, { fast: true, turn }); },
  /** A still picture: every way there is, at more than one size. `rest` lets the screen breathe in between. */
  async still(im, rest = () => {}) {
    const out = [], add = (l, k) => { for (const c of l) { const box = c.box.map(([x, y]) => [x * k, y * k]), mid = b => [b.reduce((s, p) => s + p[0], 0) / 4, b.reduce((s, p) => s + p[1], 0) / 4], [a, b] = mid(box), reach = Math.hypot(box[0][0] - box[2][0], box[0][1] - box[2][1]) / 2; if (!out.some(o => { const [x, y] = mid(o.box); return o.text === c.text && (c.kind !== 'QR' || Math.hypot(x - a, y - b) < reach); })) out.push({ ...c, box }); } };
    const sizes = [[im, 1]]; let s = im, k = 1; while (Math.max(s.w, s.h) > 900 && sizes.length < 4) { s = this.half(s); k *= 2; sizes.push([s, k]); } sizes.reverse(); if (sizes.length > 1 && sizes.length < 3) sizes.reverse();
    for (const [p, z] of sizes) { add(this.qr(p), z); await rest(); add(this.bars(p).filter(b => !out.some(o => o.kind === 'QR' && this.inside(b.box, o.box, z))), z); await rest(); }
    if (!out.length) for (const [p, z] of sizes) { add(this.qr(p, { whole: true }), z); await rest(); const f = this.flip(p); add(this.qr(f), z); add(this.bars(f), z); await rest(); if (out.length) break; }
    // A short code with no proof of its own, seen in the middle of a longer one that has it, is a misreading.
    return out.filter(o => !o.weak || !out.some(s => s !== o && !s.weak && this.inside(o.box, s.box, 1)));
  },
  /** Whether what looks like bars is only a part of a QR code. */
  inside(b, q, k) { const x = b.reduce((s, p) => s + p[0], 0) / 4 * k, y = b.reduce((s, p) => s + p[1], 0) / 4 * k, cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4; return Math.hypot(x - cx, y - cy) < Math.hypot(q[0][0] - q[2][0], q[0][1] - q[2][1]) / 2; },
  /** The reader some phones have, for the kinds this one does not know. */
  async own(source) {
    if (typeof BarcodeDetector !== 'function') return []; try { this.det ||= new BarcodeDetector(); const N = { qr_code: 'QR', ean_13: 'EAN-13', ean_8: 'EAN-8', upc_a: 'UPC-A', upc_e: 'UPC-E', code_128: 'Code 128', code_39: 'Code 39', code_93: 'Code 93', itf: 'ITF', codabar: 'Codabar', data_matrix: 'Data Matrix', pdf417: 'PDF417', aztec: 'Aztec' }; return (await this.det.detect(source)).filter(d => d.rawValue).map(d => ({ kind: N[d.format] || 'Code', text: d.rawValue, box: d.cornerPoints.map(p => [p.x, p.y]) })); } catch { return []; }
  }
};
if (typeof module !== 'undefined') module.exports = CodeRead;
/* The same file, started beside the page by js/codetools.js. */
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) onmessage = async e => { const { id, act, im, more } = e.data; try { postMessage({ id, ok: await CodeRead[act](im, ...more) }); } catch (err) { postMessage({ id, err: err.message || 'That could not be read' }); } };
