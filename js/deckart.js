/* Fylunor — charts, diagrams and finer things on slides.
 *
 * Everything here is written the way PowerPoint writes it: a chart is a real
 * chart with its numbers inside, a diagram is ordinary shapes in a group. So all
 * of it can be changed again, here or in PowerPoint.
 */

/* =========================================================
   Diagrams: words in, shapes out
   ========================================================= */
const DeckArt = {
  KINDS: {
    steps: ['Steps', 'M2 7h5l3 5-3 5H2l3-5zM10 7h4l3 5-3 5h-4l3-5zM17 7h2l3 5-3 5h-2'], boxes: ['Process', 'M2 8h5v8H2zM17 8h5v8h-5zM9 12h6M13 10l2 2-2 2'], cycle: ['Cycle', 'M12 2.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM5 15a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM19 15a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM16 6l2.500 6M9 18h6M5.500 12L8 6.500'],
    timeline: ['Timeline', 'M2 12h20M6 12V6M12 12v6M18 12V6'], cards: ['Numbered', 'M3 5h3v3H3zM9 6.500h12M3 10.500h3v3H3zM9 12h12M3 16h3v3H3zM9 17.500h12'], pyramid: ['Pyramid', 'M12 3L2 20h20zM8.500 9h7M5.500 14.500h13'], funnel: ['Funnel', 'M2 4h20l-7 9v7h-6v-7zM5 8.500h14'],
    venn: ['Overlap', 'M9 6a6 6 0 1 0 0 12A6 6 0 0 0 9 6zM15 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z'], quad: ['Four boxes', 'M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z'], org: ['Who is over whom', 'M9 3h6v4H9zM3 16h6v4H3zM15 16h6v4h-6zM12 7v4M6 16v-4h12v4'],
    numbers: ['Big numbers', 'M3 5h7v14H3zM14 5h7v14h-7zM5 9h3M5 15h3M16 9h3M16 15h3'], ticks: ['Ticks', 'M3 5l1.500 1.500L7 4M10 5.500h11M3 12l1.500 1.500L7 11M10 12.500h11M3 19l1.500 1.500L7 18M10 19.500h11'], stairs: ['Stairs', 'M2 20h20M2 20v-4h5v-4h5V8h5V4h5v16'],
    target: ['Target', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 11.500v1'], hub: ['One in the middle', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 9V5M12 15v4M9 12H5M15 12h4M10 2h4v3h-4zM10 19h4v3h-4zM1.500 10.500h4v3h-4zM18.500 10.500h4v3h-4z']
  },
  LIKE: { numbers: '120: What this number is\n45%: What this number is\n3 days: What this number is', ticks: 'First thing\nSecond thing\nThird thing\nFourth thing', stairs: 'Begin\nLearn\nGrow\nLead', target: 'Heart of it\nClose by\nFurther out', hub: 'Main idea\nOne side of it\nAnother side\nA third\nA fourth', steps: 'Plan\nBuild\nTest\nLaunch', boxes: 'Order\nPack\nSend\nDeliver', cycle: 'Plan\nDo\nCheck\nImprove', timeline: 'January: Begin\nMarch: First version\nJune: Open to all\nDecember: Review', cards: 'First: What happens here\nSecond: What happens here\nThird: What happens here', pyramid: 'Top\nMiddle\nBase', funnel: 'Visitors\nInterested\nBuyers', venn: 'One side\nOther side', quad: 'Strengths: What we do well\nWeaknesses: What we lack\nOpportunities: What could help\nThreats: What could hurt', org: 'Head\n  Manager\n    Team member\n    Team member\n  Manager\n    Team member' },
  MOST: 10,
  rows(text) { const l = String(text || '').replace(/\t/g, '  ').split('\n').map(s => s.trimEnd()).filter(s => s.trim()); return l.slice(0, 24); },
  part(s) { const m = /^\s*([^:：]{1,60})[:：]\s+(.+)$/.exec(s); return m ? [m[1].trim(), m[2].trim()] : [s.trim(), '']; },

  /* Letters of India are wider when bold than the ones measured with, and hang lower. */
  INDIC: /[\u0900-\u0D7F]/,
  /** The biggest size, in points, at which every one of the words fits its room. */
  fit(list, most, least = 9) {
    const g = (this.pen ||= Pic.canvas(1, 1).getContext('2d'));
    const ok = z => list.every(([t, w, h, k = 1]) => { const px = z * k * 4 / 3; const far = this.INDIC.test(t) ? 1.14 : 1; g.font = `600 ${px}px Manrope, "Noto Sans", "Nirmala UI", sans-serif`; let lines = 0; for (const p of t.split('\n')) { let at = 0; lines++; for (const word of p.split(/\s+/)) { const n = g.measureText(`${word} `).width * far; if (n > w + 4) return false; if (at + n > w && at) { lines++; at = 0; } at += n; } } return lines * px * 1.24 * (far > 1 ? 1.08 : 1) <= h; });
    let z = most; while (z > least && !ok(z)) z -= .5; return z;
  },

  /**
   * Shapes for a diagram inside a box of w by h.
   * @returns [{ g: shape, x, y, w, h, c: accent 1-6, t: [title, more], z, ink, al, an, adj, rot, see, n: item }]
   */
  lay(kind, text, W, H) {
    let raw = this.rows(text); if (kind === 'org') return this.org(raw, W, H); raw = raw.slice(0, kind === 'quad' ? 4 : kind === 'venn' ? 4 : this.MOST).map(s => this.part(s)); const n = raw.length, out = [], tall = H > W * 1.05, says = p => p.filter(Boolean).join('\n'), c = i => i % 6 + 1; if (!n) return out;
    if (kind === 'steps' || kind === 'boxes') {
      const gap = kind === 'steps' ? 0 : tall ? H * .06 : W * .045;
      if (tall) {
        const h = (H - gap * (n - 1) - (kind === 'steps' ? 10 * (n - 1) : 0)) / n, z = this.fit(raw.map(p => [says(p), W - 40, h - 14]), 26);
        raw.forEach((p, i) => { const y = i * (h + gap + (kind === 'steps' ? 10 : 0)); out.push({ g: 'roundRect', adj: 12000, x: 0, y, w: W, h, c: c(kind === 'steps' ? i : 0), t: p, z, n: i }); if (i && gap) out.push({ g: 'downArrow', x: W / 2 - gap * .42, y: y - gap * .92, w: gap * .84, h: gap * .84, c: 2 }); }); return out;
      }
      const per = n > 5 ? Math.ceil(n / 2) : n, lines = Math.ceil(n / per), lh = Math.min(H / lines - (lines > 1 ? 14 : 0), W / per * (kind === 'steps' ? .62 : .8)), w0 = kind === 'steps' ? W / (per - (per - 1) * .12) : (W - gap * (per - 1)) / per, step = kind === 'steps' ? w0 * .88 : w0 + gap, top = (H - lines * lh - (lines - 1) * 14) / 2, cut = Math.min(lh * .28, w0 * .16), room = kind === 'steps' ? w0 - cut * 2 - 12 : w0 - 18, z = this.fit(raw.map(p => [says(p), room, lh - 14]), 30);
      raw.forEach((p, i) => { const r = Math.floor(i / per), k = i % per, x = k * step, y = top + r * (lh + 14), m = Math.min(w0, lh); out.push({ g: kind === 'steps' ? (k ? 'chevron' : 'homePlate') : 'roundRect', adj: kind === 'steps' ? Math.round(cut / m * 1e5) : 12000, x, y, w: w0, h: lh, c: c(kind === 'steps' ? i : 0), t: p, z, n: i }); if (kind === 'boxes' && k) out.push({ g: 'rightArrow', x: x - gap * .88, y: y + lh / 2 - gap * .4, w: gap * .76, h: gap * .8, c: 2 }); }); return out;
    }
    if (kind === 'cycle') {
      const R = Math.min(W, H) / 2, d = Math.min(R * .92, 2 * R * Math.sin(Math.PI / Math.max(3, n)) / (1 + Math.sin(Math.PI / Math.max(3, n))) * .84), wide = Math.min(1.5, Math.max(1, W / H)), rx = (R - d / 2) * wide, ry = R - d / 2, w = d * Math.min(1.35, wide), z = this.fit(raw.map(p => [says(p), w * .72, d * .66]), 28), at = a => [W / 2 + rx * Math.sin(a), H / 2 - ry * Math.cos(a)];
      raw.forEach((p, i) => { const [x, y] = at(i / n * 2 * Math.PI); out.push({ g: 'ellipse', x: x - w / 2, y: y - d / 2, w, h: d, c: c(i), t: p, z, n: i }); });
      if (n > 1) raw.forEach((p, i) => { const a = (i + .5) / n * 2 * Math.PI, [x, y] = at(a), s = Math.min(d * .3, 44), dir = Math.atan2(ry * Math.sin(a), rx * Math.cos(a)) * 180 / Math.PI; out.push({ g: 'rightArrow', x: x - s / 2, y: y - s / 2, w: s, h: s, c: 0, rot: (dir + 360) % 360 }); }); return out;
    }
    if (kind === 'timeline') {
      if (tall) { const h = H / n, z = this.fit(raw.map(p => [says(p), W - 70, h - 12]), 24); out.push({ g: 'rect', x: 17, y: h / 2, w: 5, h: H - h, c: 0 }); raw.forEach((p, i) => { out.push({ g: 'ellipse', x: 5, y: h * (i + .5) - 14, w: 28, h: 28, c: c(i) }); out.push({ g: 'text', x: 52, y: h * i, w: W - 52, h, t: p, z, al: 'l', an: 'ctr', n: i }); }); return out; }
      const s = W / n, mid = H / 2, z = this.fit(raw.map(p => [says(p), Math.min(W, s * (n > 3 ? 1.7 : 1)) - 20, H * .32]), 26), w = Math.min(W, s * (n > 3 ? 1.7 : 1)); out.push({ g: 'rect', x: 0, y: mid - 3, w: W, h: 6, c: 0 });
      raw.forEach((p, i) => { const x = s * (i + .5), up = i % 2 === 0, left = Math.max(0, Math.min(W - w, x - w / 2)); out.push({ g: 'rect', x: x - 1.5, y: up ? mid - H * .14 : mid, w: 3, h: H * .14, c: c(i) }); out.push({ g: 'ellipse', x: x - 13, y: mid - 13, w: 26, h: 26, c: c(i) }); out.push({ g: 'text', x: left, y: up ? mid - H * .14 - H * .34 : mid + H * .14, w, h: H * .34, t: p, z, al: left < x - w / 2 - 1 ? 'r' : left > x - w / 2 + 1 ? 'l' : 'ctr', an: up ? 'b' : 't', n: i }); }); return out;
    }
    if (kind === 'cards') {
      const gap = Math.min(14, H * .03), h = Math.min(110, (H - gap * (n - 1)) / n), top = (H - n * h - (n - 1) * gap) / 2, d = h * .72, z = this.fit(raw.map(p => [says(p), W - h - 30, h - 10]), 26);
      raw.forEach((p, i) => { const y = top + i * (h + gap); out.push({ g: 'roundRect', adj: 16000, x: h * .5, y, w: W - h * .5, h, c: c(i), see: 18, t: p, z, al: 'l', pad: h * .62, dark: true, n: i }); out.push({ g: 'ellipse', x: h * .14, y: y + (h - d) / 2, w: d, h: d, c: c(i), t: [String(i + 1), ''], z: Math.min(30, d * .42) }); }); return out;
    }
    if (kind === 'pyramid' || kind === 'funnel') {
      const w = Math.min(W * .5, H * 1.15), h = H / n, z = this.fit(raw.map(p => [says(p), W - w - 40, h - 8]), 24);
      raw.forEach((p, i) => { const y = i * h, k = kind === 'pyramid' ? i : n - 1 - i, end = kind === 'funnel' ? .28 : 0, a = w * (end + (1 - end) * k / n), b = w * (end + (1 - end) * (k + 1) / n), g = h - 5; out.push({ g: a < 1 ? 'triangle' : 'trapezoid', adj: a < 1 ? 50000 : Math.round((b - a) / 2 / Math.min(b, g) * 1e5), x: (w - b) / 2, y, w: b, h: g, c: c(i), fv: kind === 'funnel' }); out.push({ g: 'rect', x: w / 2 + (a + b) / 4 + 6, y: y + g / 2 - 1, w: Math.max(4, w + 14 - (w / 2 + (a + b) / 4 + 6)), h: 2, c: c(i) }); out.push({ g: 'text', x: w + 20, y, w: W - w - 20, h: g, t: p, z, al: 'l', an: 'ctr', n: i }); }); return out;
    }
    if (kind === 'venn') {
      const d = n === 1 ? Math.min(W, H) : n === 2 ? Math.min(H, W / 1.62) : Math.min(H / 1.6, W / 1.62), o = d * .31, z = this.fit(raw.map(p => [says(p), d * .5, d * .4]), 26), spots = [[], [[0, 0]], [[-1, 0], [1, 0]], [[0, -.95], [-1, .85], [1, .85]], [[0, -1], [1, 0], [0, 1], [-1, 0]]][n];
      raw.forEach((p, i) => { const [x, y] = spots[i]; out.push({ g: 'ellipse', x: W / 2 + x * o - d / 2, y: H / 2 + y * o - d / 2, w: d, h: d, c: c(i), see: 45 }); }); const push = n < 2 ? 0 : n === 4 ? .84 : .62;
      raw.forEach((p, i) => { const [x, y] = spots[i], w = d * .54, h = d * .42; out.push({ g: 'text', x: W / 2 + x * (o + d * push * .28) - w / 2, y: H / 2 + y * (o + d * push * .28) - h / 2, w, h, t: p, z, al: 'ctr', an: 'ctr', n: i }); }); return out;
    }
    if (kind === 'numbers') {
      const cols = tall ? (n > 3 ? 2 : 1) : n > 4 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / cols), gap = 18, w = (W - gap * (cols - 1)) / cols, h = Math.min(H * (rows > 1 ? 1 : .74), (H - gap * (rows - 1)) / rows), top = (H - rows * h - (rows - 1) * gap) / 2, z1 = this.fit(raw.map(p => [p[0], w - 28, h * .42]), raw.some(p => this.INDIC.test(p[0])) ? 46 : 72, 14), z2 = this.fit(raw.map(p => [p[1] || ' ', w - 28, h * .4]), Math.min(24, z1 * .6), 9);
      raw.forEach((p, i) => { const x = i % cols * (w + gap), y = top + Math.floor(i / cols) * (h + gap); out.push({ g: 'rect', x, y, w, h, c: c(i), see: 14, dark: true, t: p, z: z1, k: z2 / z1, n: i }); out.push({ g: 'rect', x, y, w, h: 7, c: c(i) }); }); return out;
    }
    if (kind === 'ticks') {
      const cols = n > 5 && !tall ? 2 : 1, rows = Math.ceil(n / cols), gap = 14, w = (W - 40 * (cols - 1)) / cols, h = Math.min(92, (H - gap * (rows - 1)) / rows), top = (H - rows * h - (rows - 1) * gap) / 2, d = Math.min(46, h * .72), z = this.fit(raw.map(p => [says(p), w - d - 34, h - 6]), 28);
      raw.forEach((p, i) => { const x = Math.floor(i / rows) * (w + 40), y = top + i % rows * (h + gap); out.push({ g: 'roundRect', adj: 24000, x, y: y + (h - d) / 2, w: d, h: d, c: c(i), t: ['✓', ''], z: d * .46 }); out.push({ g: 'text', x: x + d + 14, y, w: w - d - 14, h, t: p, z, al: 'l', an: 'ctr', n: i }); }); return out;
    }
    if (kind === 'stairs') {
      const gap = 6, w = (W - gap * (n - 1)) / n, low = Math.min(H * .34, H / (n + .5) * 1.4), z = this.fit(raw.map(p => [says(p), w - 16, low - 18]), 26);
      raw.forEach((p, i) => { const h = n === 1 ? H : low + (H - low) * i / (n - 1); out.push({ g: 'rect', x: i * (w + gap), y: H - h, w, h, c: c(i), t: p, z, an: 't', n: i }); }); return out;
    }
    if (kind === 'target') {
      const d = Math.min(H, W * .5), h = H / n, z = this.fit(raw.map(p => [says(p), W - d - 60, h - 8]), 26);
      for (let i = n - 1; i >= 0; i--) { const e = d * (i + 1) / n; out.push({ g: 'ellipse', x: (d - e) / 2, y: (H - e) / 2, w: e, h: e, c: c(i) }); }
      raw.forEach((p, i) => { const y = h * (i + .5), r = d / 2 / n * (i + .5), dy = Math.max(-r, Math.min(r, y - H / 2)), x = d / 2 + Math.sqrt(Math.max(0, r * r - dy * dy)), at = H / 2 + dy; out.push({ g: 'ellipse', x: x - 5, y: at - 5, w: 10, h: 10, c: 0 }); const x2 = d + 34, len = Math.hypot(x2 - x, y - at), turn = Math.atan2(y - at, x2 - x) * 180 / Math.PI; out.push({ g: 'rect', x: (x + x2) / 2 - len / 2, y: (at + y) / 2 - 1.25, w: len, h: 2.5, c: 0, rot: (turn + 360) % 360 }); out.push({ g: 'ellipse', x: x2, y: y - 8, w: 16, h: 16, c: c(i) }); out.push({ g: 'text', x: x2 + 22, y: h * i, w: W - x2 - 22, h, t: p, z, al: 'l', an: 'ctr', n: i }); }); return out;
    }
    if (kind === 'hub') {
      const m = n - 1, wide = Math.min(W * .27, m > 6 ? W * .22 : W * .27), hi = Math.min(H * .23, 120), big = Math.min(H * .4, W * .26), rx = W / 2 - wide / 2, ry = H / 2 - hi / 2, z = this.fit(raw.slice(1).map(p => [says(p), wide - 18, hi - 10]).concat([[says(raw[0]), big * .74, big * .5]]), 26), spots = raw.slice(1).map((_, i) => { const a = (i / m) * 2 * Math.PI - (m === 2 ? Math.PI / 2 : m === 4 ? Math.PI / 4 : 0); return m === 4 ? [W / 2 + (i === 0 || i === 3 ? -1 : 1) * rx, H / 2 + (i < 2 ? -1 : 1) * ry] : [W / 2 + rx * Math.sin(a), H / 2 - ry * Math.cos(a)]; });
      for (const [i, [x, y]] of spots.entries()) { const dx = x - W / 2, dy = y - H / 2, len = Math.hypot(dx, dy); out.push({ g: 'rect', x: (x + W / 2) / 2 - len / 2, y: (y + H / 2) / 2 - 2, w: len, h: 4, c: c(i + 1), rot: (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360 }); }
      out.push({ g: 'ellipse', x: W / 2 - big / 2 * 1.2, y: H / 2 - big / 2, w: big * 1.2, h: big, c: 1, t: raw[0], z: Math.min(30, z * 1.15), n: 0 });
      spots.forEach(([x, y], i) => out.push({ g: 'roundRect', adj: 18000, x: x - wide / 2, y: y - hi / 2, w: wide, h: hi, c: c(i + 1), t: raw[i + 1], z, n: i + 1 })); return out;
    }
    const gap = 12, cols = n < 3 && !tall ? n : 2, rows = Math.ceil(n / cols), w = (W - gap * (cols - 1)) / cols, h = (H - gap * (rows - 1)) / rows, z = this.fit(raw.map(p => [says(p), w - 36, h - 34]), 32);
    raw.forEach((p, i) => out.push({ g: 'roundRect', adj: 6000, x: i % cols * (w + gap), y: Math.floor(i / cols) * (h + gap), w, h, c: c(i), t: p, z, al: p[1] ? 'l' : 'ctr', an: p[1] ? 't' : 'ctr', pad: 16, n: i })); return out;
  },
  /** Two spaces more is one step lower. */
  org(raw, W, H) {
    const base = Math.min(...raw.map(s => s.search(/\S/))), root = { kids: [], lv: -1 }, way = [root], all = [], out = [];
    raw.forEach((s, i) => { const lv = Math.min(Math.round((s.search(/\S/) - base) / 2), way.length - 1), me = { t: this.part(s), lv, kids: [], n: i, pad: lv }; way.length = lv + 1; way[lv].kids.push(me); way.push(me); all.push(me); });
    let leaf = 0; const seat = q => { if (!q.kids.length) q.at = leaf++; else { q.kids.forEach(seat); q.at = (q.kids[0].at + q.kids[q.kids.length - 1].at) / 2; } }; root.kids.forEach(seat);
    const deep = Math.max(...all.map(q => q.lv)) + 1, cw = W / Math.max(1, leaf), w = Math.min(cw * .88, 260), ch = H / (deep + (deep - 1) * .45), h = Math.min(ch, 110), rise = deep > 1 ? (H - h) / (deep - 1) : 0, z = this.fit(all.map(q => [q.t.filter(Boolean).join('\n'), w - 14, h - 8]), 26, 7), x = q => cw * (q.at + .5), y = q => q.lv * rise + (deep === 1 ? (H - h) / 2 : 0);
    const bar = (x1, y1, x2, y2) => out.push({ g: 'rect', x: Math.min(x1, x2) - 1, y: Math.min(y1, y2) - 1, w: Math.abs(x1 - x2) + 2, h: Math.abs(y1 - y2) + 2, c: 0 });
    for (const q of all) if (q.kids.length) { const m = y(q) + h + (rise - h) / 2, k = q.kids; bar(x(q), y(q) + h, x(q), m); if (k.length > 1) bar(x(k[0]), m, x(k[k.length - 1]), m); for (const j of k) bar(x(j), m, x(j), y(j)); }
    for (const q of all) out.push({ g: 'roundRect', adj: 14000, x: x(q) - w / 2, y: y(q), w, h, c: q.lv % 6 + 1, t: q.t, z, n: q.n, lv: q.lv }); return out;
  },

  /* ---------- a chart as it looks on this slide ---------- */
  /** Ours are drawn by our own drawer, in the design's colours. Office's text is 1.7 times the page's. */
  BIG: 1.7,
  svg(p, o, fam, w, h) {
    const k = 4 / 3 * this.BIG, col = n => p.color(p.frag(p.xml('ppt/presentation.xml'), `<a:solidFill><a:schemeClr val="${n}"/></a:solidFill>`), fam)?.hex || '#333333', tx = col('tx1'), face = PtDeep(PtDeep(p.xml(fam.theme), 'minorFont')[0], 'latin')[0]?.getAttribute('typeface'); let s = DocChart.svg(o, w / k, h / k, 'sans').replace('<svg ', '<svg preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible;font-family:' + Pptx.family(face).replace(/"/g, "'") + '" ');
    const swap = new Map([[DocChart.INK.title, tx], [DocChart.INK.text, tx], [DocChart.INK.soft, tx], [DocChart.INK.zero, tx], ...(o.p === 'mix' ? DocChart.PALS.mix[1].map((c, i) => [c, col(`accent${i + 1}`)]) : [])]);
    s = s.replaceAll(`stroke="${DocChart.INK.grid}"`, `stroke="${tx}" stroke-opacity=".16"`).replace(/(fill|stroke)="(#[0-9a-f]{6})"/gi, (m, a, c) => `${a}="${swap.get(c.toLowerCase()) || c}"`); return s;
  }
};

Object.assign(Pptx.prototype, {
  /* ================= charts ================= */
  CHART: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  /** A chart's own part, and the sheet inside it. @returns the id the slide knows it by */
  async chartPart(slide, o, old = '') {
    const fam = this.family(slide), font = PtDeep(PtDeep(this.xml(fam.theme), 'minorFont')[0], 'latin')[0]?.getAttribute('typeface') || 'Calibri', { chart, book } = await DocChart.parts(o, font), had = /fychart\d*\.xml$/.test(old) && this.linked(old, 'package'), part = had ? old : this.free('ppt/charts/fychart', 'xml'), sheet = had || this.free('ppt/embeddings/fychart', 'xlsx'), scheme = (hex, name, more = '') => [`<a:srgbClr val="${hex.slice(1).toUpperCase()}"/>`, `<a:schemeClr val="${name}">${more}</a:schemeClr>`];
    let x = chart.replace(/sz="(\d+)"/g, (m, n) => `sz="${Math.round(n * DeckArt.BIG / 50) * 50}"`); for (const [a, b] of [scheme(DocChart.INK.title, 'tx1'), scheme(DocChart.INK.text, 'tx1'), scheme(DocChart.INK.soft, 'tx1'), scheme(DocChart.INK.zero, 'tx1'), scheme(DocChart.INK.grid, 'tx1', '<a:alpha val="16000"/>'), ...(o.p === 'mix' ? DocChart.PALS.mix[1].map((c, i) => scheme(c, `accent${i + 1}`)) : [])]) x = x.replaceAll(a, b);
    this.parts.set(part, PptxNew.HEAD + x); this.docs.delete(part); if (had) { this.parts.set(sheet, new Uint8Array(await book.arrayBuffer())); return ''; }
    this.typed(part, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml'); this.parts.set(sheet, new Uint8Array(await book.arrayBuffer())); this.typed(sheet, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); this.link(part, 'package', sheet); return this.link(slide, 'chart', part);
  },
  async addChart(slide, o, b) {
    const id = await this.chartPart(slide, o);
    return this.add(slide, `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="2" name="Chart" descr="${esc(DocChart.words(o).slice(0, 900))}"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${this.xf(b, 'p:xfrm')}<a:graphic><a:graphicData uri="${this.CHART}"><c:chart xmlns:c="${this.CHART}" r:id="${id}"/></a:graphicData></a:graphic></p:graphicFrame>`);
  },
  chartOf(t) { const c = PtDeep(t.e, 'chart')[0], part = c && this.rels(t.part).get(PtRid(c, 'id'))?.target; return part && this.parts.has(part) ? DocChart.fromWord(this.xml(part).documentElement) : null; },
  async setChart(t, o) { const c = PtDeep(t.e, 'chart')[0], id = await this.chartPart(t.part, o, this.rels(t.part).get(PtRid(c, 'id'))?.target); if (id) c.setAttributeNS(PtNS.r, 'r:id', id); this.describe(t, DocChart.words(o).slice(0, 900)); },

  /* ================= diagrams ================= */
  /** Black or white over an accent: whichever is read more easily. */
  inkOn(slide, n) { const fam = this.family(slide), doc = this.xml('ppt/presentation.xml'), hex = v => this.color(this.frag(doc, `<a:solidFill><a:schemeClr val="${v}"/></a:solidFill>`), fam)?.hex || '#888888', lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, a = lum(hex(`accent${n}`)); return (a + .05) / .05 > 1.05 / (a + .05) * 1.35 ? '<a:srgbClr val="111111"/>' : '<a:srgbClr val="FFFFFF"/>'; },
  addDiagram(slide, kind, text, b) {
    const list = DeckArt.lay(kind, text, b.w, b.h); if (!list.length) throw new Error('Type some words first'); const tx = '<a:schemeClr val="tx1"/>', inks = [0, 1, 2, 3, 4, 5, 6].map(n => n ? this.inkOn(slide, n) : tx);
    const run = (s, z, bold, ink) => `<a:r><a:rPr lang="en-IN" sz="${Math.round(z * 100)}"${bold ? ' b="1"' : ''}><a:solidFill>${ink}</a:solidFill></a:rPr><a:t>${esc(s)}</a:t></a:r>`;
    const one = q => {
      const words = q.t && q.t.some(Boolean), ink = q.g === 'text' || q.dark ? tx : inks[q.c], al = q.al || 'ctr', col = q.c ? `accent${q.c}` : 'tx1', pad = Math.round((q.pad ?? 6) * PX), fill = q.g === 'text' ? '<a:noFill/>' : `<a:solidFill><a:schemeClr val="${col}">${q.see || !q.c ? `<a:alpha val="${(q.see || 35) * 1000}"/>` : ''}</a:schemeClr></a:solidFill>`;
      const f = `<a:xfrm${q.rot ? ` rot="${Math.round(q.rot * 60000)}"` : ''}${q.fv ? ' flipV="1"' : ''}><a:off x="${Math.round((b.x + q.x) * PX)}" y="${Math.round((b.y + q.y) * PX)}"/><a:ext cx="${Math.round(q.w * PX)}" cy="${Math.round(q.h * PX)}"/></a:xfrm>`;
      return `<p:sp><p:nvSpPr><p:cNvPr id="2" name="${words && q.n !== undefined ? `Item ${q.n + 1}${q.lv ? ` level ${q.lv}` : ''}` : 'Diagram shape'}"/><p:cNvSpPr${q.g === 'text' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr>${f}<a:prstGeom prst="${q.g === 'text' ? 'rect' : q.g}"><a:avLst>${q.adj !== undefined ? `<a:gd name="adj" fmla="val ${q.adj}"/>` : ''}</a:avLst></a:prstGeom>${fill}<a:ln><a:noFill/></a:ln></p:spPr>` +
        `<p:txBody><a:bodyPr wrap="square" lIns="${pad}" tIns="${Math.min(pad, (q.an === 't' ? 14 : 5) * PX)}" rIns="${Math.min(pad, 8 * PX)}" bIns="${Math.min(pad, 5 * PX)}" rtlCol="0" anchor="${q.an || 'ctr'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${words ? q.t.filter(Boolean).map((s, i) => `<a:p>${i && q.k && DeckArt.INDIC.test(q.t[0]) ? `<a:pPr algn="${al}"><a:spcBef><a:spcPts val="${Math.round(q.z * 30)}"/></a:spcBef></a:pPr>` : `<a:pPr algn="${al}"/>`}${run(s, i ? q.z * (q.k || .86) : q.z, !i, ink)}</a:p>`).join('') : '<a:p><a:endParaRPr lang="en-IN"/></a:p>'}</p:txBody></p:sp>`;
    };
    const x = `<a:off x="${Math.round(b.x * PX)}" y="${Math.round(b.y * PX)}"/><a:ext cx="${Math.round(b.w * PX)}" cy="${Math.round(b.h * PX)}"/>`;
    return this.add(slide, `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="2" name="Diagram ${kind}" descr="${esc(`${DeckArt.KINDS[kind][0]}: ${DeckArt.rows(text).map(s => s.trim()).join('; ')}`.slice(0, 900))}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>${x}${x.replaceAll('a:off', 'a:chOff').replaceAll('a:ext', 'a:chExt')}</a:xfrm></p:grpSpPr>${list.map(one).join('')}</p:grpSp>`);
  },
  isDiagram(e) { return e?.localName === 'grpSp' && /^Diagram /.test(this.nv(e)?.getAttribute('name') || ''); },
  /** Another design has other colours, so the words on them may have to turn black or white. */
  reink() {
    for (const s of this.slides) { let did = false; const ink = {}; for (const g of PtDeep(this.xml(s), 'grpSp')) if (this.isDiagram(g)) for (const e of PtKids(g, 'sp')) { const c = PtPath(e, 'spPr', 'solidFill', 'schemeClr'), n = /^accent(\d)$/.exec(c?.getAttribute('val') || '')?.[1]; if (!n || PtKid(c, 'alpha')) continue; const to = /"(\w+)"/.exec(ink[n] ||= this.inkOn(s, n))[1]; for (const r of PtDeep(PtKid(e, 'txBody'), 'srgbClr')) if (/^(111111|FFFFFF)$/.test(r.getAttribute('val')) && r.getAttribute('val') !== to) { r.setAttribute('val', to); did = true; } } if (did) this.keep(s); }
  },
  /** The size its words were made for, against the size it has now. */
  drawnAt(e) { const b = this.isDiagram(e) && this.box(PtPath(e, 'grpSpPr', 'xfrm')); return b && b.cw && b.ch ? Math.min(b.w / b.cw, b.h / b.ch) : 0; },
  /** What a diagram says now, with whatever was typed into it since. */
  diagramOf(t) {
    const kind = t?.kind === 'grpSp' && /^Diagram (\w+)$/.exec(this.nv(t.e)?.getAttribute('name') || '')?.[1]; if (!kind || !DeckArt.KINDS[kind]) return null;
    const items = PtKids(t.e, 'sp').map(s => ({ m: /^Item (\d+)(?: level (\d+))?$/.exec(this.nv(s)?.getAttribute('name') || ''), s })).filter(x => x.m).sort((a, b) => a.m[1] - b.m[1]);
    return { kind, text: items.map(({ m, s }) => '  '.repeat(+m[2] || 0) + (l => l[1] ? `${l[0]}: ${l.slice(1).join(' ')}` : l[0] || '')(this.lines(PtKid(s, 'txBody')).map(v => v.replace(/\s+/g, ' ').trim()).filter(Boolean))).join('\n') };
  },

  /* ================= several things together ================= */
  group(slide, things) {
    if (things.some(t => t.ph || t.kind === 'table')) throw new Error('Tables and the places of an arrangement cannot be put in a group');
    const doc = this.xml(slide), tree = Pptx.tree(doc), top = t => { let e = t.e; while (/^(Choice|Fallback|AlternateContent)$/.test(e.parentNode.localName)) e = e.parentNode; return e; }, all = things.map(t => ({ t, e: top(t) })).sort((a, b) => a.e.compareDocumentPosition(b.e) & 4 ? -1 : 1), u = v => Math.round(v * PX);
    const bs = things.map(t => this.reach(t)), x1 = Math.min(...bs.map(b => b.x)), y1 = Math.min(...bs.map(b => b.y)), x2 = Math.max(...bs.map(b => b.x + b.w)), y2 = Math.max(...bs.map(b => b.y + b.h)), at = `x="${u(x1)}" y="${u(y1)}"`, size = `cx="${u(x2 - x1)}" cy="${u(y2 - y1)}"`;
    const last = all[all.length - 1].e, mark = doc.createComment(''); last.after(mark); const g = this.add(slide, `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="2" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off ${at}/><a:ext ${size}/><a:chOff ${at}/><a:chExt ${size}/></a:xfrm></p:grpSpPr></p:grpSp>`);
    for (const { t, e } of all) { this.unstep(slide, this.id(t.e), true); g.append(e); } mark.replaceWith(g); void tree; this.keep(slide); return g;
  },
  /** The upright box a turned thing takes up. */
  reach(t) { const a = (t.rot || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = t.w * c + t.h * s, h = t.w * s + t.h * c; return { x: t.x + (t.w - w) / 2, y: t.y + (t.h - h) / 2, w, h }; },
  ungroup(t) {
    const g = t.e, x = PtKid(PtKid(g, 'grpSpPr'), 'xfrm'), b = this.box(x); if (b.fh || b.fv) throw new Error('A mirrored group cannot be taken apart. Turn it back first.');
    const kx = b.w / (b.cw || b.w || 1), ky = b.h / (b.ch || b.h || 1), a = (b.rot || 0) * Math.PI / 180, mx = b.x + b.w / 2, my = b.y + b.h / 2, out = [];
    for (const k of PtKids(g, 'sp', 'pic', 'cxnSp', 'grpSp', 'graphicFrame', 'AlternateContent')) {
      const e = k.localName === 'AlternateContent' ? null : k, f = e && (e.localName === 'graphicFrame' ? PtKid(e, 'xfrm') : PtKid(PtKid(e, 'spPr', 'grpSpPr'), 'xfrm')), o = f && this.box(f);
      if (o) { const w = o.w * kx, h = o.h * ky, cx = b.x + (o.x - b.cx) * kx + w / 2 - mx, cy = b.y + (o.y - b.cy) * ky + h / 2 - my, nx = mx + cx * Math.cos(a) - cy * Math.sin(a), ny = my + cx * Math.sin(a) + cy * Math.cos(a), u = v => Math.round(v * PX), p = PtKid(f, 'off'), s = PtKid(f, 'ext'), rot = ((o.rot || 0) + (b.rot || 0)) % 360; p.setAttribute('x', u(nx - w / 2)); p.setAttribute('y', u(ny - h / 2)); s.setAttribute('cx', u(w)); s.setAttribute('cy', u(h)); rot ? f.setAttribute('rot', Math.round(rot * 60000)) : f.removeAttribute('rot'); }
      g.before(k); if (e) out.push(e);
    }
    this.unstep(t.part, this.id(g), true); g.remove(); this.keep(t.part); return out;
  },

  /* ================= finer looks ================= */
  /** How much of what is behind shows through a fill, 0 to 100. */
  seeThrough(t, n) {
    const p = this.spPr(t.e); if (!PtKid(p, 'solidFill', 'gradFill')) { if (!t.fill?.c) return false; this.paint(t, t.fill.c.hex); }
    for (const c of PtDeep(PtKid(p, 'solidFill', 'gradFill'), '*').filter(e => /Clr$/.test(e.localName))) { for (const a of PtKids(c, 'alpha')) a.remove(); if (n) c.append(this.el(c.ownerDocument, 'alpha', { val: (100 - n) * 1000 })); } this.keep(t.part); return true;
  },
  seen(t) { const a = PtDeep(PtKid(this.spPr(t.e), 'solidFill', 'gradFill'), 'alpha')[0]; return a ? 100 - Math.round(PtNum(a, 'val') / 1000) : 0; },
  blend(t, a, b) { const p = this.spPr(t.e), c = h => `<a:srgbClr val="${h.replace('#', '')}"/>`; this.put(p, this.frag(p.ownerDocument, `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0">${c(a)}</a:gs><a:gs pos="100000">${c(b)}</a:gs></a:gsLst><a:lin ang="2700000" scaled="0"/></a:gradFill>`), PtOrder.spPr, PtFills); this.keep(t.part); },
  /** Light and contrast from -100 to 100, see-through from 0 to 100, and grey. */
  pictureLook(t) { const b = PtKid(PtKid(t.e, 'blipFill'), 'blip'), l = PtKid(b, 'lum'), a = PtKid(b, 'alphaModFix'); return { light: Math.round(PtNum(l, 'bright') / 1000), contrast: Math.round(PtNum(l, 'contrast') / 1000), see: a ? 100 - Math.round(PtNum(a, 'amt', 1e5) / 1000) : 0, grey: Boolean(PtKid(b, 'grayscl')) }; },
  setPictureLook(t, o) {
    const b = PtKid(PtKid(t.e, 'blipFill'), 'blip'), now = { ...this.pictureLook(t), ...o }, ext = PtKid(b, 'extLst'), put = e => b.insertBefore(e, ext || null); for (const k of PtKids(b, 'lum', 'alphaModFix', 'grayscl')) k.remove(); const doc = b.ownerDocument;
    if (now.see) put(this.el(doc, 'alphaModFix', { amt: (100 - now.see) * 1000 })); if (now.grey) put(this.el(doc, 'grayscl')); if (now.light || now.contrast) put(this.el(doc, 'lum', { bright: now.light * 1000 || null, contrast: now.contrast * 1000 || null })); this.keep(t.part);
  },
  /** The same for the screen: towards white or black, then the contrast. */
  pictureCss(blip) {
    const l = PtKid(blip, 'lum'), b = PtNum(l, 'bright') / 1e5, c = PtNum(l, 'contrast') / 1e5, f = []; if (PtKid(blip, 'grayscl')) f.push('grayscale(1)'); if (c) f.push(`contrast(${(c < 0 ? 1 + c : 1 / Math.max(.05, 1 - c)).toFixed(3)})`); if (b < 0) f.push(`brightness(${(1 + b).toFixed(3)})`); if (b > 0) f.push(`invert(1) brightness(${(1 - b).toFixed(3)}) invert(1)`); return f.length ? `filter:${f.join(' ')};` : '';
  },
  /** The look of one thing, to be put on others. */
  liftLook(t) { const p = PtKid(t.e, 'spPr'), r = PtDeep(PtKid(t.e, 'txBody'), 'rPr', 'endParaRPr')[0] || PtDeep(PtKid(t.e, 'txBody'), 'endParaRPr')[0]; return { kids: PtKids(p, ...PtFills, 'ln', 'effectLst').map(k => k.cloneNode(true)), fill: t.fill?.c?.hex, line: t.line && { colour: t.line.c?.hex, w: t.line.w * .75 }, run: r?.cloneNode(true) }; },
  dropLook(t, look) {
    if (/^(sp|cxnSp|pic)$/.test(t.kind)) { const p = this.spPr(t.e), doc = p.ownerDocument, own = n => look.kids.some(k => n.includes(k.localName)); for (const k of look.kids) if (!/^(blipFill|noFill)$/.test(k.localName) && !(t.kind !== 'sp' && PtFills.includes(k.localName))) this.put(p, doc.importNode(k, true), PtOrder.spPr, PtFills.includes(k.localName) ? PtFills : [k.localName]); if (t.kind === 'sp' && !own(PtFills) && look.fill) this.paint(t, look.fill); if (!own(['ln']) && look.line?.colour) this.stroke(t, look.line); }
    if (look.run && t.canType) for (const p of PtKids(this.body(t), 'p')) { for (const r of PtKids(p, 'r', 'br')) this.runPr(r); for (const e of [...PtKids(p, 'r', 'br').map(r => PtKid(r, 'rPr')), PtKid(p, 'endParaRPr')].filter(Boolean)) { const link = PtKid(e, 'hlinkClick'); for (const a of [...e.attributes]) if (a.name !== 'lang') e.removeAttribute(a.name); for (const a of look.run.attributes) if (a.name !== 'lang') e.setAttribute(a.name, a.value); e.replaceChildren(...PtKids(look.run).filter(k => k.localName !== 'hlinkClick').map(k => e.ownerDocument.importNode(k, true))); if (link) this.put(e, link, PtOrder.rPr); } }
    this.keep(t.part);
  },

  /* ================= a logo on every slide ================= */
  homes() { const l = this.layouts().map(x => x.part); return [...new Set(l.map(x => this.linked(x, 'slideMaster')))].concat(l.filter(x => /^(0|false)$/.test(this.xml(x).documentElement.getAttribute('showMasterSp') || ''))); },
  logo() { return this.homes().some(h => PtKids(Pptx.tree(this.xml(h)), 'pic').some(e => this.nv(e)?.getAttribute('name') === 'Fylunor logo')); },
  dropLogo() { for (const h of this.homes()) { for (const e of PtKids(Pptx.tree(this.xml(h)), 'pic')) if (this.nv(e)?.getAttribute('name') === 'Fylunor logo') e.remove(); this.keep(h); } },
  async setLogo(blob, real, corner, size) {
    this.dropLogo(); const m = this.w * .03, k = Math.min(this.w * size / real.w, this.h * size * 1.1 / real.h), w = real.w * k, h = real.h * k, b = { x: /l$/.test(corner) ? m : this.w - m - w, y: /^t/.test(corner) ? m * .8 : this.h - m * .8 - h, w, h }; for (const home of this.homes()) await this.addPicture(home, blob, b, 'Fylunor logo');
  },

  /* ================= by itself ================= */
  /** Seconds a slide stays before the next comes by itself, or 0. */
  stays(slide) { const t = PtDeep(this.xml(slide), 'transition').pop(), v = t?.getAttribute('advTm'); return v ? +v / 1000 : 0; },
  setStays(slide, sec) {
    const x = this.xml(slide); let all = PtDeep(x, 'transition'); if (!all.length) { if (!sec) return; this.put(x.documentElement, this.frag(x, '<p:transition/>'), PtOrder.sld); all = PtDeep(x, 'transition'); }
    for (const t of all) { sec ? t.setAttribute('advTm', Math.round(sec * 1000)) : t.removeAttribute('advTm'); if (!sec && !PtKids(t).length && !t.attributes.length) t.remove(); } this.keep(slide);
  },

  /** Large pictures inside, made only as large as a big screen needs. Stops when `say` returns false. @returns bytes saved */
  async slim(say = () => {}) {
    let saved = 0; const list = [...this.parts].filter(([k, v]) => /^ppt\/media\/.+\.(jpe?g|png)$/i.test(k) && v instanceof Uint8Array && v.length > 250000);
    for (const [i, [name, bytes]] of list.entries()) {
      if (say(i + 1, list.length) === false) break; const png = /png$/i.test(name); let im; try { im = await createImageBitmap(new Blob([bytes], { type: png ? 'image/png' : 'image/jpeg' })); } catch { continue; }
      const k = Math.min(1, 1920 / Math.max(im.width, im.height)), c = Pic.canvas(im.width * k, im.height * k), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); im.close(); let clear = false; if (png) { const d = g.getImageData(0, 0, c.width, c.height).data; for (let q = 3; q < d.length && !clear; q += 4) clear = d[q] < 250; }
      const out = new Uint8Array(await (await canvasBlob(c, clear ? 'image/png' : 'image/jpeg', .82)).arrayBuffer()); if (out.length > bytes.length * .9) continue; saved += bytes.length - out.length; if (clear || !png) { this.parts.set(name, out); this.urls.delete(name); continue; }
      const to = this.free('ppt/media/image', 'jpg'), was = name.split('/').pop(), now = to.split('/').pop(); this.parts.set(to, out); this.typed(to, 'image/jpeg');
      for (const [r, v] of [...this.parts]) if (/\.rels$/.test(r)) { const s = this.text(r); if (s.includes(`media/${was}"`)) { this.parts.set(r, s.replaceAll(`media/${was}"`, `media/${now}"`)); this.docs.delete(r); } void v; } this.links.clear(); this.parts.delete(name);
    }
    return saved;
  }
});
