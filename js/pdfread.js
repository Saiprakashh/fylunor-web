/* Fylunor — reading a PDF for the tools under "PDF into something else".
 *
 *   PdfLeaves   the pages that were chosen, read once and kept while the tool is
 *               open. A page that is only a picture has its words read first.
 *   PdfTable    the tables on a page: by the lines drawn round the cells, or by the
 *               white gaps when there are none. A table that goes on over several
 *               pages becomes one table.
 *   PdfCells    what is in a cell: a number, a date, an amount, or words.
 *   PdfPlace    a page as pieces that can be moved: words, boxes, lines, pictures.
 *
 * js/docfrompdf.js reads the page itself. The tools are in js/pdfinto.js.
 */

const PdfLeaves = {
  letters: p => p.items.reduce((n, t) => n + t.str.trim().length, 0),
  /**
   * @param list page places from 0
   * @returns { leaves, read, left } read: pages whose words were read from a picture; left: pages the plan did not allow
   */
  async read(f, list, { say = async () => {}, scans = true, pics = true, most = State.limit('ocrPages') } = {}) {
    const had = f.leaves ||= new Map(), lib = await PdfView.load(), need = list.filter(i => !had.has(i) || (pics && !had.get(i).full));
    if (need.length) {
      const pdf = await PdfView.open(f.bytes.slice());
      try {
        for (const [k, i] of need.entries()) {
          if (list.length > 1) await say(`Page ${i + 1} of ${f.pages}`, k / need.length * .8);
          const page = await pdf.getPage(i + 1), p = await DocFromPdf.page(lib, page, { pics }); page.cleanup?.();
          p.at = i; p.full = pics; p.scan = this.letters(p) < 12 && (p.covered || p.late.some(s => s.pic && s.w * s.h > p.W * p.H * .2)); had.set(i, p);
        }
      } finally { PdfView.close(pdf); }
    }
    const todo = scans ? list.filter(i => had.get(i).scan) : [], go = todo.slice(0, most);
    if (go.length) {
      const some = new Uint8Array(await PdfMark.pick(f.bytes, go)), got = await PdfJobs.ocr({ bytes: some }, { all: true, say: (t, part) => say(go.length > 1 ? `Reading the words in the scan: page ${Math.min(go.length, Math.floor(part * go.length) + 1)} of ${go.length}` : 'Reading the words in the scan', part) }), pdf = await PdfView.open(got.bytes);
      try { for (const [k, i] of go.entries()) { const p = await DocFromPdf.page(lib, await pdf.getPage(k + 1), { pics: false }); this.calm(p); had.set(i, Object.assign(p, { at: i, full: true, scan: false, read: true, pics: [] })); } } finally { PdfView.close(pdf); }
    }
    return { leaves: list.map(i => had.get(i)), read: list.filter(i => had.get(i).read).length, left: todo.length - go.length };
  },
  /** Sizes measured on a scan are never quite the same. A line gets one size, and ordinary lines get the usual one. */
  calm(p) {
    const ls = DocFromPdf.lines(p.items), mid = l => { const s = l.items.map(t => t.size).sort((a, b) => a - b); return s[s.length >> 1]; }, all = ls.flatMap(l => Array(Math.max(1, l.items.length)).fill(mid(l))).sort((a, b) => a - b), body = Math.round(all[all.length >> 1] || 11);
    for (const l of ls) { const m = mid(l), size = Math.abs(m - body) < body * .28 ? body : Math.round(m), ys = l.items.map(t => t.y).sort((a, b) => a - b), y = ys[ys.length >> 1]; for (const t of l.items) { t.size = size; t.y = y; t.b = t.i = false; t.key = 'sans'; t.c = t.ink = undefined; } }
    if (p.fills) p.fills = []; return p;
  },
  /** Said after the work, when a page was a picture. */
  said({ read, left }) { return [read ? `${PdfJobs.s(read, 'page')} ${read === 1 ? 'was a picture, so its' : 'were pictures, so their'} words were read from it. Check them, because reading can make mistakes.` : '', left ? `${PdfJobs.s(left, 'scanned page')} left out: the free plan reads ${State.limit('ocrPages')} at a time, and Pro reads all of them.` : ''].filter(Boolean).join(' '); },
  /** Whether any page of a file is only a picture. Quick, because it only looks at the words. */
  async scanned(f) { return f.pictured ??= (await PdfJobs.words(f.bytes)).some(t => t.trim().length < 12); }
};

/* =========================================================
   Tables
   ========================================================= */
const PdfTable = {
  /** @returns { tables, rest } tables: { rows: [[cell]], y0, y1, cols, head, name }, rest: the lines that are in none of them */
  find(p) {
    if (p.found) return p.found;
    const items = p.items.filter(t => t.str.trim()), used = new Set(), tables = [];
    for (const g of this.grids(p, items)) { tables.push(g); for (const t of g.took) used.add(t); }
    const rest = [];
    for (const band of DocFromPdf.bands(p, DocFromPdf.lines(items.filter(t => !used.has(t))))) this.soft(p, band, tables, rest);
    tables.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0); rest.sort((a, b) => a.y - b.y);
    for (const t of tables) { const over = rest.filter(l => l.y < t.y0 + 2 && t.y0 - l.y < l.size * 3.2 && l.x0 < t.x1 && l.x1 > t.x0 - 20).pop(), say = over && DocFromPdf.whole(DocFromPdf.plain(DocFromPdf.runs(over.items))); if (say && say.length < 48 && /\p{L}/u.test(say) && !/[.;]$/.test(say)) t.name = say.replace(/:$/, ''); }
    return p.found = { tables, rest };
  },

  /* ---------- by the lines that are drawn ---------- */
  grids(p, items) {
    const H = [], V = [], out = [];
    for (const s of p.late || []) {
      if (s.pic || (s.odd && s.w > p.W * .9) || (s.fill === '#ffffff' && !s.line)) continue;
      if (s.h < 2.6 && s.w > 5) H.push({ y: s.y + s.h / 2, a: s.x, b: s.x + s.w }); else if (s.w < 2.6 && s.h > 4) V.push({ x: s.x + s.w / 2, a: s.y, b: s.y + s.h });
      else if (s.box && s.w > 8 && s.h > 6 && s.w * s.h < p.W * p.H * .85) { H.push({ y: s.y, a: s.x, b: s.x + s.w }, { y: s.y + s.h, a: s.x, b: s.x + s.w }); V.push({ x: s.x, a: s.y, b: s.y + s.h }, { x: s.x + s.w, a: s.y, b: s.y + s.h }); }
    }
    if (V.length < 3 || H.length < 2 || V.length * H.length > 6e6) return out;
    // Lines that touch belong to one table.
    const all = [...H, ...V], up = all.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    V.forEach((v, j) => H.forEach((h, i) => { if (v.x > h.a - 3 && v.x < h.b + 3 && h.y > v.a - 3 && h.y < v.b + 3) up[top(H.length + j)] = top(i); }));
    const sets = new Map(); all.forEach((s, i) => { const k = top(i); if (!sets.has(k)) sets.set(k, { H: [], V: [] }); sets.get(k)[i < H.length ? 'H' : 'V'].push(s); });
    const near = list => { const o = []; for (const n of [...list].sort((a, b) => a - b)) { const l = o[o.length - 1]; if (l && n - l.last < 3.2) { l.sum += n; l.n++; l.last = n; } else o.push({ sum: n, n: 1, last: n }); } return o.map(l => l.sum / l.n); };
    for (const s of sets.values()) {
      const xs = near(s.V.map(v => v.x)), ys = near(s.H.map(h => h.y)); if (xs.length < 3 || ys.length < 2 || xs.length > 60) continue;
      const X0 = xs[0], X1 = xs[xs.length - 1], Y0 = ys[0], Y1 = ys[ys.length - 1], mine = items.filter(t => { const x = t.x + t.w / 2, y = t.y - t.size * .3; return x > X0 - 1 && x < X1 + 1 && y > Y0 - 1 && y < Y1 + 1; }); if (mine.length < 3) continue;
      const post = (x, y) => s.V.some(v => Math.abs(v.x - x) < 3.2 && v.a - 1 <= y && v.b + 1 >= y), beam = (y, x) => s.H.some(h => Math.abs(h.y - y) < 3.2 && h.a - 1 <= x && h.b + 1 >= x);
      const R = ys.length - 1, C = xs.length - 1, own = new Map(), grid = Array.from({ length: R }, () => Array(C).fill(null));
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (grid[r][c]) continue; let cs = 1, rs = 1; const my = (ys[r] + ys[r + 1]) / 2, mx = (xs[c] + xs[c + 1]) / 2;
        while (c + cs < C && !grid[r][c + cs] && !post(xs[c + cs], my)) cs++; while (r + rs < R && !beam(ys[r + rs], mx)) rs++;
        const cell = { its: [], r, c, cs, rs }; for (let y = 0; y < rs; y++) for (let x = 0; x < cs; x++) grid[r + y][c + x] = cell; own.set(cell, 1);
      }
      const spot = (list, v) => { let i = 0; while (i < list.length - 2 && v > list[i + 1]) i++; return i; };
      for (const t of mine) for (const q of this.cut(t, xs, (x, y) => post(x, y))) { const y = q.y - q.size * .3; grid[spot(ys, y)][spot(xs, q.x + q.w / 2)].its.push(q); }
      let rows = grid.map((row, r) => row.map((cell, c) => cell.r === r && cell.c === c ? { its: cell.its, cs: cell.cs, rs: cell.rs, key: cell } : { its: [], held: true, key: cell }));
      // Lines between the columns only: then the rows are the lines of words.
      if (R < 5) rows = rows.flatMap((row, r) => {
        const its = row.flatMap(c => c.its), ls = DocFromPdf.lines(its); if (ls.length < 3 || row.some(c => c.held && !c.its.length && c.rs > 1)) return [row];
        const at = l => new Set(l.items.map(t => row.findIndex(c => c.its.includes(t)))).size, full = ls.filter(l => at(l) >= Math.max(2, row.filter(c => c.its.length).length * .6)); if (full.length < 3) return [row];
        return this.rows(ls, l => row.map(c => l.items.filter(t => c.its.includes(t))), []);
      });
      const t = this.whole(p, rows, xs); if (!t || t.rows.flat().filter(c => c.t).length < 4 || (t.rows.length < 2)) continue;
      out.push({ ...t, x0: X0, x1: X1, y0: Y0, y1: Y1, took: mine, ruled: true });
    }
    return out;
  },
  /** One piece of text that runs over a line between two cells is two pieces. */
  cut(t, xs, post) {
    const at = xs.filter(x => x > t.x + t.size * .5 && x < t.x + t.w - t.size * .5 && post(x, t.y - t.size * .3)); if (!at.length || !/\s/.test(t.str.trim())) return [t];
    const reach = DocFromPdf.reach(t), gaps = [...t.str.matchAll(/\s+/g)].map(m => m.index + m[0].length), out = []; let from = 0;
    for (const x of at) { const k = gaps.filter(g => g > from).reduce((a, g) => a === null || Math.abs(reach(g) - x) < Math.abs(reach(a) - x) ? g : a, null); if (k === null || Math.abs(reach(k) - x) > t.size * 2.5) continue; out.push([from, k]); from = k; }
    out.push([from, t.str.length]); return out.map(([a, b]) => ({ ...t, str: t.str.slice(a, b), x: reach(a), w: reach(b) - reach(a) })).filter(q => q.str.trim());
  },

  /* ---------- by the gaps between words ---------- */
  soft(p, ls, tables, rest) {
    const mark = l => DocFromPdf.marker(DocFromPdf.plain(DocFromPdf.runs(l.segs[0].items))), cellish = l => l.segs.length > 1 && !(l.segs.length === 2 && mark(l));
    for (let i = 0; i < ls.length; i++) {
      if (!cellish(ls[i])) { rest.push(ls[i]); continue; }
      let to = i, step = 0; const steps = [];
      for (let k = i + 1; k < ls.length; k++) {
        const gap = ls[k].y - ls[k - 1].y; if (gap > ls[k].size * 4.5 || (step && gap > step * 2.6 && gap > ls[k].size * 3)) break;
        if (cellish(ls[k])) { steps.push(gap); step = [...steps].sort((a, b) => a - b)[steps.length >> 1]; to = k; continue; }
        if (ls[k].size > ls[i].size * 1.25 || ls[k].size > ls[k - 1].size * 1.15 || k - to > 3) break;
      }
      // Words that go on under the last row are still part of it.
      while (to + 1 < ls.length && !cellish(ls[to + 1]) && ls[to + 1].y - ls[to].y < ls[to].size * 1.5 && ls[to + 1].x0 > ls[i].x0 + ls[i].size * 2 && ls[to + 1].x0 > ls[to].x0 + 4) to++;
      const part = ls.slice(i, to + 1), t = part.filter(cellish).length > 1 && this.gaps(p, part, cellish);
      if (t) { tables.push(t); i = to; } else rest.push(ls[i]);
    }
  },
  gaps(p, ls, cellish) {
    const full = ls.filter(cellish), size = [...full.map(l => l.size)].sort((a, b) => a - b)[full.length >> 1], x0 = Math.floor(Math.min(...ls.map(l => l.x0))), x1 = Math.ceil(Math.max(...ls.map(l => l.x1))), cover = new Uint16Array((x1 - x0) * 2 + 4), n = full.length;
    const words = l => l.segs.flatMap(s => s.items.flatMap(t => { if (!/\s/.test(t.str.trim())) return [[t.x, t.x + t.w]]; const at = DocFromPdf.reach(t); return [...t.str.matchAll(/\S+/g)].map(m => [at(m.index), at(m.index + m[0].length)]); })).sort((a, b) => a[0] - b[0]), mine = new Map(full.map(l => [l, words(l)]));
    for (const l of full) { let last = -1; for (const [a, b] of mine.get(l)) for (let i = Math.max(last + 1, Math.floor((a - x0) * 2)); i <= Math.min(cover.length - 1, Math.ceil((b - x0) * 2)); i++) { cover[i]++; last = i; } }
    const give = n >= 25 ? Math.floor(n * .04) : n >= 6 ? 1 : 0, least = size * (n >= 5 ? .62 : .95); let cols = [], run = null;
    for (let i = 0; i < cover.length; i++) { const x = x0 + i / 2; if (cover[i] > give) { if (!run) cols.push(run = { x0: x, x1: x }); run.x1 = x + .5; } else if (run && !cover.slice(i, i + Math.ceil(least * 2)).some(v => v > give)) run = null; }
    // A column has to begin on several lines, or it is only the end of a long one beside it.
    for (let k = cols.length - 1; k > 0; k--) { const c = cols[k], begin = full.filter(l => mine.get(l).some(([a], i, w) => a > cols[k - 1].x1 - 1 && a < c.x1 && a >= c.x0 - least && (!i || a - w[i - 1][1] >= least * .8))).length; if (begin < Math.max(n < 4 ? 1 : 2, n * .1)) { cols[k - 1].x1 = c.x1; cols.splice(k, 1); } }
    if (cols.length < 2 || cols.length > 40) return null;
    const edges = cols.slice(1).map((c, k) => (cols[k].x1 + c.x0) / 2), at = t => { let i = 0; const x = t.x + Math.min(t.w / 2, size); while (i < edges.length && x > edges[i]) i++; return i; };
    const cells = l => { const r = cols.map(() => []); for (const s of l.segs) for (const t of s.items) for (const q of this.cut(t, edges, () => true)) r[at(q)].push(q); return r; };
    const top = ls[0].y - size, foot = ls[ls.length - 1].y, bars = (p.late || []).filter(s => !s.pic && s.h < 2.6 && s.w > (x1 - x0) * .5 && s.y > top - 6 && s.y < foot + 12).map(s => s.y);
    const t = this.whole(p, this.rows(ls, cells, bars), [cols[0].x0, ...edges, cols[cols.length - 1].x1]); if (!t || t.rows.length < 2) return null;
    // Two rows of two are a pair of labels beside each other, not a table, unless there are figures.
    if (t.rows.length * t.rows[0].length < 6 && !t.rows.flat().some(c => PdfCells.number(c.t))) return null;
    if (t.rows.length < 4 && t.rows.some(r => r.every(c => !c.t || /^[_.\-\u2013\u2014\s]+$/.test(c.t)))) return null;      // places to sign
    return { ...t, x0, x1, y0: top, y1: foot + size * .3, took: ls.flatMap(l => l.items) };
  },
  /** Lines of words become rows. A line that only goes on with the one above joins it. */
  rows(ls, cells, bars) {
    const out = [], got = ls.map(l => ({ l, c: cells(l) })), full = got.filter(g => g.c.filter(c => c.length).length > 1), gaps = full.slice(1).map((g, i) => g.l.y - full[i].l.y).sort((a, b) => a - b), step = gaps[gaps.length >> 1] || 0, say = c => c.map(t => t.str).join(' ').trim(); let was = null;
    for (const g of got) {
      const { l, c } = g, on = c.flatMap((x, i) => x.length ? [i] : []); if (!on.length) continue;
      const cur = out[out.length - 1], gap = was ? l.y - was.y : 99, close = gap < l.size * 1.75, clash = cur && on.some(i => cur[i].its.length && (PdfCells.number(say(c[i])) || PdfCells.dated(say(c[i]))) && (PdfCells.number(say(cur[i].its)) || PdfCells.dated(say(cur[i].its))));
      const first = cur?.findIndex(x => x.its.length) ?? 0, more = cur && (bars.length > 2 && bars.length > full.length * .5 ? !bars.some(y => y > was.y - 1 && y < l.y) : close && !clash && (on[0] > first ? on.length < Math.max(2, c.length * .5) || on.every(i => cur[i].its.length && !PdfCells.number(say(c[i]))) && gap < step * .9 : on.length === 1 && gap < step * .86 && cur[on[0]].its.length));
      if (more) c.forEach((x, i) => cur[i].its.push(...x)); else out.push(c.map(its => ({ its: [...its] }))); was = l;
    }
    return out;
  },

  /** Cells get their words and looks. Rows and columns with nothing in them go. */
  whole(p, rows, xs) {
    const cell = c => {
      if (!c.its.length) return { t: '', cs: 1, rs: 1, held: c.held, key: c.key }; const ls = DocFromPdf.lines(c.its); let runs = []; for (const l of ls) { const r = DocFromPdf.runs(l.items, l); runs = runs.length ? DocFromPdf.add(runs, r) : r; }
      const a = c.its[0], f = DocFromPdf.behind(p.fills || [], a.x + a.w / 2, a.y - a.size * .3, a.x, a.w), ink = c.its.every(t => t.ink === a.ink) ? a.ink : '';
      return { t: DocFromPdf.whole(DocFromPdf.plain(runs)), b: c.its.every(t => t.b), c: ink && (f && DocFromPdf.light(ink) > .5 ? ink : DocFromPdf.light(ink) > .5 ? '' : DocFromPdf.ink(ink)), fill: f && f.h < p.H * .4 && (!ink || DocFromPdf.light(ink) < .5 || DocFromPdf.light(f.c) < .4) ? f.c : '', x0: Math.min(...ls.map(l => l.x0)), x1: Math.max(...ls.map(l => l.x1)), y0: ls[0].y - ls[0].size, y1: ls[ls.length - 1].y, cs: 1, rs: 1, key: c.key, wide: c.cs > 1, its: c.its };
    };
    let out = rows.map(r => r.map(cell)).filter(r => r.some(c => c.t)); if (!out.length) return null;
    let cols = xs.slice(0, -1).map((x, k) => ({ x0: x, x1: xs[k + 1] })); const keep = cols.map((_, k) => out.some(r => r[k]?.t)); out = out.map(r => r.filter((_, k) => keep[k])); cols = cols.filter((_, k) => keep[k]);
    // A heading over figures lined up on the right can look like a column of its own.
    for (let k = cols.length - 2; k >= 0 && out.length > 2; k--) {
      const a = out.filter(r => r[k].t), b = out.filter(r => r[k + 1].t); if (a.some(r => b.includes(r)) || Math.min(a.length, b.length) > 1 || out.some(r => r[k].wide)) continue;
      for (const r of out) { if (!r[k].t) r[k] = r[k + 1]; r.splice(k + 1, 1); } cols[k].x1 = cols[k + 1].x1; cols.splice(k + 1, 1);
    }
    if (cols.length < 2) return null;
    // How far a joined cell reaches, now that the empty rows and columns are gone.
    out.forEach((r, y) => r.forEach((c, k) => { if (!c.key || c.held) return; while (r[k + c.cs]?.held && r[k + c.cs].key === c.key) c.cs++; while (out[y + c.rs]?.[k]?.held && out[y + c.rs][k].key === c.key) c.rs++; }));
    const plain = r => r.filter(c => c.t), figures = r => plain(r).filter(c => PdfCells.number(c.t) || PdfCells.dated(c.t)).length;
    const a = out[0], under = out.slice(1), head = under.length && plain(a).length > 1 && !figures(a) && ((plain(a).every(c => c.b) && !plain(under[0]).every(c => c.b)) || (a.some(c => c.fill) && plain(a).every(c => c.fill && c.fill !== under[0].find(c => c.t)?.fill)) || under.filter(r => figures(r)).length > under.length * .5) ? 1 : 0;
    return { rows: out, cols, head };
  },

  /* ---------- over several pages ---------- */
  same: (a, b) => a.map(c => c.t.toLowerCase()).join('|') === b.map(c => c.t.toLowerCase()).join('|'),
  /** Which column of `a` each column of `b` goes under, or null. */
  match(a, b) {
    if (a.head && b.head && a.cols.length === b.cols.length && this.same(a.rows[0], b.rows[0])) return b.cols.map((_, i) => i);
    const to = b.cols.map(c => { let best = -1, most = 0; a.cols.forEach((d, i) => { const o = Math.min(c.x1, d.x1) - Math.max(c.x0, d.x0); if (o > most) { most = o; best = i; } }); return best; });
    return to.every((v, i) => v >= 0 && (!i || v > to[i - 1])) && Math.abs(a.cols.length - b.cols.length) < 2 && Math.abs(a.x0 - b.x0) < 24 ? to : null;
  },
  /** Every table in these pages, with the ones that go on joined. */
  gather(leaves, { join = true } = {}) {
    const out = []; let last = null;
    for (const p of leaves) {
      const { tables, rest } = this.find(p);
      tables.forEach((t, k) => {
        const to = join && !k && last && last.page < p.at && !rest.some(l => l.y < t.y0 && l.y > p.H * .14 && l.x1 - l.x0 > p.W * .3) && (!t.head || !last.head || this.same(last.rows[0], t.rows[0])) && this.match(last, t);
        if (to) { const wide = last.cols.length; for (const r of t.rows.slice(last.head && t.head ? 1 : 0)) { if (last.head && this.same(r.filter(c => c.t), last.rows[0].filter(c => c.t))) continue; const n = Array.from({ length: wide }, () => ({ t: '' })); r.forEach((c, i) => { n[to[i]] = c; }); last.rows.push(n); } last.page = p.at; last.pages++; return; }
        out.push({ ...t, rows: [...t.rows], from: p.at, page: p.at, pages: 1 }); if (k === tables.length - 1) last = out[out.length - 1];
      });
      if (tables.length > 1) last = out[out.length - 1]; else if (!tables.length) last = null;
    }
    return out;
  },
  /** All the words of a page as rows, with its tables where they stand. */
  everything(p) {
    const { tables, rest } = this.find(p), out = [], line = l => l.segs.map(s => { const r = DocFromPdf.runs(s.items, l); return { t: DocFromPdf.whole(DocFromPdf.plain(r)), b: s.items.every(t => t.b), free: true }; });
    const all = [...tables.map(t => ({ y: t.y0, t })), ...rest.map(l => ({ y: l.y - l.size, l }))].sort((a, b) => a.y - b.y); let was = null;
    for (const x of all) { if (out.length && (x.t || was?.t)) out.push([]); if (x.t) x.t.rows.forEach((r, i) => out.push(Object.assign([...r], { head: Boolean(x.t.head && !i), of: x.t }))); else out.push(line(x.l)); was = x; }
    return out;
  }
};

/* =========================================================
   What is in a cell
   ========================================================= */
const PdfCells = {
  /** { n, dp, money, side } or null. (500) and 500- are minus; Dr and Cr are kept as `side`. */
  number(t) {
    const s = String(t).replace(/[\u2212\u2010\u2011]/g, '-').trim(); if (!/\d/.test(s) || s.length > 32) return null;
    const m = /^(\()?\s*([-+])?\s*(₹|`|rs\.?|inr|[$€£])?\s*([-+])?\s*(\d{1,3}(?:,\d{2,3})+|\d+)?(\.\d+)?\s*(\/-)?\s*(-)?\s*(\))?\s*(dr|cr)?\.?\s*(%)?$/i.exec(s); if (!m || (!m[5] && !m[6]) || Boolean(m[1]) !== Boolean(m[9])) return null;
    const whole = (m[5] || '0').replace(/,/g, ''), n = Number(whole + (m[6] || '')) * (m[1] || m[2] === '-' || m[4] === '-' || m[8] ? -1 : 1); if (!Number.isFinite(n)) return null;
    const bare = !/,/.test(m[5] || '') && !m[6] && !m[3];
    return { n, dp: m[6] ? m[6].length - 1 : 0, money: m[3] ? /[$€£]/.test(m[3]) ? m[3] : '₹' : '', comma: /,/.test(m[5] || ''), side: m[10] ? m[10][0].toUpperCase() + 'r' : '', pct: Boolean(m[11]), code: bare && ((/^0\d/.test(whole)) || whole.length > 10) };
  },
  MON: 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec',
  /** The day as Excel counts it, or null. `us`: the month was written first. */
  day(t, us = false) {
    const s = String(t).trim().replace(/\s*([/.-])\s*/g, '$1').replace(/(\d)(st|nd|rd|th)\b/i, '$1'); let m;
    if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s))) return SheetDate.read(us ? `${m[2]}/${m[1]}/${m[3]}` : s);
    if ((m = new RegExp(`^(${this.MON})[a-z]*\\.? (\\d{1,2}),? (\\d{4}|\\d{2})$`, 'i').exec(s))) return SheetDate.read(`${m[2]} ${m[1]} ${m[3]}`);
    if ((m = new RegExp(`^(\\d{1,2})[ -]?(${this.MON})[a-z]*[ ,.-]*(\\d{4}|\\d{2})$`, 'i').exec(s))) return SheetDate.read(`${m[1]} ${m[2]} ${m[3]}`);
    return SheetDate.read(s);
  },
  dated(t) { return this.day(t) !== null || this.day(t, true) !== null; },
  tidy: t => t.replace(/\s+/g, ' ').trim(),

  /** A list of rows put on a sheet. `v.looks`: keep the colours. */
  sheet(name, rows, { head = 0, wide = 0, looks = true } = {}) {
    const s = SheetBook.blank(name), W = wide || Math.max(1, ...rows.map(r => r.length)), body = rows.filter((r, i) => i >= head && !r.head), cols = [];
    for (let c = 0; c < W; c++) {
      const said = body.map(r => r[c]).filter(x => x?.t && !x.free).map(x => x.t), nums = said.map(t => this.number(t)).filter(Boolean), days = said.filter(t => this.dated(t));
      cols.push({ us: days.some(t => this.day(t) === null) && days.every(t => this.day(t, true) !== null), code: nums.some(n => n.code), dp: Math.min(4, Math.max(0, ...nums.map(n => n.dp))), side: nums.some(n => n.side), money: nums.length && nums.every(n => n.money === nums[0].money) ? nums[0].money : '', big: nums.some(n => n.comma || n.dp || n.money), num: nums.length > said.length * .5 });
    }
    const at = []; let x = 0; for (let c = 0; c < W; c++) { at.push(x); x += cols[c].side ? 2 : 1; } s.at = at; s.cols = cols; const len = Array(x).fill(0);
    rows.forEach((r, y) => r.forEach((q, c) => {
      const t = this.tidy(q.t || ''), k = cols[c], ref = refOf(at[c], y), look = {}; if (q.b || y < head || r.head) look.b = 1; if (looks && q.fill && q.fill !== '#ffffff') look.bg = q.fill; if (looks && q.c) look.c = q.c;
      if ((y < head || r.head) && !look.bg) look.bg = '#e3efed'; if (t) {
        const n = q.free ? null : this.number(t), d = q.free ? null : this.day(t, k.us);
        if (d !== null && !(n && !/[/.-].*[/.-]| /.test(t))) { s.cells[ref] = SheetDate.show(d); look.nf = 'date'; }
        else if (n && !k.code && !(q.free && n.code)) { s.cells[ref] = n.pct ? `${n.n}%` : String(n.n); if (n.pct) { look.nf = 'pct'; look.dp = n.dp; } else if (k.big) { look.nf = k.money || 'num'; look.dp = k.dp; } if (n.side) s.cells[refOf(at[c] + 1, y)] = n.side; }
        else s.cells[ref] = /^[=']/.test(t) || readNumber(t) !== null || SheetDate.read(t) !== null ? `'${t}` : t;
        if (y < head && k.num) look.al = 'r'; if (!q.free) len[at[c]] = Math.max(len[at[c]], Math.min(46, [...t.replace(/\p{M}/gu, '')].length * (/[\u0900-\u0C7F]/.test(t) ? 1.3 : 1) + (look.nf && look.nf !== 'date' ? 2 : 0)));
      }
      if (Object.keys(look).length) s.style[ref] = look;
    }));
    cols.forEach((k, c) => { if (k.side && head) { s.cells[refOf(at[c] + 1, 0)] = 'Dr/Cr'; s.style[refOf(at[c] + 1, 0)] = { ...(s.style[refOf(at[c], 0)] || { b: 1 }) }; } });
    len.forEach((n, i) => { if (n) s.width[colName(i)] = Math.round(Math.max(64, n * 8 + 22)); }); if (head) s.frozen = [head, 0];
    return s;
  },

  /** A bank statement can be checked: the balance before, plus what came in, less what went out, is the balance now. */
  check(s, rows, head) {
    if (!head) return null; const find = re => rows[0].findIndex(c => re.test(c.t || '')), D = find(/debit|withdraw|paid out|money out|^dr\b/i), C = find(/credit|deposit|paid in|money in|^cr\b/i), B = find(/balance/i); if (B < 0 || D < 0 || C < 0 || D === C) return null;
    const val = (r, c) => { const n = this.number(r[c]?.t || ''); return n ? n.n * (c === B && n.side === 'Dr' ? -1 : 1) : null; }, list = rows.map((r, y) => ({ y, d: Math.abs(val(r, D) ?? 0), c: Math.abs(val(r, C) ?? 0), b: val(r, B), any: val(r, D) !== null || val(r, C) !== null })).slice(head).filter(r => r.b !== null);
    const test = way => { const bad = []; let n = 0; for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i], [was, now] = way > 0 ? [a, b] : [b, a]; if (!now.any) continue; n++; if (Math.abs(was.b + now.c - now.d - now.b) > .011) bad.push(b.y); } return { n, bad }; }, one = test(1), two = test(-1), r = one.bad.length <= two.bad.length ? one : two;
    if (r.n < 4 || r.bad.length > r.n * .4) return null; for (const y of r.bad) { const ref = refOf(s.at[B], y); s.style[ref] = { ...(s.style[ref] || {}), bg: '#ffe28a', c: undefined }; delete s.style[ref].c; } return r;
  }
};

/* =========================================================
   A page as pieces that can be moved
   ========================================================= */
const PdfPlace = {
  mute: false,
  /**
   * The page drawn without the words that become text boxes. Slanted words, and words
   * that are drawn as shapes, stay in the picture.
   */
  async paint(pdf, i, { dpi = 144, words = false } = {}) {
    const own = CanvasRenderingContext2D.prototype, was = [own.fillText, own.strokeText], me = this;
    if (!words) for (const [k, fn] of [['fillText', was[0]], ['strokeText', was[1]]]) own[k] = function (...a) { if (me.mute && !this.canvas.isConnected) { const m = this.getTransform(); if (Math.abs(m.b) <= Math.abs(m.a) * .1) return; } return fn.apply(this, a); };
    this.mute = true;
    try { return (await PdfView.renderPage(pdf, i + 1, { dpi })).canvas; } finally { this.mute = false; if (!words) [own.fillText, own.strokeText] = was; }
  },
  bare(c) { const g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) return false; return true; },

  /** Lines standing under each other as one paragraph, and the cells of tables one by one. */
  words(p) {
    const seen = p.items.filter(t => t.str.trim() && !t.hid), { tables } = PdfTable.find(p), cells = new Set(), out = [];
    const look = t => `${t.b}|${t.i}|${t.ink || ''}|${t.face || ''}`, piece = (its, fixed) => { const l = DocFromPdf.lines(its); return l.map(x => ({ ...x, fixed })); };
    for (const t of tables) for (const c of t.rows.flat()) if (c.its?.length) { const its = c.its.filter(x => !x.hid); if (!its.length) continue; its.forEach(x => cells.add(x)); out.push({ ls: piece(its, true), right: Boolean(PdfCells.number(c.t)) }); }
    // Text cut at the edge of a cell is a new piece, so what it was cut from is found by its place.
    const inside = t => tables.some(q => t.x >= q.x0 - 2 && t.x + t.w <= q.x1 + 2 && t.y > q.y0 - 1 && t.y < q.y1 + 2 && q.took.includes(t));
    const lines = DocFromPdf.lines(seen.filter(t => !cells.has(t) && !inside(t))).flatMap(l => l.segs.map(s => ({ y: l.y, size: Math.max(...s.items.map(t => t.size)), x0: s.x0, x1: s.x1, items: s.items }))), open = [];
    for (const l of lines) {
      const a = look(l.items[0]), hit = open.find(g => { const z = g.ls[g.ls.length - 1], gap = l.y - z.y; return gap > l.size * .7 && gap < l.size * 1.75 && Math.abs(z.size - l.size) < .6 && look(z.items[0]).split('|')[2] === a.split('|')[2] && (g.ls.length < 2 || Math.abs(gap - g.step) < l.size * .3) && (Math.abs(z.x0 - l.x0) < 3 || (Math.abs((z.x0 + z.x1) - (l.x0 + l.x1)) < 6 && z.x1 - z.x0 > l.size * 2) || (Math.abs(z.x1 - l.x1) < 2 && g.ls.every(q => Math.abs(q.x1 - l.x1) < 2) && g.ls.length > 1)) && !DocFromPdf.marker(DocFromPdf.plain(DocFromPdf.runs(l.items)).split(' ')[0]); });
      if (hit) { hit.step = l.y - hit.ls[hit.ls.length - 1].y; hit.ls.push(l); } else open.push({ ls: [l], step: 0 });
    }
    return [...out, ...open].map(g => this.box(g));
  },
  /** One text box, in points from the top left. */
  box({ ls, right }) {
    const x0 = Math.min(...ls.map(l => l.x0)), x1 = Math.max(...ls.map(l => l.x1)), size = Math.max(...ls.map(l => l.size)), step = ls.length > 1 ? (ls[ls.length - 1].y - ls[0].y) / (ls.length - 1) : 0, space = step ? Math.max(.7, Math.min(3, step / (size * 1.149))) : 1;
    const mid = ls.length > 1 && ls.every(l => Math.abs((l.x0 + l.x1) - (x0 + x1)) < 6) && ls.some(l => l.x0 > x0 + 5), end = !mid && ls.length > 1 && ls.every(l => Math.abs(l.x1 - x1) < 2) && ls.some(l => l.x0 > x0 + 5);
    const run = r => ({ t: DocFromPdf.whole(r.t), b: r.b, i: r.i, u: r.u, s: r.s, c: r.c, sz: r.size, font: r.face, up: r.sup ? 30 : 0 });
    const runs = l => { const o = []; let was = null; for (const t of l.items) { let s = t.str.replace(/\s+/g, ' '); if (was && t.x - was.x - was.w > t.size * .14 && !/\s$/.test(was.str) && !/^\s/.test(s)) s = ' '.repeat(Math.max(1, Math.min(40, Math.round((t.x - was.x - was.w) / (t.size * .278))))) + s; const up = was && t.size <= l.size * .75 && was.y - t.y > l.size * .15, q = { t: s, b: t.b, i: t.i, u: Boolean(t.u), s: Boolean(t.s), c: t.ink || '#000000', size: up ? l.size : t.size, face: t.face || 'Arial', sup: up }, z = o[o.length - 1]; if (z && ['b', 'i', 'u', 's', 'c', 'size', 'face', 'sup'].every(k => z[k] === q[k])) z.t += s; else o.push(q); was = t; } return o.map(run); };
    const paras = [];
    ls.forEach((l, i) => { const r = runs(l), was = ls[i - 1], word = (/^\S+/.exec(r[0]?.t.trim() || '')?.[0].length || 1) * l.size * .5; if (!i || mid || end || was.x1 - was.x0 < l.size * 14 || x1 - was.x1 > word + l.size * .9) paras.push({ runs: r }); else { const z = paras[paras.length - 1].runs, a = z[z.length - 1]; if (/\p{Ll}-$/u.test(a.t) && /^\p{Ll}/u.test(r[0].t)) a.t = a.t.slice(0, -1); else if (!/\s$/.test(a.t)) a.t += ' '; if (['b', 'i', 'u', 's', 'c', 'sz', 'font', 'up'].every(k => a[k] === r[0][k])) { a.t += r[0].t; z.push(...r.slice(1)); } else z.push(...r); } });
    for (const p of paras) { const z = p.runs; if (z.length) { z[0].t = z[0].t.trimStart(); z[z.length - 1].t = z[z.length - 1].t.trimEnd(); } }
    const slack = Math.max(size * (ls.length > 1 && !mid && !end ? .7 : 1.2), ls.length > 1 && !mid && !end ? 0 : (x1 - x0) * .08);
    return { kind: 'text', slack, x: x0, y: ls[0].y - (1.149 * space - .24) * ls[0].size, w: x1 - x0, h: ls[ls.length - 1].y - ls[0].y + size * 1.2 * space, size, space, wrap: ls.length > 1 && !mid && !end, algn: mid ? 'ctr' : end || right ? 'r' : 'l', paras };
  },

  /** Whether a thin line is the one under or through some words, and not a rule that is longer than they are. */
  under(p, s) { const on = p.items.filter(t => (t.u || t.s) && t.str.trim() && s.y > t.y - t.size * .5 && s.y < t.y + t.size * .35 && t.x + t.w > s.x + 1 && t.x < s.x + s.w - 1), a = Math.min(...on.map(t => t.x)), b = Math.max(...on.map(t => t.x + t.w)); return Math.abs(a - s.x) < 6 && Math.abs(b - s.x - s.w) < 6; },

  /** @returns { W, H, items, picture } picture: the page behind the words, when its drawings are more than boxes and lines */
  async scene(pdf, p, { dpi = 144, shapes = true } = {}) {
    const words = this.words(p), late = (p.late || []).filter(s => s.pic || s.fill || s.line).filter(s => s.w > .05 || s.h > .05), pics = new Map(p.pics.map(q => [`${q.id}|${Math.round(q.x)}|${Math.round(q.y)}`, q]));
    const plain = shapes && late.length < 240 && late.every(s => s.pic ? !s.odd && pics.has(`${s.id}|${Math.round(s.x)}|${Math.round(s.y)}`) : !s.odd && !(s.fill && s.line && s.a < 1) && (s.box || (!s.bent && (s.h < 2.6 || s.w < 2.6) && !(s.w > 2.6 && s.h > 2.6)))) && !p.items.some(t => t.hid);
    if (!plain) { const c = await this.paint(pdf, p.at, { dpi }), none = this.bare(c); for (const r of words.flatMap(b => b.paras).flatMap(q => q.runs)) r.u = r.s = false;       // they are in the picture
      return { W: p.W, H: p.H, items: words, picture: none ? null : await canvasBlob(c, late.some(s => s.pic) ? 'image/jpeg' : 'image/png', .88) }; }
    const items = [];
    for (const s of late) {
      if (s.pic) { const q = pics.get(`${s.id}|${Math.round(s.x)}|${Math.round(s.y)}`); items.push({ kind: 'pic', x: s.x, y: s.y, w: s.w, h: s.h, blob: await (await fetch(q.src)).blob() }); continue; }
      if (s.fill === '#ffffff' && !s.line && !items.some(q => q.x < s.x + s.w && q.x + q.w > s.x && q.y < s.y + s.h && q.y + q.h > s.y)) continue;      // white on bare paper
      if (s.h < 2.4 && s.w > 3 && p.items.some(t => t.u || t.s) && this.under(p, s)) continue;      // it goes with the words
      const lw = Math.max(.25, s.lw || .5), thin = s.h < 2.6 || s.w < 2.6;
      if (thin && !s.fill) items.push({ kind: 'line', x: s.x, y: s.y, w: s.h > s.w ? 0 : s.w, h: s.h > s.w ? s.h : 0, line: { c: s.line, w: lw } });
      else items.push({ kind: 'shape', x: s.x, y: s.y, w: s.w, h: s.h, fill: s.fill || '', line: s.line ? { c: s.line, w: lw } : null });
    }
    return { W: p.W, H: p.H, items: [...items, ...words], picture: null };
  }
};
