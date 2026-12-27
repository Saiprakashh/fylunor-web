/* Fylunor — answer sheets with circles: making them, and marking them from the
 * camera, photos or a scanned PDF.
 *
 * HOW A SHEET IS READ. Four black squares stand in the corners of the page and
 * three smaller ones down each side. The corners say how the paper lies; the
 * small ones say how it bends in between. Then every circle is looked at in the
 * place where it must be, and compared with the paper around it and with the
 * other circles of the same question. What is not clear (two circles, a faint
 * one) is not guessed: it is shown to the teacher.
 *
 * The code at the top holds the number of questions, so a sheet can be read on
 * any phone. The answers themselves are never in it.
 *
 * Measured in tenths of a millimetre on A4: 2100 by 2970.
 */
const AnswerSheet = {
  L: 'ABCDEFGH', X0: 130, X1: 1970, Y0: 130, Y1: 2840, MID: [807.5, 1485, 2162.5],
  /** Where everything stands on a sheet for `n` questions with `o` choices. */
  plan({ n, o = 4, sets = 1, roll = 6 }) {
    const top = 1090, end = 2770; let s = null; for (const [pitch, r] of [[66, 24], [58, 21.5], [51, 19]]) { const rows = Math.floor((end - top) / pitch), cw = 92 + o * (pitch + 4), cols = Math.min(Math.floor((1740 + 40) / (cw + 40)), 8); s = { pitch, r, rows, cw, cols, most: rows * cols }; if (n <= s.most) break; }
    if (n > s.most) throw new Error(`At most ${s.most} questions with ${o} choices fit on one sheet.`); const cols = Math.ceil(n / s.rows), gap = cols > 1 ? Math.min(150, (1740 - cols * s.cw) / (cols - 1)) : 0, x0 = 180 + (cols === 1 ? 300 : 0), dots = []; const rows = cols > 1 ? Math.ceil(n / cols) : s.rows;
    const q = Array.from({ length: n }, (_, i) => { const c = i / rows | 0, y = top + (i % rows) * s.pitch, x = x0 + c * (s.cw + gap); return { x, y, dots: Array.from({ length: o }, (_, k) => [x + 92 + s.pitch / 2 + k * (s.pitch + 4), y]) }; });
    const rp = 50, rx = 230, ry = 520, R = Array.from({ length: roll }, (_, c) => Array.from({ length: 10 }, (_, d) => [rx + c * 66, ry + d * rp])), sx = rx + Math.max(roll, 4) * 66 + 110, S = sets > 1 ? Array.from({ length: sets }, (_, i) => [sx + i * 80, ry]) : []; return { ...s, n, o, sets, roll, q, R, S, rx, ry, rp, sx, dots };
  },
  most: o => { let m = 0; for (const [pitch] of [[66], [58], [51]]) m = Math.max(m, Math.floor(1680 / pitch) * Math.min(Math.floor(1780 / (92 + o * (pitch + 4) + 40)), 8)); return m; },
  ring: (x, y, r) => CodeMake.circle(x, y, r) + CodeMake.circle(x, y, r - 2.6),
  /** The sheet as a drawing. */
  draw({ id, title, school = '', n, o, sets, roll = 6 }) {
    const P = this.plan({ n, o, sets, roll }), D = CodeKit.page(), say = (t, x, y, size, ink = '#14201F', al = 'left', bold = false, most = 0) => D.words.push({ t: String(t), x, y, size, ink, al, bold, most }), box = (x, y, w, h, ink = '#000000') => D.paths.push({ d: CodeMake.round(x, y, w, h, 0), ink }), light = '#8A9A97'; let rings = '';
    for (const x of [this.X0, this.X1]) { for (const y of [this.Y0, this.Y1]) box(x - 42, y - 42, 84, 84); for (const y of this.MID) box(x - 24, y - 24, 48, 48); } box(this.X0 + 80, this.Y0 - 18, 190, 36);          // the bar that says which corner is the first
    let y = 130; if (school) { say(school, 1050, y, 54, undefined, 'center', true, 1080); y += 72; } say(title, 1050, y, school ? 46 : 58, undefined, 'center', true, 1080); CodeKit.into(D, 'qr', `FYAS1|${id}|${n}|${o}|${sets}|${roll}`, 1640, 220, 250, 250);
    say('Name', 180, 300, 40); box(310, 322, 1230, 3, light); say('Class', 180, 385, 40); box(310, 407, 560, 3, light); say('Date', 920, 385, 40); box(1030, 407, 510, 3, light);
    say('Roll number', P.rx - 30, P.ry - 58, 36, undefined, 'left', true); P.R.forEach(col => col.forEach(([x, yy], d) => { rings += this.ring(x, yy, 21); say(d, x, yy + 1, 24, light, 'center'); })); if (P.S.length) { say('Set', P.sx - 30, P.ry - 58, 36, undefined, 'left', true); P.S.forEach(([x, yy], i) => { rings += this.ring(x, yy, 24); say(this.L[i], x, yy + 1, 26, light, 'center'); }); }
    const hx = P.sx - 30, hy = P.ry + (P.S.length ? 110 : 0); say('How to fill it in', hx, hy, 36, undefined, 'left', true); D.paths.push({ d: CodeMake.circle(hx + 24, hy + 70, 23), ink: '#000000' }); say('Fill the whole circle, with a black or blue pen.', hx + 70, hy + 70, 34, undefined, 'left', false, 1060); say('Fill one circle for each question.', hx + 70, hy + 125, 34, undefined, 'left', false, 1060); say('Do not mark the black squares.', hx + 70, hy + 180, 34, undefined, 'left', false, 1060);
    const cols = Math.ceil(n / (P.q.filter(q => q.x === P.q[0].x).length)); for (let c = 0; c < cols; c++) { const f = P.q.find((q, i) => i === c * P.q.filter(z => z.x === P.q[0].x).length); if (f) f.dots.forEach(([x], k) => say(this.L[k], x, f.y - P.pitch * .8, 28, undefined, 'center', true)); }
    P.q.forEach((q, i) => { say(i + 1, q.x + 66, q.y + 1, P.pitch * .5, undefined, 'right', true); q.dots.forEach(([x, yy], k) => { rings += this.ring(x, yy, P.r); say(this.L[k], x, yy + 1, P.r * 1.1, light, 'center'); }); if (i % 5 === 4 && (i + 1) % P.rows && P.q[i + 1]?.x === q.x) box(q.x, q.y + P.pitch / 2 - 1, P.cw, 2, '#C9D3D1'); });
    D.paths.push({ d: rings, ink: '#5B6B69', odd: true }); return D;
  },

  /* ================= tests kept on this device ================= */
  all: () => State.data.answerKeys || [],
  keep(t) { const list = this.all(), id = t.id || (Date.now() % 2176782336).toString(36).toUpperCase(); State.data.answerKeys = [{ ...t, id }, ...list.filter(x => x.id !== id)].slice(0, 60); State.save(); return id; },
  /** "1 A 2 B", "ABCD", one on each line, or "A,C": → ['A', 'AC' (either), '*' (all right), ''] */
  key(text, n) {
    const s = String(text || '').toUpperCase().trim(); if (!s) return []; const out = []; if (/\d\s*[-.):=]?\s*[A-H*]/.test(s)) for (const m of s.matchAll(/(\d{1,3})\s*[-.):=]*\s*([A-H*](?:\s*[/&]\s*[A-H])*)/g)) { if (+m[1] >= 1 && +m[1] <= n) out[+m[1] - 1] = m[2].replace(/[^A-H*]/g, ''); } else if (/[,;\n]/.test(s)) s.split(/[,;\n]/).slice(0, n).forEach((x, i) => { out[i] = x.replace(/[^A-H*]/g, ''); }); else [...s.replace(/[^A-H*]/g, '')].slice(0, n).forEach((x, i) => { out[i] = x; }); return Array.from({ length: n }, (_, i) => out[i] || '');
  },

  /* ================= reading a sheet ================= */
  grey(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; return { g, w: c.width, h: c.height }; },
  /** A grey picture made smaller, each dot the mean of those it stands for. */
  less({ g, w, h }, k) { const W = Math.round(w * k), H = Math.round(h * k), o = new Uint8Array(W * H); for (let y = 0; y < H; y++) { const y0 = Math.floor(y * h / H), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / H)); for (let x = 0; x < W; x++) { const x0 = Math.floor(x * w / W), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / W)); let s = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += g[j * w + i]; o[y * W + x] = s / ((y1 - y0) * (x1 - x0)); } } return { g: o, w: W, h: H }; },
  /** Solid dark squares in a grey picture. */
  squares({ g, w, h }) {
    const I = new Float64Array((w + 1) * (h + 1)); for (let y = 0, k = w + 1; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * k + x + 1] = I[y * k + x + 1] + s; } } const R = Math.round(Math.max(w, h) / 14), K = w + 1, dark = new Uint8Array(w * h);
    // Dark against the brightest of the four sides round it. A corner square has the table on two sides and the paper on the others, and on a screen black is only grey.
    const box = (x0, y0, x1, y1) => { x0 = x0 < 0 ? 0 : x0; y0 = y0 < 0 ? 0 : y0; x1 = x1 > w ? w : x1; y1 = y1 > h ? h : y1; const n = (x1 - x0) * (y1 - y0); return n < R * R * .2 ? 0 : (I[y1 * K + x1] - I[y0 * K + x1] - I[y1 * K + x0] + I[y0 * K + x0]) / n; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = g[y * w + x], m = Math.max(box(x - R, y - R, x, y), box(x + 1, y - R, x + R + 1, y), box(x - R, y + 1, x, y + R + 1), box(x + 1, y + 1, x + R + 1, y + R + 1)); if (v < m * .62) dark[y * w + x] = 1; }
    const out = [], stack = new Int32Array(w * h), lo = Math.min(w, h) * .008, hi = Math.min(w, h) * .075; for (let i = 0; i < dark.length; i++) {
      if (dark[i] !== 1) continue; let n = 0, sp = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack[sp++] = i; dark[i] = 2; while (sp) { const p = stack[--sp], x = p % w, y = p / w | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x && dark[p - 1] === 1) { dark[p - 1] = 2; stack[sp++] = p - 1; } if (x < w - 1 && dark[p + 1] === 1) { dark[p + 1] = 2; stack[sp++] = p + 1; } if (y && dark[p - w] === 1) { dark[p - w] = 2; stack[sp++] = p - w; } if (y < h - 1 && dark[p + w] === 1) { dark[p + w] = 2; stack[sp++] = p + w; } }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (bw < lo || bh < lo || bw > hi || bh > hi || bw / bh > 1.75 || bh / bw > 1.75) continue; if (n / (bw * bh) < .5) continue; out.push({ x: sx / n, y: sy / n, s: Math.sqrt(n), fill: n / (bw * bh) });
    }
    return out;
  },
  /** From four points on the sheet to four in the picture. @returns (x, y) => [X, Y] */
  onto(from, to) {
    const A = []; from.forEach(([x, y], i) => { const [X, Y] = to[i]; A.push([x, y, 1, 0, 0, 0, -X * x, -X * y, X], [0, 0, 0, x, y, 1, -Y * x, -Y * y, Y]); }); for (let i = 0; i < 8; i++) { let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-9) return null; for (let r = 0; r < 8; r++) { if (r === i) continue; const f = A[r][i] / A[i][i]; if (f) for (let c = i; c < 9; c++) A[r][c] -= f * A[i][c]; } } const m = A.map((r, i) => r[8] / r[i]); return (x, y) => { const d = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; };
  },
  mean(im, at, x, y, r) { let s = 0, n = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { if (a * a + b * b > 10) continue; const [X, Y] = at(x + a / 3.2 * r, y + b / 3.2 * r), i = Math.round(Y) * im.w + Math.round(X); if (X >= 0 && Y >= 0 && X < im.w - 1 && Y < im.h - 1) { s += im.g[i]; n++; } } return n ? s / n : 255; },
  /** Finds the sheet in a picture. @returns { at } a function from the sheet to the picture, or null */
  find(im) {
    // Squares are as easily found in a smaller picture, and much sooner.
    const side = Math.max(im.w, im.h); if (side > 1700) { const n = this.less(im, 1500 / side), f = this.find(n), kx = im.w / n.w, ky = im.h / n.h; return f && { at: (x, y) => { const p = f.at(x, y); return [p[0] * kx, p[1] * ky]; } }; }
    const every = this.squares(im).sort((a, b) => b.s - a.s), sq = every.slice(0, 60), from = [[this.X0, this.Y0], [this.X1, this.Y0], [this.X1, this.Y1], [this.X0, this.Y1]]; if (sq.length < 4) return null; let best = null; const tries = [];
    // The corners are the four that lie farthest out among squares of about the same size.
    const ex = [p => p.x + p.y, p => p.y - p.x, p => -p.x - p.y, p => p.x - p.y], big = Math.max(...sq.map(p => p.s)); for (const cut of [.72, .58, .45, .3]) for (const top of [1.01, .8, .62]) { const l = sq.filter(p => p.s >= big * top * cut && p.s <= big * top); if (l.length >= 4) tries.push(ex.map(f => l.reduce((a, p) => f(p) < f(a) ? p : a))); }
    const weigh = (Q, turns) => { for (const r of turns) {
      const to = [0, 1, 2, 3].map(i => { const p = Q[(i + r) % 4]; return [p.x, p.y]; }), at = this.onto(from, to); if (!at) continue; const bar = (x, y) => this.mean(im, at, x, y, 14), here = Math.max(bar(this.X0 + 110, this.Y0), bar(this.X0 + 175, this.Y0), bar(this.X0 + 240, this.Y0)), other = Math.min(bar(this.X1 - 175, this.Y1), bar(this.X0 + 175, this.Y1), bar(this.X1 - 175, this.Y0)), k = other - here; if (k <= Math.max(16, Math.min(34, other * .3))) continue;
      // A side square is much darker than the paper right above and below it. Paper elsewhere says nothing: it may lie in a shadow, or be striped by a screen.
      let mids = 0; for (const x of [this.X0, this.X1]) for (const y of this.MID) { const by = Math.min(this.mean(im, at, x, y - 130, 34), this.mean(im, at, x, y + 130, 34)); let m = 255; for (const a of [0, -32, 32]) for (const c of [0, -32, 32]) m = Math.min(m, this.mean(im, at, x + a, y + c, 20)); if (m < by * .78 && m < by - 12) mids++; } const score = k + mids * 12; if (mids >= 3 && (!best || score > best.score)) best = { score, at, mids };
    } };
    for (const Q of tries) {
      if (new Set(Q).size < 4) continue; const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), ar = .5 * Math.abs((Q[0].x - Q[2].x) * (Q[1].y - Q[3].y) - (Q[1].x - Q[3].x) * (Q[0].y - Q[2].y)); if (ar < im.w * im.h * .06) continue; const e = [len(Q[0], Q[1]), len(Q[1], Q[2]), len(Q[2], Q[3]), len(Q[3], Q[0])]; if (e[0] / e[2] > 1.9 || e[2] / e[0] > 1.9 || e[1] / e[3] > 1.9 || e[3] / e[1] > 1.9) continue; weigh(Q, [0, 1, 2, 3]);
    }
    if (!best || best.mids < 5) this.fours(every.slice(0, 160), im, Q => weigh(Q, [0]));
    if (!best) return null;
    // The small squares on the sides: how far each really is from where it should be.
    const off = [this.X0, this.X1].map(x => [this.Y0, ...this.MID, this.Y1].map((y, i) => { if (i === 0 || i === 4) return [0, 0]; let sx = 0, sy = 0, sw = 0, lo = 255, hi = 0; const v = []; for (let a = -52; a <= 52; a += 4) for (let b = -52; b <= 52; b += 4) { const [X, Y] = best.at(x + a, y + b), k = X >= 0 && Y >= 0 && X < im.w && Y < im.h ? im.g[Math.round(Y) * im.w + Math.round(X)] ?? 255 : 255; v.push([a, b, k]); lo = Math.min(lo, k); hi = Math.max(hi, k); } if (hi - lo < 50) return null; const m = lo + (hi - lo) * .45; for (const [a, b, k] of v) if (k < m) { sx += a; sy += b; sw++; } return sw && Math.abs(sw * 16 - 2304) < 1500 ? [sx / sw, sy / sw] : null; })), ys = [this.Y0, ...this.MID, this.Y1]; for (const s of off) for (let i = 1; i < 4; i++) if (!s[i]) s[i] = [0, 1].map(k => ((s[i - 1] || [0, 0])[k] + (s.slice(i + 1).find(Boolean) || [0, 0])[k]) / 2);
    const bend = (s, y) => { let i = 0; while (i < 3 && y > ys[i + 1]) i++; const t = Math.max(0, Math.min(1, (y - ys[i]) / (ys[i + 1] - ys[i]))); return [0, 1].map(k => s[i][k] * (1 - t) + s[i + 1][k] * t); }; return { at: (x, y) => { const a = bend(off[0], y), b = bend(off[1], y), t = (x - this.X0) / (this.X1 - this.X0); return best.at(x + a[0] * (1 - t) + b[0] * t, y + a[1] * (1 - t) + b[1] * t); } };
  },
  /** Other dark things may lie round the sheet: keys, pictures, a screen. So every two squares are tried as its top edge, and two more must stand where the bottom corners would be. */
  fours(sq, im, use) {
    const least = Math.min(im.w, im.h) * .22, tall = (this.Y1 - this.Y0) / (this.X1 - this.X0); let n = 0; for (const a of sq) for (const b of sq) {
      if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), s = (a.s + b.s) / 2 / L; if (L < least || s < .024 || s > .08 || a.s / b.s > 1.7 || b.s / a.s > 1.7) continue; const near = (x, y) => sq.filter(p => p !== a && p !== b && p.s / a.s < 2 && a.s / p.s < 2 && Math.hypot(p.x - x, p.y - y) < L * .42).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y)).slice(0, 6), X = -dy * tall, Y = dx * tall, c = near(b.x + X, b.y + Y); if (!c.length) continue; const d = near(a.x + X, a.y + Y);
      for (const p of c) for (const q of d) { if (p === q) continue; const low = Math.hypot(p.x - q.x, p.y - q.y) / L, l = Math.hypot(q.x - a.x, q.y - a.y), r = Math.hypot(p.x - b.x, p.y - b.y); if (low < .6 || low > 1.7 || l / r > 1.5 || r / l > 1.5) continue; use([a, b, p, q]); if (++n > 6000) return; }
    }
  },
  /** The page laid flat, `wide` dots across. */
  flat(c, at, wide = 1050) {
    const s = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height), h = Math.round(wide * 2970 / 2100), o = Pic.canvas(wide, h), g = o.getContext('2d'), d = g.createImageData(wide, h), k = 2100 / wide, step = 15; for (let y = 0; y < h; y += step) for (let x = 0; x < wide; x += step) { const a = at(x * k, y * k), b = at((x + step) * k, y * k), e = at(x * k, (y + step) * k), f = at((x + step) * k, (y + step) * k); for (let j = 0; j < step && y + j < h; j++) for (let i = 0; i < step && x + i < wide; i++) { const u = i / step, v = j / step, X = Math.round((a[0] * (1 - u) + b[0] * u) * (1 - v) + (e[0] * (1 - u) + f[0] * u) * v), Y = Math.round((a[1] * (1 - u) + b[1] * u) * (1 - v) + (e[1] * (1 - u) + f[1] * u) * v), q = ((y + j) * wide + x + i) * 4; if (X < 0 || Y < 0 || X >= c.width || Y >= c.height) { d.data[q] = d.data[q + 1] = d.data[q + 2] = 255; } else { const p = (Y * c.width + X) * 4; d.data[q] = s.data[p]; d.data[q + 1] = s.data[p + 1]; d.data[q + 2] = s.data[p + 2]; } d.data[q + 3] = 255; } } g.putImageData(d, 0, 0); return o;
  },
  /** What the code at the top says: { id, n, o, sets, roll } */
  async code(c, at, quick = false) {
    const cut = (more, n) => { const x0 = 1590 - more, y0 = 170 - more, side = 350 + more * 2, s = this.flat(c, (x, y) => at(x0 + x / 2100 * side, y0 + y / 2100 * side), n), b = Pic.canvas(n, n); b.getContext('2d', { willReadFrequently: true }).drawImage(s, 0, 0, n, n, 0, 0, n, n); return b; }, mine = got => got.find(r => /^FYAS1\|/.test(r.text))?.text; let t = '';
    // A soft code is often read at one size and not at another. Larger ones do not help.
    for (const [more, n] of quick ? [[0, 420]] : [[0, 420], [0, 360], [20, 480], [0, 300]]) { t = mine(await CodeRead.run('quick', CodeRead.grey(cut(more, n)), 0).catch(() => [])); if (t) break; }
    if (!t && !quick) t = mine(await CodeRead.look(cut(0, 420)).catch(() => [])); t = t?.split('|'); return t ? { id: t[1], n: +t[2], o: +t[3], sets: +t[4], roll: +t[5] } : null;
  },
  /** The four corners of the sheet, 0 to 1 across and down the picture. */
  edges: (at, c) => [[0, 0], [2100, 0], [2100, 2970], [0, 2970]].map(([x, y]) => { const p = at(x, y); return [p[0] / c.width, p[1] / c.height]; }),
  FIT: .012,
  /** Do the printed circles stand where they should? About 0 when the page was placed wrongly, and then nothing on it may be believed. */
  fits(im, at, P) {
    const all = P.q.flatMap(q => q.dots), step = Math.max(1, Math.floor(all.length / 90)), ring = (x, y, r) => { let s = 0, n = 0; for (let i = 0; i < 12; i++) { const [X, Y] = at(x + r * Math.cos(i * .5236), y + r * Math.sin(i * .5236)), v = X >= 0 && Y >= 0 && X < im.w && Y < im.h ? im.g[Math.round(Y) * im.w + Math.round(X)] : undefined; if (v !== undefined) { s += v; n++; } } return n ? s / n : NaN; };
    const v = []; for (let i = 0; i < all.length; i += step) { const [x, y] = all[i], a = ring(x, y, P.r - 1.3), b = ring(x, y, P.r * 1.3), k = (b - a) / Math.max(30, b); if (!Number.isNaN(k)) v.push(k); } if (v.length < 8) return 0; v.sort((a, b) => a - b); const mid = v.slice(v.length >> 2, Math.ceil(v.length * .75)); return mid.reduce((a, b) => a + b, 0) / mid.length;
  },
  /** One row of circles: which are filled. @returns { on: [..], sure } */
  row(im, at, dots, r) {
    const paper = dots.map(([x, y]) => { const s = r * 1.42; return Math.max(this.mean(im, at, x - s, y - s, r * .16), this.mean(im, at, x + s, y - s, r * .16), this.mean(im, at, x - s, y + s, r * .16), this.mean(im, at, x + s, y + s, r * .16)); }), k = dots.map(([x, y], i) => Math.max(0, 1 - this.mean(im, at, x, y, r * .68) / Math.max(40, paper[i]))), top = Math.max(...k), low = [...k].sort((a, b) => a - b)[Math.floor((k.length - 1) / 2)]; const on = k.map((x, i) => [x, i]).filter(([x]) => x > .3 && x > low + .16 && x > top * .62).map(([, i]) => i); if (dots.length === 1) return { on, k, sure: true };
    // With most of a row filled there is no empty circle to compare with. That is not a blank row: a teacher has to look at it.
    if (!on.length && top > .3) return { on: k.map((x, i) => [x, i]).filter(([x]) => x > .3 && x > top * .62).map(([, i]) => i), k, sure: false };
    const rest = k.filter((_, i) => !on.includes(i)), high = Math.max(0, ...rest); return { on, k, sure: on.length ? on.length === 1 && high < k[on[0]] * .55 : top < low + .1 || top < .2 };
  },
  /** Reads a whole sheet out of a picture. `as` is the test, when the code cannot be read. */
  async read(c, as = null, quick = false) {
    const im = this.grey(c), f = this.find(im); if (!f) return null; const t = await this.code(c, f.at, quick) || as; if (!t) return { lost: true, at: f.at }; if (!(t.n > 0 && t.n < 400 && t.o > 1 && t.o < 9 && t.sets < 9 && t.roll < 13)) return null; const P = this.plan(t); if (this.fits(im, f.at, P) < this.FIT) return null;
    let roll = '', rollSure = true; for (const col of P.R) { const r = this.row(im, f.at, col, 21); if (r.on.length === 1) { roll += r.on[0]; if (!r.sure) rollSure = false; } else { roll += r.on.length ? '?' : ' '; if (r.on.length) rollSure = false; } } roll = roll.trimEnd(); if (/\S/.test(roll)) { const lead = roll.trimStart(); if (/ /.test(lead)) rollSure = false; roll = lead.replace(/ /g, '?'); }
    let set = 0; if (P.S.length) { const r = this.row(im, f.at, P.S, 24); set = r.on.length === 1 ? r.on[0] : -1; } const ans = P.q.map(q => { const r = this.row(im, f.at, q.dots, P.r); return { a: r.on.map(i => this.L[i]).join(''), sure: r.sure }; }); return { t, roll, rollSure, set, ans, at: f.at };
  },

  /** Reads a sheet out of a large picture: the page laid flat first, then the picture as it is. @param q where the page is, 0 to 1, when that is known  @returns { s, c }: what was read and the picture it was read from, { lost: true } when only the code could not be read, or null */
  async shot(src, q = null, as = null) {
    const k = Math.min(1, 2400 / Math.max(src.width, src.height)), whole = () => { const c = Pic.canvas(src.width * k, src.height * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; }; let lost = false, seen = null;
    const flat = async (p = q) => { p ||= await ScanKit.paper(src).catch(() => null); if (!p) return null; const wide = (await ScanKit.shape(p, src.width, src.height)) > 1; return ScanKit.canvas(await ScanKit.run('warp', ScanKit.dots(src, ScanWork.area(p) < .45 ? 4000 : 3000), p, wide ? 2263 : 1600, wide ? 1600 : 2263)); };
    // Where the squares are says best where the sheet is. A sheet small in the picture is then cut out of the picture as large as it was taken.
    const again = () => seen && flat(seen.map(p => p.map(v => Math.max(0, Math.min(1, v)))));
    for (const make of q ? [flat, whole, again] : [whole, again, flat]) { const c = await (make === flat ? flat() : make()); if (!c) continue; const s = await this.read(c, as, lost && make !== again); if (s && !s.lost) return { s, c }; if (s) { lost = true; if (make === whole) seen = this.edges(s.at, c); } } return lost ? { lost } : null;
  },

  /* ================= marks ================= */
  score(s, t) {
    const set = s.set < 0 ? null : this.L[t.sets > 1 ? s.set : 0], key = set && t.keys?.[set]?.split(','); let right = 0, wrong = 0, blank = 0, two = 0; const each = s.ans.map((x, i) => { const k = key?.[i] || ''; if (!k) return ''; if (k === '*') { right++; return 'r'; } if (!x.a) { blank++; return 'b'; } if (x.a.length > 1) { two++; wrong++; return 'w'; } if (k.includes(x.a)) { right++; return 'r'; } wrong++; return 'w'; }); const n = key ? key.filter(Boolean).length : 0, m = right * (+t.plus || 1) - wrong * (+t.minus || 0); return { right, wrong, blank, two, each, n, marks: Math.round(m * 100) / 100, most: Math.round(n * (+t.plus || 1) * 100) / 100, ok: Boolean(key && n) };
  },
  doubts: s => (s.rollSure && s.roll ? 0 : 1) + (s.set < 0 ? 1 : 0) + s.ans.filter(a => !a.sure).length,
  /** The sheet with what was right and wrong drawn on it. */
  marked(s, t, wide = 1050) {
    const c = Pic.canvas(wide, Math.round(wide * 2970 / 2100)), g = c.getContext('2d'), k = wide / 2100, P = this.plan(t), r = this.score(s, t), key = s.set < 0 ? null : t.keys?.[this.L[t.sets > 1 ? s.set : 0]]?.split(','); g.drawImage(s.pic, 0, 0, c.width, c.height); g.lineWidth = 7 * k; P.q.forEach((q, i) => { if (!r.each[i]) return; q.dots.forEach(([x, y], j) => { const L = this.L[j], good = key[i] === '*' || key[i].includes(L), got = s.ans[i].a.includes(L); if (!got && !good) return; g.strokeStyle = good ? '#0E9F6E' : '#D92D20'; g.setLineDash(good && !got ? [7 * k, 6 * k] : []); g.beginPath(); g.arc(x * k, y * k, (P.r + 7) * k, 0, 7); g.stroke(); }); }); g.setLineDash([]); if (r.ok) { g.fillStyle = '#D92D20'; g.font = `700 ${84 * k}px ${CodeMake.FONT}`; g.textAlign = 'right'; g.fillText(`${r.marks} / ${r.most}`, 1900 * k, 600 * k); } return c;
  }
};

ToolKit.add({
  'omr-make': {
    title: 'Make answer sheets', sub: 'Pages with circles for tests with choices. Fylunor marks them with the camera.', takes: 'none', sample: 1, go: 'Make the sheet',
    prepare(job) { const last = AnswerSheet.all()[0]; if (last && job.v.school === undefined) job.v.school = last.school || ''; },
    fields: job => [
      { id: 'title', type: 'text', label: 'Name of the test', placeholder: 'Science: unit test 2' }, { id: 'school', type: 'text', label: 'School or coaching', placeholder: 'Leave it empty for none' },
      { id: 'n', type: 'number', label: 'Questions', value: 30, min: 1, max: 200, hint: `Up to ${AnswerSheet.most(+job.v.o || 4)} on one page` }, { id: 'o', type: 'pick', label: 'Choices', options: [['3', 'A to C'], ['4', 'A to D'], ['5', 'A to E'], ['6', 'A to F']], value: '4' }, { id: 'sets', type: 'pick', label: 'Sets of the paper', options: [['1', 'One'], ['2', 'A, B'], ['3', 'A to C'], ['4', 'A to D']] }, { id: 'roll', type: 'pick', label: 'Roll number with', options: [['4', '4 digits'], ['6', '6 digits'], ['8', '8 digits'], ['10', '10 digits']], value: '6' },
      { id: 'per', type: 'pick', label: 'Pages', options: [['1', 'One to copy'], ['30', '30'], ['60', '60'], ['100', '100']] },
      ...AnswerSheet.keyFields(+job.v.sets || 1, +job.v.o || 4), { type: 'note', label: 'You can leave the answers out now and add them when you check the sheets. They are never printed.' }
    ],
    test(v) { const n = Math.round(+v.n); if (!(n >= 1)) throw new Error('Type how many questions there are.'); return { name: Work.safe(v.title.trim() || 'Test'), title: v.title.trim() || 'Answer sheet', school: (v.school || '').trim(), n, o: +v.o, sets: +v.sets, roll: +v.roll, ...AnswerSheet.keyed(v, n, +v.sets) }; },
    async show(job) { return CodeMake.paint(AnswerSheet.draw({ id: 'SAMPLE', ...this.test(job.v) }), 700); },
    async run(_, v) { const t = this.test(v); AnswerSheet.plan(t); const id = AnswerSheet.keep(t), D = AnswerSheet.draw({ ...t, id }), one = await CodeKit.pdf([D], `${t.name}, answer sheet`); if (+v.per > 1) { const L = PDFLib, src = await L.PDFDocument.load(await one.blob.arrayBuffer()), doc = await L.PDFDocument.create(), [e] = await doc.embedPdf(src); for (let i = 0; i < +v.per; i++) doc.addPage(PdfDraw.A4).drawPage(e, { x: 0, y: 0 }); doc.setTitle(t.name); one.blob = new Blob([await doc.save()], { type: 'application/pdf' }); } return { files: [one], note: 'Print it at its real size on A4. Afterwards, open “Check answer sheets” in Tools.' }; }
  },

  'scan-omr': {
    title: 'Check answer sheets', sub: 'Marks the circles with the camera, photos or a scanned PDF.', takes: 'none', rest: () => CodeCam.stop(),
    async own(job) {
      job.list ||= []; if (job.view === 'key') return this.keys(job); if (job.view === 'one') return this.one(job); CodeCam.stop();
      ToolKit.show(`${ToolKit.head(this.title, 'For sheets made with “Make answer sheets” or “Question paper sets”.')}${CodeCam.html('Fit the whole sheet inside the frame', true)}<div class="cq-pair"><button type="button" class="btn btn-ghost" data-tk="own" data-o="files">${icon('i-image')} Photos or a PDF</button><button type="button" class="btn btn-ghost" data-tk="own" data-o="keys">${icon('i-check')} Right answers</button></div><div id="as-list" aria-live="polite"></div>`); this.list(job);
      const S = { had: 0, n: 0, seen: 0, lost: performance.now(), told: 0, turn: 0, quad: null, was: null, looked: 0, bad: 0, none: 0, wait: 0, next: '' }; await CodeCam.start(() => {}, video => this.look(job, video, S));
    },
    LONG: 420, // how long a sheet must lie still in view, in milliseconds
    /** One look through the camera. As in the scanner: the paper is found by its edges, and once the hand is calm a sharp picture is taken by itself. Only that picture is read. */
    async look(job, video, S) {
      const turn = CodeCam.turn, here = () => ToolKit.job === job && CodeCam.turn === turn && CodeCam.stream, frame = ScanEye.frame(1100), low = ScanKit.dots(frame, 300); let sum = 0; for (let i = 0; i < low.d.length; i += 16) sum += ScanWork.lum(low.d, i); const dark = sum / (low.d.length / 16) < 38;
      let q = null, rims = false, small = false; const got = dark ? null : await ScanKit.run('find', low).catch(() => null); if (!here()) return; if (got && ScanWork.area(got.q) >= .2) { q = got.q; rims = Boolean(got.rims); } else small = Boolean(got);
      // White paper on a white table has no edges. Its four black squares are there all the same.
      if ((!q || rims) && !dark) { const f = AnswerSheet.find(AnswerSheet.grey(frame)); if (f) { q = AnswerSheet.edges(f.at, frame); rims = false; } }
      const now = performance.now(), take = job.take; job.take = false; if (!q && S.quad && now - S.seen < 380 && !take) return; CodeCam.page(video, q, S.had / this.LONG); if (take) return this.shot(job, S, q, here, frame);
      if (!q) { S.quad = null; S.had = S.n = 0; if (now - S.lost > 700) { job.on = null; S.was = null; } if (now - S.lost > 2200 && now - S.told > 3200) { S.told = now; CodeCam.say(small ? 'Come closer, or zoom in' : this.tip(dark, S.turn++, job.list.length), dark ? 'warn' : ''); } return; }
      const moved = S.quad ? Math.max(...q.map((p, i) => Math.hypot(p[0] - S.quad[i][0], p[1] - S.quad[i][1]))) : 1, step = Math.min(260, now - S.seen); S.seen = S.lost = now; S.quad = q;
      if (S.was) { // this one is done: wait for the next, and look now and then whether it is another one after all
        if (ScanEye.alike(S.was, ScanEye.tiny(frame)) < .7) S.was = null; else { if (now - (job.saidAt || 0) > 2800) CodeCam.say(S.next, 'ok'); if (now - S.looked < 1500) return; S.looked = now; const s = await AnswerSheet.read(frame, job.t, true).catch(() => null); if (!here()) return; if (s && (s.lost || this.same(job, s, .2))) { S.none = 0; return; } if (!s && ++S.none < 2) return; S.none = 0; S.was = null; }
      }
      if (now < S.wait) return; if (rims) { S.had = S.n = 0; return CodeCam.say('Fit all four corners in the picture'); }
      ScanEye.quick(ScanEye.felt && ScanEye.hand.rate > 7); if (ScanEye.shaking || moved > (ScanEye.felt ? .05 : .03)) { S.had = Math.max(0, S.had - step); S.n = 0; return CodeCam.say(ScanEye.shaking ? 'The phone is shaking. Hold it with both hands.' : 'Hold still'); }
      S.had += step; S.n++; CodeCam.say('Hold still', 'ok'); if (S.had >= this.LONG && S.n >= 2) { const f = AnswerSheet.find(AnswerSheet.grey(frame)), c = f && AnswerSheet.edges(f.at, frame); if (c) q = c; CodeCam.page(video, q, 1); return this.shot(job, S, q, here, frame); }
    },
    /** Takes the picture and reads it. */
    async shot(job, S, q, here, frame) {
      const seen = ScanEye.tiny(frame); S.had = S.n = 0; CodeCam.say('Taking the picture', 'ok'); const got = await ScanEye.best(q, { wait: 900, tries: 3, go: here, say: t => CodeCam.say(t) }); ScanEye.quick(false); if (!got || !here()) return got?.im.close?.();
      CodeCam.say('Reading the sheet', 'ok'); const r = await AnswerSheet.shot(got.im, got.same ? q : null, job.t).catch(err => { console.warn(err); return null; }); got.im.close?.(); if (!here()) return; const now = performance.now(); S.seen = S.lost = S.looked = now; S.wait = now + 900;
      if (!r || r.lost) {
        S.bad++; S.wait = now + 1500; S.told = now + 1500; navigator.vibrate?.([40, 60, 40]);
        return CodeCam.say(r ? S.bad > 1 && AnswerSheet.all().length ? 'The code at the top cannot be read. Choose the test under “Right answers”.' : 'The code at the top was not clear. Come a little closer.' : got.sharp < .3 ? 'The picture was blurred. Hold the phone still.' : S.bad > 1 ? 'No black corner squares were found. Only sheets made in Fylunor can be marked.' : 'Not read yet. Keep all four black corner squares in view.', 'warn');
      }
      S.bad = 0; S.was = seen; S.next = 'Marked. Next sheet.'; if (this.same(job, r.s)) return CodeCam.say(S.next, 'ok'); job.saidAt = now; job.on = { t: r.s.t, roll: r.s.roll, set: r.s.set, ans: r.s.ans.map(a => ({ ...a })) }; this.add(job, r.s, r.c);
    },
    /** Is that the sheet that was marked last, or one that the teacher has already put right by hand? */
    same(job, s, slack = .05) {
      const o = job.on; if (s.roll && job.list.some(x => x.hand && x.roll === s.roll && x.t.id === s.t.id)) return true; if (!o || o.t.id !== s.t.id || (o.roll !== s.roll && slack < .1) || (o.set !== s.set && slack < .1)) return false;
      if (o.roll !== s.roll && o.roll && s.roll && !/\?/.test(o.roll + s.roll)) return false; return s.ans.reduce((n, a, i) => n + (a.a !== o.ans[i]?.a ? 1 : 0), 0) <= Math.max(2, s.ans.length * slack);
    },
    /** What to do when no sheet is seen. */
    tip(dark, i, had) {
      if (dark) return 'It is dark. Hold the phone above the sheet, or turn on the light.';
      const l = ['Fit the whole sheet inside the frame', 'Keep all four black corner squares in view', 'Hold the phone straight above the sheet']; return !i && had ? 'Ready for the next sheet' : l[i % 3];
    },
    /** A sheet goes on the list. The same student again takes the place of the first. */
    add(job, s, c) {
      const t = this.test(job, s.t); s.t = t; s.pic = AnswerSheet.flat(c, s.at, 1050); delete s.at; const i = s.roll && !s.roll.includes('?') ? job.list.findIndex(x => x.roll === s.roll && x.t.id === t.id) : -1; if (i >= 0) job.list.splice(i, 1); job.list.unshift(s); const r = AnswerSheet.score(s, t), d = AnswerSheet.doubts(s); CodeCam.beep(!d); CodeCam.say(`${s.roll ? `Roll ${s.roll}` : 'No roll number'}${r.ok ? `: ${r.marks} of ${r.most}` : ' read'}${d ? `, ${d} to look at` : ''}`, d ? 'warn' : 'ok'); this.list(job);
    },
    test(job, t) { const had = AnswerSheet.all().find(x => x.id === t.id); job.t = had ? { ...had, ...t } : job.t?.id === t.id ? job.t : { name: 'Test', keys: {}, plus: 1, minus: 0, ...t }; return job.t; },
    name: (job, s) => job.names?.get(String(s.roll).replace(/^0+(?=\d)/, '')) || '',
    list(job) {
      const el = $('#as-list'); if (!el) return; const { list } = job, open = list.reduce((a, s) => a + (AnswerSheet.doubts(s) ? 1 : 0), 0), noKey = list.length && !AnswerSheet.score(list[0], list[0].t).ok;
      el.innerHTML = `${noKey ? '<p class="tk-hint tk-note">The right answers of this test are not known here yet. Tap “Right answers” to type them.</p>' : ''}${list.length ? `<p class="tk-or">${Work.many(list.length, 'sheet')}${open ? ` · ${open} to look at` : ''}</p>` : ''}${list.slice(0, 200).map((s, i) => { const r = AnswerSheet.score(s, s.t), d = AnswerSheet.doubts(s), nm = this.name(job, s); return `<button type="button" class="rec" data-tk="own" data-o="open" data-i="${i}"><span class="glyph">${icon(d ? 'i-warn' : 'i-check')}</span><span class="rec-body"><span class="t">${esc(nm || (s.roll ? `Roll ${s.roll}` : 'No roll number'))}</span><span class="d">${nm ? `Roll ${esc(s.roll)} · ` : ''}${r.ok ? `${r.right} right, ${r.wrong} wrong, ${r.blank} empty` : `${s.ans.filter(a => a.a).length} answered`}${d ? ` · ${d} to look at` : ''}</span></span>${r.ok ? `<b class="as-mark">${r.marks}</b>` : ''}<span class="go">${icon('i-chev')}</span></button>`; }).join('')}<div class="tk-foot">${list.length ? `<button type="button" class="btn btn-ghost" data-tk="own" data-o="names">${icon('i-people')} ${job.names ? 'Names added' : 'Add names from a list'}</button><button type="button" class="btn btn-primary" data-tk="own" data-o="save">Save the marks</button>` : ''}</div>`;
    },
    keys(job) {
      CodeCam.stop(); const all = AnswerSheet.all(), t = job.t || (job.t = all[0] ? { ...all[0] } : null); if (!t) { ToolKit.show(`${ToolKit.head('Right answers', 'No test is known here yet. Read one sheet first, or make sheets with “Make answer sheets”.')}<div class="tk-foot"><button class="btn btn-primary" data-tk="own" data-o="back">Back</button></div>`); return; }
      const fs = AnswerSheet.keyFields(t.sets, t.o, t); ToolKit.show(`${ToolKit.head('Right answers', `${t.name} · ${Work.many(t.n, 'question')}`)}${all.length > 1 ? `<div class="tk-row"><label class="tk-label" for="as-which">Test</label><select class="tk-text" id="as-which" data-own="which">${all.map(x => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(x.name)} (${x.n})</option>`).join('')}</select></div>` : ''}${fs.map(f => f.type === 'area' ? `<div class="tk-row"><label class="tk-label" for="as-${f.id}">${esc(f.label)}</label><textarea class="tk-text" id="as-${f.id}" rows="4" spellcheck="false" placeholder="${esc(f.placeholder)}">${esc(f.value || '')}</textarea><p class="tk-hint">${esc(f.hint || '')}</p></div>` : `<div class="opt-row"><div style="flex:1"><label class="t" for="as-${f.id}">${esc(f.label)}</label></div><input class="num-input" type="number" inputmode="decimal" step="any" min="0" id="as-${f.id}" value="${esc(String(f.value))}"></div>`).join('')}<div class="cq-pair"><button type="button" class="btn btn-ghost" data-tk="own" data-o="fromsheet">${icon('i-camera')} Take them from a filled sheet</button></div><div class="tk-foot"><button class="btn btn-primary" data-tk="own" data-o="keep">Use these answers</button></div>`);
    },
    typed(job, el) { if (el.dataset.own === 'which') { const t = AnswerSheet.all().find(x => x.id === el.value); if (t) { job.t = { ...t }; this.keys(job); } } },
    one(job) {
      CodeCam.stop(); const s = job.list[job.at], t = s.t, r = AnswerSheet.score(s, t), look = s.ans.map((a, i) => [a, i]).filter(([a]) => !a.sure || job.every), chips = (list, on, o, i = 0) => `<div class="tk-chips">${list.map(([v, l]) => `<button type="button" class="chip${on === v ? ' on' : ''}" aria-pressed="${on === v}" data-tk="own" data-o="${o}" data-i="${i}" data-v="${v}">${l}</button>`).join('')}</div>`;
      ToolKit.show(`${ToolKit.head(this.name(job, s) || (s.roll ? `Roll ${s.roll}` : 'No roll number'), r.ok ? `${r.marks} of ${r.most} · ${r.right} right, ${r.wrong} wrong, ${r.blank} empty` : 'Not marked: the right answers are not known yet')}<div class="tk-view as-view"><div id="as-pic"></div></div>
        <div class="tk-row"><label class="tk-label" for="as-roll">Roll number${s.rollSure && s.roll ? '' : ' (please check)'}</label><input class="tk-text" id="as-roll" inputmode="numeric" value="${esc(s.roll)}" autocomplete="off"></div>
        ${t.sets > 1 ? `<div class="tk-row"><span class="tk-label">Set${s.set < 0 ? ' (please choose)' : ''}</span>${chips(Array.from({ length: t.sets }, (_, i) => [String(i), AnswerSheet.L[i]]), String(s.set), 'set')}</div>` : ''}
        ${look.map(([a, i]) => `<div class="tk-row"><span class="tk-label">Question ${i + 1}${a.sure ? '' : a.a.length > 1 ? ': more than one circle' : ': not clear'}</span>${chips([...Array.from({ length: t.o }, (_, k) => [AnswerSheet.L[k], AnswerSheet.L[k]]), ['', 'Empty']], a.a, 'ans', i)}</div>`).join('')}
        <div class="tk-foot">${job.every ? '' : `<button class="btn btn-ghost" data-tk="own" data-o="every">Change any answer</button>`}<button class="btn btn-ghost" data-tk="own" data-o="drop">Take this sheet out</button><button class="btn btn-primary" data-tk="own" data-o="back">Done</button></div>`); const c = AnswerSheet.marked(s, t, 1050); c.className = 'tk-page'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The sheet with its marks'); $('#as-pic').append(c);
    },
    async act(job, o, b) {
      if (CodeCam.press(o, b)) return; if (o === 'take') { job.take = true; return; } const s = job.list[job.at], roll = () => { const el = $('#as-roll'); if (el && s && el.value.trim() !== s.roll) { s.hand = true; s.roll = el.value.trim(); s.rollSure = Boolean(s.roll); } };
      if (o === 'open') { job.view = 'one'; job.at = +b.dataset.i; job.every = false; return this.one(job); } if (o === 'set') { roll(); s.hand = true; s.set = +b.dataset.v; return this.one(job); } if (o === 'ans') { roll(); s.hand = true; s.ans[+b.dataset.i] = { a: b.dataset.v, sure: true }; const y = $('#sheet').scrollTop; this.one(job); $('#sheet').scrollTop = y; return; } if (o === 'every') { roll(); job.every = true; return this.one(job); } if (o === 'drop') { job.list.splice(job.at, 1); job.view = ''; job.on = null; return this.own(job); }
      if (o === 'back') { if (job.view === 'one') { roll(); if (s.roll) s.rollSure = true; if (s.set >= 0) for (const a of s.ans) a.sure = true; } job.view = ''; return this.own(job); } if (o === 'keys') { job.view = 'key'; return this.keys(job); }
      if (o === 'keep') { const t = job.t, v = {}; for (const el of $$('#tk [id^="as-k_"], #as-plus, #as-minus')) v[el.id.slice(3)] = el.value; let k; try { k = AnswerSheet.keyed(v, t.n, t.sets); } catch (err) { return toast(err.message); } Object.assign(t, k); AnswerSheet.keep({ ...t }); for (const x of job.list) if (x.t.id === t.id) x.t = t; job.view = ''; toast('The right answers are kept on this device'); return this.own(job); }
      if (o === 'fromsheet') { const f = await pickFile('image/*'); if (!f || ToolKit.job !== job) return; const got = await AnswerSheet.photo(f, job.t).catch(() => null); if (!got || got.lost) return toast('No answer sheet was found in that photo'); const key = got.ans.map(a => a.a).join(','), at = got.t.sets > 1 ? Math.max(0, got.set) : 0, box = $(`#as-k_${AnswerSheet.L[at]}`); if (box) { box.value = AnswerSheet.say(key); toast(`${got.ans.filter(a => a.a).length} answers read${got.t.sets > 1 ? ` for set ${AnswerSheet.L[at]}` : ''}. Check them.`); } return; }
      if (o === 'files') { const list = await new Promise(done => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,application/pdf', multiple: true }); i.onchange = () => done([...i.files]); i.oncancel = () => done([]); i.click(); }); return this.files(job, list); }
      if (o === 'names') { const got = await DocFill.list(); if (ToolKit.job !== job) return; if (got) { const c = got.cols.findIndex(x => /roll|number|no\b|id|admission|रोल|క్రమ|సంఖ్య/i.test(x)), a = c >= 0 ? c : got.cols.findIndex((_, i) => got.rows.every(r => /^\d*$/.test(String(r[i] || '').trim()))), n = got.cols.findIndex((x, i) => i !== a && /name|student|नाम|పేరు/i.test(x)); if (a < 0 || got.cols.length < 2) toast('The list needs a column with roll numbers and one with names'); else job.names = new Map(got.rows.map(r => [String(r[a]).trim().replace(/^0+(?=\d)/, ''), String(r[n >= 0 ? n : a ? 0 : 1] || '').trim()])); } return this.own(job); }
      if (o === 'save') { const open = job.list.filter(x => AnswerSheet.doubts(x)).length; if (open && !await Dialog.confirm({ title: `${open} ${open === 1 ? 'sheet has' : 'sheets have'} something to look at`, message: 'Two circles, a faint one or a missing roll number. You can save now, or go back and look first.', ok: 'Save now', cancel: 'Look first' })) return ToolKit.job === job ? this.own(job) : undefined; if (ToolKit.job !== job) return; CodeCam.stop(); ToolKit.wait(this.title, 'Writing the marks'); job.out = await this.result(job); return ToolKit.done(); }
    },
    async files(job, list) {
      if (!list.length || ToolKit.job !== job) return; CodeCam.stop(); ToolKit.wait(this.title, 'Reading the sheets'); const bad = [], say = t => { const e = $('#tk .sheet-sub'); if (e) e.textContent = t; };
      for (const f of list) { try { if (/%PDF-/.test(await f.slice(0, 1024).text())) { const pdf = await PdfView.open(new Uint8Array(await f.arrayBuffer())); try { for (let i = 1; i <= Math.min(300, pdf.numPages); i++) { say(`${f.name}, page ${i} of ${pdf.numPages}`); const { canvas } = await PdfView.renderPage(pdf, i, { targetWidth: 1500 }), r = await AnswerSheet.shot(canvas, null, job.t); if (r?.s) this.add(job, r.s, r.c); else bad.push(`${f.name}, page ${i}`); } } finally { PdfView.close(pdf); } } else { say(f.name); const r = await AnswerSheet.shot(await AnswerSheet.pic(f, 2400), null, job.t); if (r?.s) this.add(job, r.s, r.c); else bad.push(f.name); } } catch (err) { console.warn(err); bad.push(f.name); } if (ToolKit.job !== job) return; }
      await this.own(job); if (bad.length) toast(`No answer sheet was found in ${bad.slice(0, 2).join(', ')}${bad.length > 2 ? ` and ${bad.length - 2} more` : ''}`);
    },
    async result(job) {
      const by = new Map(); for (const s of [...job.list].reverse()) { if (!by.has(s.t.id)) by.set(s.t.id, []); by.get(s.t.id).push(s); } const out = [];
      for (const list of by.values()) {
        const { t } = list[0], rows = list.map(s => ({ s, r: AnswerSheet.score(s, t), nm: this.name(job, s) })), L = AnswerSheet.L, sorted = [...rows].sort((a, b) => (parseInt(a.s.roll, 10) || 1e12) - (parseInt(b.s.roll, 10) || 1e12)), names = rows.some(x => x.nm), rank = x => 1 + rows.filter(y => y.r.marks > x.r.marks).length, keys = i => t.keys?.[L[i]]?.split(',') || [], good = rows.some(x => x.r.ok);
        const book = [Work.grid([['Roll number', ...(names ? ['Name'] : []), ...(t.sets > 1 ? ['Set'] : []), 'Right', 'Wrong', 'Empty', 'Marks', 'Out of', '%', 'Place'], ...sorted.map(x => [x.s.roll, ...(names ? [x.nm] : []), ...(t.sets > 1 ? [L[x.s.set] || '?'] : []), x.r.right, x.r.wrong, x.r.blank, x.r.marks, x.r.most, x.r.most ? Math.round(x.r.marks / x.r.most * 1000) / 10 : '', x.r.ok ? rank(x) : ''])], 'Marks').sheets[0], Work.grid([['Roll number', ...(t.sets > 1 ? ['Set'] : []), ...Array.from({ length: t.n }, (_, i) => `Q${i + 1}`)], ...sorted.map(x => [x.s.roll, ...(t.sets > 1 ? [L[x.s.set] || '?'] : []), ...x.s.ans.map(a => a.a || '-')])], 'Answers').sheets[0]];
        if (good) book.push(Work.grid([['Set', 'Question', 'Right answer', 'Got it right', '%', ...Array.from({ length: t.o }, (_, k) => `Chose ${L[k]}`), 'Left empty'], ...Array.from({ length: t.sets }, (_, k) => k).flatMap(k => { const l = rows.filter(x => t.sets === 1 || x.s.set === k); return l.length ? Array.from({ length: t.n }, (_, i) => { const ok = l.filter(x => x.r.each[i] === 'r').length; return [t.sets > 1 ? L[k] : '', i + 1, keys(k)[i] || '', ok, Math.round(ok / l.length * 100), ...Array.from({ length: t.o }, (_, c) => l.filter(x => x.s.ans[i].a === L[c]).length), l.filter(x => !x.s.ans[i].a).length]; }) : []; })], 'Questions').sheets[0]);
        out.push(FileTools.sheet(`${t.name}, marks`, { sheets: book, at: 0 })); const doc = await PDFLib.PDFDocument.create(); for (const x of sorted) { const im = await doc.embedJpg(await (await canvasBlob(AnswerSheet.marked(x.s, t, 1050), 'image/jpeg', .72)).arrayBuffer()); doc.addPage(PdfDraw.A4).drawImage(im, { x: 0, y: 0, width: PdfDraw.A4[0], height: PdfDraw.A4[1] }); } doc.setTitle(`${t.name}, marked sheets`); out.push({ name: `${t.name}, marked sheets.pdf`, kind: 'pdf', blob: new Blob([await doc.save()], { type: 'application/pdf' }) });
      }
      const marks = job.list.map(s => AnswerSheet.score(s, s.t)).filter(r => r.ok && r.most).map(r => r.marks / r.most); return { files: out, note: `${Work.many(job.list.length, 'sheet')} read.${marks.length ? ` The class has ${Math.round(marks.reduce((a, b) => a + b, 0) / marks.length * 100)}% on average.` : ''} Compare a few with the paper before you give the marks out.` };
    }
  }
});

Object.assign(AnswerSheet, {
  say: key => key.split(',').map((k, i) => `${i + 1} ${k ? [...k].join('/') : '-'}`).join('  '),
  keyFields(sets, o, t = {}) { const had = i => t.keys?.[this.L[i]] ? this.say(t.keys[this.L[i]]) : ''; return [...Array.from({ length: sets }, (_, i) => ({ id: `k_${this.L[i]}`, type: 'area', rows: 3, label: sets > 1 ? `Right answers of set ${this.L[i]}` : 'Right answers', placeholder: 'ABDCA BCADB', hint: i ? '' : 'Letters in order, or “1 A  2 C”. Two right ones: A/C. A star * gives everyone the mark.', value: had(i) })), { id: 'plus', type: 'number', label: 'Marks for a right answer', value: t.plus ?? 1, min: 0, step: .25 }, { id: 'minus', type: 'number', label: 'Taken off for a wrong one', value: t.minus ?? 0, min: 0, step: .25 }]; },
  keyed(v, n, sets) { const keys = {}; for (let i = 0; i < sets; i++) { const k = this.key(v[`k_${this.L[i]}`], n); if (k.some(Boolean)) keys[this.L[i]] = k.join(','); } return { keys, plus: Math.max(0, +v.plus || 0) || 1, minus: Math.max(0, +v.minus || 0) }; },
  async pic(f, most = 1900) { const im = await ToolKit.decode(f), k = Math.min(1, most / Math.max(im.width, im.height)), c = Pic.canvas(im.width * k, im.height * k); c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height); im.close?.(); return c; },
  async photo(f, as) { const r = await this.shot(await this.pic(f, 2400), null, as); return r?.s || r; }
});
