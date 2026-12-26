/* Fylunor — more for a spreadsheet to work with (follows js/sheetcalc.js).
 *
 * SheetGrid   answers made of many cells: how they are worked on together
 * SHEET_FN    the rest of the functions people know from Excel, added to those
 *             already there
 * SheetMarks  what cells carry besides words and numbers: joined cells, colour
 *             rules, lists to choose from, notes, hidden rows, charts
 */

const SheetGrid = {
  many: v => Boolean(v?.rows) && (v.h > 1 || v.w > 1),
  of(rows) { if (!rows.length) return ERR.CALC; const w = Math.max(1, ...rows.map(r => r.length)); return { rows, w, h: rows.length }; },
  /** Do one thing to every place of several grids at once. A single value goes with all of them. */
  each(list, f, lift = '*') {
    const on = list.map((v, i) => (lift === '*' || lift.includes(i)) && this.many(v));
    if (!on.some(Boolean)) return f(...list.map((v, i) => lift === '*' || lift.includes(i) ? SheetCalc.one(v) : v));
    const h = Math.max(...list.map((v, i) => on[i] ? v.h : 1)), w = Math.max(...list.map((v, i) => on[i] ? v.w : 1)), rows = [];
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) row.push(f(...list.map((v, i) => {
        if (!on[i]) return lift === '*' || lift.includes(i) ? SheetCalc.one(v) : v;
        const r = v.h === 1 ? 0 : y, c = v.w === 1 ? 0 : x;
        return r >= v.h || c >= v.w ? ERR.NA : v.rows[r]?.[c] ?? null;
      })) ?? null);
      rows.push(row);
    }
    return { rows, w, h };
  },
  FILLS: new Set('FILTER SORT SORTBY UNIQUE SEQUENCE RANDARRAY TRANSPOSE TAKE DROP CHOOSECOLS CHOOSEROWS VSTACK HSTACK TOCOL TOROW WRAPROWS WRAPCOLS TEXTSPLIT FREQUENCY MMULT ANCHORARRAY OFFSET INDIRECT EXPAND LET'.split(' ')),
  known: new WeakMap(),
  /** Whether this formula could fill more than its own cell. Saying yes too often only costs a moment. */
  wide(t) {
    if (!t || typeof t !== 'object') return false;
    if (this.known.has(t)) return this.known.get(t);
    let v = false;
    switch (t.t) {
      case 'range': v = t.c0 !== t.c1 || t.r0 !== t.r1; break;
      case 'arr': v = true; break;
      case 'var': v = Boolean(SheetCalc.book?.names); break;
      case 'neg': case 'pct': v = this.wide(t.a); break;
      case 'bin': v = this.wide(t.a) || this.wide(t.b); break;
      case 'fn': {
        const lift = SHEET_LIFT[t.n];
        if (this.FILLS.has(t.n)) v = true;
        else if (/^(IF|IFS|IFERROR|IFNA|SWITCH|CHOOSE)$/.test(t.n)) v = t.args.some(a => this.wide(a));
        else if (t.n === 'XLOOKUP') { const r = t.args[2]; v = this.wide(t.args[0]) || r?.t !== 'range' || (r.c0 !== r.c1 && r.r0 !== r.r1); }
        else if (t.n === 'INDEX') v = t.args.slice(1).some(a => a.t !== 'cell' && !(a.t === 'num' && a.v) && !(a.t === 'fn' && !this.wide(a))) || (t.args.length === 2 && t.args[0].t === 'range' && t.args[0].c0 !== t.args[0].c1 && t.args[0].r0 !== t.args[0].r1);
        else if (lift !== undefined) v = t.args.some((a, i) => (lift === '*' || lift.includes(i)) && this.wide(a));
      }
    }
    if (t.t !== 'var') this.known.set(t, v);
    return v;
  },
  /** Cells that were given a name: =Price*GST */
  named(n, at) {
    if (!SheetCalc.names) SheetCalc.names = new Map(Object.entries(SheetCalc.book.names || {}).map(([k, f]) => [k.toUpperCase(), f]));
    const f = SheetCalc.names.get(n); return f ? SheetCalc.run(SheetParse.tree(f), at) : ERR.NAME;
  },
  /** A day, a time or both, as it is usually written. */
  day(n) { return n >= 0 && n < 1 && n ? SheetDate.dress(n, 'time') : Math.abs(n - Math.round(n)) > 1e-6 ? SheetDate.dress(n, 'when') : SheetDate.show(n); }
};

/** Functions that do one cell's worth of work, and which of their parts can be many cells. */
const SHEET_LIFT = Object.fromEntries(('ABS ROUND ROUNDUP ROUNDDOWN INT TRUNC MOD SQRT POWER LEN UPPER LOWER PROPER TRIM LEFT RIGHT MID FIND SEARCH SUBSTITUTE REPLACE REPT VALUE TEXT YEAR MONTH DAY HOUR MINUTE SECOND WEEKDAY WEEKNUM ISOWEEKNUM DATE TIME EDATE EOMONTH DAYS DATEDIF DATEVALUE TIMEVALUE YEARFRAC NOT ' +
  'ISBLANK ISNUMBER ISTEXT ISERROR ISERR ISNA ISLOGICAL ISNONTEXT ISEVEN ISODD EXACT SIGN LN LOG LOG10 EXP SIN COS TAN ASIN ACOS ATAN ATAN2 DEGREES RADIANS MROUND QUOTIENT EVEN ODD FACT COMBIN PERMUT CEILING FLOOR CEILING.MATH FLOOR.MATH CHAR CODE UNICHAR UNICODE CLEAN NUMBERVALUE FIXED N T INWORDS ROMAN ARABIC TEXTBEFORE TEXTAFTER BIN2DEC DEC2BIN HEX2DEC DEC2HEX PMT').split(' ').map(k => [k, '*']));
Object.assign(SHEET_LIFT, { COUNTIF: [1], SUMIF: [1], AVERAGEIF: [1], VLOOKUP: [0, 2], HLOOKUP: [0, 2], XLOOKUP: [0], MATCH: [0], XMATCH: [0], LOOKUP: [0], RANK: [0], 'RANK.EQ': [0], 'RANK.AVG': [0], LARGE: [1], SMALL: [1], INDEX: [], SWITCH: [0], CHOOSE: [0], COUNTIFS: [1, 3, 5, 7, 9, 11], ...Object.fromEntries(['SUMIFS', 'AVERAGEIFS', 'MAXIFS', 'MINIFS'].map(k => [k, [2, 4, 6, 8, 10, 12]])) });

Object.assign(SHEET_FN, (() => {
  const A = SheetArgs, { nums, n, s, yes } = A, all = A.all, lazy = f => Object.assign(f, { lazy: true }), brave = f => Object.assign(f, { brave: true }), G = SheetGrid;
  const run = (t, at) => SheetCalc.run(t, at), one = v => SheetCalc.one(v), date = v => new XDate(v), p = v => SheetDate.parts(n(v)), sum = l => l.reduce((a, b) => a + b, 0), F = SHEET_FN;
  const mean = l => { if (!l.length) throw ERR.DIV0; return sum(l) / l.length; }, vary = (l, less) => { if (l.length <= less) throw ERR.DIV0; const m = mean(l); return sum(l.map(v => (v - m) ** 2)) / (l.length - less); };
  const grid = v => v?.rows ? { rows: v.rows.map(r => r.length < v.w && v.w < 500 ? [...r, ...Array(v.w - r.length).fill(null)] : r), w: v.w, h: v.rows.length } : { rows: [[v ?? null]], w: 1, h: 1 };
  const flip = g => ({ rows: Array.from({ length: g.w }, (_, x) => g.rows.map(r => r[x] ?? null)), w: g.h, h: g.w }), give = rows => { if (!rows.length || !rows[0].length) throw ERR.CALC; return G.of(rows); };
  const at = (list, k) => { k = n(k); const i = k < 0 ? list.length + k : k - 1; if (!k || i < 0 || i >= list.length) throw ERR.VALUE; return list[i]; };
  const part = (list, k) => k === undefined || k === null ? list : (k = n(k), k < 0 ? list.slice(Math.max(0, list.length + k)) : list.slice(0, k)), less = (list, k) => k === undefined || k === null ? list : (k = n(k), k < 0 ? list.slice(0, Math.max(0, list.length + k)) : list.slice(k));
  const empty = v => v === null || v === '', order = (x, y, up) => empty(x) || empty(y) ? empty(x) - empty(y) : (up ? 1 : -1) * SheetCalc.order(x, y);
  const pairs = (a, b) => { const x = all([a]), y = all([b]), out = []; for (let i = 0; i < Math.min(x.length, y.length); i++) if (typeof x[i] === 'number' && typeof y[i] === 'number') out.push([x[i], y[i]]); if (out.length < 2) throw ERR.DIV0; return out; };
  const line = (ys, xs) => { const l = pairs(xs, ys), mx = mean(l.map(q => q[0])), my = mean(l.map(q => q[1])), sxy = sum(l.map(([x, y]) => (x - mx) * (y - my))), sxx = sum(l.map(q => (q[0] - mx) ** 2)), syy = sum(l.map(q => (q[1] - my) ** 2)); return { m: sxy / sxx, c: my - sxy / sxx * mx, r: sxy / Math.sqrt(sxx * syy) }; };
  const pct = (l, k) => { if (!l.length || k < 0 || k > 1) throw ERR.NUM; l = [...l].sort((a, b) => a - b); const i = (l.length - 1) * k, a = Math.floor(i); return l[a] + (i - a) * ((l[a + 1] ?? l[a]) - l[a]); };
  const fact = v => { v = Math.floor(v); if (v < 0 || v > 170) throw ERR.NUM; let r = 1; for (let i = 2; i <= v; i++) r *= i; return r; };
  const solve = (f, guess, low = -.9999) => {                                    // Newton first, and halving when it wanders off
    let r = guess; for (let i = 0; i < 60; i++) { const y = f(r), d = (f(r + 1e-6) - y) / 1e-6, t = r - y / d; if (!Number.isFinite(t) || t <= low) break; if (Math.abs(t - r) < 1e-10) return t; r = t; }
    let a = low, b = 10, fa = f(a), fb = f(b); if (!(fa * fb < 0)) throw ERR.NUM; for (let i = 0; i < 200; i++) { const m = (a + b) / 2, y = f(m); if (Math.abs(b - a) < 1e-12) break; if (y * fa > 0) { a = m; fa = y; } else b = m; } return (a + b) / 2;
  };
  const rest = (w, d) => { const off = typeof w === 'string' && /^[01]{7}$/.test(w) ? i => w[(i + 6) % 7] === '1' : (() => { const k = w === undefined || w === null ? 1 : n(w); if (k >= 11 && k <= 17) return i => i === k - 11; if (k >= 1 && k <= 7) return i => i === (k + 5) % 7 || i === (k + 6) % 7; throw ERR.NUM; })(); return off(SheetDate.parts(d).w); };
  const days = (a, b, w, off) => { a = Math.floor(n(a)); b = Math.floor(n(b)); const skip = new Set(off ? nums([off]) : []), way = a <= b ? 1 : -1; let k = 0; if (Math.abs(b - a) > 2e5) throw ERR.NUM; for (let d = a; way > 0 ? d <= b : d >= b; d += way) if (!rest(w, d) && !skip.has(d)) k++; return k * way; };
  const work = (a, k, w, off) => { let d = Math.floor(n(a)); k = Math.trunc(n(k)); const skip = new Set(off ? nums([off]) : []), way = Math.sign(k); if (Math.abs(k) > 1e5) throw ERR.NUM; while (k) { d += way; if (!rest(w, d) && !skip.has(d)) k -= way; } return date(d); };
  const cash = (v, d) => { const l = nums([v]), t = d === undefined ? l.map((_, i) => i) : (x => x.map(q => (q - x[0]) / 365))(nums([d])); if (!l.some(x => x > 0) || !l.some(x => x < 0) || l.length !== t.length) throw ERR.NUM; return r => sum(l.map((x, i) => x / (1 + r) ** t[i])); };
  const ipmt = (r, k, c, now) => F.IPMT(r, k, c, now), wild = (a, b) => A.test(a)(b);
  const seen = (r, skipHidden) => r?.rows ? r.rows.flatMap((row, y) => { const at0 = r.at, s0 = r.s; if (!at0) return row; const R = at0.r0 + y; if (SheetCalc.unseen?.(s0, R, skipHidden)) return []; return row.filter((_, x) => !/^=\s*(SUBTOTAL|AGGREGATE)\(/i.test(SheetCalc.book.sheets[s0].cells[refOf(at0.c0 + x, R)] || '')); }) : [r];
  const SUBS = [null, 'AVERAGE', 'COUNT', 'COUNTA', 'MAX', 'MIN', 'PRODUCT', 'STDEV', 'STDEV.P', 'SUM', 'VAR', 'VAR.P', 'MEDIAN', 'MODE', 'LARGE', 'SMALL', 'PERCENTILE', 'QUARTILE'];
  const cut = (v, by, k, after, none) => { const t = s(v), list = (by?.rows ? all([by]) : [by]).map(s), hits = []; for (let i = 0; i < t.length;) { const d = list.find(x => x && t.startsWith(x, i)); if (d) { hits.push([i, i + d.length]); i += d.length; } else i++; } k = k === undefined || k === null ? 1 : n(k); const h = hits[k < 0 ? hits.length + k : k - 1]; return h ? after ? t.slice(h[1]) : t.slice(0, h[0]) : none === undefined ? ERR.NA : none; };
  const deg = Math.PI / 180, ROM = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  const base = (v, from) => { const t = s(v).trim(), r = parseInt(t, from); if (Number.isNaN(r)) throw ERR.NUM; return r; }, wrap = (v, k, fill) => { const l = all([v]), out = []; k = n(k); if (k < 1) throw ERR.NUM; for (let i = 0; i < l.length; i += k) { const r = l.slice(i, i + k); while (r.length < k) r.push(fill === undefined ? ERR.NA : one(fill)); out.push(r); } return out; };

  const look = (l, v, mode, way) => {
    const list = l?.rows ? l.h === 1 ? l.rows[0] : l.rows.map(x => x[0]) : [l], ix = list.map((_, i) => i); if (way < 0) ix.reverse();
    const hit = ix.find(i => list[i] !== null && list[i] !== undefined && (mode === 2 && typeof v === 'string' ? wild(v, list[i]) : SheetCalc.order(list[i], v) === 0)); if (hit !== undefined) return hit; if (!mode || mode === 2) return -1;
    let best = -1; for (const i of ix) { if (empty(list[i] ?? null) || typeof list[i] !== typeof v) continue; const d = SheetCalc.order(list[i], v); if (Math.sign(d) === Math.sign(mode) && (best < 0 || Math.sign(SheetCalc.order(list[i], list[best])) === -Math.sign(mode))) best = i; } return best;
  };

  const M = {
    /* ---------- answers of many cells ---------- */
    FILTER: (v, ok, none) => {
      const g = grid(v), k = grid(ok), across = k.h === 1 && k.w > 1 && k.w === g.w && !(g.h === 1), keep = x => { if (x instanceof XErr) throw x; return x !== null && x !== '' && yes(x); };
      const rows = across ? g.rows.map(r => r.filter((_, x) => keep(k.rows[0][x] ?? null))) : g.h === 1 && k.h === 1 ? [g.rows[0].filter((_, x) => keep(k.rows[0][x] ?? null))] : g.rows.filter((_, y) => keep(k.rows[y]?.[0] ?? null));
      return rows.length && rows[0].length ? G.of(rows) : none === undefined ? ERR.CALC : none;
    },
    SORT: (v, k, up, across) => { let g = grid(v); if (across && yes(across)) g = flip(g); const c = (k?.rows ? all([k]) : [k]).map(x => n(x, 1) - 1), u = (up?.rows ? all([up]) : [up]).map(x => n(x, 1) !== -1); if (c.some(x => x < 0 || x >= g.w)) throw ERR.VALUE; const rows = g.rows.map((r, i) => [r, i]).sort((a, b) => { for (const [i, q] of c.entries()) { const d = order(a[0][q], b[0][q], u[i] ?? u[0]); if (d) return d; } return a[1] - b[1]; }).map(x => x[0]); g = G.of(rows); return across && yes(across) ? flip(g) : g; },
    SORTBY: (v, ...by) => { const g = grid(v), keys = []; for (let i = 0; i < by.length; i += 2) keys.push([all([by[i]]), n(by[i + 1], 1) !== -1]); return G.of(g.rows.map((r, i) => [r, i]).sort((a, b) => { for (const [l, u] of keys) { const d = order(l[a[1]] ?? null, l[b[1]] ?? null, u); if (d) return d; } return a[1] - b[1]; }).map(x => x[0])); },
    UNIQUE: (v, across, once) => { let g = grid(v); const f = across && yes(across); if (f) g = flip(g); const key = r => r.map(x => typeof x === 'string' ? 's' + x.toLowerCase() : x instanceof XDate ? 'n' + x.n : typeof x + x).join('\u0001'), count = new Map(); for (const r of g.rows) count.set(key(r), (count.get(key(r)) || 0) + 1); const had = new Set(), rows = g.rows.filter(r => { const k = key(r); if (had.has(k) || r.every(empty) || (once && yes(once) && count.get(k) > 1)) return false; had.add(k); return true; }); g = give(rows); return f ? flip(g) : g; },
    SEQUENCE: (h, w, from, step) => { h = Math.trunc(n(h, 1)); w = Math.trunc(n(w, 1)); if (h < 1 || w < 1 || h * w > 1e5) throw ERR.CALC; const a = n(from, 1), d = n(step, 1); return G.of(Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => +(a + d * (y * w + x)).toPrecision(15)))); },
    RANDARRAY: (h, w, lo, hi, whole) => { h = n(h, 1); w = n(w, 1); if (h * w > 1e5) throw ERR.CALC; const a = n(lo, 0), b = n(hi, 1), W = whole && yes(whole); return G.of(Array.from({ length: h }, () => Array.from({ length: w }, () => W ? Math.floor(Math.random() * (b - a + 1)) + a : a + Math.random() * (b - a)))); },
    TRANSPOSE: v => flip(grid(v)), TAKE: (v, h, w) => give(part(grid(v).rows, h).map(r => part(r, w))), DROP: (v, h, w) => give(less(grid(v).rows, h).map(r => less(r, w))),
    CHOOSECOLS: (v, ...k) => { const g = grid(v), l = all(k); return G.of(g.rows.map(r => l.map(i => at(r, i)))); }, CHOOSEROWS: (v, ...k) => { const g = grid(v); return G.of(all(k).map(i => at(g.rows, i))); },
    VSTACK: (...a) => { const l = a.map(grid), w = Math.max(...l.map(g => g.w)); return G.of(l.flatMap(g => g.rows.map(r => [...r, ...Array(w - r.length).fill(ERR.NA)]))); }, HSTACK: (...a) => { const l = a.map(grid), h = Math.max(...l.map(g => g.h)); return G.of(Array.from({ length: h }, (_, y) => l.flatMap(g => g.rows[y] || Array(g.w).fill(ERR.NA)))); },
    TOCOL: (v, skip) => { const l = all([v]).filter(x => !(n(skip) & 1 && empty(x)) && !(n(skip) & 2 && x instanceof XErr)); return give(l.map(x => [x])); }, TOROW: (v, skip) => flip(M.TOCOL(v, skip)),
    WRAPROWS: (v, k, fill) => G.of(wrap(v, k, fill)), WRAPCOLS: (v, k, fill) => flip(G.of(wrap(v, k, fill))),
    EXPAND: (v, h, w, fill) => { const g = grid(v), H = n(h, g.h), W = n(w, g.w); return G.of(Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => g.rows[y] && x < g.w ? g.rows[y][x] : fill === undefined ? ERR.NA : one(fill)))); },
    TEXTSPLIT: (v, by, down, skip) => { const cutAt = (t, d) => { const l = (d?.rows ? all([d]) : [d]).map(s).filter(Boolean).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return l.length ? t.split(new RegExp(l.join('|'))) : [t]; }; const rows = cutAt(s(v), down ?? '').map(r => cutAt(r, by ?? '')).map(r => skip && yes(skip) ? r.filter(Boolean) : r), w = Math.max(...rows.map(r => r.length)); return G.of(rows.map(r => [...r, ...Array(w - r.length).fill(ERR.NA)])); },
    FREQUENCY: (v, b) => { const l = nums([v]), k = nums([b]).sort((x, y) => x - y); return G.of([...k, Infinity].map((hi, i) => [l.filter(x => x <= hi && (!i || x > k[i - 1])).length])); },
    MMULT: (a, b) => { const x = grid(a), y = grid(b); if (x.w !== y.h) throw ERR.VALUE; return G.of(x.rows.map(r => Array.from({ length: y.w }, (_, c) => sum(r.map((v, i) => n(v) * n(y.rows[i][c])))))); },
    ANCHORARRAY: lazy((a, at0) => { const t = a[0]; if (t?.t !== 'cell') return ERR.REF; const S = SheetCalc.sheetNo(t.sheet, at0.s), v = SheetCalc.value(t.ref, S); if (v instanceof XErr) return v; const [c0, r0] = refAt(t.ref); let c1 = c0, r1 = r0; for (const [k, x] of SheetCalc.spill.get(S) || []) if (x.from === t.ref) { const [c, r] = refAt(k); c1 = Math.max(c1, c); r1 = Math.max(r1, r); } return run({ t: 'range', sheet: t.sheet, c0, r0, c1, r1 }, at0); }),
    LET: lazy((a, at0) => { const env = { ...at0.env }; if (a.length % 2 === 0 || a.length < 3) return ERR.VALUE; for (let i = 0; i + 1 < a.length; i += 2) { if (a[i].t !== 'var') return ERR.NAME; env[a[i].n] = run(a[i + 1], { ...at0, env }); } return run(a[a.length - 1], { ...at0, env }); }),

    /* ---------- finding ---------- */
    XLOOKUP: (v, l, r, none, mode, way) => { const i = look(l, one(v), n(mode), n(way, 1)); if (i < 0) return none === undefined || none === null ? ERR.NA : none; const across = l.h === 1 && l.w > 1, g = grid(r); if (across) return g.h > 1 ? G.of(g.rows.map(q => [q[i] ?? null])) : g.rows[0][i] ?? null; return g.w > 1 ? G.of([g.rows[i] || Array(g.w).fill(null)]) : g.rows[i]?.[0] ?? null; },
    XMATCH: (v, l, mode, way) => { const i = look(l, one(v), n(mode), n(way, 1)); return i < 0 ? ERR.NA : i + 1; },
    LOOKUP: (v, l, r) => { const g = grid(l), list = r ? all([l]) : g.w > g.h ? g.rows[0] : g.rows.map(x => x[0]), i = A.seek(list, one(v), true); return i < 0 ? ERR.NA : (r ? all([r])[i] : g.w > g.h ? g.rows[g.h - 1][i] : g.rows[i][g.w - 1]) ?? null; },
    INDEX: (r, y, x) => { const g = grid(r), h = r?.h ?? 1, w = r?.w ?? 1; let a = n(y), b = x === undefined ? null : n(x); if (b === null) { if (h === 1 && w > 1) { b = a; a = 1; } else b = w > 1 ? 0 : 1; } if (a < 0 || b < 0 || a > h || b > w) return ERR.REF; if (a && b) return g.rows[a - 1]?.[b - 1] ?? null; const rows = a ? [g.rows[a - 1] || Array(w).fill(null)] : g.rows; return G.of(b ? rows.map(q => [q[b - 1] ?? null]) : rows); },
    OFFSET: lazy((a, at0) => { const t = a[0]; if (!/^(cell|range)$/.test(t?.t)) return ERR.VALUE; const v = a.slice(1).map(x => SheetCalc.num(run(x, at0))), bad = v.find(x => x instanceof XErr); if (bad) return bad; const [c0, r0] = t.t === 'cell' ? refAt(t.ref) : [t.c0, t.r0], h0 = t.t === 'cell' ? 1 : t.r1 - t.r0 + 1, w0 = t.t === 'cell' ? 1 : t.c1 - t.c0 + 1, r = r0 + (v[0] || 0), c = c0 + (v[1] || 0), h = v[2] || h0, w = v[3] || w0; if (r < 0 || c < 0) return ERR.REF; return h === 1 && w === 1 ? run({ t: 'cell', sheet: t.sheet, ref: refOf(c, r) }, at0) : run({ t: 'range', sheet: t.sheet, c0: Math.min(c, c + w - 1), r0: Math.min(r, r + h - 1), c1: Math.max(c, c + w - 1), r1: Math.max(r, r + h - 1) }, at0); }),
    INDIRECT: lazy((a, at0) => { const v = one(run(a[0], at0)); if (v instanceof XErr) return v; const t = SheetParse.tree(SheetCalc.text(v)); return /^(cell|range|var)$/.test(t.t) ? run(t, at0) : ERR.REF; }),
    ADDRESS: (r, c, k, a1, sh) => { const m = n(k, 1); return `${sh === undefined ? '' : `${/^[A-Za-z_]\w*$/.test(s(sh)) ? s(sh) : `'${s(sh)}'`}!`}${m === 1 || m === 3 ? '$' : ''}${colName(n(c) - 1)}${m === 1 || m === 2 ? '$' : ''}${n(r)}`; },
    HYPERLINK: (u, t) => t === undefined ? s(u) : one(t), FORMULATEXT: lazy((a, at0) => { const t = a[0]; if (t?.t !== 'cell') return ERR.NA; const raw = SheetCalc.book.sheets[SheetCalc.sheetNo(t.sheet, at0.s)]?.cells[t.ref]; return raw?.[0] === '=' ? raw : ERR.NA; }),
    SHEET: lazy((a, at0) => at0.s + 1), SHEETS: lazy(() => SheetCalc.book.sheets.length), AREAS: () => 1,

    /* ---------- only what can be seen ---------- */
    SUBTOTAL: (k, ...a) => { k = n(k); const f = SUBS[k % 100]; if (!f || k % 100 > 11) throw ERR.VALUE; return F[f](G.of(a.flatMap(r => seen(r, k > 100)).map(v => [v]).concat([[null]]))); },
    AGGREGATE: brave((k, how, r, x) => { k = n(k); how = n(how); const f = SUBS[k]; if (!f) return ERR.VALUE; let l = seen(r, how % 2 === 1); if ([2, 3, 6, 7].includes(how)) l = l.filter(v => !(v instanceof XErr)); const g = G.of(l.map(v => [v]).concat([[null]])); return k > 13 ? F[f](g, x) : F[f](g); }),

    /* ---------- numbers ---------- */
    SIGN: v => Math.sign(n(v)), EXP: v => Math.exp(n(v)), LN: v => n(v) > 0 ? Math.log(n(v)) : ERR.NUM, LOG10: v => n(v) > 0 ? Math.log10(n(v)) : ERR.NUM, LOG: (v, b) => n(v) > 0 && n(b, 10) > 0 ? +(Math.log(n(v)) / Math.log(n(b, 10))).toPrecision(15) : ERR.NUM,
    SIN: v => Math.sin(n(v)), COS: v => Math.cos(n(v)), TAN: v => Math.tan(n(v)), ASIN: v => Math.abs(n(v)) > 1 ? ERR.NUM : Math.asin(n(v)), ACOS: v => Math.abs(n(v)) > 1 ? ERR.NUM : Math.acos(n(v)), ATAN: v => Math.atan(n(v)), ATAN2: (x, y) => Math.atan2(n(y), n(x)), DEGREES: v => n(v) / deg, RADIANS: v => n(v) * deg,
    SUMSQ: (...a) => sum(nums(a).map(v => v * v)), QUOTIENT: (a, b) => n(b) ? Math.trunc(n(a) / n(b)) : ERR.DIV0, MROUND: (a, b) => { const k = n(b); return !k ? 0 : n(a) * k < 0 ? ERR.NUM : +(Math.round(+(n(a) / k).toPrecision(14)) * k).toPrecision(14); },
    GCD: (...a) => nums(a).map(Math.trunc).reduce((x, y) => { while (y) [x, y] = [y, x % y]; return x; }, 0), LCM: (...a) => nums(a).map(Math.trunc).reduce((x, y) => { if (!x || !y) return 0; let p0 = x, q = y; while (q) [p0, q] = [q, p0 % q]; return x / p0 * y; }, 1),
    EVEN: v => { const x = n(v); return Math.sign(x) * Math.ceil(Math.abs(x) / 2) * 2; }, ODD: v => { const x = n(v), a = Math.ceil(Math.abs(x)); return (x < 0 ? -1 : 1) * (a % 2 ? a : a + 1); }, FACT: v => fact(n(v)), COMBIN: (a, b) => { a = Math.trunc(n(a)); b = Math.trunc(n(b)); if (a < 0 || b < 0 || b > a) throw ERR.NUM; let r = 1; for (let i = 1; i <= b; i++) r = r * (a - b + i) / i; return Math.round(r); }, PERMUT: (a, b) => { a = Math.trunc(n(a)); b = Math.trunc(n(b)); if (b > a || b < 0) throw ERR.NUM; let r = 1; for (let i = 0; i < b; i++) r *= a - i; return r; },
    RAND: () => Math.random(), RANDBETWEEN: (a, b) => { a = Math.ceil(n(a)); b = Math.floor(n(b)); return b < a ? ERR.NUM : Math.floor(Math.random() * (b - a + 1)) + a; },
    'CEILING.MATH': (v, k) => { const q = Math.abs(n(k, 1)); return q ? +(Math.ceil(+(n(v) / q).toPrecision(14)) * q).toPrecision(14) : 0; }, 'FLOOR.MATH': (v, k) => { const q = Math.abs(n(k, 1)); return q ? +(Math.floor(+(n(v) / q).toPrecision(14)) * q).toPrecision(14) : 0; },
    ROMAN: v => { let x = Math.trunc(n(v)), t = ''; if (x < 0 || x > 3999) throw ERR.VALUE; for (const [k, c] of ROM) while (x >= k) { t += c; x -= k; } return t; }, ARABIC: v => { let t = s(v).trim().toUpperCase(), x = 0; for (const [k, c] of ROM) while (t.startsWith(c)) { x += k; t = t.slice(c.length); } return t ? ERR.VALUE : x; },
    BIN2DEC: v => base(v, 2), HEX2DEC: v => base(v, 16), OCT2DEC: v => base(v, 8), DEC2BIN: (v, k) => n(v).toString(2).padStart(n(k), '0'), DEC2HEX: (v, k) => n(v).toString(16).toUpperCase().padStart(n(k), '0'), BASE: (v, b, k) => n(v).toString(n(b)).toUpperCase().padStart(n(k), '0'), DECIMAL: (v, b) => base(v, n(b)),

    /* ---------- counting and comparing ---------- */
    VAR: (...a) => vary(nums(a), 1), 'VAR.P': (...a) => vary(nums(a), 0), 'STDEV.P': (...a) => Math.sqrt(vary(nums(a), 0)), PERCENTILE: (r, k) => pct(nums([r]), n(k)), QUARTILE: (r, k) => pct(nums([r]), n(k) / 4), PERCENTRANK: (r, v) => { const l = nums([r]).sort((x, y) => x - y), x = n(v), i = l.indexOf(x); if (i >= 0) return Math.floor(i / (l.length - 1) * 1000) / 1000; const a = l.findLastIndex(y => y < x); if (a < 0 || a === l.length - 1) return ERR.NA; return Math.floor((a + (x - l[a]) / (l[a + 1] - l[a])) / (l.length - 1) * 1000) / 1000; },
    MODE: (...a) => { const c = new Map(); let best = 1, m = null; for (const v of nums(a)) c.set(v, (c.get(v) || 0) + 1); for (const [v, k] of c) if (k > best) { best = k; m = v; } return m ?? ERR.NA; },
    GEOMEAN: (...a) => { const l = nums(a); return l.some(v => v <= 0) || !l.length ? ERR.NUM : Math.exp(mean(l.map(Math.log))); }, HARMEAN: (...a) => { const l = nums(a); return l.some(v => v <= 0) || !l.length ? ERR.NUM : l.length / sum(l.map(v => 1 / v)); }, AVEDEV: (...a) => { const l = nums(a), m = mean(l); return mean(l.map(v => Math.abs(v - m))); }, TRIMMEAN: (r, k) => { const l = nums([r]).sort((x, y) => x - y), d = Math.floor(l.length * n(k) / 2); return mean(l.slice(d, l.length - d)); },
    AVERAGEA: (...a) => mean(all(a).filter(v => v !== null).map(v => typeof v === 'number' ? v : v instanceof XDate ? v.n : typeof v === 'boolean' ? +v : 0)), COUNTUNIQUE: (...a) => new Set(all(a).filter(v => !empty(v)).map(v => typeof v === 'string' ? v.toLowerCase() : v instanceof XDate ? v.n : v)).size,
    'RANK.AVG': (v, r, up) => { const l = nums([r]), x = n(v), k = l.filter(y => y === x).length; return k ? 1 + l.filter(y => n(up) ? y < x : y > x).length + (k - 1) / 2 : ERR.NA; },
    CORREL: (a, b) => line(b, a).r, RSQ: (y, x) => line(y, x).r ** 2, SLOPE: (y, x) => line(y, x).m, INTERCEPT: (y, x) => line(y, x).c, FORECAST: (v, y, x) => { const l = line(y, x); return l.m * n(v) + l.c; },
    XOR: (...a) => all(a).filter(v => v !== null).filter(yes).length % 2 === 1, TRUE: () => true, FALSE: () => false, NA: () => ERR.NA,
    ISNA: brave(v => one(v) === ERR.NA || one(v)?.code === '#N/A'), ISERR: brave(v => one(v) instanceof XErr && one(v).code !== '#N/A'), ISLOGICAL: brave(v => typeof one(v) === 'boolean'), ISNONTEXT: brave(v => typeof one(v) !== 'string'), ISEVEN: v => Math.trunc(n(v)) % 2 === 0, ISODD: v => Math.trunc(n(v)) % 2 !== 0, ISREF: lazy(a => /^(cell|range)$/.test(a[0]?.t)), ISFORMULA: lazy((a, at0) => a[0]?.t === 'cell' && SheetCalc.book.sheets[SheetCalc.sheetNo(a[0].sheet, at0.s)]?.cells[a[0].ref]?.[0] === '='),
    N: v => { const x = one(v); return typeof x === 'number' ? x : x instanceof XDate ? x.n : x === true ? 1 : 0; }, T: v => typeof one(v) === 'string' ? one(v) : '', TYPE: brave(v => v?.rows && G.many(v) ? 64 : { number: 1, string: 2, boolean: 4 }[typeof one(v)] || (one(v) instanceof XErr ? 16 : 1)),
    'ERROR.TYPE': brave(v => ({ '#DIV/0!': 2, '#VALUE!': 3, '#REF!': 4, '#NAME?': 5, '#NUM!': 6, '#N/A': 7 })[one(v)?.code] ?? ERR.NA),

    /* ---------- words ---------- */
    EXACT: (a, b) => s(a) === s(b), REPLACE: (v, a, k, by) => { const t = s(v), i = n(a) - 1; return t.slice(0, i) + s(by) + t.slice(i + n(k)); }, CHAR: v => String.fromCodePoint(n(v)), UNICHAR: v => String.fromCodePoint(n(v)), CODE: v => s(v).codePointAt(0) ?? ERR.VALUE, UNICODE: v => s(v).codePointAt(0) ?? ERR.VALUE,
    CLEAN: v => s(v).replace(/[\u0000-\u001F\u007F\u200B\uFEFF]/g, ''), FIXED: (v, d, plain) => n(v).toLocaleString('en-IN', { minimumFractionDigits: n(d, 2), maximumFractionDigits: n(d, 2), useGrouping: !(plain && yes(plain)) }), NUMBERVALUE: (v, dot, sep) => { const x = Number(s(v).replace(/\s/g, '').split(sep === undefined ? ',' : s(sep)).join('').replace(dot === undefined ? '.' : s(dot), '.').replace(/%$/, '')); return Number.isNaN(x) ? ERR.VALUE : /%$/.test(s(v)) ? x / 100 : x; },
    TEXTBEFORE: (v, by, k, m, e, none) => cut(v, by, k, false, none), TEXTAFTER: (v, by, k, m, e, none) => cut(v, by, k, true, none),
    /** 125000 as One lakh twenty five thousand: not in Excel, so a file for Excel gets the words themselves. */
    INWORDS: (v, unit) => { const x = n(v); return `${x < 0 ? 'Minus ' : ''}${DocFill.words(Math.abs(x).toFixed(2).replace(/\.00$/, ''))}${unit === undefined ? '' : ` ${s(unit)}`}`; },

    /* ---------- days and times ---------- */
    TIME: (h, m, x) => date((((n(h) * 3600 + n(m) * 60 + n(x)) / 86400) % 1 + 1) % 1), TIMEVALUE: v => { const x = SheetDate.time(s(v)); return x === null ? ERR.VALUE : x % 1; }, SECOND: v => p(v).s,
    WEEKNUM: (v, k) => { const d = Math.floor(n(v)), t = n(k, 1); if (t === 21) return M.ISOWEEKNUM(v); const start = t === 2 || t === 11 ? 1 : t > 11 ? t - 10 : 0, jan = SheetDate.serial(p(v).y, 1, 1), off = (SheetDate.parts(jan).w - start + 7) % 7; return Math.floor((d - jan + off) / 7) + 1; },
    ISOWEEKNUM: v => { const d = Math.floor(n(v)), w = SheetDate.parts(d).w || 7, thu = d - w + 4, y = SheetDate.parts(thu).y; return Math.floor((thu - SheetDate.serial(y, 1, 1)) / 7) + 1; },
    WORKDAY: (a, k, off) => work(a, k, 1, off), 'WORKDAY.INTL': (a, k, w, off) => work(a, k, one(w), off), NETWORKDAYS: (a, b, off) => days(a, b, 1, off), 'NETWORKDAYS.INTL': (a, b, w, off) => days(a, b, one(w), off),
    DAYS360: (a, b, eu) => { const x = p(a), y = p(b); let d1 = x.d, d2 = y.d; const E = eu && yes(eu); if (d1 === 31) d1 = 30; if (d2 === 31 && (E || d1 === 30)) d2 = 30; return (y.y - x.y) * 360 + (y.m - x.m) * 30 + d2 - d1; },
    YEARFRAC: (a, b, k) => { let x = Math.floor(n(a)), y = Math.floor(n(b)); if (x > y) [x, y] = [y, x]; k = n(k); if (k === 2) return (y - x) / 360; if (k === 3) return (y - x) / 365; if (k === 1) { const P = SheetDate.parts(x), Q = SheetDate.parts(y), leap = v => new Date(Date.UTC(v, 2, 0)).getUTCDate() === 29; let t = 0; for (let v = P.y; v <= Q.y; v++) t += leap(v) ? 366 : 365; const one0 = Q.y === P.y || (Q.y === P.y + 1 && (Q.m < P.m || (Q.m === P.m && Q.d <= P.d))); if (one0) { const f29 = leap(P.y) && x <= SheetDate.serial(P.y, 2, 29) && y >= SheetDate.serial(P.y, 2, 29) || leap(Q.y) && y >= SheetDate.serial(Q.y, 2, 29) && x <= SheetDate.serial(Q.y, 2, 29) || (P.y === Q.y && leap(P.y)); return (y - x) / (f29 ? 366 : 365); } return (y - x) / (t / (Q.y - P.y + 1)); } return M.DAYS360(date(x), date(y), k === 4) / 360; },
    DATEDIF: (a, b, u) => { const x = p(a), y = p(b), A0 = Math.floor(n(a)), B0 = Math.floor(n(b)); if (A0 > B0) return ERR.NUM; const m = (y.y - x.y) * 12 + y.m - x.m - (y.d < x.d ? 1 : 0); return { D: B0 - A0, M: m, Y: Math.floor(m / 12), YM: m % 12, MD: y.d >= x.d ? y.d - x.d : (() => { const last = new Date(Date.UTC(y.y, y.m - 1, 0)).getUTCDate(); return Math.max(0, last - x.d) + y.d; })(), YD: B0 - SheetDate.serial(y.m > x.m || (y.m === x.m && y.d >= x.d) ? y.y : y.y - 1, x.m, x.d) }[s(u).toUpperCase()] ?? ERR.NUM; },

    /* ---------- money ---------- */
    NPER: (r, each, now, later, st) => { r = n(r); const a = n(each) * (1 + r * n(st)), P = n(now), L = n(later); return r ? Math.log((a - L * r) / (P * r + a)) / Math.log(1 + r) : -(P + L) / n(each); },
    RATE: (c, each, now, later, st, g) => { c = n(c); each = n(each); now = n(now); later = n(later); st = n(st); return solve(r => Math.abs(r) < 1e-9 ? now + each * c + later : now * (1 + r) ** c + each * (1 + r * st) * ((1 + r) ** c - 1) / r + later, n(g, .01), -.99); },
    IRR: (v, g) => solve(cash(v), n(g, .1)), XIRR: (v, d, g) => solve(cash(v, d), n(g, .1)), XNPV: (r, v, d) => { const l = nums([v]), t = nums([d]); return sum(l.map((x, i) => x / (1 + n(r)) ** ((t[i] - t[0]) / 365))); }, MIRR: (v, f, r) => { const l = nums([v]), k = l.length, a = sum(l.map((x, i) => x > 0 ? x * (1 + n(r)) ** (k - 1 - i) : 0)), b = sum(l.map((x, i) => x < 0 ? x / (1 + n(f)) ** i : 0)); return b ? (-a / b) ** (1 / (k - 1)) - 1 : ERR.DIV0; },
    CUMIPMT: (r, c, now, a, b) => { let t = 0; for (let k = n(a); k <= n(b); k++) t += ipmt(r, k, c, now); return t; }, CUMPRINC: (r, c, now, a, b) => { let t = 0; for (let k = n(a); k <= n(b); k++) t += F.PPMT(r, k, c, now); return t; },
    SLN: (c, sv, l) => n(l) ? (n(c) - n(sv)) / n(l) : ERR.DIV0, SYD: (c, sv, l, k) => (n(c) - n(sv)) * (n(l) - n(k) + 1) * 2 / (n(l) * (n(l) + 1)), DDB: (c, sv, l, k, f) => { let left = n(c), d = 0; for (let i = 1; i <= n(k); i++) { d = Math.min(left * n(f, 2) / n(l), Math.max(0, left - n(sv))); left -= d; } return d; }, DB: (c, sv, l, k, m) => { const r = Math.round((1 - (n(sv) / n(c)) ** (1 / n(l))) * 1000) / 1000; let left = n(c), d = 0; const M0 = n(m, 12); for (let i = 1; i <= n(k); i++) { d = i === 1 ? n(c) * r * M0 / 12 : i === n(l) + 1 ? left * r * (12 - M0) / 12 : left * r; left -= d; } return d; },
    EFFECT: (r, k) => (1 + n(r) / n(k)) ** n(k) - 1, NOMINAL: (r, k) => ((1 + n(r)) ** (1 / n(k)) - 1) * n(k), RRI: (c, a, b) => (n(b) / n(a)) ** (1 / n(c)) - 1, PDURATION: (r, a, b) => (Math.log(n(b)) - Math.log(n(a))) / Math.log(1 + n(r))
  };
  const same = { 'MODE.SNGL': 'MODE', 'VAR.S': 'VAR', VARP: 'VAR.P', STDEVP: 'STDEV.P', 'PERCENTILE.INC': 'PERCENTILE', 'QUARTILE.INC': 'QUARTILE', 'PERCENTRANK.INC': 'PERCENTRANK', 'FORECAST.LINEAR': 'FORECAST', 'ISO.CEILING': 'CEILING.MATH', PEARSON: 'CORREL' };
  for (const [k, v] of Object.entries(same)) M[k] = M[v] || F[v];
  return M;
})());

/* =========================================================
   What cells carry besides words and numbers.

   Kept on the sheet as plain lists, so undo and saving treat them like
   everything else: { rules, checks, notes, joins, hideR, hideC, height,
   charts, off }. A place is written the way people write it: 'B2:B40'.
   ========================================================= */
const SheetMarks = {
  PARTS: { rules: 'r', checks: 'd', notes: 'n', joins: 'j', hideR: 'hr', hideC: 'hc', height: 'h', charts: 'g', off: 'o' },
  empty: v => v === undefined || v === null || v === false || (typeof v === 'object' && !Object.keys(v).length),
  open(s, m) { for (const [k, x] of Object.entries(this.PARTS)) if (!this.empty(m[x])) s[k] = m[x]; },
  save(s, out) { for (const [k, x] of Object.entries(this.PARTS)) if (!this.empty(s[k])) out[x] = s[k]; },

  /* ---------- places ---------- */
  box(on) { const [a, b = a] = on.split(':'), [c0, r0] = refAt(a), [c1, r1] = refAt(b); return { c0: Math.min(c0, c1), r0: Math.min(r0, r1), c1: Math.max(c0, c1), r1: Math.max(r0, r1) }; },
  name: b => b.c0 === b.c1 && b.r0 === b.r1 ? refOf(b.c0, b.r0) : `${refOf(b.c0, b.r0)}:${refOf(b.c1, b.r1)}`,
  inside: (b, c, r) => c >= b.c0 && c <= b.c1 && r >= b.r0 && r <= b.r1,
  meet: (a, b) => a.c0 <= b.c1 && b.c0 <= a.c1 && a.r0 <= b.r1 && b.r0 <= a.r1,
  /** What is left of one place when another is taken out of it: up to four pieces. */
  minus(a, b) {
    if (!this.meet(a, b)) return [a];
    const out = [], r0 = Math.max(a.r0, b.r0), r1 = Math.min(a.r1, b.r1);
    if (a.r0 < b.r0) out.push({ ...a, r1: b.r0 - 1 }); if (a.r1 > b.r1) out.push({ ...a, r0: b.r1 + 1 });
    if (a.c0 < b.c0) out.push({ c0: a.c0, c1: b.c0 - 1, r0, r1 }); if (a.c1 > b.c1) out.push({ c0: b.c1 + 1, c1: a.c1, r0, r1 });
    return out;
  },
  /** Take a place out of every rule or list that covers it. */
  clear(list, box) { return (list || []).flatMap(x => this.minus(this.box(x.on), box).map(b => ({ ...x, on: this.name(b) }))); },

  /** Rows or columns were put in or taken out: everything moves with its cells. */
  shift(fresh, sheet, key, at, by) {
    const gone = by < 0 ? -by : 0, a = key + '0', z = key + '1', j = key === 'c' ? 0 : 1;
    const slide = b => {
      b = { ...b };
      if (!gone) { if (b[a] >= at) b[a] += by; if (b[z] >= at || (b[z] === at - 1 && b[z] > b[a])) b[z] += by; return b; }
      if (b[a] >= at && b[z] < at + gone) return null;
      b[a] = b[a] < at ? b[a] : b[a] < at + gone ? at : b[a] - gone; b[z] = b[z] < at ? b[z] : b[z] < at + gone ? at - 1 : b[z] - gone; return b;
    };
    const place = on => { const b = slide(this.box(on)); return b && this.name(b); }, one = i => gone && i >= at && i < at + gone ? null : i >= at ? i + by : i;
    const list = l => l.map(x => ({ ...x, on: place(x.on) })).filter(x => x.on);
    if (sheet.rules) fresh.rules = list(sheet.rules); if (sheet.checks) fresh.checks = list(sheet.checks);
    if (sheet.charts) fresh.charts = sheet.charts.map(x => { const p = refAt(x.at), k = one(p[j]); p[j] = k ?? at; return { ...x, on: place(x.on), at: refOf(...p) }; }).filter(x => x.on);
    if (sheet.joins) fresh.joins = sheet.joins.map(place).filter(x => x && x.includes(':'));
    if (sheet.notes) { fresh.notes = {}; for (const k in sheet.notes) { const p = refAt(k), n = one(p[j]); if (n === null) continue; p[j] = n; fresh.notes[refOf(...p)] = sheet.notes[k]; } }
    const hide = key === 'c' ? 'hideC' : 'hideR'; if (sheet[hide]) fresh[hide] = sheet[hide].map(one).filter(x => x !== null);
    if (key === 'r' && sheet.height) { fresh.height = {}; for (const k in sheet.height) { const n = one(+k); if (n !== null) fresh.height[n] = sheet.height[k]; } }
  },

  /* ---------- joined cells ---------- */
  known: new WeakMap(),
  /** { over: covered cell -> the cell that shows, box: that cell -> its place } */
  joined(sheet) {
    if (!sheet.joins?.length) return null;
    let k = this.known.get(sheet.joins); if (k) return k;
    k = { over: new Map(), box: new Map(), list: sheet.joins.map(j => this.box(j)) };
    for (const b of k.list) { const at = refOf(b.c0, b.r0); k.box.set(at, b); for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) if (r !== b.r0 || c !== b.c0) k.over.set(refOf(c, r), at); }
    this.known.set(sheet.joins, k); return k;
  },

  /* ---------- colours that depend on what is in the cell ---------- */
  RULES: {
    gt: 'More than', lt: 'Less than', between: 'Between', eq: 'Exactly', not: 'Anything but', has: 'Has the words', hasnt: 'Does not have', starts: 'Starts with', empty: 'Empty', filled: 'Not empty',
    dup: 'Comes more than once', uniq: 'Comes only once', top: 'The largest', low: 'The smallest', above: 'Above the average', below: 'Below the average',
    past: 'Date has passed', today: 'Date is today', soon: 'Date in the coming days', scale: 'Shade from low to high', bars: 'A bar in each cell', f: 'By a formula'
  },
  num(v) { return typeof v === 'number' ? v : v instanceof XDate ? v.n : typeof v === 'string' ? SheetDate.read(v) ?? SheetDate.time(v) : null; },
  /** What was typed beside a rule: a number, a date, words, or a sum of its own. */
  told(t, s, at) { t = String(t ?? '').trim(); if (t[0] === '=') { const v = SheetCalc.one(SheetCalc.run(SheetParse.tree(t.slice(1)), { s, ref: at })); return this.num(v) ?? v; } return readNumber(t) ?? SheetDate.read(t) ?? SheetDate.time(t) ?? t.toLowerCase(); },
  /** The numbers a rule needs from all of its cells, worked out once for each version of the sheet. */
  facts(rule, s) {
    if (this.memo !== SheetCalc.memo) { this.memo = SheetCalc.memo; this.had = new Map(); }
    const id = s + JSON.stringify(rule); let k = this.had.get(id); if (k) return k;
    const b = this.box(rule.on), h = SheetCalc.size(SheetCalc.book.sheets[s])[1], vals = [], seen = new Map();
    if (/^(dup|uniq|top|low|above|below|scale|bars)$/.test(rule.k)) for (let r = b.r0; r <= Math.min(b.r1, h - 1); r++) for (let c = b.c0; c <= b.c1; c++) {
      const v = SheetCalc.value(refOf(c, r), s); if (v === null || v === '' || v instanceof XErr) continue;
      const n = this.num(v), key = String(n ?? v).trim().toLowerCase(); seen.set(key, (seen.get(key) || 0) + 1); if (n !== null) vals.push(n);
    }
    vals.sort((x, y) => x - y); const n = Math.max(1, Math.round(+rule.a || 10));
    k = { seen, lo: vals[0] ?? 0, hi: vals[vals.length - 1] ?? 0, mid: vals.length ? (vals[(vals.length - 1) >> 1] + vals[vals.length >> 1]) / 2 : 0, mean: vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0, top: vals[Math.max(0, vals.length - n)], low: vals[Math.min(vals.length - 1, n - 1)], a: this.told(rule.a, s), b: this.told(rule.b, s) };
    this.had.set(id, k); return k;
  },
  mix: (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join(''),
  hit(rule, ref, s) {
    const v = SheetCalc.value(ref, s), blank = v === null || v === '';
    if (rule.k === 'empty') return blank; if (rule.k === 'filled') return !blank;
    if (rule.k === 'f') { const b = this.box(rule.on), [c, r] = refAt(ref), x = SheetCalc.one(SheetCalc.run(SheetParse.tree(SheetParse.slide(String(rule.a).replace(/^=/, ''), c - b.c0, r - b.r0)), { s, ref })); return x === true || (typeof x === 'number' && x !== 0); }
    if (blank || v instanceof XErr) return false;
    const f = this.facts(rule, s), n = this.num(v), t = SheetCalc.text(v).toLowerCase(), day = Math.floor(n ?? 0), now = SheetDate.today();
    switch (rule.k) {
      case 'gt': return n !== null && typeof f.a === 'number' && n > f.a; case 'lt': return n !== null && typeof f.a === 'number' && n < f.a;
      case 'between': return n !== null && typeof f.a === 'number' && typeof f.b === 'number' && n >= Math.min(f.a, f.b) && n <= Math.max(f.a, f.b);
      case 'eq': return typeof f.a === 'number' ? n === f.a : t === f.a; case 'not': return typeof f.a === 'number' ? n !== f.a : t !== f.a;
      case 'has': return t.includes(String(rule.a).trim().toLowerCase()); case 'hasnt': return !t.includes(String(rule.a).trim().toLowerCase()); case 'starts': return t.startsWith(String(rule.a).trim().toLowerCase());
      case 'dup': return f.seen.get(String(n ?? v).trim().toLowerCase()) > 1; case 'uniq': return f.seen.get(String(n ?? v).trim().toLowerCase()) === 1;
      case 'top': return n !== null && n >= f.top; case 'low': return n !== null && n <= f.low; case 'above': return n !== null && n > f.mean; case 'below': return n !== null && n < f.mean;
      case 'past': return n !== null && day < now && day > 366; case 'today': return n !== null && day === now; case 'soon': return n !== null && day >= now && day <= now + (+rule.a || 7);
    }
    return false;
  },
  /** The look the rules give a cell, or null. The first rule that fits wins, as in Excel. */
  look(sheet, ref, c, r, s = SheetCalc.book.at) {
    if (!sheet.rules?.length) return null;
    let out = null;
    for (const rule of sheet.rules) {
      if (!this.inside(this.boxOf(rule), c, r)) continue;
      if (rule.k === 'scale' || rule.k === 'bars') {
        const n = this.num(SheetCalc.value(ref, s)); if (n === null) continue; const f = this.facts(rule, s), all = f.hi - f.lo;
        if (rule.k === 'bars') { const lo = Math.min(0, f.lo), w = Math.max(0, f.hi) - lo; out ||= {}; out.bar ||= [w ? Math.round((n - lo) / w * 100) : 0, rule.bg || '#9ADBC9']; continue; }
        const p = rule.p || ['#F9C6C0', '#FFF1B8', '#B5E3D0'], t = all ? (n - f.lo) / all : .5, m = all && p.length > 2 ? Math.min(.999, Math.max(.001, (f.mid - f.lo) / all)) : 1;
        out ||= {}; out.bg ||= p.length < 3 ? this.mix(p[0], p[1], t) : t <= m ? this.mix(p[0], p[1], t / m) : this.mix(p[1], p[2], (t - m) / (1 - m)); out.c ||= '#14211F'; continue;
      }
      if (this.hit(rule, ref, s)) { out ||= {}; if (rule.bg) out.bg ||= rule.bg; if (rule.c) out.c ||= rule.c; if (rule.b) out.b = 1; if (rule.st) out.st = 1; }
    }
    return out;
  },
  boxes: new WeakMap(),
  boxOf(x) { let b = this.boxes.get(x); if (!b) this.boxes.set(x, b = this.box(x.on)); return b; },
  /** In words, for the list of rules. */
  say(rule) {
    const n = +rule.a || 10;
    return { gt: `More than ${rule.a}`, lt: `Less than ${rule.a}`, between: `Between ${rule.a} and ${rule.b}`, eq: `Exactly ${rule.a}`, not: `Anything but ${rule.a}`, has: `Has “${rule.a}”`, hasnt: `Does not have “${rule.a}”`, starts: `Starts with “${rule.a}”`, top: `The ${n} largest`, low: `The ${n} smallest`, soon: `Date in the next ${+rule.a || 7} days`, f: rule.a }[rule.k] || this.RULES[rule.k];
  },

  /* ---------- what may be typed ---------- */
  /** @returns the check on this cell: { on, k: 'list'|'tick'|'num'|'whole'|'date'|'len', v, a, b, say } */
  check(sheet, c, r) { return sheet.checks?.findLast(x => this.inside(this.boxOf(x), c, r)) || null; },
  /** The choices of a list: written out, or taken from cells. */
  choices(check, s = SheetCalc.book.at) {
    if (typeof check.v !== 'string') return check.v || [];
    const v = SheetCalc.run(SheetParse.tree(check.v.replace(/^=/, '')), { s, ref: 'A1' }), out = [];
    for (const x of v?.rows ? v.rows.flat() : [v]) { const t = x === null || x instanceof XErr ? '' : SheetCalc.text(x); if (t && !out.includes(t)) out.push(t); }
    return out;
  },
  /** Why something cannot go into a cell, or '' when it can. */
  wrong(check, raw, s) {
    if (!check || raw === '' || raw[0] === '=') return '';
    const n = readNumber(raw), d = SheetDate.read(raw), a = this.told(check.a, s), b = this.told(check.b, s), has = x => typeof x === 'number', what = x => check.k === 'date' ? SheetDate.show(x) : x.toLocaleString('en-IN');
    const range = has(a) && has(b) ? `from ${what(a)} to ${what(b)}` : has(a) ? `${what(a)} or more` : has(b) ? `${what(b)} or less` : '', out = x => (has(a) && x < a) || (has(b) && x > b);
    switch (check.k) {
      case 'list': return this.choices(check, s).some(x => x.toLowerCase() === raw.trim().toLowerCase()) ? '' : 'Choose one from the list for this cell';
      case 'tick': return /^(true|false)$/i.test(raw) ? '' : 'This cell is a tick box';
      case 'num': return n === null || out(n) ? `This cell takes a number${range ? ' ' + range : ''}` : '';
      case 'whole': return n === null || n % 1 || out(n) ? `This cell takes a whole number${range ? ' ' + range : ''}` : '';
      case 'date': return d === null || out(d) ? `This cell takes a date${range ? ' ' + range : ', like 23/12/2026'}` : '';
      case 'len': return out([...raw].length) ? `This cell takes words of ${has(a) && has(b) ? (a === b ? `${a}` : `${a} to ${b}`) : has(a) ? `at least ${a}` : `at most ${b}`} letters` : '';
    }
    return '';
  },

  /* ---------- charts that live in the sheet ---------- */
  cols: [],
  /** What a chart shows now, read out of its cells. */
  chart(ch, s = SheetCalc.book.at) {
    const b = this.box(ch.on), hidden = new Set(SheetCalc.book.sheets[s].hideR || []), get = (c, r) => SheetCalc.value(refOf(c, r), s), text = (c, r) => String(SheetCalc.show(refOf(c, r), s)), num = v => typeof v === 'number' ? v : v instanceof XDate ? v.n : v === true ? 1 : null;
    let rows = []; for (let r = b.r0; r <= b.r1; r++) if (!hidden.has(r)) { const row = []; for (let c = b.c0; c <= b.c1; c++) { const v = get(c, r); row.push([v instanceof XErr ? null : v, text(c, r)]); } rows.push(row); }
    if (ch.flip) rows = rows[0].map((_, i) => rows.map(r => r[i]));
    const head = ch.head !== 0, top = head ? rows[0] : null, body = (head ? rows.slice(1) : rows).filter(r => r.some(x => x[0] !== null && x[0] !== ''));
    // The first column names the rows, unless every column is a number and the headings say otherwise.
    const names = ch.names !== 0 && rows[0].length > 1, from = names ? 1 : 0;
    const sets = rows[0].slice(from).map((_, i) => ({ n: head ? top[i + from][1] : rows[0].length - from > 1 ? `Column ${i + 1}` : '', v: body.map(r => num(r[i + from][0])) })).filter(x => x.v.some(v => v !== null));
    this.cols = rows[0].slice(from).map((_, i) => i).filter(i => body.some(r => num(r[i + from][0]) !== null));       // which columns those were, for a chart in Excel
    return DocChart.read({ k: ch.k, t: ch.t || '', l: body.map((r, i) => names ? r[0][1] : String(i + 1)), s: sets, u: ch.u || '', p: ch.p || 'teal', v: ch.v !== 0 });
  },

  /* ---------- turning a table ---------- */
  /** The rows of a tab as they read, for tools that work on lists. */
  table(book, s) { const was = SheetCalc.book; SheetCalc.use(book); try { const [w, h] = SheetCalc.size(book.sheets[s]); return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => SheetCalc.value(refOf(c, r), s))); } finally { if (was) SheetCalc.use(was); } }
};
