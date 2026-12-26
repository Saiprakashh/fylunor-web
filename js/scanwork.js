/* Fylunor — what is done to a photo of paper: finding the sheet, laying it flat,
 * evening out the light, taking away fingers, pen and ruled lines.
 *
 * Only sums on numbers, nothing of the page: the same file runs in a worker, so
 * the camera does not stop while a page is being made ready, and here when there
 * are no workers. A picture is { d: RGBA bytes, w, h }. Corners are fractions of
 * the picture, in the order top left, top right, bottom right, bottom left.
 */
const ScanWork = {
  /* ================= small helpers ================= */
  lum: (d, i) => d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114,
  /** Smaller by averaging, so that thin lines do not flicker in and out. */
  small(im, side) {
    const k = Math.min(1, side / Math.max(im.w, im.h)); if (k === 1) return im; const w = Math.max(1, Math.round(im.w * k)), h = Math.max(1, Math.round(im.h * k)), d = new Uint8ClampedArray(w * h * 4), s = im.d;
    for (let y = 0; y < h; y++) {
      const y0 = Math.floor(y * im.h / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * im.h / h)), sy = Math.max(1, (y1 - y0) >> 2);
      for (let x = 0; x < w; x++) { const x0 = Math.floor(x * im.w / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * im.w / w)), sx = Math.max(1, (x1 - x0) >> 2); let r = 0, g = 0, b = 0, n = 0; for (let v = y0; v < y1; v += sy) for (let u = x0; u < x1; u += sx) { const p = (v * im.w + u) * 4; r += s[p]; g += s[p + 1]; b += s[p + 2]; n++; } const q = (y * w + x) * 4; d[q] = r / n; d[q + 1] = g / n; d[q + 2] = b / n; d[q + 3] = 255; }
    }
    return { d, w, h };
  },
  /** The largest (or smallest) value within r, along both directions. */
  reach(a, w, h, r, most = true) {
    const run = (s, n, m, step, next) => { const o = new Float32Array(s.length), q = new Int32Array(n), z = most ? 1 : -1; for (let j = 0; j < m; j++) { const at = j * next; let f = 0, b = 0; for (let i = 0; i < n + r; i++) { if (i < n) { const v = s[at + i * step] * z; while (b > f && s[at + q[b - 1] * step] * z <= v) b--; q[b++] = i; } if (q[f] < i - 2 * r) f++; if (i >= r) o[at + (i - r) * step] = s[at + q[f] * step]; } } return o; };
    return run(run(a, w, h, 1, w), h, w, w, 1);
  },
  blur(a, w, h, r) {
    const run = (s, n, m, at) => { const o = new Float32Array(s.length); for (let j = 0; j < m; j++) { let sum = 0, c = 0; for (let i = -r; i < n; i++) { if (i + r < n) { sum += s[at(i + r, j)]; c++; } if (i - r - 1 >= 0) { sum -= s[at(i - r - 1, j)]; c--; } if (i >= 0) o[at(i, j)] = sum / c; } } return o; };
    return run(run(a, w, h, (i, j) => j * w + i), h, w, (i, j) => i * w + j);
  },
  /** What a sheet looks like, small, flat and in even light: enough to know the same sheet again from another side. */
  FACE: [150, 196],
  face(im, q) {
    const [W, H] = this.FACE, k = this.warp(im, q, W * 2, H * 2), a = new Float32Array(W * H); for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) a[(y >> 1) * W + (x >> 1)] += this.lum(k.d, (y * W * 2 + x) * 4) / 4;
    const near = this.blur(a, W, H, 9), f = new Float32Array(W * H); for (let i = 0; i < f.length; i++) f[i] = Math.max(-50, Math.min(25, (a[i] / Math.max(12, near[i]) - 1) * 100)); return f;
  },
  /** How alike two of them are, 1 being the same. Piece by piece, each allowed to be a little out of place, since the corners are never found to the dot. */
  alike(f, g, S = 7) {
    const [W, H] = this.FACE, B = 26, X0 = 10, Y0 = 7, all = []; for (let by = Y0; by + B <= H - Y0; by += B) for (let bx = X0; bx + B <= W - X0; bx += B) {
      let a = 0, aa = 0; for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const u = f[y * W + x]; a += u; aa += u * u; } const n = B * B, va = aa - a * a / n, one = (dx, dy) => { let b = 0, ab = 0, bb = 0; for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const v = g[(y + dy) * W + x + dx]; b += v; ab += f[y * W + x] * v; bb += v * v; } return [(ab - a * b / n), bb - b * b / n]; };
      let top = -1, most = 0; for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) { if (bx + dx < 0 || by + dy < 0 || bx + dx + B > W || by + dy + B > H) continue; const [ab, vb] = one(dx, dy); if (vb > most) most = vb; const c = ab / Math.sqrt(Math.max(n * 6, va) * Math.max(n * 6, vb)); if (c > top) top = c; } const ink = Math.max(va, most) / n; if (ink > 12) all.push(top);
    }
    if (all.length < 3) return null; /* too little on it to tell */ return all.reduce((s, x) => s + x, 0) / all.length;
  },
  /** Is this sheet one of those? The line lies between what the same sheet gives from other sides (.58 to .77) and what other sheets give (.59 at most, also forms with the same print). */
  known(f, list) { return list.some(g => (this.alike(f, g) ?? 0) >= .6); },
  solve(A, b) {
    const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; if (Math.abs(A[p][i]) < 1e-11) return null; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
    const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; } return x;
  },

  /* ================= where is the paper ================= */
  /** How strongly the picture changes at each dot, and which way. Writing is closed up first, or its lines would be taken for edges. */
  slopes(im, close) {
    const { w, h, d } = im, n = w * h, mag = new Float32Array(n), dx = new Float32Array(n), dy = new Float32Array(n);
    for (let c = 0; c < 3; c++) {
      let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + c]; a = this.blur(a, w, h, 1); if (close) a = this.reach(this.reach(a, w, h, close, true), w, h, close, false); a = this.blur(a, w, h, 1);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, gx = a[i + 1 - w] + 2 * a[i + 1] + a[i + 1 + w] - a[i - 1 - w] - 2 * a[i - 1] - a[i - 1 + w], gy = a[i + w - 1] + 2 * a[i + w] + a[i + w + 1] - a[i - w - 1] - 2 * a[i - w] - a[i - w + 1], m = Math.sqrt(gx * gx + gy * gy); if (m > mag[i]) { mag[i] = m; dx[i] = gx; dy[i] = gy; } }
    }
    return { w, h, mag, dx, dy };
  },
  /**
   * Letterheads, bills and prescriptions often have a dark band across the top or the foot, and the white part between them looks like the
   * whole sheet. So the picture is followed past each side: when both edges of the sheet run on, straight, and end in another edge, that part is the sheet's too.
   */
  whole(im, q, e) {
    const { w, h } = im, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), some = []; for (let i = 0; i < w * h; i += 37) some.push(e.mag[i]); some.sort((a, b) => a - b); const T = Math.max(9, Math.min(26, some[some.length >> 1] * 2.2)), one = Math.max(1, Math.max(w, h) / 300);
    const edge = (x, y, nx, ny, R) => { let m = 0; for (let o = -R; o <= R; o++) { const X = Math.round(x + nx * o), Y = Math.round(y + ny * o); if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue; const i = Y * w + X, g = e.dx[i] * nx + e.dy[i] * ny; if (Math.abs(g) > Math.abs(m) && Math.abs(g) > e.mag[i] * .8) m = g; } return Math.abs(m) > T ? Math.sign(m) : 0; };
    /* A band is of one colour. The pattern of a cloth is not. */
    const D = im.d, even = (a, b, p, r) => {
      const inn = []; for (const v of [.15, .3, .5, .7, .85]) for (let k = 0; k < 16; k++) { const u = .03 + .94 * k / 15, x = Math.round((a[0] * (1 - v) + p[0] * v) * (1 - u) + (b[0] * (1 - v) + r[0] * v) * u), y = Math.round((a[1] * (1 - v) + p[1] * v) * (1 - u) + (b[1] * (1 - v) + r[1] * v) * u); if (x >= 0 && y >= 0 && x < w && y < h) inn.push((y * w + x) * 4); }
      const mid = [0, 1, 2].map(c => inn.map(i => D[i + c]).sort((x, y) => x - y)[inn.length >> 1]); return inn.filter(i => Math.abs(D[i] - mid[0]) + Math.abs(D[i + 1] - mid[1]) + Math.abs(D[i + 2] - mid[2]) < 66).length / inn.length > .6;
    };
    let P = q.map(([x, y]) => [x * w, y * h]); const done = new Set();
    for (let round = 0; round < 4; round++) {
      let best = null; for (let s = 0; s < 4; s++) {
        if (done.has(s)) continue; const a = P[s], b = P[(s + 1) % 4], c = P[(s + 2) % 4], d = P[(s + 3) % 4], La = len(a, d), Lb = len(b, c), ua = [(a[0] - d[0]) / La, (a[1] - d[1]) / La], ub = [(b[0] - c[0]) / Lb, (b[1] - c[1]) / Lb], N = Math.floor(Math.max(La, Lb) * .36 / one);
        const run = (p, u) => { const n = [0], k = [0]; let out = 0; for (let i = 1; i <= N; i++) { const x = p[0] + u[0] * i * one, y = p[1] + u[1] * i * one; if (x < 1 || y < 1 || x > w - 2 || y > h - 2) out ||= i; const g = out ? 0 : edge(x, y, -u[1], u[0], Math.round((1 + i * one * .025) + one)); n.push(n[i - 1] + (g ? 1 : 0)); k.push(k[i - 1] + g); } return { n, k, end: out ? out - 1 : N }; }, A = run(a, ua), B = run(b, ub), low = Math.max(4, Math.floor(6 / 1));
        for (let i = low; i <= A.end; i++) { const ca = A.n[i] / i * (.6 + .4 * Math.abs(A.k[i]) / Math.max(1, A.n[i])); if (ca < .55) continue; for (let j = Math.max(low, Math.floor(i * .75) - 3); j <= Math.min(B.end, Math.ceil(i * 1.33) + 3); j++) { const cb = B.n[j] / j * (.6 + .4 * Math.abs(B.k[j]) / Math.max(1, B.n[j])); if (cb < .55) continue;
          const x0 = a[0] + ua[0] * i * one, y0 = a[1] + ua[1] * i * one, x1 = b[0] + ub[0] * j * one, y1 = b[1] + ub[1] * j * one, L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; let hit = 0, way = 0; for (let k = 0; k < 28; k++) { const t = .03 + .94 * k / 27, g = edge(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, nx, ny, 1); if (g) { hit++; way += g; } if (k === 11 && hit < 5) break; }
          const side = hit / 28 * (.6 + .4 * Math.abs(way) / Math.max(1, hit)); if (side < .6) continue; const v = Math.min(ca, cb) * .6 + (ca + cb) * .2 + side; if ((!best || v > best.v) && even(a, b, [x0, y0], [x1, y1])) best = { v, s, x0, y0, x1, y1 }; } }
      }
      if (!best || best.v < 1.45) break; const Q = P.slice(); Q[best.s] = [best.x0, best.y0]; Q[(best.s + 1) % 4] = [best.x1, best.y1]; if (!this.fair(Q)) { done.add(best.s); continue; } P = Q; done.add(best.s);
    }
    return done.size ? P.map(([x, y]) => [Math.max(0, Math.min(1, x / w)), Math.max(0, Math.min(1, y / h))]) : q;
  },
  /** The sheet as it is shown live: bands and all. */
  find(im, not = [], card = false) {
    im = this.small(im, 300); const e = this.slopes(im, Math.max(3, Math.round(Math.max(im.w, im.h) / 75))), f = this.rough(im, not, card, e); return !f || card ? f : { ...f, q: this.whole(im, f.q, e) };
  },
  /** The sheet of paper in a picture of about 300 dots. @returns { q, score } or null */
  rough(im, not = [], card = false, e = null) {
    im = this.small(im, 300); const { w, h } = im; e ||= this.slopes(im, Math.max(3, Math.round(Math.max(w, h) / 75))); const { mag, dx, dy } = e, sorted = Float32Array.from(mag).sort(), T = Math.max(14, Math.min(70, sorted[Math.floor(sorted.length * .9)] * .8));
    const AN = 90, R = Math.ceil(Math.hypot(w, h)), acc = new Float32Array(AN * (2 * R + 1)), cos = [], sin = []; for (let a = 0; a < AN; a++) { cos.push(Math.cos(a * Math.PI / AN)); sin.push(Math.sin(a * Math.PI / AN)); }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, m = mag[i]; if (m < T) continue; const a0 = Math.round(Math.atan2(dy[i], dx[i]) * AN / Math.PI), v = Math.min(m, 160) ** .5; for (let k = -3; k <= 3; k++) { const a = ((a0 + k) % AN + AN) % AN; acc[a * (2 * R + 1) + Math.round(x * cos[a] + y * sin[a]) + R] += v * (1 - Math.abs(k) * .18); } }
    // The strongest lines, some that run up and some that run across.
    const S = 2 * R + 1, up = [], over = [], take = (list, ok, n) => { const a2 = Float32Array.from(acc); for (let t = 0; t < n; t++) { let best = 0, at = -1; for (let a = 0; a < AN; a++) if (ok(a)) for (let r = 0; r < S; r++) { const v = a2[a * S + r]; if (v > best) { best = v; at = a * S + r; } } if (at < 0 || best < T * .4) break; const a = Math.floor(at / S), r = at % S; if (!not.some(l => { const p = [l[0] * w, l[1] * h], q = [l[2] * w, l[3] * h], o = ([x, y]) => Math.abs(x * cos[a] + y * sin[a] - (r - R)); return o(p) < 14 && o(q) < 14; })) list.push({ a, r: r - R, v: best }); for (let k = -5; k <= 5; k++) { const b = (a + k + AN) % AN, flip = a + k < 0 || a + k >= AN; for (let j = -5; j <= 5; j++) { const q = (flip ? 2 * R - r : r) + j; if (q >= 0 && q < S) a2[b * S + q] = 0; } } } };
    take(up, a => a < 28 || a > 62, 9); take(over, a => a > 17 && a < 73, 9);
    const rim = [{ a: 0, r: 1, rim: 1 }, { a: 0, r: w - 2, rim: 1 }], rim2 = [{ a: 45, r: 1, rim: 1 }, { a: 45, r: h - 2, rim: 1 }]; up.push(...rim); over.push(...rim2);
    const meet = (p, q) => { const D = cos[p.a] * sin[q.a] - sin[p.a] * cos[q.a]; return Math.abs(D) < .3 ? null : [(p.r * sin[q.a] - q.r * sin[p.a]) / D, (q.r * cos[p.a] - p.r * cos[q.a]) / D]; };
    const held = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(12, Math.min(60, Math.round(L / 3))), nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L; let hit = 0, side = 0; for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; let best = 0, s = 0; for (let o = -2; o <= 2; o++) { const X = Math.round(x + nx * o), Y = Math.round(y + ny * o); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const i = Y * w + X, m = mag[i]; if (m < T) continue; const along = (dx[i] * nx + dy[i] * ny) / m; if (Math.abs(along) > .82 && m > best) { best = m; s = along; } } if (best) { hit++; side += Math.sign(s); } } return hit / n * (.42 + .58 * Math.abs(side) / Math.max(1, hit)); };
    // A side belongs to three lines, and many sheets share it.
    const kept = new Map(), side = (l, p, q, a, b) => { if (l.rim) return .42; const k = `${l.id},${Math.min(a.id, b.id)},${Math.max(a.id, b.id)}`; let v = kept.get(k); if (v === undefined) kept.set(k, v = held(p, q)); return v; }; [...up, ...over].forEach((l, i) => { l.id = i; }); let best = null;
    // Paper is even, and brighter than what it lies on.
    let cl = new Float32Array(w * h); for (let i = 0; i < cl.length; i++) cl[i] = this.lum(im.d, i * 4); const cr = Math.max(3, Math.round(Math.max(w, h) / 75)); cl = this.reach(this.reach(cl, w, h, cr, true), w, h, cr, false);
    const like = q => { const at = (u, v) => { const x = (q[0][0] * (1 - u) + q[1][0] * u) * (1 - v) + (q[3][0] * (1 - u) + q[2][0] * u) * v, y = (q[0][1] * (1 - u) + q[1][1] * u) * (1 - v) + (q[3][1] * (1 - u) + q[2][1] * u) * v; return x < 0 || y < 0 || x >= w || y >= h ? null : cl[(y | 0) * w + (x | 0)]; }, inn = [], jump = []; for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) { const v = at(.08 + i * .14, .08 + j * .14); if (v !== null) inn.push(v); } if (inn.length < 20) return -1; for (let k = 0; k < 6; k++) { const t = .1 + k * .16; for (const [a, b] of [[[t, .05], [t, -.06]], [[t, .95], [t, 1.06]], [[.05, t], [-.06, t]], [[.95, t], [1.06, t]]]) { const i = at(...a), o = at(...b); if (i !== null && o !== null) jump.push(i - o); } } const mid = inn.slice().sort((a, b) => a - b)[inn.length >> 1], odd = inn.reduce((n, v) => n + Math.min(60, Math.abs(v - mid)), 0) / inn.length; const up = jump.length ? jump.reduce((n, v) => n + Math.max(-1, Math.min(1, v / 26)), 0) / jump.length : 0; return up * .16 - odd / 60 * .16 - (mid < 70 ? .12 : 0); };
    for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) for (let m = 0; m < over.length; m++) for (let n = m + 1; n < over.length; n++) {
      const rims = (up[i].rim || 0) + (up[j].rim || 0) + (over[m].rim || 0) + (over[n].rim || 0); if (rims > 2) continue; let [L, RR, U, D] = [up[i], up[j], over[m], over[n]];
      const at = (l, y) => (l.r - y * sin[l.a]) / (cos[l.a] || 1e-6), ay = (l, x) => (l.r - x * cos[l.a]) / (sin[l.a] || 1e-6); if (at(L, h / 2) > at(RR, h / 2)) [L, RR] = [RR, L]; if (ay(U, w / 2) > ay(D, w / 2)) [U, D] = [D, U];
      const q = [meet(L, U), meet(RR, U), meet(RR, D), meet(L, D)]; if (q.some(p => !p || p[0] < -w * .04 || p[0] > w * 1.04 || p[1] < -h * .04 || p[1] > h * 1.04)) continue;
      const area = this.area(q) / (w * h); if (area < .09 || !this.fair(q)) continue; const sides = [side(U, q[0], q[1], L, RR), side(RR, q[1], q[2], U, D), side(D, q[2], q[3], L, RR), side(L, q[3], q[0], U, D)], low = Math.min(...sides); if (low < .4) continue;
      const score = sides.reduce((a, b) => a + b, 0) / 4 * .62 + low * .3 + Math.sqrt(area) * .2 - rims * .03; if (best && score + (card ? .35 : .17) <= best.score) continue; const near = card ? (r => Math.min(Math.abs(Math.log(r / 1.586)), Math.abs(Math.log(r * 1.586))))((Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]))) : 0, all = score + (card ? like(q) * .4 + Math.max(0, .2 - near) * 1.4 : like(q)); if (!best || all > best.score) best = { q, score: all, rims };
    }
    if (!best || best.score < .69) return null; const lim = v => Math.max(0, Math.min(1, v)); return { q: best.q.map(([x, y]) => [lim((x + .5) / w), lim((y + .5) / h)]), score: +best.score.toFixed(3), rims: best.rims };
  },
  /** Found, checked and placed exactly. A shadow has soft edges and paper has sharp ones, so a side that is soft is looked for again. */
  locate(im, card = false) {
    const big = this.small(im, 800), e = this.slopes(big, 5), tiny = this.small(big, 300), not = []; let first = null;
    if (card) { // looked for twice, as a card and as any sheet: of two that fit, the outer one is the card and the other is something printed on it
      const got = [this.rough(tiny, [], true), this.rough(tiny)].filter(Boolean).map(f => ({ ...this.card(big, f.q, e), score: f.score })); if (!got.length) return null; const [a, b] = got.sort((x, y) => this.area(y.q) - this.area(x.q)); return !b || a.v > b.v - .12 ? a : b;
    }
    for (let go = 0; go < 4; go++) {
      const f = this.rough(tiny, not, card); if (!f) break; const x = this.exact(big, f.q, e), soft = x.held.findIndex(v => v < .3), full = q => { const o = this.whole(big, q, e); return o === q ? q : this.exact(big, o, e).q; }; if (soft < 0) return { q: full(x.q), score: f.score }; first ||= { q: full(x.q), score: f.score }; const a = f.q[soft], b = f.q[(soft + 1) % 4]; not.push([...a, ...b]);
    }
    return first && first.score > 1.02 ? first : null;
  },
  /** A bank or ID card often has a coloured band, and its edge is easily taken for the card's own. Each side is tried further out and in, and the one that gives a card's shape is kept. */
  card(im, q, e) {
    const { w, h } = im, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let P = this.exact(im, q, e).q.map(([x, y]) => [x * w, y * h]);
    const off = P => { const r = (len(P[0], P[1]) + len(P[3], P[2])) / (len(P[1], P[2]) + len(P[0], P[3])); return Math.min(Math.abs(Math.log(r / 1.586)), Math.abs(Math.log(r * 1.586))); };
    const held = (a, b) => { const L = len(a, b), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; let n = 0, sum = 0, was = 0, flips = 0; for (let k = 0; k < 40; k++) { const t = .05 + .9 * k / 39, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; let m = 0; for (let o = -2; o <= 2; o++) { const X = Math.round(x + nx * o), Y = Math.round(y + ny * o); if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue; const i = Y * w + X; const g = e.dx[i] * nx + e.dy[i] * ny; if (Math.abs(g) > Math.abs(m)) m = g; } if (Math.abs(m) > 12) { n++; sum += Math.min(200, Math.abs(m)); const g = Math.sign(m); if (was && g !== was) flips++; was = g; } } return n / 40 * .7 + sum / 8000 * .3 - Math.max(0, flips - 4) * .03; }; // a band that crosses the side turns the edge round, but wood grain turns it round all the time
    const all = P => P.reduce((s, p, i) => s + held(p, P[(i + 1) % 4]), 0) / 4 - Math.max(0, off(P) - .05) * 1.6, step = Math.max(w, h) / 270, slide = (p, to, d) => { const L = len(p, to) || 1; return [p[0] + (p[0] - to[0]) / L * d, p[1] + (p[1] - to[1]) / L * d]; }; let best = all(P); const back = P => P.map(([x, y]) => [Math.max(0, Math.min(1, x / w)), Math.max(0, Math.min(1, y / h))]); if (best > .985) return { q: back(P), v: best }; // already a card's shape, with an edge all the way round
    const was = [P, best]; for (let pass = 0; pass < 2; pass++) for (let s = 0; s < 4; s++) { const a = P[s], b = P[(s + 1) % 4], c = P[(s + 2) % 4], d = P[(s + 3) % 4]; let keep = P; for (let i = -9; i <= 30; i++) for (let j = Math.max(-9, i - 9); j <= Math.min(30, i + 9); j++) { const Q = P.slice(); Q[s] = slide(a, d, i * step); Q[(s + 1) % 4] = slide(b, c, j * step); const v = all(Q) - .002 * Math.abs(i - j) ; if (v > best + .015) { best = v; keep = Q; } } P = keep; }
    const Q = this.exact(im, back(P), e).q.map(([x, y]) => [x * w, y * h]); const top = [was, [P, best], [Q, all(Q) + .03]].sort((a, b) => b[1] - a[1])[0]; return { q: back(top[0]), v: top[1] };
  },
  area: q => Math.abs(q.reduce((n, a, i) => n + a[0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * a[1], 0)) / 2,
  /** Four corners that a flat sheet can have when it is seen by a camera. */
  fair(q) {
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), s = q.map((p, i) => len(p, q[(i + 1) % 4])); if (Math.min(...s) < 12 || Math.min(s[0], s[2]) / Math.max(s[0], s[2]) < .45 || Math.min(s[1], s[3]) / Math.max(s[1], s[3]) < .45) return false;
    return q.every((p, i) => { const a = q[(i + 3) % 4], b = q[(i + 1) % 4], c = ((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / (len(a, p) * len(b, p)); return Math.abs(c) < .64; });
  },
  /** The same corners, placed exactly, on a larger picture. */
  exact(im, q, e = null) {
    im = this.small(im, 800); e ||= this.slopes(im, 5); const { w, h } = im, held = [], P = q.map(([x, y]) => [x * w, y * h]), R = Math.max(4, Math.round(Math.max(w, h) / 90)), lines = [];
    for (let s = 0; s < 4; s++) {
      const a = P[s], b = P[(s + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, rim = [a, b].every(p => p[0] < w * .012) || [a, b].every(p => p[0] > w * .988) || [a, b].every(p => p[1] < h * .012) || [a, b].every(p => p[1] > h * .988); let pts = [];
      // Outside is the side the numbers grow away from: corners run clockwise, so the normal points in.
      if (!rim) for (let k = 0; k < 70; k++) { const t = .04 + .92 * k / 69, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; let best = 0, at = 0; for (let o = -R; o <= R; o++) { const X = Math.round(x + nx * o), Y = Math.round(y + ny * o); if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue; const i = Y * w + X, m = Math.abs(e.dx[i] * nx + e.dy[i] * ny) * (1 - Math.abs(o) / R * .35); if (m > best) { best = m; at = o; } } if (best > 22) pts.push([t * L, at]); }
      held.push(rim ? 1 : pts.length / 70); let c = 0, m = 0; for (let pass = 0; pass < 4 && pts.length > 14; pass++) { const n = pts.length, sx = pts.reduce((v, p) => v + p[0], 0) / n, sy = pts.reduce((v, p) => v + p[1], 0) / n; let xy = 0, xx = 0; for (const p of pts) { xy += (p[0] - sx) * (p[1] - sy); xx += (p[0] - sx) ** 2; } m = xx ? xy / xx : 0; c = sy - m * sx; const off = pts.map(p => Math.abs(p[1] - c - m * p[0])), lim = Math.max(1.2, off.slice().sort((x, y) => x - y)[Math.floor(n * .7)] * 1.6); pts = pts.filter((_, i) => off[i] <= lim); }
      if (pts.length <= 14) c = m = 0; lines.push([[a[0] + nx * c, a[1] + ny * c], [b[0] + nx * (c + m * L), b[1] + ny * (c + m * L)]]);
    }
    const cross = ([a, b], [c, d]) => { const D = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]); if (Math.abs(D) < 1e-6) return null; const u = a[0] * b[1] - a[1] * b[0], v = c[0] * d[1] - c[1] * d[0]; return [(u * (c[0] - d[0]) - (a[0] - b[0]) * v) / D, (u * (c[1] - d[1]) - (a[1] - b[1]) * v) / D]; };
    const out = P.map((p, i) => { const c = cross(lines[(i + 3) % 4], lines[i]); return c && Math.hypot(c[0] - p[0], c[1] - p[1]) < R * 3 ? c : p; }); return { q: out.map(([x, y]) => [Math.max(0, Math.min(1, x / w)), Math.max(0, Math.min(1, y / h))]), held };
  },
  /** How wide the real sheet is for its height, seen through a camera. */
  ratio(q, w, h) {
    const P = q.map(([x, y]) => [x * w - w / 2, y * h - h / 2]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), plain = (len(P[0], P[1]) + len(P[3], P[2])) / (len(P[0], P[3]) + len(P[1], P[2])), [m1, m2, m4, m3] = P.map(p => [...p, 1]);
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], k2 = dot(cr(m1, m4), m3) / dot(cr(m2, m4), m3), k3 = dot(cr(m1, m4), m2) / dot(cr(m3, m4), m2), n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
    if (Math.abs(n2[2]) < .02 || Math.abs(n3[2]) < .02) return plain; const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]), size = Math.max(w, h); if (!(f2 > (size * .45) ** 2 && f2 < (size * 3) ** 2)) return plain;
    const r = Math.sqrt(((n2[0] ** 2 + n2[1] ** 2) / f2 + n2[2] ** 2) / ((n3[0] ** 2 + n3[1] ** 2) / f2 + n3[2] ** 2)); return r > plain * .7 && r < plain * 1.45 ? r : plain;
  },
  SHEETS: [['a4', 210 / 297], ['letter', 8.5 / 11], ['legal', 8.5 / 14], ['card', 85.6 / 53.98]],
  /** Where a place on the sheet (0 to 1 across and down) is in the photo. */
  spot(q, u, v) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, D = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / D, h = (dx1 * sy - sx * dy1) / D, k = g * u + h * v + 1;
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / k, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / k];
  },
  /** Corners that go round in order, without crossing. */
  round: q => q.every((p, i) => { const a = q[(i + 3) % 4], b = q[(i + 1) % 4]; return (b[0] - p[0]) * (a[1] - p[1]) - (b[1] - p[1]) * (a[0] - p[0]) > 0; }),
  /** A sheet that is nearly A4 is A4. */
  tidy(r) { let best = null; for (const [n, s] of this.SHEETS) for (const v of [s, 1 / s]) { const o = Math.abs(Math.log(r / v)); if (o < .045 && (!best || o < best.o)) best = { o, r: v, n }; } return best || { r, n: '' }; },
  /** The sheet laid flat. */
  warp(im, q, W, H) {
    const { d, w, h } = im, P = q.map(([x, y]) => [x * w, y * h]), U = [[0, 0], [W, 0], [W, H], [0, H]], A = [], b = []; U.forEach(([X, Y], i) => { const [x, y] = P[i]; A.push([X, Y, 1, 0, 0, 0, -X * x, -Y * x]); b.push(x); A.push([0, 0, 0, X, Y, 1, -X * y, -Y * y]); b.push(y); });
    const m = this.solve(A, b); if (!m) return im; const o = new Uint8ClampedArray(W * H * 4), wx = w - 1.001, hy = h - 1.001;
    for (let Y = 0, t = 0; Y < H; Y++) {
      let nx = m[0] * .5 + m[1] * (Y + .5) + m[2], ny = m[3] * .5 + m[4] * (Y + .5) + m[5], nd = m[6] * .5 + m[7] * (Y + .5) + 1;
      for (let X = 0; X < W; X++, t += 4) { let x = nx / nd - .5, y = ny / nd - .5; nx += m[0]; ny += m[3]; nd += m[6]; x = x < 0 ? 0 : x > wx ? wx : x; y = y < 0 ? 0 : y > hy ? hy : y; const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * w + x0) * 4, j = i + w * 4, a = (1 - fx) * (1 - fy), c = fx * (1 - fy), e = (1 - fx) * fy, g = fx * fy; o[t] = d[i] * a + d[i + 4] * c + d[j] * e + d[j + 4] * g; o[t + 1] = d[i + 1] * a + d[i + 5] * c + d[j + 1] * e + d[j + 5] * g; o[t + 2] = d[i + 2] * a + d[i + 6] * c + d[j + 2] * e + d[j + 6] * g; o[t + 3] = 255; }
    }
    return { d: o, w: W, h: H };
  },
  turn(im, by) {
    by = ((by % 360) + 360) % 360; if (!by) return im; const { w, h } = im, s = new Uint32Array(im.d.buffer, im.d.byteOffset, w * h), W = by === 180 ? w : h, H = by === 180 ? h : w, o = new Uint32Array(W * H);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) o[by === 90 ? x * W + (W - 1 - y) : by === 270 ? (H - 1 - x) * W + y : (H - 1 - y) * W + (W - 1 - x)] = s[i]; return { d: new Uint8ClampedArray(o.buffer), w: W, h: H };
  },

  /* ================= the light ================= */
  /** The colour the paper itself has, all over the page. `skip` marks what is not paper. */
  paper(im, skip = null) {
    const { d, w, h } = im, B = Math.max(8, Math.round(Math.max(w, h) / 70)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), map = [0, 1, 2].map(() => new Float32Array(bw * bh)), L = new Float32Array(bw * bh), step = Math.max(1, Math.round(B / 9));
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const v = []; for (let y = j * B, y1 = Math.min(h, y + B); y < y1; y += step) for (let x = i * B, x1 = Math.min(w, x + B); x < x1; x += step) { const p = y * w + x; if (skip && skip.a[Math.min(skip.h - 1, Math.floor(y * skip.h / h)) * skip.w + Math.min(skip.w - 1, Math.floor(x * skip.w / w))]) continue; v.push([this.lum(d, p * 4), p * 4]); } if (v.length < 4) continue; v.sort((a, b) => a[0] - b[0]); const from = Math.floor(v.length * .72), to = Math.max(from + 1, Math.floor(v.length * .94)); let r = 0, g = 0, b = 0; for (let k = from; k < to; k++) { r += d[v[k][1]]; g += d[v[k][1] + 1]; b += d[v[k][1] + 2]; } const n = to - from, q = j * bw + i; map[0][q] = r / n; map[1][q] = g / n; map[2][q] = b / n; L[q] = map[0][q] * .299 + map[1][q] * .587 + map[2][q] * .114; }
    // A dark picture on the page is not a dark place on the paper: it takes its paper from round about.
    const near = this.reach(L, bw, bh, Math.max(2, Math.round(Math.max(bw, bh) / 9))), ok = new Uint8Array(L.length); for (let i = 0; i < L.length; i++) ok[i] = L[i] > near[i] * .5 && L[i] > 24 ? 1 : 0; if (!ok.includes(1)) ok.fill(1);
    for (let left = bw + bh; left > 0 && ok.includes(0); left--) { const now = Uint8Array.from(ok); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const q = j * bw + i; if (ok[q]) continue; let n = 0; const s = [0, 0, 0]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const X = i + x, Y = j + y; if (X < 0 || Y < 0 || X >= bw || Y >= bh || !ok[Y * bw + X]) continue; n++; for (let c = 0; c < 3; c++) s[c] += map[c][Y * bw + X]; } if (n) { for (let c = 0; c < 3; c++) map[c][q] = s[c] / n; now[q] = 1; } } ok.set(now); }
    return { B, w: bw, h: bh, m: map.map(a => this.blur(a, bw, bh, 1)) };
  },
  /** The paper's colour along one row, ready to be read dot by dot. */
  row(P, y, w, out) {
    const { B, w: bw, h: bh, m } = P, gy = Math.max(0, Math.min(bh - 1, y / B - .5)), y0 = gy | 0, y1 = Math.min(bh - 1, y0 + 1), ty = gy - y0;
    for (let x = 0; x < w; x++) { const gx = Math.max(0, Math.min(bw - 1, x / B - .5)), x0 = gx | 0, x1 = Math.min(bw - 1, x0 + 1), tx = gx - x0; for (let c = 0; c < 3; c++) { const a = m[c]; out[x * 3 + c] = Math.max(20, (a[y0 * bw + x0] * (1 - tx) + a[y0 * bw + x1] * tx) * (1 - ty) + (a[y1 * bw + x0] * (1 - tx) + a[y1 * bw + x1] * tx) * ty); } }
  },
  /** How a page can look. lo and hi: what becomes black and what becomes white, when the paper is 1. */
  LOOKS: { clean: { lo: .16, hi: .9, sat: 1.18 }, grey: { lo: .14, hi: .9, grey: 1 }, bw: { bw: 1 }, board: { lo: .3, hi: .86, sat: 2 }, even: { lo: .02, hi: 1.02, sat: 1.05, mix: .8 }, photo: null },
  /** @param more -50 to 50: how strong the ink is */
  light(im, look, more = 0, P = null) {
    const o = this.LOOKS[look]; if (!o) return im; const { d, w, h } = im, t = new Float32Array(w * 3); P ||= this.paper(im); const k = more / 100;
    if (o.bw) { const at = .74 + k * .3, soft = .1; for (let y = 0, i = 0; y < h; y++) { this.row(P, y, w, t); for (let x = 0; x < w; x++, i += 4) { const v = this.lum(d, i) / (t[x * 3] * .299 + t[x * 3 + 1] * .587 + t[x * 3 + 2] * .114), z = v <= at - soft ? 0 : v >= at + soft ? 255 : (v - at + soft) / (2 * soft) * 255; d[i] = d[i + 1] = d[i + 2] = z; } } return im; }
    const lo = Math.max(0, o.lo + k * .4), hi = Math.min(1.04, o.hi + k * .12), N = 1400, lut = new Uint8ClampedArray(N + 1); for (let i = 0; i <= N; i++) { let v = (i / 1000 - lo) / (hi - lo); v = v < 0 ? 0 : v > 1 ? 1 : v; lut[i] = 255 * (o.mix ? v : v * v * (3 - 2 * v) * .45 + v * .55); }
    for (let y = 0, i = 0; y < h; y++) {
      this.row(P, y, w, t);
      for (let x = 0; x < w; x++, i += 4) {
        const f = c => { const v = d[i + c] / t[x * 3 + c] * 1000; return lut[v > N ? N : v | 0]; }; let r = f(0), g = f(1), b = f(2);
        if (o.grey) r = g = b = r * .299 + g * .587 + b * .114; else if (o.sat) { const l = r * .299 + g * .587 + b * .114; r = l + (r - l) * o.sat; g = l + (g - l) * o.sat; b = l + (b - l) * o.sat; } if (o.mix) { const u = 1 - o.mix; r = r * o.mix + d[i] * u; g = g * o.mix + d[i + 1] * u; b = b * o.mix + d[i + 2] * u; } d[i] = r; d[i + 1] = g; d[i + 2] = b;
      }
    }
    return im;
  },
  /** Slivers of table that were left along the edge of the sheet become paper. Only what is dark, thin and against the edge. */
  rim(im) {
    const s = this.small(im, 420), { d, w, h } = s, a = new Uint8Array(w * h), out = new Uint8Array(w * h); let n = 0; for (let i = 0; i < a.length; i++) if (this.lum(d, i * 4) < 150) a[i] = 1;
    this.pieces(a, w, h, ({ p, x0, x1, y0, y1 }) => { const bw = x1 - x0 + 1, bh = y1 - y0 + 1, W = w * .035, H = h * .035, top = y0 === 0 && bh <= H && bw > bh * 2.5, low = y1 === h - 1 && bh <= H && bw > bh * 2.5, left = x0 === 0 && bw <= W && bh > bw * 2.5, right = x1 === w - 1 && bw <= W && bh > bw * 2.5; if (!(top || low || left || right) || p.length < 6) return; n++; for (const i of p) out[i] = 1; });
    if (!n) return im; const big = this.reach(Float32Array.from(out), w, h, 2); for (let y = 0; y < im.h; y++) { const my = Math.min(h - 1, Math.floor(y * h / im.h)) * w; for (let x = 0; x < im.w; x++) if (big[my + Math.min(w - 1, Math.floor(x * w / im.w))]) { const i = (y * im.w + x) * 4; im.d[i] = im.d[i + 1] = im.d[i + 2] = 255; } } return im;
  },
  /** Letters a little crisper. Works on brightness only, so no coloured rims appear. */
  crisp(im, k = .5) {
    const { d, w, h } = im; let a = new Float32Array(w), b = new Float32Array(w), c = new Float32Array(w); const load = (r, y) => { for (let x = 0, i = y * w * 4; x < w; x++, i += 4) r[x] = this.lum(d, i); }; load(b, 0); a.set(b); if (h > 1) load(c, 1);
    for (let y = 0; y < h; y++) { for (let x = 0, i = y * w * 4; x < w; x++, i += 4) { const l = x ? b[x - 1] : b[x], r = x < w - 1 ? b[x + 1] : b[x], e = (b[x] * 4 - l - r - a[x] - c[x]) * .25 * k * 2; if (e > 2 || e < -2) { d[i] += e; d[i + 1] += e; d[i + 2] += e; } } [a, b, c] = [b, c, a]; if (y + 2 < h) load(c, y + 2); else c.set(b); }
    return im;
  },
  /** How sharp the letters are, whatever the light: about 1 is good, under .4 is hard to read. */
  sharp(im) {
    const s = im.w > 1300 || im.h > 1300 ? this.small(im, 1300) : im, { d, w, h } = s, e = []; for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) { const i = (y * w + x) * 4, g = Math.max(Math.abs(this.lum(d, i + 4) - this.lum(d, i - 4)), Math.abs(this.lum(d, i + w * 4) - this.lum(d, i - w * 4))), far = Math.max(Math.abs(this.lum(d, i + 8) - this.lum(d, i - 8)), Math.abs(this.lum(d, i + w * 8) - this.lum(d, i - w * 8))); if (far > 40) e.push(g / far); }
    if (e.length < 60) return 1; e.sort((a, b) => a - b); return +Math.max(0, Math.min(1.5, (e[Math.floor(e.length * .8)] - .5) / .42)).toFixed(2);
  },

  /* ================= pages that are not flat ================= */
  /** How the lines of writing bend, from how far each narrow strip is shifted against the next. */
  bend(im) {
    const s = this.small(im, 900), { w, h } = s, P = this.paper(s), t = new Float32Array(w * 3), N = Math.max(12, Math.round(w / 20)), sw = w / N, prof = Array.from({ length: N }, () => new Float32Array(h));
    for (let y = 0; y < h; y++) { this.row(P, y, w, t); for (let x = 0; x < w; x++) { const v = 1 - this.lum(s.d, (y * w + x) * 4) / (t[x * 3] * .299 + t[x * 3 + 1] * .587 + t[x * 3 + 2] * .114); if (v > .16) prof[Math.min(N - 1, Math.floor(x / sw))][y] += Math.min(1, v); } }
    for (const p of prof) { const q = this.blur(p, h, 1, 1); p.set(q); }
    const win = Math.round(h / 9), R = Math.max(3, Math.round(sw * .36)), pts = [], M = 15;
    for (let i = 0; i + 1 < N; i++) for (let m = 0; m < M; m++) {
      const y0 = Math.round((h - win) * m / (M - 1)), a = prof[i], b = prof[i + 1]; let ma = 0; for (let y = 0; y < win; y++) ma += a[y0 + y]; ma /= win; let va = 0; for (let y = 0; y < win; y++) va += (a[y0 + y] - ma) ** 2; if (va < win * .12) continue;
      const c = []; for (let o = -R; o <= R; o++) { let mb = 0, n = 0; for (let y = 0; y < win; y++) { const q = y0 + y + o; if (q >= 0 && q < h) { mb += b[q]; n++; } } if (n < win * .7) { c.push(-1); continue; } mb /= n; let ab = 0, bb = 0; for (let y = 0; y < win; y++) { const q = y0 + y + o; if (q < 0 || q >= h) continue; ab += (a[y0 + y] - ma) * (b[q] - mb); bb += (b[q] - mb) ** 2; } c.push(bb > 1 ? ab / Math.sqrt(va * bb) : -1); }
      let k = 0; for (let q = 1; q < c.length; q++) if (c[q] > c[k]) k = q; if (c[k] < .55 || k === 0 || k === c.length - 1) continue; const den = c[k - 1] - 2 * c[k] + c[k + 1], off = k - R + (den ? Math.max(-.5, Math.min(.5, .5 * (c[k - 1] - c[k + 1]) / den)) : 0); pts.push({ u: (i + 1) * sw / w * 2 - 1, v: (y0 + win / 2) / h * 2 - 1, s: off / sw, k: c[k] ** 2 });
    }
    if (pts.length < 40) return null; const I = 5, J = 3, n = I * J, base = (u, v) => { const o = []; for (let i = 1; i <= I; i++) for (let j = 0; j < J; j++) o.push(i * u ** (i - 1) * v ** j); return o; }; let c = null, use = pts;
    for (let pass = 0; pass < 4; pass++) { const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0); for (const p of use) { const f = base(p.u, p.v); for (let i = 0; i < n; i++) { b[i] += p.k * f[i] * p.s; for (let j = 0; j < n; j++) A[i][j] += p.k * f[i] * f[j]; } } for (let i = 0; i < n; i++) A[i][i] += .02 * use.length * (i % J ? .12 : .01); c = this.solve(A, b); if (!c) return null; const off = pts.map(p => Math.abs(base(p.u, p.v).reduce((x, f, i) => x + f * c[i], 0) - p.s)), lim = Math.max(.015, off.slice().sort((x, y) => x - y)[Math.floor(off.length * .6)] * 2.6); use = pts.filter((_, i) => off[i] < lim); if (use.length < 30) return null; }
    // From slopes to heights: x runs over half the width for each step of u. Counted in widths of the page.
    const at = (u, v) => { let s = 0, k = 0; for (let i = 1; i <= I; i++) for (let j = 0; j < J; j++, k++) s += c[k] * u ** i * v ** j; return s / 2; }; let most = 0; for (let v = -1; v <= 1; v += .25) { let lo = 1e9, hi = -1e9; for (let u = -1; u <= 1; u += .1) { const y = at(u, v); lo = Math.min(lo, y); hi = Math.max(hi, y); } most = Math.max(most, hi - lo); } return { c, I, J, most: +most.toFixed(4), sure: +(use.length / pts.length).toFixed(2), n: use.length };
  },
  /** The page with its lines of writing made straight. */
  flat(im, b) {
    const { d, w, h } = im, o = new Uint8ClampedArray(d.length), J = b.J; let sum = 0, cnt = 0;
    const coef = v => { const a = new Array(b.I + 1).fill(0); for (let i = 1, k = 0; i <= b.I; i++) for (let j = 0; j < J; j++, k++) a[i] += b.c[k] * v ** j; return a; }, val = (a, u) => { let s = 0; for (let i = b.I; i > 0; i--) s = (s + a[i]) * u; return s / 2 * w; };
    { const a = coef(0); for (let u = -1; u <= 1; u += .05) { sum += val(a, u); cnt++; } } const mean = sum / cnt, col = Array.from({ length: 65 }, (_, q) => { const a = coef(q / 32 - 1), r = new Float32Array(w); for (let x = 0; x < w; x++) r[x] = val(a, x / w * 2 - 1) - mean; return r; });
    for (let y = 0, t = 0; y < h; y++) { const g = y / h * 64, g0 = g | 0, gt = g - g0, A = col[g0], B = col[Math.min(64, g0 + 1)]; for (let x = 0; x < w; x++, t += 4) { let Y = y + A[x] * (1 - gt) + B[x] * gt; Y = Y < 0 ? 0 : Y > h - 1.001 ? h - 1.001 : Y; const y0 = Y | 0, f = Y - y0, i = (y0 * w + x) * 4, j = i + w * 4; o[t] = d[i] * (1 - f) + d[j] * f; o[t + 1] = d[i + 1] * (1 - f) + d[j + 1] * f; o[t + 2] = d[i + 2] * (1 - f) + d[j + 2] * f; o[t + 3] = 255; } }
    return { d: o, w, h };
  },
  /** Where an open book is folded: the dark dip near the middle, or null. */
  fold(im) {
    const s = this.small(im, 500), { d, w, h } = s, col = new Float32Array(w); for (let x = 0; x < w; x++) { const v = []; for (let y = Math.round(h * .08); y < h * .92; y += 3) v.push(this.lum(d, (y * w + x) * 4)); v.sort((a, b) => a - b); col[x] = v[Math.floor(v.length * .7)]; }
    const c = this.blur(col, w, 1, 2); let at = -1, deep = 0; for (let x = Math.round(w * .36); x < w * .64; x++) { let l = 0, r = 0; for (let k = Math.round(w * .02); k < w * .14; k++) { l = Math.max(l, c[Math.max(0, x - k)]); r = Math.max(r, c[Math.min(w - 1, x + k)]); } const dip = Math.min(l, r) - c[x] - Math.abs(x / w - .5) * 30; if (dip > deep) { deep = dip; at = x; } } return deep > 7 ? { x: (at + .5) / w, deep: Math.round(deep) } : null;
  },
  part(im, x0, x1) { const a = Math.max(0, Math.round(im.w * x0)), w = Math.max(1, Math.min(im.w, Math.round(im.w * x1)) - a), d = new Uint8ClampedArray(w * im.h * 4); for (let y = 0; y < im.h; y++) d.set(im.d.subarray((y * im.w + a) * 4, (y * im.w + a + w) * 4), y * w * 4); return { d, w, h: im.h }; },

  /* ================= what does not belong on the page ================= */
  tone(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn; let u = 0; if (c) u = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; return [u * 60, mx ? c / mx : 0, mx / 255]; },
  /** Pieces of a mask that hang together. */
  pieces(a, w, h, fn) { const seen = new Uint8Array(a.length), todo = []; for (let s = 0; s < a.length; s++) { if (!a[s] || seen[s]) continue; const p = []; seen[s] = 1; todo.push(s); let x0 = w, x1 = 0, y0 = h, y1 = 0; while (todo.length) { const i = todo.pop(), x = i % w, y = (i - x) / w; p.push(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v, j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && a[j] && !seen[j]) { seen[j] = 1; todo.push(j); } } } fn({ p, x0, x1, y0, y1 }); } },
  /** Fingers that hold the page: the colour of skin, coming in from the edge, far more coloured than the paper beside it. */
  fingers(im) {
    const s = this.small(im, 320), { d, w, h } = s, P = this.paper(s), t = new Float32Array(w * 3), a = new Uint8Array(w * h); for (let y = 0; y < h; y++) { this.row(P, y, w, t); for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = c => Math.min(255, d[i + c] / t[x * 3 + c] * 235), [u, c, v] = this.tone(k(0), k(1), k(2)); if ((u < 44 || u > 345) && c > .2 && c < .82 && v > .16 && v < .97) a[y * w + x] = 1; } }
    const shut = this.reach(this.reach(Float32Array.from(a), w, h, 1, false), w, h, 2, true), m = new Uint8Array(w * h), out = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = shut[i] ? 1 : 0; let n = 0;
    this.pieces(m, w, h, ({ p, x0, x1, y0, y1 }) => { const rim = x0 <= 1 || x1 >= w - 2 || y1 >= h - 2 || y0 <= 1, bw = x1 - x0 + 1, bh = y1 - y0 + 1, share = p.length / (w * h); if (!rim || share < .0018 || share > .13 || bw > w * .5 || bh > h * .45 || p.length / (bw * bh) < .45 || Math.min(bw, bh) < Math.max(w, h) * .022) return; n++; for (const i of p) out[i] = 1; });
    if (!n) return null; const big = this.reach(Float32Array.from(out), w, h, 4), r = new Uint8Array(w * h); for (let i = 0; i < r.length; i++) r[i] = big[i] ? 1 : 0; return { a: r, w, h, n };
  },
  /** Paper put where the mask is. */
  fill(im, mask, P) { const { d, w, h } = im, t = new Float32Array(w * 3); for (let y = 0; y < h; y++) { const my = Math.min(mask.h - 1, Math.floor(y * mask.h / h)) * mask.w; let got = false; for (let x = 0; x < w; x++) { if (!mask.a[my + Math.min(mask.w - 1, Math.floor(x * mask.w / w))]) continue; if (!got) { this.row(P, y, w, t); got = true; } const i = (y * w + x) * 4; d[i] = t[x * 3]; d[i + 1] = t[x * 3 + 1]; d[i + 2] = t[x * 3 + 2]; } } return im; },
  /**
   * Pen, pencil and ruled lines, taken off a page whose light is already even (paper white).
   * Print stays: it is dark and has no colour. Black pen looks the same as print, so it stays too.
   */
  unmark(im, o) {
    const { d, w, h } = im, n = w * h, m = new Uint8Array(n), dark = new Uint8Array(n), any = o.blue || o.red || o.green; let gone = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) { const r = d[p], g = d[p + 1], b = d[p + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 105 && mx - mn < 42) { dark[i] = 1; continue; } if (!any || mx - mn < 26) continue; const [u, c] = this.tone(r, g, b); if (c < .11) continue; if ((o.blue && u >= 188 && u < 292) || (o.red && (u >= 292 || u < 26)) || (o.green && u >= 75 && u < 188)) m[i] = 1; }
    const R = Math.max(1, Math.round(Math.max(w, h) / 1300)); if (any) { const g = this.reach(Float32Array.from(m), w, h, R + 1); for (let i = 0; i < n; i++) if (g[i] && !dark[i]) m[i] = 1; // the dark heart of a coloured stroke goes with it: it has colour all round and is not joined to print
      this.pieces(dark, w, h, ({ p }) => { if (p.length > n * .002) return; let own = 0; for (const i of p) { const q = i * 4; own += Math.max(d[q], d[q + 1], d[q + 2]) - Math.min(d[q], d[q + 1], d[q + 2]); } if (own / p.length < 16) return; let rim = 0, col = 0; for (const i of p) for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < n && !dark[j]) { rim++; if (m[j]) { const q = j * 4, mx = Math.max(d[q], d[q + 1], d[q + 2]), mn = Math.min(d[q], d[q + 1], d[q + 2]); if (mx - mn > 26) col++; } } if (rim && col / rim > .62) for (const i of p) m[i] = 1; }); }
    if (o.pencil) { const a = new Uint8Array(n); for (let i = 0, p = 0; i < n; i++, p += 4) if (Math.max(d[p], d[p + 1], d[p + 2]) < 240) a[i] = 1; this.pieces(a, w, h, ({ p }) => { let lo = 255; for (const i of p) { const l = this.lum(d, i * 4); if (l < lo) lo = l; } if (lo > 88) for (const i of p) m[i] = 1; });
      // Pencil that runs into print: grey strokes that go on, away from anything dark.
      const ink = new Float32Array(n); for (let i = 0; i < n; i++) ink[i] = this.lum(d, i * 4) <= 88 ? 1 : 0; const by = this.reach(ink, w, h, R + 1), far = new Uint8Array(n); for (let i = 0; i < n; i++) far[i] = a[i] && !by[i] && !m[i] ? 1 : 0; const gone = new Float32Array(n); this.pieces(far, w, h, ({ p, x0, x1, y0, y1 }) => { if (Math.max(x1 - x0, y1 - y0) >= 7 * R) for (const i of p) m[i] = gone[i] = 1; });
      const wide = this.reach(gone, w, h, R + 1); for (let i = 0; i < n; i++) if (wide[i] && a[i] && this.lum(d, i * 4) > 120) m[i] = 1; }
    if (o.lines) this.ruled(im, m);
    for (let i = 0, p = 0; i < n; i++, p += 4) if (m[i]) { if (Math.min(d[p], d[p + 1], d[p + 2]) < 205) gone++; d[p] = d[p + 1] = d[p + 2] = 255; } im.gone = +(gone / n).toFixed(5); return im;
  },
  /** Long thin level or upright lines, except where writing crosses them. */
  ruled(im, m) {
    const { d, w, h } = im, tone = i => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), n = w * h, ink = new Uint8Array(n); for (let i = 0; i < n; i++) ink[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < 226 ? 1 : 0; const thick = Math.max(3, Math.round(Math.max(w, h) / 330));
    const go = (W, H, at) => {
      const need = Math.round(W / 9), cand = new Uint8Array(n); for (let y = 0; y < H; y++) { let from = 0, gap = 0; for (let x = 0; x <= W; x++) { let on = x < W && ink[at(x, y)]; if (!on && x < W) for (let k = 1; k <= 1 && !on; k++) on = (y >= k && ink[at(x, y - k)]) || (y + k < H && ink[at(x, y + k)]); if (on) { gap = 0; continue; } gap++; if (gap <= 2 && x < W) continue; if (x - gap - from + 1 >= need) { const v = []; for (let k = from; k <= x - gap; k += 3) if (ink[at(k, y)]) v.push(tone(at(k, y))); v.sort((p, q) => p - q); const own = v[v.length >> 1] - 55; for (let k = from; k <= x - gap; k++) if (ink[at(k, y)] && tone(at(k, y)) >= own) cand[at(k, y)] = 1; } from = x + 1; gap = 0; } }
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { if (!cand[at(x, y)]) continue; let e = y; while (e < H && cand[at(x, e)]) e++; let a = y, b = e; while (a > 0 && ink[at(x, a - 1)] && y - a <= thick) a--; while (b < H && ink[at(x, b)] && b - e <= thick) b++; if (b - a <= thick + 1) { let s = 0; for (let k = y; k < e; k++) s += tone(at(x, k)); s = s / (e - y) - 55; for (let k = a; k < b; k++) if (tone(at(x, k)) >= s) m[at(x, k)] = 1; } y = e; }
    }; go(w, h, (x, y) => y * w + x); go(h, w, (x, y) => x * w + y);
  },

  /* ================= the printed lines of a table ================= */
  /**
   * Tables with lines round their cells. The reading engine skips what is inside them, so the lines are painted out,
   * and they are kept as numbers: they say exactly where each row and column is.
   * @returns { im, grids: [{ xs, ys }] } or null when the page has none
   */
  grid(im) {
    const { d, w, h } = im, n = w * h, L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    const near = this.blur(L, w, h, Math.max(8, Math.round(Math.max(w, h) / 90))), ink = new Uint8Array(n); for (let i = 0; i < n; i++) ink[i] = L[i] < near[i] - 14 && L[i] < 232 ? 1 : 0; const T = Math.max(3, Math.round(Math.max(w, h) / 260)), S = Math.max(9, Math.round(Math.max(w, h) / 110));
    const find = (W, H, at) => {
      const K = Math.floor(W / S), done = []; let open = [];
      for (let k = 0; k < K; k++) {
        const c = new Float32Array(H); for (let y = 0; y < H; y++) { let v = 0; for (let x = k * S; x < k * S + S; x++) if (ink[at(x, y)] || (y && ink[at(x, y - 1)]) || (y + 1 < H && ink[at(x, y + 1)])) v++; c[y] = v / S; }
        const here = []; for (let y = 0; y < H; y++) { if (c[y] < .88) continue; let e = y; while (e + 1 < H && c[e + 1] >= .88) e++; const a = y, b = e; y = e; if (b - a > T + 2) continue; const out = q => q < 0 || q >= H ? 0 : c[q]; if (Math.min(out(a - 3), out(b + 3)) > .5) continue; here.push((a + b) / 2); }
        for (const y of here) { let best = null; for (const o of open) if (!o.now && k - o.k <= 2 && Math.abs(o.y - y) <= 2.5 && (!best || Math.abs(o.y - y) < Math.abs(best.y - y))) best = o; if (best) { best.p.push([k * S + S / 2, y]); best.k = k; best.y = y; best.now = true; } else open.push({ p: [[k * S + S / 2, y]], k, y, now: true }); }
        open = open.filter(o => { o.now = false; if (k - o.k < 2) return true; done.push(o); return false; });
      }
      return [...done, ...open].filter(o => o.p.length >= 3).map(o => ({ p: o.p, a: o.p[0][0] - S / 2, b: o.p[o.p.length - 1][0] + S / 2, len: o.p.length * S }));
    };
    const at = (l, x) => { const p = l.p; if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; } return p[p.length - 1][1]; };
    const H = find(w, h, (x, y) => y * w + x).filter(l => l.len > w * .06), V = find(h, w, (x, y) => x * w + y).filter(l => l.len >= S * 3); if (H.length < 3 || V.length < 2) return null;
    const all = [...H, ...V], up = all.map((_, i) => i), top = i => up[i] === i ? i : (up[i] = top(up[i])), tol = S * 1.3; for (const [i, a] of H.entries()) for (const [j, b] of V.entries()) { const y = at(a, at(b, (b.a + b.b) / 2)), x = at(b, y); if (x > a.a - tol && x < a.b + tol && y > b.a - tol && y < b.b + tol) up[top(i)] = top(H.length + j); }
    const sets = new Map(); all.forEach((l, i) => { const t = top(i); if (!sets.has(t)) sets.set(t, { H: [], V: [] }); sets.get(t)[i < H.length ? 'H' : 'V'].push(l); });
    const grids = [], gone = []; for (const s of sets.values()) {
      if (s.H.length < 3 || s.V.length < 2) continue; const x0 = Math.min(...s.H.map(l => l.a)), x1 = Math.max(...s.H.map(l => l.b)), y0 = Math.min(...s.V.map(l => l.a)), y1 = Math.max(...s.V.map(l => l.b));
      const some = (v, gap) => v.sort((a, b) => a - b).reduce((o, x) => { if (o.length && x - o[o.length - 1] < gap) return o; o.push(x); return o; }, []), ys = some(s.H.map(l => at(l, (x0 + x1) / 2)), S * .9), xs = some(s.V.map(l => at(l, (y0 + y1) / 2)), S * .9);
      // A table is often open at its sides.
      if (xs[0] - x0 > S * 3) xs.unshift(x0); if (x1 - xs[xs.length - 1] > S * 3) xs.push(x1); if (ys.length < 3 || xs.length < 3) continue; grids.push({ xs: xs.map(Math.round), ys: ys.map(Math.round) }); gone.push([s.H, true], [s.V, false]);
    }
    if (!grids.length) return null; const o = new Uint8ClampedArray(d);
    for (const [list, flat] of gone) for (const l of list) for (let x = Math.max(0, Math.floor(l.a) - 3); x < Math.min(flat ? w : h, l.b + 3); x++) {
      const M = flat ? h : w, id = y => flat ? y * w + x : x * w + y, c = Math.round(at(l, x)); let m = -1; for (let k = 0; k <= 3 && m < 0; k++) for (const y of [c - k, c + k]) if (y >= 0 && y < M && ink[id(y)]) { m = y; break; } if (m < 0) continue;
      let a = m, b = m; while (a > 0 && ink[id(a - 1)] && m - a <= T + 1) a--; while (b + 1 < M && ink[id(b + 1)] && b - m <= T + 1) b++; if (b - a > T + 1) { if (b - a > T * 2) continue; } a = Math.max(0, a - 1); b = Math.min(M - 1, b + 1); const p = id(Math.max(0, a - 2)) * 4, q = id(Math.min(M - 1, b + 2)) * 4, r = L[p / 4] > L[q / 4] ? p : q; for (let y = a; y <= b; y++) { const i = id(y) * 4; for (let k = 0; k < 3; k++) o[i + k] = d[r + k]; }
    }
    return { im: { d: o, w, h }, grids };
  },
  /** The cells that have something written in them. */
  filled(im, g) {
    const { d, w } = im, out = []; for (let r = 0; r + 1 < g.ys.length; r++) for (let c = 0; c + 1 < g.xs.length; c++) { const x0 = g.xs[c] + 4, x1 = g.xs[c + 1] - 4, y0 = g.ys[r] + 4, y1 = g.ys[r + 1] - 4; if (x1 - x0 < 6 || y1 - y0 < 6) continue; let hi = 0, s = 0, n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const v = d[(y * w + x) * 4 + 1]; s += v; n++; if (v > hi) hi = v; } const lim = s / n - 45; let k = 0, a = x1, b = x0, t = y1, e = y0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * w + x) * 4 + 1] < lim) { k++; a = Math.min(a, x); b = Math.max(b, x); t = Math.min(t, y); e = Math.max(e, y); } if (k > 14 && e - t > 5) out.push({ r, c, x0: a, y0: t, x1: b + 1, y1: e + 1 }); } return out;
  },

  /* ================= several photos of one long paper ================= */
  /** Where the next photo begins on the one before. Both are the same width. @returns rows down from the top of the first, or null */
  runOn(A, B) {
    const W = 150, sc = x => { const s = this.small(x, Math.max(W, Math.round(W * x.h / x.w))), P = this.paper(s), t = new Float32Array(s.w * 3), a = new Float32Array(s.w * s.h); for (let y = 0; y < s.h; y++) { this.row(P, y, s.w, t); for (let q = 0; q < s.w; q++) { const v = 1 - this.lum(s.d, (y * s.w + q) * 4) / (t[q * 3] * .299 + t[q * 3 + 1] * .587 + t[q * 3 + 2] * .114); a[y * s.w + q] = v > .1 ? Math.min(1, v) : 0; } } return { a: this.blur(a, s.w, s.h, 1), w: s.w, h: s.h }; }, a = sc(A), b = sc(B), w = Math.min(a.w, b.w); let best = null;
    const test = (o, sx, z, step) => { const n = Math.min(a.h - o, Math.floor(b.h / z)); if (n < 14) return -1; let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0, c = 0; for (let y = 0; y < n; y += step) { const yb = Math.min(b.h - 1, Math.round(y * z)); for (let x = 6; x < w - 6; x += step) { const p = a.a[(y + o) * a.w + x], xb = Math.round((x - w / 2) * z + w / 2) + sx; if (xb < 0 || xb >= b.w) continue; const q = b.a[yb * b.w + xb]; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; c++; } } const va = aa - sa * sa / c, vb = bb - sb * sb / c; return va < c * .0006 || vb < c * .0006 ? -1 : (ab - sa * sb / c) / Math.sqrt(va * vb) * Math.min(1, .9 + n / a.h * .3); };
    for (let o = Math.round(a.h * .04); o < a.h - 14; o++) for (const sx of [-3, 0, 3]) { const s = test(o, sx, 1, 2); if (!best || s > best.s) best = { s, o, sx, z: 1 }; } if (!best) return null;
    for (const z of [.95, .965, .98, 1, 1.02, 1.035, 1.05]) for (let o = Math.max(0, best.o - 5); o <= Math.min(a.h - 14, best.o + 5); o++) for (let sx = best.sx - 3; sx <= best.sx + 3; sx++) { const s = test(o, sx, z, 1); if (s > (best.f ?? -1)) Object.assign(best, { f: s, fo: o, fx: sx, fz: z }); }
    return best.f > .42 ? { y: best.fo / a.h, x: best.fx / w, z: best.fz, sure: +best.f.toFixed(2) } : null;
  },

  /* ================= several prints on one table ================= */
  /** Each print lying on a plain background. @returns corners of each, in reading order */
  prints(im) {
    const s = this.small(im, 460), { d, w, h } = s, rim = [[], [], []]; for (let x = 0; x < w; x += 2) for (const y of [1, 3, h - 2, h - 4]) for (let c = 0; c < 3; c++) rim[c].push(d[(y * w + x) * 4 + c]); for (let y = 0; y < h; y += 2) for (const x of [1, 3, w - 2, w - 4]) for (let c = 0; c < 3; c++) rim[c].push(d[(y * w + x) * 4 + c]);
    const back = rim.map(a => a.sort((x, y) => x - y)[a.length >> 1]), a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) { const p = i * 4, r = d[p] - back[0], g = d[p + 1] - back[1], b = d[p + 2] - back[2], l = (r + g + b) / 3, k = Math.max(Math.abs(r - l), Math.abs(g - l), Math.abs(b - l)); a[i] = Math.abs(l) > 34 || k > 17 ? 1 : 0; }
    const m = this.reach(this.reach(this.reach(this.reach(a, w, h, 1, false), w, h, 1, true), w, h, 2, true), w, h, 2, false), on = new Uint8Array(w * h), out = []; for (let i = 0; i < on.length; i++) on[i] = m[i] ? 1 : 0;
    this.pieces(on, w, h, ({ p, x0, x1, y0, y1 }) => {
      if (p.length < w * h * .012 || (x0 <= 1 && x1 >= w - 2 && y0 <= 1 && y1 >= h - 2)) return; const lo = new Map(); for (const i of p) { const y = Math.floor(i / w), x = i - y * w, r = lo.get(y); if (!r) lo.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; } } const pts = []; for (const [y, [l, r]] of lo) pts.push([l, y], [l, y + 1], [r + 1, y], [r + 1, y + 1]); const H = this.hull(pts); let best = null;
      for (let i = 0; i < H.length; i++) { const u = H[i], v = H[(i + 1) % H.length], L = Math.hypot(v[0] - u[0], v[1] - u[1]); if (L < 3) continue; const c = (v[0] - u[0]) / L, n = (v[1] - u[1]) / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, y] of H) { const e = x * c + y * n, f = -x * n + y * c; a0 = Math.min(a0, e); a1 = Math.max(a1, e); b0 = Math.min(b0, f); b1 = Math.max(b1, f); } const size = (a1 - a0) * (b1 - b0); if (!best || size < best.size) best = { size, q: [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([e, f]) => [e * c - f * n, e * n + f * c]) }; }
      if (!best || p.length / best.size < .7) return; let q = best.q; const at = q.reduce((k, c, i) => c[0] + c[1] < q[k][0] + q[k][1] ? i : k, 0); q = [0, 1, 2, 3].map(i => q[(at + i) % 4]); const W = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), T = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]); if (Math.max(W, T) / Math.min(W, T) > 5) return; out.push(q.map(([x, y]) => [Math.max(0, Math.min(1, x / w)), Math.max(0, Math.min(1, y / h))]));
    });
    const mid = q => [q.reduce((n, c) => n + c[0], 0) / 4, q.reduce((n, c) => n + c[1], 0) / 4]; return out.sort((a, b) => { const p = mid(a), q = mid(b); return Math.abs(p[1] - q[1]) > .12 ? p[1] - q[1] : p[0] - q[0]; });
  },
  hull(p) { p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const s = []; for (const q of l) { while (s.length > 1 && x(s[s.length - 2], s[s.length - 1], q) <= 0) s.pop(); s.push(q); } s.pop(); return s; }; return [...half(p), ...half(p.reverse())]; },

  /* ================= the whole of it, for one page ================= */
  /**
   * @param o { q corners or null, r width for height, side longest side, turn, look, more, flat, fingers, marks, halves: { x }, only: 0 or 1 }
   * @returns [{ im, note }]: one page, or two for an open book
   */
  page(im, o) {
    const long = (r, side) => r > 1 ? [side, Math.max(1, Math.round(side / r))] : [Math.max(1, Math.round(side * r)), side], done = [];
    if (o.q) { const P = o.q.map(([x, y]) => [x * im.w, y * im.h]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), most = Math.max(len(P[0], P[1]), len(P[2], P[3]), len(P[0], P[3]), len(P[1], P[2])), [W, H] = long(o.r || this.ratio(o.q, im.w, im.h), Math.round(Math.min(o.side || 2600, Math.max(700, most * 1.04)))); const t = .0028, q = [[t, t], [1 - t, t], [1 - t, 1 - t], [t, 1 - t]].map(([u, v]) => this.spot(o.q, u, v)); im = this.warp(im, q, W, H); } else if (Math.max(im.w, im.h) > (o.side || 2600)) im = this.small(im, o.side || 2600);
    im = this.turn(im, o.turn || 0); let parts = [im]; if (o.halves) { const f = o.halves.x ?? this.fold(im)?.x ?? .5; parts = [this.part(im, 0, f), this.part(im, f, 1)]; if (o.only !== undefined) parts = [parts[o.only]]; }
    for (let p of parts) {
      const note = { sharp: this.sharp(p) }, white = /^(clean|grey|bw|board)$/.test(o.look); if (o.fingers) { const m = this.fingers(p); if (m) { this.fill(p, m, this.paper(p, m)); note.fingers = m.n; } }
      if (o.flat) { const b = this.bend(p); if (b && b.most > .006 && b.sure > .45) { p = this.flat(p, b); note.bent = b.most; } }
      if (o.marks) { this.light(p, 'clean', o.more || 0); p = this.unmark(p, o.marks); note.gone = p.gone; if (o.look === 'grey' || o.look === 'bw') this.light(p, o.look, 0); } else this.light(p, o.look || 'photo', o.more || 0); if (white && o.q) this.rim(p); if (o.look && o.look !== 'photo' && o.look !== 'bw') this.crisp(p, .4); done.push({ im: p, note });
    }
    return done;
  }
};

/* In a worker: { id, do: name, im, args } → { id, ok }. */
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const send = r => { const move = []; const put = x => { if (!x || typeof x !== 'object') return; if (x.d instanceof Uint8ClampedArray) { if (!move.includes(x.d.buffer)) move.push(x.d.buffer); } else Object.values(x).forEach(put); }; put(r.ok); self.postMessage(r, move); };
  self.onmessage = e => { const { id, act, args } = e.data; try { send({ id, ok: ScanWork[act](...args) }); } catch (err) { self.postMessage({ id, err: err.message || 'That did not work' }); } };
}
