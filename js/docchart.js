/* Fylunor — a chart in a document.
 *
 * A chart is its numbers and a few choices, kept as one line on a shape
 * (js/docshape.js, data-k="chart"), so it is picked, moved and made bigger like
 * any other. It is drawn from them every time, by one layout, on the screen and
 * in the PDF. Word gets a chart of its own with a small sheet inside, so its
 * numbers can be changed there too.
 *
 *   { k: kind, t: title, l: [labels], s: [{ n: name, v: [numbers or null] }],
 *     u: '' | '₹' | '$' | '%', p: colours, v: numbers shown }
 */
const DocChart = {
  KINDS: { col: 'Columns', bar: 'Bars', stack: 'Stacked', line: 'Line', pie: 'Pie', ring: 'Ring' },
  ROWS: 40, SETS: 6, SLICES: 6,
  /* Told apart by people who do not see every colour, in this order. */
  PALS: {
    mix: ['Colours', ['#008573', '#d96c00', '#2563eb', '#c2306b', '#7c3aed', '#4d7c0f']],
    teal: ['Teal', ['#0b6157', '#5bbcab', '#12897b', '#a5dcd2', '#08403a', '#7fcdbf']],
    grey: ['Grey', ['#222222', '#9a9a9a', '#5c5c5c', '#c8c8c8', '#3d3d3d', '#b0b0b0']]
  },
  UNITS: { '': 'None', '₹': '₹', '$': '$', '%': '%' },
  INK: { title: '#12302c', text: '#35534e', soft: '#5b6b69', grid: '#dfe8e6', zero: '#8fa5a1' },
  round(kind) { return kind === 'pie' || kind === 'ring'; },

  /* ================= its settings ================= */
  /** From the line on the shape, every value made safe. */
  MOST: 1e15,       // past this a number no longer keeps every digit
  read(line) {
    let o = {};
    try { o = typeof line === 'string' ? JSON.parse(line) || {} : line || {}; } catch { /* an empty one */ }
    const say = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\s+/g, ' ').trim().slice(0, n), list = v => Array.isArray(v) ? v : [];
    const sets = list(o.s).slice(0, this.SETS).map(s => ({ n: say(s?.n, 60), v: list(s?.v).slice(0, this.ROWS).map(x => typeof x === 'number' && Math.abs(x) < this.MOST ? x : null) }));
    const rows = Math.max(0, Math.min(this.ROWS, Math.max(list(o.l).length, ...sets.map(s => s.v.length))));
    for (const s of sets) while (s.v.length < rows) s.v.push(null);
    return { k: Object.hasOwn(this.KINDS, o.k) ? o.k : 'col', t: say(o.t, 140), l: Array.from({ length: rows }, (_, i) => say(list(o.l)[i], 80)), s: sets,
             u: Object.hasOwn(this.UNITS, o.u) ? o.u : '', p: Object.hasOwn(this.PALS, o.p) ? o.p : 'mix', v: o.v === undefined ? true : Boolean(o.v) };
  },
  write(o) { return JSON.stringify(this.read(o)); },
  empty(o) { return !o.s.some(s => s.v.some(v => v !== null)); },

  /** A number as people type it: 1,20,000 or ₹500 or 12% or (40) or १२. NaN when it is not one. */
  num(t) {
    let s = String(t ?? '').trim().replace(/[\u0966-\u096F]/g, c => c.charCodeAt(0) - 0x966).replace(/[\u0C66-\u0C6F]/g, c => c.charCodeAt(0) - 0xC66);
    if (!s || /^[-–—]$/.test(s)) return null;
    const minus = /^\(.*\)$/.test(s) || /^[₹$\s]*[-−–]/.test(s);
    s = s.replace(/^\(|\)$/g, '').replace(/[₹$%,\s\u00A0]|^Rs\.?/gi, '').replace(/^[-−–]/, '').replace(/\/-$/, '');
    const n = /^(\d+\.?\d*|\.\d+)$/.test(s) ? (minus ? -1 : 1) * parseFloat(s) : NaN;
    return Math.abs(n) < this.MOST ? n : NaN;
  },

  /* ================= numbers as words ================= */
  BIG: { hi: [' लाख', ' करोड़'], te: [' లక్షలు', ' కోట్లు'], en: [' lakh', ' cr'] },
  tongue(o) { const t = o.t + o.l.join('') + o.s.map(s => s.n).join(''); return /[\u0900-\u097F]/.test(t) ? 'hi' : /[\u0C00-\u0C7F]/.test(t) ? 'te' : 'en'; },
  /** In full, or in the units the largest one calls for. */
  say(o, v, top = 0) {
    const a = Math.abs(v), us = o.u === '$', big = us ? (top >= 1e6 ? [1e6, 'M'] : top >= 1e4 ? [1e3, 'k'] : null) : top >= 1e7 ? [1e7, this.BIG[this.tongue(o)][1]] : top >= 1e5 ? [1e5, this.BIG[this.tongue(o)][0]] : null;
    const n = big && a ? a / big[0] : a, t = n.toLocaleString(us ? 'en-US' : 'en-IN', { maximumFractionDigits: big && n >= 100 ? 0 : 2 }) + (big && a ? big[1] : '');
    return `${v < 0 ? '−' : ''}${o.u === '₹' || us ? o.u : ''}${t}${o.u === '%' ? '%' : ''}`;
  },

  /** The whole of it in plain lines, for search, plain text and reading aloud. */
  words(o) {
    if (this.empty(o)) return o.t;
    const one = o.s.length === 1 || this.round(o.k);
    return [o.t || 'Chart', ...o.l.map((l, i) => { const v = (one ? o.s.slice(0, 1) : o.s).filter(s => s.v[i] !== null).map(s => `${one || !s.n ? '' : `${s.n} `}${this.say(o, s.v[i])}`).join(', '); return v ? `${l || i + 1}: ${v}` : ''; })].filter(Boolean).join('\n');
  },

  /** A pie can say only so many slices. What is over goes together. */
  slices(o) {
    let list = o.l.map((l, i) => [l || String(i + 1), o.s[0]?.v[i] ?? 0]).filter(x => x[1] > 0);
    if (list.length > this.SLICES) {
      const keep = new Set([...list].sort((a, b) => b[1] - a[1]).slice(0, this.SLICES - 1)), rest = list.filter(x => !keep.has(x)).reduce((a, x) => a + x[1], 0);
      list = [...list.filter(x => keep.has(x)), [{ hi: 'अन्य', te: 'ఇతరాలు', en: 'Others' }[this.tongue(o)], rest]];
    }
    return list;
  },

  /* ================= the drawing ================= */
  steps(lo, hi, room, whole = false) {
    const want = Math.max(2, Math.min(6, Math.floor(room / 26))), raw = (hi - lo || 1) / want, p = 10 ** Math.floor(Math.log10(raw)), found = [1, 2, 2.5, 5, 10].find(k => k * p >= raw * .999) * p, step = whole ? Math.ceil(found) : found;   // there is no half a person
    const a = Math.floor(lo / step + 1e-9) * step, z = Math.ceil(hi / step - 1e-9) * step || step, out = [];
    for (let i = 0; a + i * step <= z + step / 2; i++) out.push(+(a + i * step).toPrecision(12));
    return out;
  },

  /** Cut into at most `most` lines that fit, the last ending in … if it must. */
  lines(t, size, room, most, m, b = false) {
    const out = [], fits = s => m(s, size, b) <= room;
    let line = '';
    const clip = s => { if (fits(s)) return s; const c = [...new Intl.Segmenter().segment(s)].map(x => x.segment); while (c.length > 1 && !fits(`${c.join('').trimEnd()}…`)) c.pop(); return `${c.join('').trimEnd()}…`; };
    const words = t.split(' ');
    for (let i = 0; i < words.length; i++) {
      const next = line ? `${line} ${words[i]}` : words[i];
      if (fits(next) || !line) { line = next; continue; }
      if (out.length === most - 1) { line = clip(`${line} ${words.slice(i).join(' ')}`); break; }
      out.push(clip(line)); line = words[i];
    }
    if (line) out.push(clip(line));
    return out;
  },

  /**
   * Every piece of it, in points, in a box of w by h. `m(text, size, bold)`
   * measures. A piece is { d, fill, line, lw } or { t, x, y, size, b, ink, w },
   * y being where the letters stand and x their left edge.
   */
  lay(o, w, h, m) {
    const f = v => Math.round(v * 100) / 100, out = [], I = this.INK, inks = this.PALS[o.p][1], S = w < 190 ? 7.5 : 9;
    const text = (t, x, y, { size = S, b = false, ink = I.text, at = 0 } = {}) => { const n = m(t, size, b); out.push({ t, x: f(x - n * at), y: f(y), size, b, ink, w: n }); };
    const path = (d, fill, line = '', lw = 0) => out.push({ d, fill, line, lw });
    /* One end round, where the number is; the other square on its line. */
    const block = (x, y, a, b, r, end, fill) => {
      r = Math.max(0, Math.min(r, a / 2, b / 2)); const q = r * .4477, [tl, tr, br, bl] = { up: [r, r, 0, 0], down: [0, 0, r, r], right: [0, r, r, 0], left: [r, 0, 0, r], all: [r, r, r, r], no: [0, 0, 0, 0] }[end], Q = v => v && q;
      path(`M${f(x + tl)} ${f(y)}L${f(x + a - tr)} ${f(y)}C${f(x + a - Q(tr))} ${f(y)} ${f(x + a)} ${f(y + Q(tr))} ${f(x + a)} ${f(y + tr)}L${f(x + a)} ${f(y + b - br)}C${f(x + a)} ${f(y + b - Q(br))} ${f(x + a - Q(br))} ${f(y + b)} ${f(x + a - br)} ${f(y + b)}L${f(x + bl)} ${f(y + b)}C${f(x + Q(bl))} ${f(y + b)} ${f(x)} ${f(y + b - Q(bl))} ${f(x)} ${f(y + b - bl)}L${f(x)} ${f(y + tl)}C${f(x)} ${f(y + Q(tl))} ${f(x + Q(tl))} ${f(y)} ${f(x + tl)} ${f(y)}Z`, fill);
    };
    const wide = (a, b) => path(`M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`, '', a[2] || I.grid, a[3] || .6);

    let top = 4, foot = h - 3;
    if (o.t) { const z = w < 190 ? 10 : 12.5; for (const t of this.lines(o.t, z, w - 8, 2, m, true)) { text(t, w / 2, top + z * .95, { size: z, b: true, ink: I.title, at: .5 }); top += z * 1.28; } top += 6; }
    if (this.empty(o)) { text('No numbers yet', w / 2, (top + foot) / 2, { ink: I.soft, at: .5 }); return out; }
    if (this.round(o.k)) { this.pie(o, w, top, foot, m, { text, path, block, inks, S, I, f }); return out; }

    const sets = o.s.filter(s => s.v.some(v => v !== null)), hue = s => inks[o.s.indexOf(s)], K = sets.length, n = o.l.length;
    /* Which colour is which, under the chart. One set needs no telling: the title says it. */
    if (K > 1) {
      const rows = [[]]; let x = 0;
      for (const s of sets) { const t = this.lines(s.n || `Set ${o.s.indexOf(s) + 1}`, S, Math.min(150, w - 24), 1, m)[0], a = m(t, S) + 13; if (x && x + a > w - 8) { rows.push([]); x = 0; } rows[rows.length - 1].push([t, a, hue(s)]); x += a + 14; }
      foot -= rows.length * S * 1.55;
      rows.forEach((r, i) => { let q = (w - r.reduce((a, c) => a + c[1] + 14, -14)) / 2; const y = foot + (i + 1) * S * 1.55 - 2; for (const [t, a, c] of r) { block(q, y - S * .78, 8, 8, 2, 'all', c); text(t, q + 13, y); q += a + 14; } });
      foot -= 5;
    }

    const tall = sets.flatMap(s => s.v).filter(v => v !== null), sum = (i, sign) => sets.reduce((a, s) => a + (Math.sign(s.v[i] || 0) === sign ? s.v[i] : 0), 0);
    const hi = Math.max(0, ...(o.k === 'stack' ? o.l.map((_, i) => sum(i, 1)) : tall)), lo = Math.min(0, ...(o.k === 'stack' ? o.l.map((_, i) => sum(i, -1)) : tall));
    const whole = tall.every(Number.isInteger);
    const short = (v, top = Math.max(hi, -lo)) => this.say(o, v, top);
    /* The number itself if there is room, a shorter way to say it, or nothing. */
    const fit = (v, room, size = S) => [this.say(o, v), this.say(o, v, Math.abs(v)), short(v)].find(t => m(t, size, true) <= room);

    if (o.k === 'bar') {
      const names = o.l.map(t => t || ' '), most = Math.min(w * .4, Math.max(...names.map(t => m(t, S))) + 1), slot = (foot - top - S * 1.7) / n, tidy = names.map(t => this.lines(t, S, most, slot > S * 2.5 ? 2 : 1, m));
      const said = o.v && slot / K >= S * .9, left = Math.max(...tidy.flat().map(t => m(t, S))) + 9, base = foot - S * 1.7, spare = said ? Math.max(...tall.map(v => m(fit(v, 1e6), S, true))) + 5 : 0;
      const from = left + (lo < 0 ? spare : 0), ticks = this.steps(lo, hi, Math.max(60, (w - from - spare) / 1.9), whole), a = ticks[0], z = ticks[ticks.length - 1], right = w - Math.max(spare, m(short(z), S) / 2 + 2), X = v => from + (v - a) / (z - a) * (right - from);
      const every = Math.ceil(Math.max(...ticks.map(v => m(short(v), S))) * 1.15 / ((right - from) / (ticks.length - 1)));
      ticks.forEach((v, i) => { wide([X(v), top, v ? I.grid : I.zero, v ? .6 : .9], [X(v), base]); if (i % every === 0) text(short(v), X(v), foot - 1, { ink: I.soft, at: .5 }); });
      const thick = Math.min(24, slot * .74 / K), gap = K > 1 ? Math.min(1.5, thick * .15) : 0, skip = Math.ceil(S * 1.1 / slot);
      o.l.forEach((_, i) => {
        const mid = top + slot * (i + .5), t = tidy[i]; if (i % skip === 0) t.forEach((s, j) => text(s, left - 9, mid + (j - (t.length - 1) / 2) * S * 1.15 + S * .33, { at: 1 }));
        sets.forEach((s, j) => { const v = s.v[i]; if (v === null) return; const y = mid + (j - K / 2) * thick + gap / 2, p = X(Math.min(v, 0)), q = X(Math.max(v, 0)); if (v) block(p, y, Math.max(.8, q - p), thick - gap, 3, v < 0 ? 'left' : 'right', hue(s)); if (said) text(fit(v, 1e6), v < 0 ? p - 4 : q + 4, y + (thick - gap) / 2 + S * .35, { b: true, ink: I.title, at: v < 0 ? 1 : 0 }); });
      });
      return out;
    }

    const names = o.l, guess = this.steps(lo, hi, foot - top - 24, whole), left = Math.max(...guess.map(v => m(short(v), S))) + 8, slot = (w - 4 - left) / n, longest = Math.max(...names.flatMap(t => t.split(' ')).map(t => m(t, S)));
    // Too many names for the room: every second one, or every third.
    const skip = Math.max(1, Math.ceil(Math.min(longest + 5, 34) / slot)), tidy = names.map((t, i) => i % skip || !t ? [] : this.lines(t, S, slot * skip - 5, 2, m)), deep = Math.max(1, ...tidy.map(t => t.length));
    const base = foot - deep * S * 1.2 - 3, caps = o.v && o.k !== 'stack' ? S * 1.2 : 2, ticks = this.steps(lo, hi, base - top - caps, whole), a = ticks[0], z = ticks[ticks.length - 1], Y = v => base - (lo < 0 ? caps : 0) - (v - a) / (z - a) * (base - top - caps - (lo < 0 ? caps : 0)), mid = i => left + slot * (i + .5);
    for (const v of ticks) { wide([left, Y(v), v ? I.grid : I.zero, v ? .6 : .9], [w - 4, Y(v)]); text(short(v), left - 6, Y(v) + S * .33, { ink: I.soft, at: 1 }); }
    tidy.forEach((t, i) => t.forEach((s, j) => text(s, mid(i), base + 3 + (j + .85) * S * 1.2, { at: .5 })));

    if (o.k === 'line') {
      sets.forEach(s => {
        let d = '', on = false;
        s.v.forEach((v, i) => { if (v === null) { on = false; return; } d += `${on ? 'L' : 'M'}${f(mid(i))} ${f(Y(v))}`; on = true; });
        path(d, '', hue(s), 1.8);
      });
      const r = n > 24 ? 0 : 2.6, C = (x, y, q, fill) => { const c = q * .5523; path(`M${f(x - q)} ${f(y)}C${f(x - q)} ${f(y - c)} ${f(x - c)} ${f(y - q)} ${f(x)} ${f(y - q)}C${f(x + c)} ${f(y - q)} ${f(x + q)} ${f(y - c)} ${f(x + q)} ${f(y)}C${f(x + q)} ${f(y + c)} ${f(x + c)} ${f(y + q)} ${f(x)} ${f(y + q)}C${f(x - c)} ${f(y + q)} ${f(x - q)} ${f(y + c)} ${f(x - q)} ${f(y)}Z`, fill); };
      sets.forEach(s => s.v.forEach((v, i) => { const lone = v !== null && (s.v[i - 1] ?? null) === null && (s.v[i + 1] ?? null) === null; if (v === null || (!r && !lone)) return; C(mid(i), Y(v), (r || 2) + 1.2, '#ffffff'); C(mid(i), Y(v), r || 2, hue(s)); }));
      if (o.v) sets.forEach(s => {
        const ends = s.v.map((v, i) => v === null ? -1 : i).filter(i => i >= 0), last = ends[ends.length - 1];
        for (const i of ends) {
          // With several lines only the last number of each is said, and only where it touches no other.
          if (K > 1 && (i !== last || sets.some(q => q !== s && q.v[i] !== null && Math.abs(Y(q.v[i]) - Y(s.v[i])) < S * 2))) continue;
          const t = fit(s.v[i], K > 1 ? 60 : slot + 3); if (!t) continue;
          const low = s.v[i] < 0 || (K === 1 && (s.v[i - 1] ?? s.v[i]) > s.v[i] && (s.v[i + 1] ?? s.v[i]) > s.v[i] && Y(s.v[i]) + S * 1.6 < Y(0)), half = m(t, S, true) / 2;
          text(t, Math.min(w - half - 1, mid(i)), Y(s.v[i]) + (low ? S * 1.35 : -S * .7), { b: true, ink: I.title, at: .5 });
        }
      });
      return out;
    }
    if (o.k === 'stack') {
      const thick = Math.min(40, slot * .7);
      o.l.forEach((_, i) => {
        let up = 0, down = 0; const with_ = sets.filter(s => s.v[i]);
        const tops = [with_.filter(s => s.v[i] > 0).pop(), with_.filter(s => s.v[i] < 0).pop()];
        for (const s of with_) {
          const v = s.v[i], p = v > 0 ? up : down, q = p + v, y0 = Y(Math.max(p, q)), y1 = Y(Math.min(p, q)), gap = Math.min(1, (y1 - y0) / 4), end = s === tops[v > 0 ? 0 : 1];
          block(mid(i) - thick / 2, y0 + (v > 0 && !end ? gap : 0), thick, Math.max(.5, y1 - y0 - (end ? 0 : gap)), 3, !end ? 'no' : v > 0 ? 'up' : 'down', hue(s));
          const t = o.v && y1 - y0 > S * 1.35 && fit(v, thick - 4, S - .5); if (t) text(t, mid(i), (y0 + y1) / 2 + S * .33, { size: S - .5, b: true, ink: DocShape.on(hue(s)), at: .5 });
          if (v > 0) up = q; else down = q;
        }
      });
      return out;
    }
    const thick = Math.min(34, slot * .76 / K), gap = K > 1 ? Math.min(1.5, thick * .15) : 0;
    o.l.forEach((_, i) => sets.forEach((s, j) => {
      const v = s.v[i]; if (v === null) return;
      const x = mid(i) + (j - K / 2) * thick + gap / 2, y0 = Y(Math.max(v, 0)), y1 = Y(Math.min(v, 0));
      if (v) block(x, y0, thick - gap, Math.max(.8, y1 - y0), 3, v < 0 ? 'down' : 'up', hue(s));
      const z = K > 1 ? S - 1 : S, t = o.v && fit(v, K > 1 ? thick + .5 : slot - 2, z);
      if (t) text(t, x + (thick - gap) / 2, v < 0 ? y1 + z * 1.05 : y0 - z * .4, { size: z, b: true, ink: I.title, at: .5 });
    }));
    return out;
  },

  pie(o, w, top, foot, m, { text, path, block, inks, S, I, f }) {
    const list = this.slices(o), all = list.reduce((a, x) => a + x[1], 0);
    if (!list.length) return text('A pie needs numbers above zero', w / 2, (top + foot) / 2, { ink: I.soft, at: .5 });
    const step = Math.min(S * 3.2, (foot - top) / list.length), two = step >= S * 2.5 && o.v, share = v => `${(v / all * 100).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
    const R = Math.min((foot - top - 6) / 2, w * .24), cx = Math.max(R + 6, w * .29), cy = (top + foot) / 2, x = cx + R + Math.max(14, w * .05), C = (a, r = R) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    const arc = (a, z, r) => { const n = Math.ceil(Math.abs(z - a) / (Math.PI / 4)), s = (z - a) / n, k = 4 / 3 * Math.tan(s / 4) * r; let d = ''; for (let i = 0; i < n; i++) { const p = a + s * i, q = p + s, [x0, y0] = C(p, r), [x1, y1] = C(q, r); d += `C${f(x0 - Math.sin(p) * k)} ${f(y0 + Math.cos(p) * k)} ${f(x1 + Math.sin(q) * k)} ${f(y1 - Math.cos(q) * k)} ${f(x1)} ${f(y1)}`; } return d; };
    const hole = o.k === 'ring' ? R * .58 : 0, P = p => p.map(f).join(' ');
    let a = -Math.PI / 2;
    list.forEach(([l, v], i) => {
      const z = a + v / all * Math.PI * 2, one = list.length === 1;
      const d = one ? `M${P(C(a))}${arc(a, z, R)}Z${hole ? `M${P(C(a, hole))}${arc(a, z - Math.PI * 4, hole)}Z` : ''}` : hole ? `M${P(C(a))}${arc(a, z, R)}L${P(C(z, hole))}${arc(z, a, hole)}Z` : `M${f(cx)} ${f(cy)}L${P(C(a))}${arc(a, z, R)}Z`;
      path(d, inks[i], one ? '' : '#ffffff', one ? 0 : 1.4);
      const y = cy + (i - (list.length - 1) / 2) * step, room = w - x - 16, tail = two || !o.v ? '' : `  ${share(v)}`;
      block(x, y - 4.5, 9, 9, 2, 'all', inks[i]);
      text(this.lines(l, S, room - m(tail, S), 1, m)[0] + tail, x + 14, y + (two ? -S * .22 : S * .33), { b: two, ink: I.title });
      if (two) text(this.lines(o.u === '%' ? this.say(o, v) : `${this.say(o, v)}  ·  ${share(v)}`, S, room, 1, m)[0], x + 14, y + S * 1.02, { ink: I.soft });
      a = z;
    });
  },

  /* ================= on the page, and in the PDF ================= */
  svg(o, w, h, face) {
    const ops = this.lay(o, w, h, (t, size, b) => DocPdf.measureOther({ font: face, size, b }, t));
    return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="${esc(`${this.KINDS[o.k]} chart. ${this.words(o)}`.slice(0, 900))}">` + ops.map(q => q.t !== undefined
      ? `<text x="${q.x}" y="${q.y}" font-size="${q.size}" font-weight="${q.b ? 700 : 400}" fill="${q.ink}" xml:space="preserve">${esc(q.t)}</text>`
      : `<path d="${q.d}" fill="${q.fill || 'none'}"${q.fill ? ' fill-rule="evenodd"' : ''}${q.line ? ` stroke="${q.line}" stroke-width="${q.lw}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`).join('') + '</svg>';
  },

  /** Laid out for a box in the PDF, `k` times the size it was made for. Letters are readied now. */
  ready(job, o, w, h, k) {
    const run = (size, b, color) => ({ size, b, font: job.page.font, color }), m = (t, size, b) => { const r = run(size, b); return DocPdf.parts(t, DocPdf.font(job, r)).reduce((a, q) => a + DocPdf.width(job, r, q), 0); };
    return this.lay(o, w / k, h / k, m).map(q => {
      if (q.t === undefined) return q;
      const r = run(q.size * k, q.b, q.ink); let x = q.x * k;
      return { y: q.y * k, bits: DocPdf.parts(q.t, DocPdf.font(job, r)).map(p => { const n = DocPdf.width(job, r, p), at = { r, t: p.t, latin: p.latin, x, w: n }; x += n; if (!p.latin) DocPdf.glyph(job, r, p.t); return at; }) };
    });
  },
  pdf(job, p, ops, x, y, k) {
    const L = PDFLib;
    p.pushOperators(L.pushGraphicsState(), L.setLineJoin(L.LineJoinStyle.Round));       // or a steep line grows a spike
    for (const q of ops) {
      if (q.bits) { for (const b of q.bits) if (b.latin) DocPdf.say(job, p, b.r, b.t, x + b.x, y - q.y); else DocPdf.stamp(job, p, b.r, b.t, x + b.x, y - q.y, b.w); continue; }
      p.drawSvgPath(q.d, { x, y, scale: k, ...(q.fill ? { color: DocPdf.colour(q.fill) } : {}), ...(q.line ? { borderColor: DocPdf.colour(q.line), borderWidth: q.lw, borderLineCap: 1 } : {}) });       // the scale makes the line thicker too
    }
    p.pushOperators(L.popGraphicsState());
  },

  /* ================= Word ================= */
  /** How Word should write the numbers: with our commas, and ₹ or % if chosen. */
  code(o) {
    const pre = o.u === '₹' ? '"₹"' : o.u === '$' ? '"$"' : '', end = o.u === '%' ? '"%"' : '', dot = o.s.flatMap(s => s.v).some(v => v !== null && v % 1) ? '.0#' : '';
    // A format has room for two rules. A loss of lakhs matters more than a crore's last comma.
    if (o.u !== '$' && o.s.some(s => s.v.some(v => v !== null && v <= -1e5))) return `[>=100000]${pre}##\\,##\\,##0${dot}${end};[<=-100000]-${pre}##\\,##\\,##0${dot}${end};${pre}#,##0${dot}${end}`;
    return o.u === '$' ? `${pre}#,##0${dot}` : `[>=10000000]${pre}##\\,##\\,##\\,##0${dot}${end};[>=100000]${pre}##\\,##\\,##0${dot}${end};${pre}#,##0${dot}${end}`;
  },

  /** The chart part, and the small sheet inside it that "Edit data" opens. */
  async parts(o, font) {
    const X = s => Office.x(s), C = 'http://schemas.openxmlformats.org/drawingml/2006/chart', A = 'http://schemas.openxmlformats.org/drawingml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', round = this.round(o.k), inks = [...this.PALS[o.p][1]];
    // Every slice goes to Word, the ones we draw as Others in greys: nobody's numbers are lost on the way.
    const kept = round ? o.l.map((l, i) => [l, o.s[0]?.v[i]]).filter(x => x[1] > 0) : []; while (inks.length < kept.length) inks.push(inks.length % 2 ? '#9aa5a3' : '#6b7775');
    const labels = round ? kept.map(x => x[0]) : o.l, sets = round ? [{ n: o.s[0]?.n || '', v: kept.map(x => x[1]) }] : o.s, col = i => String.fromCharCode(66 + i), n = labels.length;
    const hue = c => `<a:solidFill><a:srgbClr val="${c.slice(1).toUpperCase()}"/></a:solidFill>`, type = (sz, c, b = 0) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b}">${hue(c)}</a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
    const num = X(this.code(o)), pts = (list, f) => list.map((v, i) => v === null || v === '' ? '' : `<c:pt idx="${i}"><c:v>${f(v)}</c:v></c:pt>`).join('');
    const said = i => o.v ? `<c:dLbls><c:numFmt formatCode="${num}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${type(800, o.k === 'stack' || o.k === 'ring' ? DocShape.on(inks[i]) : this.INK.title, 1)}` +
      `${{ col: '<c:dLblPos val="outEnd"/>', bar: '<c:dLblPos val="outEnd"/>', stack: '<c:dLblPos val="ctr"/>', line: '<c:dLblPos val="t"/>', pie: '<c:dLblPos val="outEnd"/>', ring: '' }[o.k]}<c:showLegendKey val="0"/><c:showVal val="${round ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${round ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>` : '';
    const ser = sets.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>Sheet1!$${col(i)}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${X(s.n)}</c:v></c:pt></c:strCache></c:strRef></c:tx>` +
      (o.k === 'line' ? `<c:spPr><a:ln w="28575" cap="rnd">${hue(inks[i])}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${hue(inks[i])}<a:ln w="9525">${hue('#ffffff')}</a:ln></c:spPr></c:marker>`
        : round ? '' : `<c:spPr>${hue(inks[i])}</c:spPr><c:invertIfNegative val="0"/>`) +
      (round ? labels.map((_, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${hue(inks[k])}<a:ln w="19050">${hue('#ffffff')}</a:ln></c:spPr></c:dPt>`).join('') : '') + (round ? said(i).replace(num, '0.0%') : said(i)) +
      `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${n + 1}</c:f><c:strCache><c:ptCount val="${n}"/>${pts(labels, X)}</c:strCache></c:strRef></c:cat>` +
      `<c:val><c:numRef><c:f>Sheet1!$${col(i)}$2:$${col(i)}$${n + 1}</c:f><c:numCache><c:formatCode>${num}</c:formatCode><c:ptCount val="${n}"/>${pts(s.v, v => v)}</c:numCache></c:numRef></c:val>${o.k === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`).join('');
    const side = o.k === 'bar';       // full numbers on the scale: Word would shorten the labels on the bars with it
    const axes = `<c:catAx><c:axId val="1111"/><c:scaling><c:orientation val="${side ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${side ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${hue(this.INK.zero)}</a:ln></c:spPr>${type(900, this.INK.text)}<c:crossAx val="2222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>` +
      `<c:valAx><c:axId val="2222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${side ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350">${hue(this.INK.grid)}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${num}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${type(900, this.INK.soft)}<c:crossAx val="1111"/><c:crosses val="${side ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
    const plot = o.k === 'line' ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/><c:axId val="1111"/><c:axId val="2222"/></c:lineChart>${axes}`
      : o.k === 'pie' ? `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>` : o.k === 'ring' ? `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`
        : `<c:barChart><c:barDir val="${side ? 'bar' : 'col'}"/><c:grouping val="${o.k === 'stack' ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${ser}<c:gapWidth val="${o.k === 'stack' ? 45 : 60}"/><c:overlap val="${o.k === 'stack' ? 100 : 0}"/><c:axId val="1111"/><c:axId val="2222"/></c:barChart>${axes}`;
    const title = o.t ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1250" b="1">${hue(this.INK.title)}</a:defRPr></a:pPr><a:r><a:rPr lang="en-IN" sz="1250" b="1">${hue(this.INK.title)}</a:rPr><a:t>${X(o.t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` : '';
    const chart = `<c:chartSpace xmlns:c="${C}" xmlns:a="${A}" xmlns:r="${R}"><c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart>${title}<c:autoTitleDeleted val="${o.t ? 0 : 1}"/><c:plotArea><c:layout/>${plot}</c:plotArea>` +
      `${round || o.s.length > 1 ? `<c:legend><c:legendPos val="${round ? 'r' : 'b'}"/><c:overlay val="0"/>${type(900, this.INK.text)}</c:legend>` : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>` +
      `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr><a:latin typeface="${X(font)}"/><a:cs typeface="Nirmala UI"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr><c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;

    const cell = (ref, v) => v === null || v === '' ? '' : typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    const rows = [['', ...sets.map(s => s.n)], ...labels.map((l, i) => [l, ...sets.map(s => s.v[i])])].map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cell(`${String.fromCharCode(65 + j)}${i + 1}`, v)).join('')}</row>`).join('');
    const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    const book = await Zip.write([
      Office.part('[Content_Types].xml', `<Types xmlns="${Office.CT_NS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/></Types>`),
      Office.part('_rels/.rels', `<Relationships xmlns="${Office.RELS_NS}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
      Office.part('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${Office.RELS_NS}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
      Office.part('xl/workbook.xml', `<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`),
      Office.part('xl/worksheets/sheet1.xml', `<worksheet xmlns="${M}"><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="${sets.length + 1}" width="16" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`)
    ]);
    return { chart, book };
  },

  /** A chart of Word's as one of ours, or null when we have none like it. */
  fromWord(root) {
    const all = [...root.getElementsByTagName('*')], find = (e, n) => [...e.getElementsByTagName('*')].filter(x => x.localName === n), kid = (e, n) => e && [...e.children].find(x => x.localName === n), val = (e, n) => kid(e, n)?.getAttribute('val');
    const plot = all.find(e => e.localName === 'plotArea'), groups = plot ? [...plot.children].filter(e => /^(bar|bar3D|line|line3D|area|area3D|pie|pie3D|ofPie|doughnut)Chart$/.test(e.localName)) : [];
    if (!groups.length || [...plot.children].some(e => /^(scatter|bubble|radar|surface|surface3D|stock)Chart$/.test(e.localName))) return null;
    if (!groups.some(x => find(x, 'ser').length)) return null;
    const g = groups[0], name = g.localName, k = /^(pie|ofPie)/.test(name) ? 'pie' : name === 'doughnutChart' ? 'ring' : /^bar/.test(name) ? (/tacked$/.test(val(g, 'grouping') || '') ? 'stack' : val(g, 'barDir') === 'bar' ? 'bar' : 'col') : 'line';
    const cache = e => { const c = e && find(e, 'strCache')[0] || e && find(e, 'numCache')[0] || e && find(e, 'lvl')[0] || e && find(e, 'strLit')[0] || e && find(e, 'numLit')[0]; return c && { code: kid(c, 'formatCode')?.textContent || '', at: new Map([...c.children].filter(x => x.localName === 'pt').map(p => [+p.getAttribute('idx'), kid(p, 'v')?.textContent || ''])) }; };
    const list = groups.flatMap(x => [...x.children].filter(e => e.localName === 'ser')), cat = cache(kid(list.find(s => kid(s, 'cat')), 'cat')), sets = list.map(s => ({ n: [...(cache(kid(s, 'tx'))?.at.values() || [])].join(' ') || kid(kid(s, 'tx'), 'v')?.textContent || '', c: cache(kid(s, 'val')) })).filter(s => s.c);
    const rows = Math.max(-1, ...sets.flatMap(s => [...s.c.at.keys()]), ...(cat ? [...cat.at.keys()] : [])) + 1, code = sets[0]?.c.code || '', part = /%/.test(code) && !/"%"/.test(code);
    const day = /[dmy]/i.test((cat?.code || '').replace(/"[^"]*"|\[[^\]]*\]|General/gi, '')), when = v => { const d = new Date(Math.round((+v - 25569) * 864e5)); return Number.isNaN(+d) ? v : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' }); };
    const title = kid(all.find(e => e.localName === 'chart'), 'title'), t = title ? find(title, 't').map(e => e.textContent).join('') || (sets.length === 1 ? sets[0].n : '') : '';
    const lbl = find(plot, 'dLbls').some(d => val(d, 'showVal') === '1' || val(d, 'showPercent') === '1'), first = find(list[0], 'srgbClr')[0]?.getAttribute('val')?.toLowerCase();
    const o = this.read({ k, t, l: Array.from({ length: rows }, (_, i) => { const v = cat?.at.get(i) || ''; return day && v ? when(v) : v; }), s: sets.map(s => ({ n: s.n, v: Array.from({ length: rows }, (_, i) => { const v = parseFloat(s.c.at.get(i)); return Number.isFinite(v) ? +(part ? v * 100 : v).toPrecision(12) : null; }) })),
                          u: /₹|\bINR\b|Rs/.test(code) ? '₹' : /%/.test(code) ? '%' : /\$(?!-)/.test(code.replace(/\[\$[^\]]*\]/g, m => /\[\$\$/.test(m) ? '$' : '')) ? '$' : '', p: Object.keys(this.PALS).find(p => this.PALS[p][1][0].slice(1) === first) || 'mix', v: lbl });
    return this.empty(o) ? null : { o, cut: rows > this.ROWS || sets.length > this.SETS };
  }
};
