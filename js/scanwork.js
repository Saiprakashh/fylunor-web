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
  parts(f, g, S = 7) {
    const [W, H] = this.FACE, B = 26, X0 = 10, Y0 = 7, all = []; for (let by = Y0; by + B <= H - Y0; by += B) for (let bx = X0; bx + B <= W - X0; bx += B) {
      let a = 0, aa = 0; for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const u = f[y * W + x]; a += u; aa += u * u; } const n = B * B, va = aa - a * a / n, one = (dx, dy) => { let b = 0, ab = 0, bb = 0; for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const v = g[(y + dy) * W + x + dx]; b += v; ab += f[y * W + x] * v; bb += v * v; } return [(ab - a * b / n), bb - b * b / n]; };
      let top = -1, most = 0; for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) { if (bx + dx < 0 || by + dy < 0 || bx + dx + B > W || by + dy + B > H) continue; const [ab, vb] = one(dx, dy); if (vb > most) most = vb; const c = ab / Math.sqrt(Math.max(n * 6, va) * Math.max(n * 6, vb)); if (c > top) top = c; } const ink = Math.max(va, most) / n; if (ink > 12) all.push(top);
    }
    return all;
  },
  alike(f, g) { const all = this.parts(f, g); return all.length < 3 ? null /* too little on it to tell */ : all.reduce((s, x) => s + x, 0) / all.length; },
  /** Is this sheet one of those? The line lies between what the same sheet gives from other sides (.58 to .77) and what other sheets give (.59 at most, also forms with the same print). */
  same(f, g) { const all = this.parts(f, g).sort((a, b) => a - b); return all.length > 5 && all[all.length * .3 | 0] >= .77; }, // finished pages, straight and clean: two copies of one form differ where they were filled in, so the weaker third decides (.78 and more against .73)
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
    /* And it is not the table: past its outer edge comes another colour, and inside its inner edge too. */
    const hue = (a, b, nx, ny, bow, off) => { const v = [[], [], []], L = len(a, b); for (let k = 0; k < 24; k++) { const t = .06 + .88 * k / 23, o = bow * L * 4 * t * (1 - t) + off, x = Math.round(a[0] + (b[0] - a[0]) * t + nx * o), y = Math.round(a[1] + (b[1] - a[1]) * t + ny * o); if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) v[c].push(D[i + c]); } return v[0].length > 9 ? v.map(s => s.sort((p, r) => p - r)[s.length >> 1]) : null; };
    const apart = (p, r) => p && r ? Math.abs(p[0] - r[0]) + Math.abs(p[1] - r[1]) + Math.abs(p[2] - r[2]) : 0;
    const dusk = (p, r) => { if (!p || !r) return true; const a = p[0] * .3 + p[1] * .59 + p[2] * .11 + 4, b = r[0] * .3 + r[1] * .59 + r[2] * .11 + 4; return a < b && a > b * .35 && Math.hypot(...p.map((v, c) => v / a - r[c] / b)) < .18; }; // the same colour, only darker: a shadow
    const band = (a, b, p, r, bow) => { const L = len(p, r), nx = -(r[1] - p[1]) / L, ny = (r[0] - p[0]) / L, deep = Math.min(len(a, p), len(b, r)), s = Math.sign((a[0] - p[0]) * nx + (a[1] - p[1]) * ny) || 1, step = Math.max(6 * w / 600, 5), I = hue(p, r, nx, ny, bow, s * Math.min(deep * .5, step * 2)), O1 = hue(p, r, nx, ny, bow, -s * step * 1.3), O2 = hue(p, r, nx, ny, bow, -s * step * 2.6), N = hue(a, b, nx, ny, 0, s * step * 3); return deep > step * 2 && !dusk(I, O1) && !dusk(I, O2 || O1) && apart(I, O1) > 58 && (!O2 || apart(I, O2) > 58) && apart(I, N) > 60; };
    let P = q.map(([x, y]) => [x * w, y * h]); const done = new Set();
    for (let round = 0; round < 4; round++) {
      // First a straight outer edge is looked for; when there is none, one that bows, as on a curled sheet.
      let best = null; for (const bows of [[0], [-.03, -.022, -.014, -.007, .007, .014, .022, .03]]) { if (best && best.v >= 1.45) break; const bowed = bows.length > 1, jump = bowed ? 2 : 1; for (let s = 0; s < 4; s++) {
        if (done.has(s)) continue; const a = P[s], b = P[(s + 1) % 4], c = P[(s + 2) % 4], d = P[(s + 3) % 4], La = len(a, d), Lb = len(b, c), ua = [(a[0] - d[0]) / La, (a[1] - d[1]) / La], ub = [(b[0] - c[0]) / Lb, (b[1] - c[1]) / Lb], N = Math.floor(Math.max(La, Lb) * .36 / one), loose = bowed ? Math.max(La, Lb) * .022 : 0; // a curled side leaves its straight line most at the corners
        const run = (p, u) => { const n = [0], k = [0]; let out = 0; for (let i = 1; i <= N; i++) { const x = p[0] + u[0] * i * one, y = p[1] + u[1] * i * one; if (x < 1 || y < 1 || x > w - 2 || y > h - 2) out ||= i; const g = out ? 0 : edge(x, y, -u[1], u[0], Math.round((1 + i * one * .025) + one + loose)); n.push(n[i - 1] + (g ? 1 : 0)); k.push(k[i - 1] + g); } return { n, k, end: out ? out - 1 : N }; }, A = run(a, ua), B = run(b, ub), low = Math.max(4, Math.floor(6 / 1));
        for (let i = low; i <= A.end; i += jump) { const ca = A.n[i] / i * (.6 + .4 * Math.abs(A.k[i]) / Math.max(1, A.n[i])); if (ca < .55) continue; for (let j = Math.max(low, Math.floor(i * .75) - 3); j <= Math.min(B.end, Math.ceil(i * 1.33) + 3); j += jump) { const cb = B.n[j] / j * (.6 + .4 * Math.abs(B.k[j]) / Math.max(1, B.n[j])); if (cb < .55) continue;
          const x0 = a[0] + ua[0] * i * one, y0 = a[1] + ua[1] * i * one, x1 = b[0] + ub[0] * j * one, y1 = b[1] + ub[1] * j * one, L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; for (const bow of bows) { let hit = 0, way = 0; for (let k = 0; k < 28; k++) { const t = .03 + .94 * k / 27, o = bow * L * 4 * t * (1 - t), g = edge(x0 + (x1 - x0) * t + nx * o, y0 + (y1 - y0) * t + ny * o, nx, ny, 1 + jump >> 1 || 1); if (g) { hit++; way += g; } if (k === 11 && hit < (bowed ? 8 : 5)) break; }
          const side = hit / 28 * (.6 + .4 * Math.abs(way) / Math.max(1, hit)); if (side < (bowed ? .8 : .6)) continue; const v = Math.min(ca, cb) * .6 + (ca + cb) * .2 + side; if ((!best || v > best.v) && even(a, b, [x0, y0], [x1, y1]) && (!bowed || band(a, b, [x0, y0], [x1, y1], bow))) best = { v, s, x0, y0, x1, y1 }; } } }
      } }
      if (!best || best.v < 1.45) break; const Q = P.slice(); Q[best.s] = [best.x0, best.y0]; Q[(best.s + 1) % 4] = [best.x1, best.y1]; if (!this.fair(Q)) { done.add(best.s); continue; } P = Q; done.add(best.s);
    }
    return done.size ? P.map(([x, y]) => [Math.max(0, Math.min(1, x / w)), Math.max(0, Math.min(1, y / h))]) : q;
  },
  /**
   * White paper on a white table: the print is wiped away, the light made even and what little is left of the sheet's edge made strong.
   * Only looked at when nothing is found the plain way.
   */
  pale(im, shade = false) {
    const s = this.small(im, 300), { w, h, d } = s, n = w * h, r = Math.max(3, Math.round(Math.max(w, h) / 80)); let L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = this.lum(d, i * 4); L = this.reach(this.reach(L, w, h, r, true), w, h, r, false); if (shade && !(L = this.unshade(L, w, h))) return null;
    const soft = (a, k) => this.mean(a, w, h, k);
    const fine = soft(L, 1), wide = soft(L, Math.round(Math.max(w, h) / (shade ? 18 : 9))), o = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const v = 150 + (fine[i] / Math.max(12, wide[i]) - 1) * 900; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v; o[i * 4 + 3] = 255; } return { d: o, w, h };
  },
  /** Puts a picture together from its steps: small first, then finer and finer. */
  join(v, w, h) {
    const u = new Float32Array(w * h), W = (w + 1) >> 1, H = (h + 1) >> 1, least = Math.max(w, h) < 48;
    if (!least) { const V = new Float32Array(W * H), c = new Uint8Array(W * H); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y >> 1) * W + (x >> 1); V[k] += v[y * w + x]; c[k]++; } for (let k = 0; k < V.length; k++) V[k] *= 4 / c[k]; const U = this.join(V, W, H); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const fx = Math.max(0, Math.min(W - 1, x / 2 - .25)), fy = Math.max(0, Math.min(H - 1, y / 2 - .25)), a = fx | 0, b = fy | 0, a2 = Math.min(W - 1, a + 1), b2 = Math.min(H - 1, b + 1), p = fx - a, q = fy - b; u[y * w + x] = (U[b * W + a] * (1 - p) + U[b * W + a2] * p) * (1 - q) + (U[b2 * W + a] * (1 - p) + U[b2 * W + a2] * p) * q; } }
    const k = least ? 1.85 : 1.75; for (let go = least ? 90 : 36; go; go--) for (let odd = 0; odd < 2; odd++) for (let y = 0; y < h; y++) for (let x = (y + odd) & 1; x < w; x += 2) { const i = y * w + x; let t = 0, c = 0; if (x) { t += u[i - 1]; c++; } if (x < w - 1) { t += u[i + 1]; c++; } if (y) { t += u[i - w]; c++; } if (y < h - 1) { t += u[i + w]; c++; } u[i] += k * ((t - v[i]) / c - u[i]); } return u;
  },
  /** The usual value round every dot, k to each side. */
  mean(a, w, h, k) { const n = w * h; const t = new Float32Array(n), o = new Float32Array(n); for (let y = 0; y < h; y++) { let sum = 0, c = 0; for (let x = -k; x < w; x++) { if (x + k < w) { sum += a[y * w + x + k]; c++; } if (x - k - 1 >= 0) { sum -= a[y * w + x - k - 1]; c--; } if (x >= 0) t[y * w + x] = sum / c; } } for (let x = 0; x < w; x++) { let sum = 0, c = 0; for (let y = -k; y < h; y++) { if (y + k < h) { sum += t[(y + k) * w + x]; c++; } if (y - k - 1 >= 0) { sum -= t[(y - k - 1) * w + x]; c--; } if (y >= 0) o[y * w + x] = sum / c; } } return o; },
  /**
   * The shadow of a hand or a phone darkens paper and table alike, by far more than the two differ. So the big steps of light are taken out and only the
   * small ones stay, and the picture is put together again from those.
   */
  unshade(L, w, h) {
    const n = w * h, G = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n), big = new Uint8Array(n), lim = .05; let many = 0; for (let i = 0; i < n; i++) G[i] = Math.log(Math.max(6, L[i]));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1) gx[i] = G[i + 1] - G[i]; if (y < h - 1) gy[i] = G[i + w] - G[i]; } for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (Math.hypot(G[i + 2] - G[i - 2], G[i + 2 * w] - G[i - 2 * w]) > lim * 2.4) { big[i] = 1; many++; } } // A soft shadow has no step: it is dark on one side and light on the other, a good way apart.
    let slow = 0; const S = 18; for (let y = S; y < h - S; y += 2) for (let x = S; x < w - S; x += 2) { const i = y * w + x; if (Math.hypot(G[i + S] - G[i - S], G[i + S * w] - G[i - S * w]) > .2) slow++; } if (many > n * .12) return null; const soft = many < n * .009; // steps everywhere are a pattern if (soft && slow * 4 < n * .05) return null; // there is no shadow
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!soft && (big[i] || big[i - 1] || big[i + 1] || big[i - w] || big[i + w])) gx[i] = gy[i] = 0; }
    if (soft) { const mx = this.mean(gx, w, h, 7), my = this.mean(gy, w, h, 7); for (let i = 0; i < n; i++) if (Math.hypot(mx[i], my[i]) > .0055) gx[i] = gy[i] = 0; } // the strip where the light changes little by little
    const v = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; v[i] = gx[i] - (x ? gx[i - 1] : 0) + gy[i] - (y ? gy[i - w] : 0); }
    const u = this.join(v, w, h);
    let mid = 0; for (let i = 0; i < n; i++) mid += u[i]; mid /= n; for (let i = 0; i < n; i++) u[i] = 170 * Math.exp(Math.max(-1, Math.min(1, u[i] - mid))); return u;
  },
  /** @returns what `rough` gives, or null: a pale sheet has to fill a good part of the picture and to be shaped like paper */
  faint(im, not = [], shade = false) { const p = this.pale(im, shade), f = p && this.rough(p, not); if (!f || f.rims || f.score < (shade ? .85 : .9)) return null; const a = this.area(f.q); return a > .16 && a < .97 ? { ...f, pale: true, shade } : null; },
  /** The plain way first, then with the shadow of a hand taken out. */
  dim(im, not = []) { return this.faint(im, not) || this.faint(im, not, true); },
  /**
   * A sheet on a patterned cloth. The squares of the cloth have edges as strong as the sheet's, and lines are found everywhere. But a sheet is calm once
   * its print is wiped away, and the cloth is not: so the calm part is looked for, and the four sides round it.
   * @returns four corners, or null when what lies round the sheet is not busy all over
   */
  busy(im) {
    const s = this.small(im, 300), { w, h, d } = s, n = w * h, r = Math.max(3, Math.round(Math.max(w, h) / 75)), hot = new Float32Array(n);
    for (let c = 0; c < 3; c++) { let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + c]; const p = this.blur(this.reach(this.reach(a, w, h, r, true), w, h, r, false), w, h, 1), q = this.blur(this.reach(this.reach(a, w, h, r, false), w, h, r, true), w, h, 1); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, g = Math.min(Math.abs(p[i + 1] - p[i - 1]) + Math.abs(p[i + w] - p[i - w]), Math.abs(q[i + 1] - q[i - 1]) + Math.abs(q[i + w] - q[i - w])); if (g > hot[i]) hot[i] = g; } } // dark print is wiped in the one, bright print in the other: a real edge is in both
    for (const D of [3, 5, 7, 11]) {
      const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = hot[i] > 13 ? 1 : 0; const wide = this.reach(m, w, h, D, true), calm = new Uint8Array(n); for (let y = D; y < h - D; y++) for (let x = D; x < w - D; x++) if (!wide[y * w + x]) calm[y * w + x] = 1;
      const pts = [], seen = new Uint8Array(n), stack = []; let all = 0; for (let i = 0; i < n; i++) { if (!calm[i] || seen[i]) continue; const one = [i]; stack.push(i); seen[i] = 1; while (stack.length) { const p = stack.pop(); for (const q of [p - 1, p + 1, p - w, p + w]) if (calm[q] && !seen[q]) { seen[q] = 1; stack.push(q); one.push(q); } } if (one.length < 50) continue; all += one.length; for (const p of one) if (!calm[p - 1] || !calm[p + 1] || !calm[p - w] || !calm[p + w]) pts.push([p % w, p / w | 0]); }
      if (all < n * .06) continue; let H = this.hull(pts); if (H.length < 4) continue; const cross = (a, b, c, e) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = e[0] - c[0], y2 = e[1] - c[1], z = x1 * y2 - y1 * x2; if (Math.abs(z) < 1e-6) return null; const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / z; return t < 1 ? null : [a[0] + x1 * t, a[1] + y1 * t]; };
      // One side after another is left out, always the one that adds least, until four are left.
      while (H.length > 4) { let best = null; for (let i = 0; i < H.length; i++) { const N = H.length, a = H[(i + N - 1) % N], b = H[i], c = H[(i + 1) % N], e = H[(i + 2) % N], p = cross(a, b, e, c); if (!p) continue; const more = Math.abs((b[0] - p[0]) * (c[1] - p[1]) - (b[1] - p[1]) * (c[0] - p[0])) / 2; if (!best || more < best.more) best = { more, i, p }; } if (!best) break; H[best.i] = best.p; H.splice((best.i + 1) % H.length, 1); }
      if (H.length !== 4) continue; let mid = [0, 1].map(k => H.reduce((v, p) => v + p[k], 0) / 4); H.sort((a, b) => Math.atan2(a[1] - mid[1], a[0] - mid[0]) - Math.atan2(b[1] - mid[1], b[0] - mid[0])); const first = H.reduce((b, p, i) => (p[0] + p[1] < H[b][0] + H[b][1] ? i : b), 0); H = [...H.slice(first), ...H.slice(0, first)];
      // Each side is then laid along where the calm begins, so that one leak does not push it out.
      let firm = 1; const line = i => { const a = H[i], b = H[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; let pts = []; for (let k = 0; k < 50; k++) { const t = .08 + .84 * k / 49; for (let o = 3; o > -22; o -= .5) { const x = Math.round(a[0] + (b[0] - a[0]) * t + nx * o), y = Math.round(a[1] + (b[1] - a[1]) * t + ny * o); if (x > 0 && y > 0 && x < w && y < h && calm[y * w + x]) { pts.push([t, o]); break; } } }
        let c = 0, m = 0; for (let pass = 0; pass < 4 && pts.length > 12; pass++) { const N = pts.length, sx = pts.reduce((v, p) => v + p[0], 0) / N, sy = pts.reduce((v, p) => v + p[1], 0) / N; let xy = 0, xx = 0; for (const p of pts) { xy += (p[0] - sx) * (p[1] - sy); xx += (p[0] - sx) ** 2; } m = xx ? xy / xx : 0; c = sy - m * sx; const off = pts.map(p => Math.abs(p[1] - c - m * p[0])), lim = Math.max(1.5, off.slice().sort((x, y) => x - y)[N * .75 | 0] * 1.5); pts = pts.filter((_, i) => off[i] <= lim); }
        firm = Math.min(firm, pts.length / 50); const u = c + D + 1, v = c + m + D + 1; return [[a[0] + nx * u, a[1] + ny * u], [b[0] + nx * v, b[1] + ny * v]]; }, meet = ([a, b], [c, e]) => { const z = (a[0] - b[0]) * (c[1] - e[1]) - (a[1] - b[1]) * (c[0] - e[0]); if (Math.abs(z) < 1e-6) return null; const u = a[0] * b[1] - a[1] * b[0], v = c[0] * e[1] - c[1] * e[0]; return [(u * (c[0] - e[0]) - (a[0] - b[0]) * v) / z, (u * (c[1] - e[1]) - (a[1] - b[1]) * v) / z]; }, S = [0, 1, 2, 3].map(line); if (firm < .5) continue; const Q = [0, 1, 2, 3].map(i => meet(S[(i + 3) % 4], S[i]));
      if (Q.some(p => !p || p[0] < -w * .03 || p[1] < -h * .03 || p[0] > w * 1.03 || p[1] > h * 1.03) || !this.fair(Q)) continue; const area = this.area(Q) / n; if (area < .1 || area > .94) continue; // A pattern has to be there, and well away from the sheet: its shadow, or the grain of a board, is none.
      let out = 0, loud = 0, off = 0, marks = 0; for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) if (!this.within([x, y], Q, 2)) { const i = y * w + x, inn = x >= D && y >= D && x < w - D && y < h - D; if (inn) { out++; if (wide[i]) loud++; } if (!this.within([x, y], Q, 12)) { off++; if (m[i]) marks++; } } const near = area > .7 && off * 4 < n * .03; if (near ? out < 20 || loud / out < .93 || Q.some(([x, y]) => x < w * .012 || y < h * .012 || x > w * .988 || y > h * .988) : out < 40 || loud / out < .93 || off * 4 < n * .03 || marks / off < .22) continue; if (all < this.area(H) * .5) continue; const lim = v => Math.max(0, Math.min(1, v));
      const got = Q.map(([x, y]) => [lim((x + .5) / w), lim((y + .5) / h)]); got.near = near; return got;
    } return null;
  },
  /** On a busy cloth the calm part is trusted, unless the lines agree with it or go round it: a printed band is not in the calm part. */
  calmer(f, b) { if (!f) return !b.near; const q = f.q; if (b.near) return this.area(q) < this.area(b) * .88 && q.every(p => this.within(p, b, .03)); /* held so close that no cloth is seen: only when the lines took a part of it */ if (Math.max(...q.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))) < .035) return false; return !(f.score > .95 && !f.rims && this.area(q) < this.area(b) * 1.5 && b.every(p => this.within(p, q, .03))); },
  /** The sheet as it is shown live: bands and all. */
  find(im, not = [], card = false) {
    if (!card && !not.length) {
      im = this.small(im, 300); const e = this.slopes(im, Math.max(3, Math.round(Math.max(im.w, im.h) / 75))), f = this.rough(im, not, card, e), weak = !f || f.score < .86, b = weak || this.stir(im, e, f.q) ? this.busy(im) : null; if (b && weak && this.calmer(f, b)) return { q: b, score: Math.max(1, f?.score || 0), busy: true };
      const got = this.seek(im, not, card, e, f); return b && this.calmer(got, b) ? { q: b, score: Math.max(1, got?.score || 0), busy: true } : got;
    } return this.seek(im, not, card);
  },
  /** @returns whether something goes on outside these four corners, more than a plain table shows */
  stir(im, e, q) { const { w, h } = im, Q = q.map(([x, y]) => [x * w, y * h]); let off = 0, marks = 0; for (let y = 2; y < h - 2; y += 3) for (let x = 2; x < w - 2; x += 3) if (!this.within([x, y], Q, 10)) { off++; if (e.mag[y * w + x] > 13) marks++; } return off < 60 || marks / off > .12; },
  seek(im, not = [], card = false, e = null, f = null) {
    im = this.small(im, 300); if (!e) { e = this.slopes(im, Math.max(3, Math.round(Math.max(im.w, im.h) / 75))); f = this.rough(im, not, card, e); } if (!card && (!f || f.score < .86)) { const p = this.dim(im, not); if (p && (!f || (p.score > f.score && this.area(p.q) > this.area(f.q) * .8))) return p; } return !f || card ? f : { ...f, q: this.outer(im, this.whole(im, f.q, e), e, im) };
  },
  /** The sheet of paper in a picture of about 300 dots. @returns { q, score } or null */
  rough(im, not = [], card = false, e = null, inn = null) {
    im = this.small(im, 300); const { w, h } = im; e ||= this.slopes(im, Math.max(3, Math.round(Math.max(w, h) / 75))); const { mag, dx, dy } = e, sorted = Float32Array.from(mag).sort(), T = Math.max(14, Math.min(70, sorted[Math.floor(sorted.length * .9)] * .8));
    const AN = 90, R = Math.ceil(Math.hypot(w, h)), was = inn && this.sums?.e === e ? this.sums.acc : null, acc = was || new Float32Array(AN * (2 * R + 1)), cos = [], sin = []; for (let a = 0; a < AN; a++) { cos.push(Math.cos(a * Math.PI / AN)); sin.push(Math.sin(a * Math.PI / AN)); }
    if (!was) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, m = mag[i]; if (m < T) continue; const a0 = Math.round(Math.atan2(dy[i], dx[i]) * AN / Math.PI), v = Math.min(m, 160) ** .5; for (let k = -3; k <= 3; k++) { const a = ((a0 + k) % AN + AN) % AN; acc[a * (2 * R + 1) + Math.round(x * cos[a] + y * sin[a]) + R] += v * (1 - Math.abs(k) * .18); } }
    this.sums = { e, acc }; // looked at a second time for a larger sheet round this one
    // The strongest lines, some that run up and some that run across.
    const S = 2 * R + 1, up = [], over = [], take = (list, ok, n) => { const a2 = Float32Array.from(acc); for (let t = 0; t < n; t++) { let best = 0, at = -1; for (let a = 0; a < AN; a++) if (ok(a)) for (let r = 0; r < S; r++) { const v = a2[a * S + r]; if (v > best) { best = v; at = a * S + r; } } if (at < 0 || best < T * .4) break; const a = Math.floor(at / S), r = at % S; if (!not.some(l => { const p = [l[0] * w, l[1] * h], q = [l[2] * w, l[3] * h], o = ([x, y]) => Math.abs(x * cos[a] + y * sin[a] - (r - R)); return o(p) < 14 && o(q) < 14; })) list.push({ a, r: r - R, v: best }); for (let k = -5; k <= 5; k++) { const b = (a + k + AN) % AN, flip = a + k < 0 || a + k >= AN; for (let j = -5; j <= 5; j++) { const q = (flip ? 2 * R - r : r) + j; if (q >= 0 && q < S) a2[b * S + q] = 0; } } } };
    take(up, a => a < 28 || a > 62, inn ? 14 : 9); take(over, a => a > 17 && a < 73, inn ? 14 : 9); const core = inn && inn.map(([x, y]) => [x * w, y * h]), least = inn ? this.area(core) * 1.06 : 0; if (inn) for (const list of [up, over]) for (let i = list.length - 1; i >= 0; i--) { const v = core.map(([x, y]) => x * cos[list[i].a] + y * sin[list[i].a] - list[i].r); if (Math.min(...v) < -4 && Math.max(...v) > 4) list.splice(i, 1); } /* a line through this sheet is no side of a larger one */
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
      const area = this.area(q) / (w * h); if (area < .09 || !this.fair(q)) continue; if (inn && (rims || area * w * h < least || !core.every(p => this.within(p, q, 3)))) continue; const sides = [side(U, q[0], q[1], L, RR), side(RR, q[1], q[2], U, D), side(D, q[2], q[3], L, RR), side(L, q[3], q[0], U, D)], low = Math.min(...sides); if (low < (inn ? .5 : .4)) continue;
      const score = sides.reduce((a, b) => a + b, 0) / 4 * .62 + low * .3 + Math.sqrt(area) * .2 - rims * .03; if (inn) { const all = score + Math.sqrt(area) * .6; if (score > .8 && (!best || all > best.all)) best = { q, score, all, rims }; continue; } if (best && score + (card ? .35 : .17) <= best.score) continue; const near = card ? (r => Math.min(Math.abs(Math.log(r / 1.586)), Math.abs(Math.log(r * 1.586))))((Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]))) : 0, all = score + (card ? like(q) * .4 + Math.max(0, .2 - near) * 1.4 : like(q)); if (!best || all > best.score) best = { q, score: all, rims };
    }
    if (!best || best.score < .69) return null; const lim = v => Math.max(0, Math.min(1, v)); return { q: best.q.map(([x, y]) => [lim((x + .5) / w), lim((y + .5) / h)]), score: +best.score.toFixed(3), rims: best.rims };
  },
  within: ([x, y], q, by = 0) => q.every((a, i) => { const b = q[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / L > -by; }),
  /** Where a place in the photo is on a sheet, 0 to 1 across and down. */
  onto(q) { const A = [], b = []; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => { const [x, y] = q[i]; A.push([x, y, 1, 0, 0, 0, -x * u, -y * u]); b.push(u); A.push([0, 0, 0, x, y, 1, -x * v, -y * v]); b.push(v); }); const m = this.solve(A, b); return m && (([x, y]) => { const k = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / k, (m[3] * x + m[4] * y + m[5]) / k]; }); },
  /**
   * A light panel, a block of words or a white middle printed on a dark or coloured page has the shape of a sheet too. What is printed lies exactly
   * straight on its page and a loose sheet on another one hardly ever does. So a larger sheet round this one is only believed when this one lies
   * straight in it, and is a panel in its middle, or of the same colour as what is round it.
   */
  outer(im, q, e, tiny = null, go = 0) {
    const { w, h, d } = im, small = tiny || this.small(im, 300), f = this.rough(small, [], false, small === im ? e : (this.sums?.e?.w === small.w && this.sums.e.h === small.h ? this.sums.e : null), q); if (f && f.score > .82) {
      const Q = this.exact(im, f.q, e).q, to = this.onto(Q); if (to) {
        const P = q.map(to), skew = Math.max(Math.abs(P[0][1] - P[1][1]), Math.abs(P[3][1] - P[2][1]), Math.abs(P[0][0] - P[3][0]), Math.abs(P[1][0] - P[2][0])), l = (P[0][0] + P[3][0]) / 2, r = 1 - (P[1][0] + P[2][0]) / 2, t = (P[0][1] + P[1][1]) / 2, b = 1 - (P[2][1] + P[3][1]) / 2, near = 3.4 / Math.max(w, h), same = this.alikeRound(im, Q, P);
        if (skew < (same ? .05 : .012 + near) && (same || (Math.min(l, r, t, b) > .03 && Math.abs(l - r) < .02 + near))) return same && go < 2 ? this.outer(im, Q, e, small, go + 1) : Q;
      }
    }
    return Math.max(w, h) > 400 && this.frame(im, q, this.slopes(im, 0)) || q;
  },
  /** The usual colour of some places on a sheet. */
  usual(im, Q, spots) { const v = [[], [], []]; for (const [a, b] of spots) { const [x, y] = this.spot(Q, a, b), X = Math.round(x * im.w), Y = Math.round(y * im.h); if (X < 0 || Y < 0 || X >= im.w || Y >= im.h) continue; const i = (Y * im.w + X) * 4; for (let c = 0; c < 3; c++) v[c].push(im.d[i + c]); } return v[0].length > 5 ? v.map(s => s.sort((a, b) => a - b)[s.length >> 1]) : null; },
  /** Is the paper just inside that shape the same as just outside it? Then it is a block of words and no sheet. */
  alikeRound(im, Q, P) {
    const u0 = Math.max(P[0][0], P[3][0]), u1 = Math.min(P[1][0], P[2][0]), v0 = Math.max(P[0][1], P[1][1]), v1 = Math.min(P[2][1], P[3][1]), a = [], b = [], m = .02; for (let i = 0; i < 90; i++) { const t = (i + .5) / 90; for (const k of [.012, .03, .05]) { a.push([u0 + (u1 - u0) * t, v0 + k], [u0 + (u1 - u0) * t, v1 - k], [u0 + k, v0 + (v1 - v0) * t], [u1 - k, v0 + (v1 - v0) * t]); } for (const [x, y] of [[u0 + (u1 - u0) * t, v0 - m], [u0 + (u1 - u0) * t, v1 + m], [u0 - m, v0 + (v1 - v0) * t], [u1 + m, v0 + (v1 - v0) * t]]) if (x > .006 && x < .994 && y > .006 && y < .994) b.push([x, y]); }
    const A = this.usual(im, Q, a), B = this.usual(im, Q, b); return Boolean(A && B && A.reduce((s, v, c) => s + Math.abs(v - B[c]), 0) < 42);
  },
  /**
   * A narrow coloured line printed right along the edge, all the way round. The first guess can lie on its inner edge, its outer edge or slantwise
   * between the two, so on every side two lines side by side are looked for, and the sides must agree in how wide the strip is and in its colour.
   * The shadow under a sheet goes round it too, but has the colour of the table.
   */
  frame(im, q, e) {
    const { w, h, d } = im, P = q.map(([x, y]) => [x * w, y * h]), size = Math.hypot(P[2][0] - P[0][0], P[2][1] - P[0][1]), far = Math.max(6, Math.round(size * .045)), K = 40, sides = [];
    const mid = v => v.map(s => s.sort((a, b) => a - b)[s.length >> 1]), off = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]), light = c => c[0] * .299 + c[1] * .587 + c[2] * .114 + 1;
    for (let s = 0; s < 4; s++) {
      const a = P[s], b = P[(s + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, hit = new Uint8Array(K * (2 * far + 1)), px = (k, o) => { const t = .05 + .9 * k / (K - 1); return [Math.round(a[0] + (b[0] - a[0]) * t + nx * o), Math.round(a[1] + (b[1] - a[1]) * t + ny * o)]; }; // the normal points out
      for (let k = 0; k < K; k++) { const v = []; for (let o = -far - 1; o <= far + 1; o++) { const [X, Y] = px(k, o), i = Y * w + X; v.push(X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1 ? 0 : Math.abs(e.dx[i] * nx + e.dy[i] * ny)); } for (let o = 1; o <= 2 * far + 1; o++) if (v[o] > 24 && v[o] >= v[o - 1] && v[o] >= v[o + 1]) for (const z of [o - 2, o - 1, o]) if (z >= 0 && z <= 2 * far) hit[k * (2 * far + 1) + z] = 1; }
      const all = []; for (let i = -far; i <= far; i++) for (let j = Math.max(-far, i - 16); j <= Math.min(far, i + 16); j++) { let n = 0; for (let k = 0; k < K; k++) n += hit[k * (2 * far + 1) + Math.round(i + (j - i) * (.05 + .9 * k / (K - 1))) + far]; if (n >= 27) all.push([n, i, j]); }
      all.sort((x, y) => y[0] - x[0]); const lines = []; for (const l of all) { if (lines.length > 6) break; if (!lines.some(m => Math.abs(m[1] - l[1]) + Math.abs(m[2] - l[2]) < 5)) lines.push(l); }
      const tint = (at, step) => { const v = [[], [], []]; for (let k = 0; k < K; k++) { const [X, Y] = px(k, at(.05 + .9 * k / (K - 1)) + step); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const i = (Y * w + X) * 4; for (let c = 0; c < 3; c++) v[c].push(d[i + c]); } return v[0].length > 9 ? mid(v) : null; }, pairs = [];
      for (const u of lines) for (const v of lines) { const g1 = v[1] - u[1], g2 = v[2] - u[2], g = (g1 + g2) / 2; if (g1 < 3 || g2 < 3 || g > far || Math.abs(g1 - g2) > Math.max(2, g * .35)) continue; const R = tint(t => (u[1] + v[1]) / 2 + ((u[2] + v[2]) - (u[1] + v[1])) / 2 * t, 0), O = tint(t => v[1] + (v[2] - v[1]) * t, 5), N = tint(t => u[1] + (u[2] - u[1]) * t, -4); if (!R || !O || !N || off(R, N) < 60) continue; const lr = light(R), lo = light(O), hue = Math.hypot(...R.map((x, c) => x / lr - O[c] / lo)); if (hue < .5 && lr < lo * 1.7 && lr > lo * .4) continue; pairs.push({ n: u[0] + v[0], g, R, end: [v[1], v[2]] }); }
      sides.push({ pairs, lines, tint });
    }
    let best = null; for (const s of sides) for (const p of s.pairs) { let n = 0, miss = 0; const ends = []; for (const z of sides) { let top = null; for (const r of z.pairs) if (off(r.R, p.R) < 75 && Math.abs(r.g - p.g) <= Math.max(2.5, p.g * .4) && (!top || r.n > top.n)) top = r; if (!top) { miss++; for (const l of z.lines) { const R = z.tint(t => l[1] + (l[2] - l[1]) * t, -3); if (R && off(R, p.R) < 75 && (!top || l[0] > top.n)) top = { n: l[0], end: [l[1], l[2]] }; } } if (!top) { miss = 9; break; } n += top.n; ends.push(top.end); } if (miss < 2 && (!best || n > best.n)) best = { n, ends }; }
    if (!best) return null; const { ends } = best;
    return P.map((p, i) => { const a = P[(i + 3) % 4], b = P[(i + 1) % 4], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(p[0] - b[0], p[1] - b[1]), o = ends[i][0], u = ends[(i + 3) % 4][1]; return [Math.max(0, Math.min(1, (p[0] + (p[0] - a[0]) / la * o + (p[0] - b[0]) / lb * u) / w)), Math.max(0, Math.min(1, (p[1] + (p[1] - a[1]) / la * o + (p[1] - b[1]) / lb * u) / h))]; });
  },
  /** Found, checked and placed exactly. A shadow has soft edges and paper has sharp ones, so a side that is soft is looked for again. */
  locate(im, card = false) {
    const got = this.lines(im, card), b = card ? null : this.busy(im); if (!b || !this.calmer(got, b)) return got; const big = this.small(im, 800), e = this.slopes(big, 5), x = this.exact(big, b, e).q, near = Math.max(...x.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))) < .035 ? x : b, o = this.whole(big, near, e); return { q: o === near ? near : this.exact(big, o, e).q, score: Math.max(1, got?.score || 0), busy: true };
  },
  lines(im, card = false) {
    const big = this.small(im, 800), e = this.slopes(big, 5), tiny = this.small(big, 300), not = []; let first = null;
    if (card) { // looked for twice, as a card and as any sheet: of two that fit, the outer one is the card and the other is something printed on it
      const got = [this.rough(tiny, [], true), this.rough(tiny)].filter(Boolean).map(f => ({ ...this.card(big, f.q, e), score: f.score })); if (!got.length) return null; const [a, b] = got.sort((x, y) => this.area(y.q) - this.area(x.q)); return !b || a.v > b.v - .12 ? a : b;
    }
    for (let go = 0; go < 4; go++) {
      const f = this.rough(tiny, not, card); if (!f) break; const x = this.exact(big, f.q, e), soft = x.held.findIndex(v => v < .3), full = q => { const o = this.whole(big, q, e); return this.outer(big, o === q ? q : this.exact(big, o, e).q, e, tiny); }; if (soft < 0) { const p = f.score < .86 && this.dim(big); if (p && p.score > f.score && this.area(p.q) > this.area(f.q) * .8) break; return { q: full(x.q), score: f.score }; } first ||= { q: full(x.q), score: f.score }; const a = f.q[soft], b = f.q[(soft + 1) % 4]; not.push([...a, ...b]);
    }
    if (first && first.score > 1.02) return first;
    const f = this.dim(big); if (!f) return first; const p = this.pale(big, f.shade), x = this.exact(p, f.q, this.slopes(p, 3)); return { q: x.held.every(v => v > .3) ? x.q : f.q, score: f.score, pale: true };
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
  /**
   * Paper is hardly ever straight: a corner curls, a side bows, and a frame with four straight sides cuts words away there. So the sheet is laid flat
   * with a strip of table left round it, and the real edge is followed along each side.
   * @returns [top, right, bottom, left], each with STEPS + 1 distances from the straight side, outwards, as a part of the sheet; or null when all are straight
   */
  STEPS: 16,
  /** The corners put where the bowed sides really meet, and the sides followed from there. @returns { q, e } */
  edges(im, q) {
    let e = this.hug(im, q); if (!e) return { q, e }; const S = this.STEPS, Q = [[-e[3][0], -e[0][0]], [1 + e[1][0], -e[0][S]], [1 + e[1][S], 1 + e[2][S]], [-e[3][S], 1 + e[2][0]]].map(([u, v]) => this.spot(q, u, v).map(x => Math.max(0, Math.min(1, x))));
    if (!this.round(Q) || Q.some((c, i) => Math.hypot(c[0] - q[i][0], c[1] - q[i][1]) > .09)) return { q, e }; e = this.hug(im, Q, .04); if (e) { const near = e.map(a => a.map((v, i) => v - a[0] * (1 - i / S) - a[S] * i / S)); e = near.some(a => Math.max(...a.map(Math.abs)) > .0012) ? near : null; } return { q: Q, e };
  },
  hug(im, q, far = .055) {
    const w0 = im.w, h0 = im.h, P = q.map(([x, y]) => [x * w0, y * h0]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), A = (len(P[0], P[1]) + len(P[3], P[2])) / 2, B = (len(P[0], P[3]) + len(P[1], P[2])) / 2, k = Math.min(1, 820 / Math.max(A, B)), W = Math.round(A * k * (1 + far * 2)), H = Math.round(B * k * (1 + far * 2)); if (Math.min(W, H) < 90) return null;
    const m = far, Q = [[-m, -m], [1 + m, -m], [1 + m, 1 + m], [-m, 1 + m]].map(([u, v]) => this.spot(q, u, v)), s = this.warp(im, Q, W, H), N = 48, out = [], seen = (u, v) => { const [x, y] = this.spot(q, u, v); return x > .004 && y > .004 && x < .996 && y < .996; };
    for (let side = 0; side < 4; side++) {
      const flat = side % 2 === 0, long = flat ? W : H, deep = flat ? H : W, D = Math.round(deep * m / (1 + 2 * m) * 2), at = D / 2, a0 = long * m / (1 + 2 * m), a1 = long - a0, col = [0, 1, 2, 3].map(() => new Float32Array(N * (D + 8))); // depth runs from the table into the sheet
      const px = (a, d) => { const e = side === 0 || side === 3 ? d : deep - 1 - d; return (flat ? e * W + a : a * W + e) * 4; };
      let bare = new Float32Array(long * (D + 8)); for (let d = 0; d < D + 8; d++) for (let a = 0; a < long; a++) bare[d * long + a] = this.lum(s.d, px(a, d)); const wide = Math.max(6, Math.round(Math.max(W, H) / 44)), lit = this.wiped(bare, long, D + 8, wide, -1); bare = this.wiped(bare, long, D + 8, wide); // dark print filled in the one, bright print in the other: an edge is in both
      for (let n = 0; n < N; n++) { const f = Math.round(a0 + (a1 - a0) * n / N), t = Math.max(f + 1, Math.round(a0 + (a1 - a0) * (n + 1) / N)); for (let d = 0; d < D + 8; d++) { let L = 0, C = 0, G = 0, B = 0; for (let a = f; a < t; a++) { const i = px(a, d); L += bare[d * long + a]; B += lit[d * long + a]; C += s.d[i] - s.d[i + 2]; G += s.d[i + 1]; } const o = n * (D + 8) + d; col[0][o] = L / (t - f); col[1][o] = C / (t - f) * .7; col[2][o] = G / (t - f) * .25; col[3][o] = B / (t - f); } }
      const cost = new Float32Array(N * D), sure = new Float32Array(N * D); for (let n = 0; n < N; n++) for (let d = 0; d < D; d++) { let g = 0; if (d > 2) { const o = n * (D + 8) + d, step = c => Math.abs((c[o] + c[o + 1] + c[o + 2] - c[o - 1] - c[o - 2] - c[o - 3]) / 3); g = Math.max(Math.min(step(col[0]), step(col[3])), step(col[1]), step(col[2])); } sure[n * D + d] = g; }
      const top = Array.from({ length: N }, (_, n) => { let v = 0; for (let d = 0; d < D; d++) v = Math.max(v, sure[n * D + d]); return v; }).sort((a, b) => a - b), full = Math.max(10, Math.min(30, top[N >> 1] * .55)); // the outermost clear edge is the paper's, also when a printed line further in is stronger
      for (let n = 0; n < N; n++) for (let d = 0; d < D; d++) { const off = (d - at) / at; cost[n * D + d] = -Math.min(1, sure[n * D + d] / full) + (off > 0 ? .75 * off : -.4 * off); }
      // The cheapest way from one end of the side to the other: strong edges, near the straight side, without jumps.
      const sum = Float32Array.from(cost), from = new Int16Array(N * D); for (let n = 1; n < N; n++) for (let d = 0; d < D; d++) { let best = 1e9, w = 0; for (let j = Math.max(0, d - 4); j <= Math.min(D - 1, d + 4); j++) { const v = sum[(n - 1) * D + j] + Math.abs(j - d) * .11; if (v < best) { best = v; w = j; } } sum[n * D + d] += best; from[n * D + d] = w; }
      let d = 0; for (let j = 1; j < D; j++) if (sum[(N - 1) * D + j] < sum[(N - 1) * D + d]) d = j; const way = []; for (let n = N - 1; n >= 0; n--) { way.push([(n + .5) / N, at - d, sure[n * D + d]]); d = from[n * D + d]; }
      const unit = deep / (1 + 2 * m), good = way.filter(([t, , g]) => g > Math.max(4, full * .22) && (side === 0 ? seen(t, 0) : side === 1 ? seen(1, t) : side === 2 ? seen(t, 1) : seen(0, t))); if (good.length < N * .55) { out.push(null); continue; }
      const c = this.curve(good.map(([t, o, g]) => [t, o / unit, Math.min(g, 40)])); out.push(c && Array.from({ length: this.STEPS + 1 }, (_, i) => { const t = i / this.STEPS, v = c[0] + t * (c[1] + t * (c[2] + t * (c[3] + t * c[4]))); return Math.max(-far, Math.min(far, v)); }));
    }
    if (out.every(o => !o || Math.max(...o.map(Math.abs)) < .0012)) return null; return out.map(o => o || Array(this.STEPS + 1).fill(0));
  },
  /**
   * Rows of numbers that run along a side of the sheet, with the print wiped out of them: print has gaps all along the side and is filled from there.
   * The edge of the paper and its shadow have none, and stay.
   */
  wiped(a, w, h, r, z = 1) {
    const go = (s, z) => { const o = new Float32Array(s.length), q = new Int32Array(w + r + 1); for (let y = 0; y < h; y++) { const at = y * w; let f = 0, b = 0; for (let i = 0; i < w + r; i++) { if (i < w) { const v = s[at + i] * z; while (b > f && s[at + q[b - 1]] * z <= v) b--; q[b++] = i; } if (q[f] < i - 2 * r) f++; if (i >= r) o[at + i - r] = s[at + q[f]]; } } return o; };
    const t = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0, at = y * w; x < w; x++) { const l = at + Math.max(0, x - 1), k = at + Math.min(w - 1, x + 1); t[at + x] = (a[l] + a[at + x] + a[k]) / 3; } return go(go(t, z), -z);
  },
  /** A smooth curve through points, told less and less by those that lie off it. p: [t, value, weight] */
  curve(p) {
    let c = null; for (let go = 0; go < 6; go++) { const n = 5, M = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0); for (const [t, v, w] of p) { const e = c ? Math.abs(v - (c[0] + t * (c[1] + t * (c[2] + t * (c[3] + t * c[4]))))) : 0, k = w * (c ? 1 / (1 + (e / .0025) ** 2) : 1), T = [1, t, t * t, t ** 3, t ** 4]; for (let i = 0; i < n; i++) { b[i] += k * T[i] * v; for (let j = 0; j < n; j++) M[i][j] += k * T[i] * T[j]; } } for (let i = 0; i < n; i++) M[i][i] += [1e-6, 1e-6, .0005, .002, .002][i] * p.length; const s = this.solve(M, b); if (!s) return c; c = s; } return c;
  },
  /** The sheet laid flat, with the bowed sides made straight and everything between them moved along. */
  smooth(im, q, e, W, H) {
    const S = this.STEPS, read = (a, t) => { const x = Math.max(0, Math.min(S, t * S)), i = Math.min(S - 1, x | 0); return a[i] + (a[i + 1] - a[i]) * (x - i); }, o = new Uint8ClampedArray(W * H * 4), { d, w, h } = im, wx = w - 1.001, hy = h - 1.001, G = 16, gw = Math.ceil(W / G) + 1, gh = Math.ceil(h && H / G) + 1, X = new Float32Array(gw * gh), Y = new Float32Array(gw * gh);
    const top = [], low = []; for (let i = 0; i < gw; i++) { const u = i * G / W; top.push(read(e[0], u)); low.push(read(e[2], u)); }
    for (let j = 0; j < gh; j++) { const v = j * G / H, l = read(e[3], v), r = read(e[1], v); for (let i = 0; i < gw; i++) { const u = i * G / W, [x, y] = this.spot(q, u - (1 - u) * l + u * r, v - (1 - v) * top[i] + v * low[i]); X[j * gw + i] = x * w - .5; Y[j * gw + i] = y * h - .5; } }
    for (let y = 0, t = 0; y < H; y++) { const j = y / G | 0, fy = (y + .5) / G - j; for (let x = 0; x < W; x++, t += 4) { const i = x / G | 0, fx = (x + .5) / G - i, a = j * gw + i, b = a + gw, k0 = (1 - fx) * (1 - fy), k1 = fx * (1 - fy), k2 = (1 - fx) * fy, k3 = fx * fy; let sx = X[a] * k0 + X[a + 1] * k1 + X[b] * k2 + X[b + 1] * k3, sy = Y[a] * k0 + Y[a + 1] * k1 + Y[b] * k2 + Y[b + 1] * k3; sx = sx < 0 ? 0 : sx > wx ? wx : sx; sy = sy < 0 ? 0 : sy > hy ? hy : sy; const x0 = sx | 0, y0 = sy | 0, ax = sx - x0, ay = sy - y0, p = (y0 * w + x0) * 4, n = p + w * 4, m0 = (1 - ax) * (1 - ay), m1 = ax * (1 - ay), m2 = (1 - ax) * ay, m3 = ax * ay; o[t] = d[p] * m0 + d[p + 4] * m1 + d[n] * m2 + d[n + 4] * m3; o[t + 1] = d[p + 1] * m0 + d[p + 5] * m1 + d[n + 1] * m2 + d[n + 5] * m3; o[t + 2] = d[p + 2] * m0 + d[p + 6] * m1 + d[n + 2] * m2 + d[n + 6] * m3; o[t + 3] = 255; } }
    return { d: o, w: W, h: H };
  },
  /** How wide the real sheet is for its height, seen through a camera. */
  ratio(q, w, h) {
    const P = q.map(([x, y]) => [x * w - w / 2, y * h - h / 2]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), plain = (len(P[0], P[1]) + len(P[3], P[2])) / (len(P[0], P[3]) + len(P[1], P[2])), [m1, m2, m4, m3] = P.map(p => [...p, 1]);
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], k2 = dot(cr(m1, m4), m3) / dot(cr(m2, m4), m3), k3 = dot(cr(m1, m4), m2) / dot(cr(m3, m4), m2), n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
    /* How wide the camera sees can be told from the sheet only when it is tilted both ways. Tilted one way, as a phone mostly is,
       it is taken to see as the main camera of a phone does: without that the sheet would come out too short. */
    const size = Math.max(w, h), usual = (size * .75) ** 2; let f2 = Math.abs(n2[2]) < .06 || Math.abs(n3[2]) < .06 ? usual : -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]); if (!(f2 > (size * .6) ** 2 && f2 < (size * 1.7) ** 2)) f2 = usual;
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
  tidy(r) { let best = null; for (const [n, s] of this.SHEETS) for (const v of [s, 1 / s]) { const o = Math.abs(Math.log(r / v)) * (n === 'a4' ? .75 : 1); if (o < .045 && (!best || o < best.o)) best = { o, r: v, n }; } return best || { r, n: '' }; },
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
  paper(im, skip = null, exact = false) {
    const { d, w, h } = im, B = Math.max(8, Math.round(Math.max(w, h) / 70)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), map = [0, 1, 2].map(() => new Float32Array(bw * bh)), L = new Float32Array(bw * bh), step = Math.max(1, Math.round(B / 9)), dim = exact && this.dark(im);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const v = []; for (let y = j * B, y1 = Math.min(h, y + B); y < y1; y += step) for (let x = i * B, x1 = Math.min(w, x + B); x < x1; x += step) { const p = y * w + x; if (skip && skip.a[Math.min(skip.h - 1, Math.floor(y * skip.h / h)) * skip.w + Math.min(skip.w - 1, Math.floor(x * skip.w / w))]) continue; v.push([this.lum(d, p * 4), p * 4]); } if (v.length < 4) continue; v.sort((a, b) => a[0] - b[0]); const from = Math.floor(v.length * (dim ? .12 : .72)), to = Math.max(from + 1, Math.floor(v.length * (dim ? .4 : .94))); let r = 0, g = 0, b = 0; for (let k = from; k < to; k++) { r += d[v[k][1]]; g += d[v[k][1] + 1]; b += d[v[k][1] + 2]; } const n = to - from, q = j * bw + i; map[0][q] = r / n; map[1][q] = g / n; map[2][q] = b / n; L[q] = map[0][q] * .299 + map[1][q] * .587 + map[2][q] * .114; }
    // A dark picture on the page is not a dark place on the paper: it takes its paper from round about.
    const near = this.reach(L, bw, bh, Math.max(2, Math.round(Math.max(bw, bh) / 9))), ok = new Uint8Array(L.length); const art = new Uint8Array(L.length); // The page is one piece whose colour changes slowly. Behind a sharp edge lies either shade, which keeps the colour of the paper, or a picture, which does not.
    const hue = i => [map[0][i] / (L[i] || 1), map[2][i] / (L[i] || 1)], off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), H = Array.from(L, (_, i) => hue(i)), of = new Int32Array(L.length), list = [];
    // Along the slanted edge of a picture the paper goes over into it step by step. Such a place belongs to one side or the other, and nothing is reached through it.
    const seam = L.map((l, i) => { const x = i % bw, y = i / bw | 0, T = .1 + 5 / (l || 1); return off(H[x ? i - 1 : i], H[x < bw - 1 ? i + 1 : i]) > T || off(H[y ? i - bw : i], H[y < bh - 1 ? i + bw : i]) > T ? 1 : 0; });
    for (let i = 0; i < L.length; i++) { if (of[i]) continue; const id = list.length + 1, p = [i]; of[i] = id; for (let q = 0; q < p.length; q++) { const a = p[q], x = a % bw; if (seam[a]) continue; for (const b of [x ? a - 1 : -1, x < bw - 1 ? a + 1 : -1, a - bw, a + bw]) if (b >= 0 && b < L.length && !of[b] && Math.abs(L[a] - L[b]) < Math.max(L[a], L[b]) * .15 + 2 && off(H[a], H[b]) < .06 + 4 / (L[a] || 1)) { of[b] = id; p.push(b); } } list.push(p); }
    const one = (p, c) => p.map(i => H[i][c]).sort((a, b) => a - b)[p.length >> 1], worth = p => { if (!exact || p.length < 12) return p.length; const u = [one(p, 0), one(p, 1)], s = p.map(i => off(H[i], u)).sort((a, b) => a - b)[p.length * .85 | 0]; return p.length * (s > .11 ? .15 : 1); }; /* paper is of one colour all over; where the colour itself goes over into another, it is printed so */ const main = list.map(p => [worth(p), p]).reduce((a, b) => b[0] > a[0] ? b : a)[1], mid = c => main.map(i => H[i][c]).sort((a, b) => a - b)[main.length >> 1], tone = [mid(0), mid(1)], odd = list.map(p => p !== main && p.filter(i => off(H[i], tone) > .1 + 6 / (L[i] || 1)).length > p.length * .35); // small patches beside a picture belong to it
    for (let i = 0; i < L.length; i++) ok[i] = L[i] > near[i] * .5 && L[i] > 24 && !odd[of[i] - 1] && !(seam[i] && off(H[i], tone) > .025 + 3 / (L[i] || 1)) ? 1 : 0; for (let i = 0; i < L.length; i++) if (odd[of[i] - 1] && list[of[i] - 1].length > 3) art[i] = 1; if (!ok.includes(1)) ok.fill(1);
    for (let left = bw + bh; left > 0 && ok.includes(0); left--) { const now = Uint8Array.from(ok); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const q = j * bw + i; if (ok[q]) continue; let n = 0; const s = [0, 0, 0]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const X = i + x, Y = j + y; if (X < 0 || Y < 0 || X >= bw || Y >= bh || !ok[Y * bw + X]) continue; n++; for (let c = 0; c < 3; c++) s[c] += map[c][Y * bw + X]; } if (n) { for (let c = 0; c < 3; c++) map[c][q] = s[c] / n; now[q] = 1; } } ok.set(now); }
    let own = null; if (exact) { own = this.own(im, map, L, list, main, ok); if (own.flat) for (let c = 0; c < 3; c++) map[c].fill(own.flat[c]); else if (!dim) for (let c = 0; c < 3; c++) map[c] = this.reach(this.reach(map[c], bw, bh, 2, true), bw, bh, 2, false); /* a tinted box is no shade: it is held against the paper round it */ own.all = own.all || dim || art.reduce((a, b) => a + b, 0) > art.length * .42; }
    return { B, w: bw, h: bh, own, art: art.includes(1) ? this.reach(Float32Array.from(art), bw, bh, 1, true) : null, m: map.map(a => this.blur(a, bw, bh, 1)) };
  },
  /** Is the page itself dark, with light words on it? */
  dark(im) { const v = []; for (let i = 0, s = Math.max(1, Math.floor(im.w * im.h / 6000)); i < im.w * im.h; i += s) v.push(this.lum(im.d, i * 4)); v.sort((a, b) => a - b); const at = u => v[v.length * u | 0], mid = at(.5); return mid < 130 && at(.97) - mid > 45 && at(.97) - mid > (mid - at(.03)) * 1.5; },
  /**
   * The colour the paper has by itself, without the lamp. White paper under a lamp is a little yellow or a little blue, never pink or green and never
   * strongly coloured, so what goes further than a lamp can go is the paper's own. Where something white is printed on it, that shows the lamp.
   * @returns { tint: 0 to 1 for red, green and blue, white, flat: one light for the whole page when there is nothing to measure it by, all }
   */
  own(im, map, L, list, main, ok) {
    const mean = p => [0, 1, 2].map(c => p.map(i => map[c][i]).sort((a, b) => a - b)[p.length * .7 | 0]), lamp = ([r, g, b]) => { const u = Math.log(r / g), v = Math.log(b / g), along = (u * .32 - v * .95), across = Math.abs(u * .95 + v * .32); return across < .06 && along > -.13 && along < .3; };
    const M = mean(main), top = Math.max(...M), N = L.length; if (lamp(M) && top > 95) return { tint: [1, 1, 1], white: true };
    const lit = list.filter(p => p !== main && p.length >= Math.max(4, N * .006)).map(p => [mean(p), p]).filter(([m]) => lamp(m) && Math.max(...m) > top * .98).sort((a, b) => Math.max(...b[0]) - Math.max(...a[0]))[0]; // something white on it
    if (lit) { const at = [0, 1, 2].map(c => { const v = main.map(i => map[c][i]).sort((a, b) => a - b); return v[v.length * .7 | 0] / lit[0][c]; }); return { tint: at.map(v => Math.max(.02, Math.min(1, v))), mean: M }; }
    const spread = (() => { const h = main.map(i => map[0][i] / (L[i] || 1)).sort((a, b) => a - b); return h[h.length * .9 | 0] - h[h.length * .1 | 0]; })(); const bright = top > 122 ? .985 : Math.min(.985, top / 205 + Math.max(0, (top - 104) / 18) * (.985 - top / 205));
    if (spread > .3 || main.length < N * .12) { const v = []; for (let i = 0, s = Math.max(1, Math.floor(im.w * im.h / 6000)); i < im.w * im.h; i += s) v.push(Math.max(im.d[i * 4], im.d[i * 4 + 1], im.d[i * 4 + 2])); v.sort((a, b) => a - b); const l = Math.max(190, v[v.length * .97 | 0]); return { tint: [1, 1, 1], flat: [l, l, l], all: true }; }
    return { tint: M.map(v => Math.max(.02, v / top * bright)), mean: M };
  },
  /** Every dot in its own colour, with only the light taken away. */
  truly(im, P) { // where the paper has hardly any of a colour (red on a dark blue page) the light can't be read from it: it is taken from the strongest colour
    const { d, w, h } = im, t = new Float32Array(w * 3), k = P.own?.tint || [1, 1, 1], M = P.own?.mean, o = new Uint8ClampedArray(d.length), m = M ? M.indexOf(Math.max(...M)) : 0, weak = M ? [0, 1, 2].filter(c => M[c] < 45 && c !== m).map(c => [c, k[c] * M[m] / Math.max(1, M[c])]) : []; for (let y = 0, i = 0; y < h; y++) { this.row(P, y, w, t); for (let x = 0, q = 0; x < w; x++, i += 4, q += 3) { for (const [c, r] of weak) t[q + c] = t[q + m] * k[c] / r; o[i] = d[i] / t[q] * k[0] * 255; o[i + 1] = d[i + 1] / t[q + 1] * k[1] * 255; o[i + 2] = d[i + 2] / t[q + 2] * k[2] * 255; o[i + 3] = 255; } }
    return this.crisp(this.quiet({ d: o, w, h }), .35);
  },
  /** The grain of the camera taken out of even colour, twice over. Edges stay as they are. */
  quiet(im) {
    const { w, h } = im, n = w * h; let s = im.d; const d2 = []; for (let y = 5; y < h - 5; y += 7) for (let x = 5; x < w - 5; x += 11) { const i = (y * w + x) * 4; d2.push(Math.abs(s[i + 1] - s[i + 5])); } d2.sort((a, b) => a - b); const g = (d2[d2.length * .45 | 0] || 0) * 1.1 + 1.2; if (g < 1.8) return im;
    for (let go = 0; go < 2; go++) { const o = new Uint8ClampedArray(n * 4), T = go ? g * 2 : g * 3.4, by = [-4, 4, -w * 4, w * 4, -w * 4 - 4, -w * 4 + 4, w * 4 - 4, w * 4 + 4]; o.set(s); for (let y = 1; y < h - 1; y++) for (let x = 1, i = (y * w + 1) * 4; x < w - 1; x++, i += 4) { let r = s[i], G = s[i + 1], b = s[i + 2], m = 1; const l = r + G + b; for (let k = 0; k < 8; k++) { const j = i + by[k], v = s[j] + s[j + 1] + s[j + 2]; if (Math.abs(v - l) < T * 3) { r += s[j]; G += s[j + 1]; b += s[j + 2]; m++; } } o[i] = r / m; o[i + 1] = G / m; o[i + 2] = b / m; } s = o; }
    return { d: s, w, h };
  },
  /** The paper's colour along one row, ready to be read dot by dot. */
  row(P, y, w, out) {
    const { B, w: bw, h: bh, m } = P, gy = Math.max(0, Math.min(bh - 1, y / B - .5)), y0 = gy | 0, y1 = Math.min(bh - 1, y0 + 1), ty = gy - y0;
    for (let x = 0; x < w; x++) { const gx = Math.max(0, Math.min(bw - 1, x / B - .5)), x0 = gx | 0, x1 = Math.min(bw - 1, x0 + 1), tx = gx - x0; for (let c = 0; c < 3; c++) { const a = m[c]; out[x * 3 + c] = Math.max(20, (a[y0 * bw + x0] * (1 - tx) + a[y0 * bw + x1] * tx) * (1 - ty) + (a[y1 * bw + x0] * (1 - tx) + a[y1 * bw + x1] * tx) * ty); } }
  },
  /** How a page can look. lo and hi: what becomes black and what becomes white, when the paper is 1. */
  LOOKS: { colour: { lo: .02, hi: 1, exact: 1 }, clean: { lo: .16, hi: .9, sat: 1.18 }, grey: { lo: .14, hi: .9, grey: 1 }, bw: { bw: 1 }, board: { lo: .3, hi: .86, sat: 2 }, even: { lo: .02, hi: 1.02, sat: 1.05, mix: .8 }, photo: null },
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
  /**
   * The word engine. Every word is measured by itself: how dark its own ink is, and how rough the paper is just there. Blurred strokes are drawn together
   * again, faint words become as dark as the others, and what is not ink becomes white. Colour stays. Pictures and coloured bands are left to `light`.
   * @param more -50 to 50: how strong the ink is
   * @returns im, with note { faint: how much of the ink was pale, soft: how blurred the strokes were }
   */
  ink(im, look = 'clean', more = 0, P = null) {
    const { d, w, h } = im, n = w * h, a = new Float32Array(n), t = new Float32Array(w * 3), size = Math.max(w, h), k = more / 100, hard = look === 'bw', exact = look === 'colour'; P ||= this.paper(im, null, exact); if (exact && P.own?.all) { const o = this.truly(im, P); d.set(o.d); im.own = P.own.tint; im.note = { faint: 0, soft: 0, moved: false }; return im; }
    // How much light the ink takes away, 0 being paper and 1 being black.
    for (let y = 0, i = 0, p = 0; y < h; y++) { this.row(P, y, w, t); for (let x = 0, q = 0; x < w; x++, i++, p += 4, q += 3) a[i] = 1 - (d[p] * .299 + d[p + 1] * .587 + d[p + 2] * .114) / (t[q] * .299 + t[q + 1] * .587 + t[q + 2] * .114); }
    // Most of a page is empty. How much that part goes up and down is the grain, and its middle is the paper itself.
    const at = (v, u) => { v.sort(); return v[v.length * u | 0]; }, rough = b => { const v = new Float32Array(Math.floor(n / 23)); for (let i = 0, q = 0; q < v.length; i += 23, q++) v[q] = b[i]; const m = at(v, .4); return [m, Math.max(.003, (m - v[v.length * .08 | 0]) / 1.05)]; };
    let s = a, [flat, grain] = rough(a); const first = grain;
    // How wide an edge is, along and down: a sharp letter goes from paper to ink in two dots, a blurred one in five or more. Wide in one way only means the phone moved.
    const wide = (one, far) => { const v = [], T = Math.max(.14, grain * 4), dy = n > 3e6 ? 5 : 2; for (let y = 6; y < h - 6; y += dy) for (let x = 6; x < w - 6; x += 3) { const i = y * w + x, f = Math.abs(a[i + far] - a[i - far]); if (f > T) { const g = Math.abs(a[i + one] - a[i - one]) / f; if (g > .15) v.push(g); } } return v.length > 80 ? Math.max(0, Math.min(1, (.62 - at(Float32Array.from(v), .6)) / .34)) : 0; };
    const sx = wide(1, 4), sy = wide(w, 4 * w), soft = Math.max(sx, sy), even = Math.min(sx, sy), moved = soft - even > .3;
    if (grain > .011) s = this.calm(s, w, h, grain, flat); if (grain > .09) { const b = this.box(s, w, h); for (let i = 0; i < n; i++) s[i] = b[i] * .6 + s[i] * .4; } if (s !== a) [flat, grain] = rough(s);
    if (even > .22 && soft - even < .2) { // drawn together again: what blurring took away is put back a little at a time
      const from = s, z = Math.min(.9, .4 + even * .5) * Math.max(.3, 1 - first * 5), low = flat - grain; s = Float32Array.from(from); for (let go = 0; go < 3; go++) { const b = this.box(this.box(s, w, h), w, h); for (let i = 0; i < n; i++) { const v = s[i] + (from[i] - b[i]) * z; s[i] = v < low ? low : v; } }
    }
    if (Math.abs(flat) > .004) for (let i = 0; i < n; i++) s[i] -= flat;
    // A pale tint under the words, as in the head of a table, and the edge of a hand's shadow are ground and not ink: what is as dark right beside it. Where the ground is not clean, ink must be darker to count. Smeared letters run together, so on a blurred page more is needed before something is ground.
    const C = Math.max(2, Math.round(size / 850)), cw = Math.ceil(w / C), ch = Math.ceil(h / C), ground = new Float32Array(cw * ch), count = new Uint16Array(cw * ch); for (let y = 0; y < h; y++) { const o = (y / C | 0) * cw; for (let x = 0, i = y * w; x < w; x++, i++) { const q = o + (x / C | 0); ground[q] += s[i]; count[q]++; } } for (let i = 0; i < ground.length; i++) ground[i] /= count[i];
    const wet = soft > .24, MUD = .18, floor = z => { const G = Math.max(3, Math.round(size / z / C)); return this.blur(this.reach(this.reach(ground, cw, ch, G, false), cw, ch, G, true), cw, ch, 1); }, under = floor(wet ? 80 : 180); if (under.some(v => v > .02 && v < MUD)) for (let y = 0; y < h; y++) { const o = (y / C | 0) * cw; for (let x = 0, i = y * w; x < w; x++, i++) { const u = under[o + (x / C | 0)]; if (u > .008 && u < MUD && !(P.art && P.art[(y / P.B | 0) * P.w + (x / P.B | 0)])) s[i] = (s[i] - u * 1.1) / (1 - u); } }
    // The darkest ink round about, about a letter and a half each way, kept small: one place for a few dots.
    const dark = new Float32Array(cw * ch), part = new Float32Array(cw * ch);
    for (let y = 0; y < h - 1; y++) { const o = (y / C | 0) * cw; for (let x = 0, i = y * w; x < w - 1; x++, i++) { const v = (s[i] + s[i + 1] + s[i + w] + s[i + w + 1]) * .25, q = o + (x / C | 0); if (v > dark[q]) dark[q] = v; } }
    const r = Math.max(2, Math.round(Math.max(5, size / 230) / C)), top = this.blur(this.reach(dark, cw, ch, r, true), cw, ch, r), gate = Math.max(.045, grain * 3.6), mud = this.blur(this.reach(wet ? floor(180) : under, cw, ch, 2, true), cw, ch, 2), inked = top.filter(v => v > gate).sort(), weak = wet && inked.length ? inked[inked.length * .8 | 0] * .28 : 0; // on a blurred page a dirty place counts only when it is dark beside the other words
    // In the shade there is more grain than in the light, so it is measured place by place, on the part of each place that is paper.
    const N = Math.max(24, Math.round(size / 45)), nw = Math.ceil(w / N), nh = Math.ceil(h / N), local = new Float32Array(nw * nh); for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const v = []; for (let y = j * N, y1 = Math.min(h, y + N); y < y1; y += 3) for (let x = i * N, x1 = Math.min(w, x + N); x < x1; x += 2) v.push(s[y * w + x]); const o = Float32Array.from(v).sort(); local[j * nw + i] = Math.min(grain * 3.5, Math.max(0, o[o.length * .35 | 0] - o[o.length * .07 | 0]) / 1.09); } const wild = this.blur(this.reach(local, nw, nh, 1, true), nw, nh, 1), bar = new Float32Array(cw * ch); // nothing under the bar is ink
    for (let y = 0; y < ch; y++) { const o = Math.min(nh - 1, y * C / N | 0) * nw; for (let x = 0, i = y * cw; x < cw; x++, i++) { const u = mud[i], g = Math.max(gate, wild[o + Math.min(nw - 1, x * C / N | 0)] * (wet ? 2.4 : 4.4)); bar[i] = wet ? Math.max(g * .55, u > .003 && u < MUD ? weak * .6 : 0) : g * .8; if (top[i] < g + (u > .008 && u < MUD ? wet ? Math.max(0, weak - g) : u * 1.3 : 0)) top[i] = 0; } }
    // Where most of a place is covered, it is a picture or a band and not writing.
    for (let y = 0; y < h; y++) { const o = (y / C | 0) * cw; for (let x = 0, i = y * w; x < w; x++, i++) { const q = o + (x / C | 0); if (s[i] > .1 && s[i] > top[q] * .45) part[q]++; } } for (let i = 0; i < part.length; i++) part[i] /= C * C; const Z = Math.max(3, Math.round(Math.max(12, size / 55) / C)), most = this.blur(part, cw, ch, Z); let solid = false, full = most.map(v => { if (v > .72) { solid = true; return 1; } return 0; }); if (solid) { const near = this.reach(full, cw, ch, Z + 2, true); for (let i = 0; i < full.length; i++) full[i] = near[i] && (part[i] > .5 || most[i] > .55) ? 1 : 0; full = this.blur(full, cw, ch, 1); } if (P.art) { solid = true; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (P.art[Math.min(P.h - 1, y * C / P.B | 0) * P.w + Math.min(P.w - 1, x * C / P.B | 0)]) full[y * cw + x] = 1; }
    const O = exact ? { sat: 1 } : this.LOOKS[look] || this.LOOKS.clean, grey = O.grey || hard, full1 = exact || (solid && look === 'clean') ? this.truly(im, P).d : null, old = full1 || (solid ? this.light({ d: new Uint8ClampedArray(d), w, h }, look, more, P).d : null), sat = O.sat || 1, lo = hard ? .42 - k * .3 : (wet ? .25 : .18) - Math.min(.5, soft) * .24 - k * .2, hi = hard ? .6 - k * .3 : (wet ? .84 : .72) + Math.min(.5, soft) * .7 - k * .3; let pale = 0, all = 0;
    const V = new Float32Array(n), round9 = this.box(this.box(s, w, h), w, h), M = new Float32Array(w); // the maps are smooth, so between two places the value lies between them
    const line = (map, y) => { const gy = Math.max(0, Math.min(ch - 1, y / C - .5)), y0 = gy | 0, y1 = Math.min(ch - 1, y0 + 1), ty = gy - y0; for (let x = 0; x < w; x++) { const gx = Math.max(0, Math.min(cw - 1, x / C - .5)), x0 = gx | 0, x1 = x0 + 1 < cw ? x0 + 1 : x0, tx = gx - x0, u = map[y0 * cw + x0] * (1 - tx) + map[y0 * cw + x1] * tx, v = map[y1 * cw + x0] * (1 - tx) + map[y1 * cw + x1] * tx; M[x] = u * (1 - ty) + v * ty; } };
    for (let y = 0, i = 0; y < h; y++) { line(top, y); const o = (y / C | 0) * cw; for (let x = 0; x < w; x++, i++) { const m = M[x]; if (m <= gate || s[i] <= m * lo || s[i] < bar[o + (x / C | 0)]) continue; const thin = wet ? 0 : s[i] - round9[i] - bar[o + (x / C | 0)] * .4; let v = ((thin > 0 ? s[i] + thin * 1.2 : s[i]) / m - lo) / (hi - lo); /* a stroke hardly one dot wide is paler than it was written */ v = v >= 1 ? 1 : v * v * (3 - 2 * v); if (m < gate * 1.4) v *= (m - gate) / (gate * .4); V[i] = v; if (v > .6) { all++; if (m < .4) pale++; } } }
    // A speck stands alone, and only shows beside ink that is hardly darker than the grain. Beside dark ink a small dot is the dot of an i.
    if (first > .011) { const b = this.box(this.box(V, w, h), w, h), far = first * 11; for (let y = 0, i = 0; y < h; y++) { const o = Math.min(ch - 1, y / C | 0) * cw; for (let x = 0; x < w; x++, i++) if (V[i] && b[i] < .13 && top[o + (x / C | 0)] < far) V[i] = 0; } }
    // What is pale, small and alone, with no word in reach, is dirt.
    const load = new Float32Array(cw * ch); for (let y = 0, i = 0; y < h; y++) { const o = (y / C | 0) * cw; for (let x = 0; x < w; x++, i++) if (V[i]) load[o + (x / C | 0)] += V[i] * s[i]; } const R = Math.max(5, Math.round(size / 110 / C)), round = this.blur(load, cw, ch, R), few = 3.2 / (2 * R + 1) ** 2; for (let y = 0, i = 0; y < h; y++) { const o = (y / C | 0) * cw; for (let x = 0; x < w; x++, i++) if (V[i] && round[o + (x / C | 0)] < few) V[i] = 0; }
    // Ruled lines and the borders of a table are no words: they stay as pale or as dark as they are.
    const rule = new Uint8Array(n), long = Math.max(40, Math.round(size / 42)), thin = Math.max(4, Math.round(size / 430)), run = (go, many, step, side) => { for (let k = 0, from = go, miss = 0, i = go; k <= many; k++, i += step) if (k < many && V[i] > .06 && (V[Math.max(0, i - side)] < .3 || V[Math.min(n - 1, i + side)] < .3)) miss = 0; else if (k === many || ++miss > 5) { const len = (i - miss * step - from) / step; if (len >= long) { let clear = 0; for (let q = from; q < i; q += step) if (V[Math.max(0, q - side)] < .3 && V[Math.min(n - 1, q + side)] < .3) clear++; if (clear > len * .8) for (let q = from; q < i; q += step) rule[q] = 1; } from = i + step; miss = 0; } }; for (let y = 0; y < h; y++) run(y * w, w, 1, thin * w); for (let x = 0; x < w; x++) run(x, h, w, thin);
    // True colour: under the words lies the paper in its own colour, with its pale boxes and tints, and it is even right up to the corners.
    const own = P.own?.tint || [1, 1, 1], sheet = exact ? [0, 1, 2].map(c => { const g = new Float32Array(cw * ch); for (let y = 0, i = c; y < h; y++) { const o = (y / C | 0) * cw; for (let x = 0; x < w; x++, i += 4) g[o + (x / C | 0)] += old[i]; } for (let i = 0; i < g.length; i++) g[i] /= count[i]; const G = Math.max(3, Math.round(size / 180 / C)); return this.reach(this.reach(g, cw, ch, G, true), cw, ch, G, false); }) : null; if (exact) { const O3 = own.map(v => v * 255), L0 = O3[0] * .299 + O3[1] * .587 + O3[2] * .114, box = new Uint8Array(cw * ch); for (let i = 0; i < cw * ch; i++) { const l = sheet[0][i] * .299 + sheet[1][i] * .587 + sheet[2][i] * .114, off = Math.max(Math.abs(sheet[0][i] - O3[0]), Math.abs(sheet[1][i] - O3[1]), Math.abs(sheet[2][i] - O3[2])); if (off < 9 || l < L0 * .6 || l > L0 * 1.04) for (let c = 0; c < 3; c++) sheet[c][i] = O3[c]; else box[i] = 1; }
      this.pieces(box, cw, ch, ({ p }) => { const step = []; for (const i of p) { const x = i % cw, y = i / cw | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, U = x - 2 * a, V = y - 2 * b; if (X < 0 || Y < 0 || X >= cw || Y >= ch || U < 0 || V < 0 || U >= cw || V >= ch || box[Y * cw + X]) continue; const j = V * cw + U; if (box[j]) step.push([Math.max(...own.map((_, c) => Math.abs(sheet[c][i] - O3[c]))), Math.max(...own.map((_, c) => Math.abs(sheet[c][j] - O3[c])))]); } } const sharp = step.filter(([a, b]) => a > b * .8 && a > 10).length; if (step.length < 4 || sharp < step.length * .55) for (const i of p) for (let c = 0; c < 3; c++) sheet[c][i] = O3[c]; }); // what fades out at its edge is a rest of shadow and no printed box
      for (let c = 0; c < 3; c++) sheet[c] = this.blur(sheet[c], cw, ch, 1); }
    const S = [0, 1, 2].map(() => new Float32Array(w));
    for (let y = 0, i = 0, p = 0; y < h; y++) {
      this.row(P, y, w, t); if (exact) for (let c = 0; c < 3; c++) { line(sheet[c], y); S[c].set(M); } line(top, y); const m0 = Float32Array.from(M); if (solid) line(full, y);
      for (let x = 0, q = 0; x < w; x++, i++, p += 4, q += 3) {
        const v = V[i], f = solid ? Math.max(0, Math.min(1, (M[x] - .3) / .4)) : 0; if (!v && !f) { if (exact) { d[p] = S[0][x]; d[p + 1] = S[1][x]; d[p + 2] = S[2][x]; } else d[p] = d[p + 1] = d[p + 2] = 255; continue; } let want = v * (hard ? 1 : rule[i] ? Math.min(.97, Math.max(0, a[i]) * 1.15) : Math.min(.97, .72 + .3 * Math.min(1, m0[x]) + k * .3)), base = Math.max(.02, a[i]), at = Math.min(1, base / .12) * sat; let low = .35; if (exact) { const A = 1 - d[p] / t[q], B = 1 - d[p + 1] / t[q + 1], D = 1 - d[p + 2] / t[q + 2], far = (Math.max(A, B, D) - Math.min(A, B, D)) / Math.max(.12, Math.max(A, B, D)), u = Math.max(0, Math.min(1, (far - .22) / .3)); low = .35 - .3 * u; if (!rule[i]) want = want * (1 - u) + v * Math.min(.97, Math.max(.5, m0[x] * 1.04) + k * .3) * u; } // a red word stays that red: only grey ink is made darker than it is
        for (let c = 0; c < 3; c++) { const tint = grey ? 1 : Math.max(low, Math.min(exact ? 2 : 1.5, 1 + (Math.max(0, 1 - d[p + c] / t[q + c]) / base - 1) * at)), z = (exact ? S[c][x] : 255) * (1 - Math.min(1, want * tint)); d[p + c] = f ? z * (1 - f) + old[p + c] * f : z; }
      }
    }
    im.own = own; im.note = { faint: all ? +(pale / all).toFixed(2) : 0, soft: +soft.toFixed(2), moved }; return im;
  },
  /** Larger, along smooth curves, so that the strokes of small letters stay round and whole. */
  grow(im, k) {
    const { d, w, h } = im, W = Math.round(w * k), H = Math.round(h * k), taps = (n, N) => { const at = new Int32Array(N * 4), by = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const x = (i + .5) * n / N - .5, f = Math.floor(x), t = x - f, c = [-.5 * t + t * t - .5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, .5 * t + 2 * t * t - 1.5 * t ** 3, -.5 * t * t + .5 * t ** 3]; for (let j = 0; j < 4; j++) { at[i * 4 + j] = Math.max(0, Math.min(n - 1, f - 1 + j)); by[i * 4 + j] = c[j]; } } return [at, by]; };
    const [xa, xb] = taps(w, W), [ya, yb] = taps(h, H), m = new Float32Array(W * h * 3), out = new Uint8ClampedArray(W * H * 4);
    for (let y = 0, o = 0; y < h; y++) { const r = y * w; for (let x = 0; x < W; x++) { const j = x * 4, a = (r + xa[j]) * 4, b = (r + xa[j + 1]) * 4, c = (r + xa[j + 2]) * 4, e = (r + xa[j + 3]) * 4; for (let q = 0; q < 3; q++) m[o++] = d[a + q] * xb[j] + d[b + q] * xb[j + 1] + d[c + q] * xb[j + 2] + d[e + q] * xb[j + 3]; } }
    for (let y = 0, o = 0; y < H; y++) { const j = y * 4, a = ya[j] * W * 3, b = ya[j + 1] * W * 3, c = ya[j + 2] * W * 3, e = ya[j + 3] * W * 3; for (let x = 0, i = 0; x < W; x++) { for (let q = 0; q < 3; q++, i++) out[o++] = m[a + i] * yb[j] + m[b + i] * yb[j + 1] + m[c + i] * yb[j + 2] + m[e + i] * yb[j + 3]; out[o++] = 255; } }
    return { d: out, w: W, h: H };
  },
  /** Each dot the mean of the nine round it. Written out, since it runs over millions of them many times. */
  box(a, w, h) {
    const o = new Float32Array(a.length), t = new Float32Array(a.length); for (let y = 0; y < h; y++) { const i = y * w; t[i] = (a[i] * 2 + a[i + 1]) / 3; for (let x = 1, k = i + 1; x < w - 1; x++, k++) t[k] = (a[k - 1] + a[k] + a[k + 1]) / 3; t[i + w - 1] = (a[i + w - 1] * 2 + a[i + w - 2]) / 3; }
    for (let y = 0; y < h; y++) { const i = y * w, u = y ? i - w : i, v = y < h - 1 ? i + w : i; for (let x = 0; x < w; x++) o[i + x] = (t[u + x] + t[i + x] + t[v + x]) / 3; } return o;
  },
  /** Grain taken out of the paper, and strokes left alone: a dot far from its neighbours is ink, one near them is grain. */
  calm(a, w, h, grain, flat = 0) {
    const o = Float32Array.from(a), T = 1 / (grain * 4.2 + .01), Q = T * 2, g = this.box(a, w, h), S = Int32Array.of(-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1, -2, 2, -2 * w, 2 * w), low = flat + grain * .9; // bare paper needs only the mean, but for the dots its grain is measured on
    for (let y = 2; y < h - 2; y++) for (let i = y * w + 2, e = y * w + w - 2; i < e; i++) { const v = g[i]; if (v < low && i % 23) { o[i] = v; continue; } const u = 1 - Math.abs(a[i] - v) * T; if (u <= 0) continue; let s = a[i] * 2, n = 2; for (let k = 0; k < 12; k++) { const j = i + S[k], q = 1 - Math.abs(g[j] - v) * Q; if (q > 0) { const z = q * u * 2; s += a[j] * z; n += z; } } o[i] = s / n; } return o;
  },
  /** Slivers of table that were left along the edge of the sheet become paper. Only what is dark, thin and against the edge. */
  rim(im, exact = false) {
    const s = this.small(im, 420), { d, w, h } = s, a = new Uint8Array(w * h), out = new Uint8Array(w * h); let n = 0; for (let i = 0; i < a.length; i++) if (this.lum(d, i * 4) < 150) a[i] = 1;
    this.pieces(a, w, h, ({ p, x0, x1, y0, y1 }) => { const bw = x1 - x0 + 1, bh = y1 - y0 + 1, W = w * .035, H = h * .035, top = y0 === 0 && bh <= H && bw > bh * 2.5, low = y1 === h - 1 && bh <= H && bw > bh * 2.5, left = x0 === 0 && bw <= W && bh > bw * 2.5, right = x1 === w - 1 && bw <= W && bh > bw * 2.5; if (!(top || low || left || right) || p.length < 6) return; if (exact) { const wide = top || low, long = wide ? w : h, deep = new Uint8Array(long); for (const i of p) { const x = i % w, y = i / w | 0; deep[wide ? x : y]++; } const v = [...deep].filter(Boolean).sort((a, b) => a - b); if (v[v.length * .9 | 0] > long * .02 || (v.length > long * .85 && v[v.length * .9 | 0] - v[v.length * .1 | 0] < 2)) return; } /* a strip as deep at one end as at the other is printed there */ n++; for (const i of p) out[i] = 1; });
    if (!n) return im; const big = this.reach(Float32Array.from(out), w, h, 2); for (let y = 0; y < im.h; y++) { const my = Math.min(h - 1, Math.floor(y * h / im.h)) * w; for (let x = 0; x < im.w; x++) if (big[my + Math.min(w - 1, Math.floor(x * w / im.w))]) { const i = (y * im.w + x) * 4; for (let c = 0; c < 3; c++) im.d[i + c] = exact ? exact[c] * 255 : 255; } } return im;
  },
  /** The last hair of table, too thin for `rim` to see: a dark run that starts at the very edge and ends within a few dots, with paper behind it. A line printed along the whole side stays. */
  hair(im, own = null) {
    const { d, w, h } = im, C = own ? own.map(c => c * 255) : [255, 255, 255], low = (C[0] * .299 + C[1] * .587 + C[2] * .114) - 26, deep = Math.max(3, Math.round(Math.max(w, h) * .0035));
    for (const s of [0, 1, 2, 3]) {
      const M = s % 2 ? h : w, step = [w, -1, -w, 1][s], first = i => [i, i * w + w - 1, (h - 1) * w + i, i * w][s], run = new Uint8Array(M); let n = 0;
      for (let i = 0; i < M; i++) { let k = 0, end = 0; const f = first(i); for (; k <= deep + 3; k++) { if (this.lum(d, (f + k * step) * 4) < low) end = k + 1; else if (k - end >= 2) break; } if (end && end <= deep) { run[i] = end; n++; } }
      if (!n || n > M * .85) continue; for (let i = 0; i < M; i++) if (run[i]) { const f = first(i); for (let k = 0; k <= run[i]; k++) for (let c = 0; c < 3; c++) d[(f + k * step) * 4 + c] = C[c]; }
    }
    return im;
  },
  /** Letters a little crisper. Works on brightness only, so no coloured rims appear. */
  crisp(im, k = .5) {
    const { d, w, h } = im; let a = new Float32Array(w), b = new Float32Array(w), c = new Float32Array(w); const load = (r, y) => { for (let x = 0, i = y * w * 4; x < w; x++, i += 4) r[x] = this.lum(d, i); }; load(b, 0); a.set(b); if (h > 1) load(c, 1);
    for (let y = 0; y < h; y++) { for (let x = 0, i = y * w * 4; x < w; x++, i += 4) { const l = x ? b[x - 1] : b[x], r = x < w - 1 ? b[x + 1] : b[x], e = (b[x] * 4 - l - r - a[x] - c[x]) * .25 * k * 2; if (e > 2 || e < -2) { d[i] += e; d[i + 1] += e; d[i + 2] += e; } } [a, b, c] = [b, c, a]; if (y + 2 < h) load(c, y + 2); else c.set(b); }
    return im;
  },
  /** How sharp the letters are, whatever the light: about 1 is good, under .4 is hard to read. */
  sharp(im) {
    const s = im.w > 1300 || im.h > 1300 ? this.small(im, 1300) : im, { d, w, h } = s, pale = []; let e = [], n = 0; for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) { const i = (y * w + x) * 4, g = Math.max(Math.abs(this.lum(d, i + 4) - this.lum(d, i - 4)), Math.abs(this.lum(d, i + w * 4) - this.lum(d, i - w * 4))), far = Math.max(Math.abs(this.lum(d, i + 8) - this.lum(d, i - 8)), Math.abs(this.lum(d, i + w * 8) - this.lum(d, i - w * 8))); n++; if (far > 40) e.push(g / far); else if (far > 16) pale.push(g / far); }
    // Writing that is faint, or smeared until it is faint, is judged too. Only a page with hardly anything on it cannot be.
    if (e.length < 60 || e.length < pale.length * .05) { if (pale.length < Math.max(60, n * .012)) return 1; e = e.concat(pale); } e.sort((a, b) => a - b); return +Math.max(0, Math.min(1.5, (e[Math.floor(e.length * .8)] - .5) / .42)).toFixed(2);
  },

  /** How sharp the page inside a photo is. @param q where it is */
  clear(im, q) { const P = q.map(([x, y]) => [x * im.w, y * im.h]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), W = Math.max(len(P[0], P[1]), len(P[2], P[3])), H = Math.max(len(P[0], P[3]), len(P[1], P[2])), k = Math.min(1, 1300 / Math.max(W, H, 1)); return this.sharp(this.warp(im, [[.04, .04], [.96, .04], [.96, .96], [.04, .96]].map(([u, v]) => this.spot(q, u, v)), Math.max(40, Math.round(W * k * .92)), Math.max(40, Math.round(H * k * .92)))); },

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
  /**
   * Lines of ink that no word was read from: a title standing alone, a line at the very foot.
   * @param boxes the words that were read, and the tables, as [x0, y0, x1, y1] in the dots of this picture
   * @returns lines of the same kind, from the top down. Drawings and photos are too tall, too dense or too thin to be among them.
   */
  loose({ d, w, h }, boxes) {
    const L = new Uint8Array(w * h), B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B), bed = new Uint8Array(bw * bh), ink = new Uint8Array(w * h); for (let i = 0; i < L.length; i++) L[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const n = new Uint16Array(256); let all = 0; for (let v = y * B; v < Math.min(h, y * B + B); v++) for (let u = x * B; u < Math.min(w, x * B + B); u++) { n[L[v * w + u]]++; all++; } let q = 0, v = 255; while (v > 0 && (q += n[v]) < all * .2) v--; bed[y * bw + x] = v; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const b = bed[(y / B | 0) * bw + (x / B | 0)]; if (b > 90 && L[y * w + x] < b * .7) ink[y * w + x] = 1; }
    const tall = boxes.filter(b => !b.whole).map(b => b[3] - b[1]).sort((a, b) => a - b), m = Math.max(9, tall.length ? tall[tall.length >> 1] : h / 70); for (const b of boxes) { const g = b.whole ? 3 : (b[3] - b[1]) * .22, x0 = Math.max(0, b[0] - g | 0), x1 = Math.min(w, b[2] + g | 0); for (let y = Math.max(0, b[1] - g | 0); y < Math.min(h, b[3] + g); y++) ink.fill(0, y * w + x0, y * w + x1); }
    const bits = [], stack = new Int32Array(w * h); for (let s = 0; s < ink.length; s++) {
      if (!ink[s]) continue; let n = 0, k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack[k++] = s; ink[s] = 0; while (k) { const p = stack[--k], x = p % w, y = (p - x) / w; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) if (ink[v * w + u]) { ink[v * w + u] = 0; stack[k++] = v * w + u; } }
      const W = x1 - x0 + 1, H = y1 - y0 + 1; if (H < m * .4 || H > m * 6 || W > H * 14 || n < W * H * .08 || x0 < 2 || y0 < 2 || x1 > w - 3 || y1 > h - 3) continue; bits.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, n, c: 1 });
    }
    bits.sort((a, b) => a.x0 - b.x0); const lines = []; for (const b of bits) {
      const H = b.y1 - b.y0, on = lines.filter(l => { const z = l.y1 - l.y0, o = Math.min(l.y1, b.y1) - Math.max(l.y0, b.y0); return o > Math.min(z, H) * .5 && b.x0 - l.x1 < Math.max(z, H) * 1.6 && Math.max(z, H) < Math.min(z, H) * 3; }).sort((p, q) => q.x1 - p.x1)[0];
      if (on) { on.x1 = Math.max(on.x1, b.x1); on.y0 = Math.min(on.y0, b.y0); on.y1 = Math.max(on.y1, b.y1); on.n += b.n; on.c++; } else lines.push({ ...b });
    }
    return lines.filter(l => { const W = l.x1 - l.x0, H = l.y1 - l.y0, f = l.n / (W * H); return (l.c > 1 || W > H * 1.8) && W > H * .9 && f > .06 && f < .72; }).sort((a, b) => a.y0 - b.y0).map(l => [l.x0, l.y0, l.x1, l.y1]);
  },

  /** @param few boxes of a single row or column count as well */
  grid(im, few = false) {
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
    const H = find(w, h, (x, y) => y * w + x).filter(l => l.len > w * .06), V = find(h, w, (x, y) => x * w + y).filter(l => l.len >= S * 3); const least = few ? 2 : 3; if (H.length < least || V.length < 2) return null;
    const all = [...H, ...V], up = all.map((_, i) => i), top = i => up[i] === i ? i : (up[i] = top(up[i])), tol = S * 1.3; for (const [i, a] of H.entries()) for (const [j, b] of V.entries()) { const y = at(a, at(b, (b.a + b.b) / 2)), x = at(b, y); if (x > a.a - tol && x < a.b + tol && y > b.a - tol && y < b.b + tol) up[top(i)] = top(H.length + j); }
    const sets = new Map(); all.forEach((l, i) => { const t = top(i); if (!sets.has(t)) sets.set(t, { H: [], V: [] }); sets.get(t)[i < H.length ? 'H' : 'V'].push(l); });
    const grids = [], gone = []; for (const s of sets.values()) {
      if (s.H.length < least || s.V.length < 2) continue; const x0 = Math.min(...s.H.map(l => l.a)), x1 = Math.max(...s.H.map(l => l.b)), y0 = Math.min(...s.V.map(l => l.a)), y1 = Math.max(...s.V.map(l => l.b));
      const some = (v, gap) => v.sort((a, b) => a - b).reduce((o, x) => { if (o.length && x - o[o.length - 1] < gap) return o; o.push(x); return o; }, []), ys = some(s.H.map(l => at(l, (x0 + x1) / 2)), S * .9), xs = some(s.V.map(l => at(l, (y0 + y1) / 2)), S * .9);
      // A table is often open at its sides.
      if (xs[0] - x0 > S * 3) xs.unshift(x0); if (x1 - xs[xs.length - 1] > S * 3) xs.push(x1); if (ys.length < least || xs.length < least || (few && ys.length * xs.length < 5 && (x1 - x0) * (y1 - y0) > w * h * .3)) continue; grids.push({ xs: xs.map(Math.round), ys: ys.map(Math.round) }); gone.push([s.H, true], [s.V, false]);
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
    let bow = 0; if (o.q) { const at = o.hug === false ? { q: o.q, e: null } : this.edges(im, o.q), Q = o.hug === 'sides' ? o.q : at.q, side = o.hug === 'sides' ? this.hug(im, o.q, .03) : at.e, P = Q.map(([x, y]) => [x * im.w, y * im.h]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), most = Math.max(len(P[0], P[1]), len(P[2], P[3]), len(P[0], P[3]), len(P[1], P[2])), [W, H] = long(o.r || this.ratio(o.q, im.w, im.h), Math.round(Math.min(o.side || 2600, Math.max(700, most * 1.04)))); const t = o.look === 'colour' ? .0012 : .0022, e = o.hug === false ? null : side; if (e) { bow = +Math.max(...e.flat().map(Math.abs)).toFixed(4); im = this.smooth(im, Q, e.map(a => { const far = Math.max(...a.map(Math.abs)); return a.map(v => v - t - Math.min(.0025, far * .15)); }), W, H); } else im = this.warp(im, [[t, t], [1 - t, t], [1 - t, 1 - t], [t, 1 - t]].map(([u, v]) => this.spot(Q, u, v)), W, H); } else if (Math.max(im.w, im.h) > (o.side || 2600)) im = this.small(im, o.side || 2600);
    im = this.turn(im, o.turn || 0); let parts = [im]; if (o.halves) { const f = o.halves.x ?? this.fold(im)?.x ?? .5; parts = [this.part(im, 0, f), this.part(im, f, 1)]; if (o.only !== undefined) parts = [parts[o.only]]; }
    for (let p of parts) {
      const note = { sharp: this.sharp(p), ...(bow ? { bow } : {}) }, white = /^(clean|colour|grey|bw|board)$/.test(o.look), words = !o.plain && /^(clean|colour|grey|bw)$/.test(o.look); if (o.fingers) { const m = this.fingers(p); if (m) { this.fill(p, m, this.paper(p, m)); note.fingers = m.n; } }
      if (o.flat) { const b = this.bend(p); if (b && b.most > .006 && b.sure > .45) { p = this.flat(p, b); note.bent = b.most; } }
      const long = Math.max(p.w, p.h); if (words && !o.marks && !o.quick && long < 1900 && long > 200) p = this.grow(p, Math.min(2, 2000 / long)); // small letters have too few dots to be drawn well
      if (o.marks) { this.light(p, 'clean', o.more || 0); p = this.unmark(p, o.marks); note.gone = p.gone; if (words) this.ink(p, o.look); } else if (words) { this.ink(p, o.look, o.more || 0); Object.assign(note, { faint: p.note.faint, soft: p.note.soft }); } else this.light(p, o.look || 'photo', o.more || 0); if (white && o.q) { this.rim(p, o.look === 'colour' && (p.own || [1, 1, 1])); this.hair(p, o.look === 'colour' ? p.own : null); } if (o.look && o.look !== 'photo' && !words) this.crisp(p, .4); done.push({ im: p, note });
    }
    return done;
  }
};

/* In a worker: { id, do: name, im, args } → { id, ok }. */
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const send = r => { const move = []; const put = x => { if (!x || typeof x !== 'object') return; if (x.d instanceof Uint8ClampedArray) { if (!move.includes(x.d.buffer)) move.push(x.d.buffer); } else Object.values(x).forEach(put); }; put(r.ok); self.postMessage(r, move); };
  self.onmessage = e => { const { id, act, args } = e.data; try { send({ id, ok: ScanWork[act](...args) }); } catch (err) { self.postMessage({ id, err: err.message || 'That did not work' }); } };
}
