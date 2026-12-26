/* Fylunor — what a spreadsheet is, and how it adds up.
 *
 * STORED AS CSV. The content of a sheet file is the first tab's values as plain
 * CSV, so comparing, searching, letter-merging and sharing all go on reading it
 * as they always have. What CSV cannot hold — formulas, colours, widths, more
 * tabs — follows the values after a record-separator character, and `parseCsv`
 * stops there. A sheet that has none of those has no tail at all.
 *
 * Formulas are parsed, never run as code. A blank cell is blank, not zero: an
 * average of three numbers in a range of nine divides by three.
 */

const colName = i => {
  let s = '';
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
  return s;
};
const colIndex = name => [...name].reduce((a, c) => a * 26 + (c.charCodeAt(0) - 64), 0) - 1;
const refOf = (c, r) => colName(c) + (r + 1);
const refAt = ref => { const m = /^([A-Z]+)(\d+)$/.exec(ref); return [colIndex(m[1]), m[2] - 1]; };

const csvCell = v => { const s = String(v ?? ''); return /[",;\t\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const SHEET_TAIL = '\u001e';

function parseCsv(text) {
  const cut = text.indexOf(SHEET_TAIL);
  if (cut >= 0) text = text.slice(0, cut).replace(/\r\n$/, '');
  else if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  // Files from other programs may be split by semicolons or tabs instead.
  const first = text.slice(0, 5000).split(/\r?\n/)[0].replace(/"(?:[^"]|"")*"/g, '');
  const sep = first.includes(',') || cut >= 0 ? ',' : first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/* ---------- values ---------- */
class XDate { constructor(n) { this.n = n; } }
class XErr { constructor(code) { this.code = code; } toString() { return this.code; } }
const ERR = Object.fromEntries(['DIV/0!', 'NAME?', 'VALUE!', 'REF!', 'N/A', 'NUM!', 'CYCLE', 'SPILL!', 'CALC!'].map(k => [k.replace(/\W/g, ''), new XErr('#' + k)]));

const SheetDate = {
  MONTHS: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  /** Excel's day number. Kept the same so a date survives the trip to Excel. */
  serial: (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5) + 25569,
  parts(n) { const d = new Date(Math.round((n - 25569) * 864e5)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay(), h: d.getUTCHours(), i: d.getUTCMinutes(), s: d.getUTCSeconds() }; },
  /** Day first, as it is written here; also 2026-12-23 and 23 Dec 2026. */
  read(s) {
    s = String(s).trim();
    let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s), y, mo, d;
    if (m) [d, mo, y] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ -](\d{4}|\d{2})$/.exec(s))) [d, mo, y] = [+m[1], this.MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[3]];
    else return null;
    if (y < 100) y += y < 50 ? 2000 : 1900;
    if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
    return this.serial(y, mo, d);
  },
  show(n) { const p = this.parts(n), z = v => String(v).padStart(2, '0'); return `${z(p.d)}/${z(p.m)}/${p.y}`; },
  today() { const d = new Date(); return this.serial(d.getFullYear(), d.getMonth() + 1, d.getDate()); },
  /** 9:30, 5:15 pm, 23/12/2026 18:05: a part of a day, so that taking one from another gives hours. */
  time(s) {
    const m = /^(?:(\S+(?: [A-Za-z]{3,9} \d{2,4})?) )?(\d{1,3}):(\d{2})(?::(\d{2}))?(?: ?([ap])\.?m\.?)?$/i.exec(String(s).trim()); if (!m) return null;
    let h = +m[2]; const day = m[1] === undefined ? 0 : this.read(m[1]);
    if (day === null || +m[3] > 59 || +(m[4] || 0) > 59 || (m[5] && (h < 1 || h > 12))) return null;
    if (m[5]) h = h % 12 + (/p/i.test(m[5]) ? 12 : 0);
    return day + (h * 3600 + m[3] * 60 + +(m[4] || 0)) / 86400;
  },
  /** Every way a day or a time can be written: [key, name, how]. */
  LOOKS: {
    date: 'dd/mm/yyyy', date2: 'd mmm yyyy', date3: 'ddd, d mmm', date4: 'mmmm yyyy', time: 'h:mm am/pm', when: 'dd/mm/yyyy hh:mm', hours: '[h]:mm'
  },
  /** @param f one of LOOKS */
  dress(n, f) {
    const z = v => String(v).padStart(2, '0'), up = t => t[0].toUpperCase() + t.slice(1), p = this.parts(n), M = up(this.MONTHS[p.m - 1]);
    if (f === 'hours') { const t = Math.round(Math.abs(n) * 1440); return `${n < 0 ? '-' : ''}${Math.floor(t / 60)}:${z(t % 60)}`; }
    if (f === 'time') return `${p.h % 12 || 12}:${z(p.i)} ${p.h < 12 ? 'am' : 'pm'}`;
    if (f === 'date2') return `${p.d} ${M} ${p.y}`;
    if (f === 'date3') return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][p.w]}, ${p.d} ${M}`;
    if (f === 'date4') return `${new Date(Date.UTC(2000, p.m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} ${p.y}`;
    return this.show(n) + (f === 'when' ? ` ${z(p.h)}:${z(p.i)}` : '');
  }
};

/** What was typed, as a number when it is one. 001 and long codes stay words. */
function readNumber(raw) {
  const s = raw.trim();
  if (!/^[-+]?[₹$€£]?\s?[-+]?(\d{1,3}(,\d{2,3})+|\d+)?(\.\d+)?(e[-+]?\d+)?%?$/i.test(s) || !/\d/.test(s)) return null;
  const bare = s.replace(/[₹$€£,\s%+]/g, '');
  if (/^-?0\d/.test(bare) || /^-?\d{16,}$/.test(bare)) return null;
  const n = Number(bare);
  return Number.isFinite(n) ? (s.endsWith('%') ? n / 100 : n) : null;
}

/* ---------- formulas: words to a tree ---------- */
const SheetParse = {
  known: new Map(),
  tree(src) {
    let t = this.known.get(src);
    if (!t) {
      try { t = this.read(src); } catch (e) { if (e instanceof RangeError) throw e; t = { t: 'err', v: ERR.NAME }; }
      if (this.known.size > 20000) this.known.clear();
      this.known.set(src, t);
    }
    return t;
  },
  TOKEN: /\s*(?:("(?:[^"]|"")*")|((?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Za-z]{1,3}\$?\d{1,7}(?![\w(.])(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![\w(]))|([A-Za-z_][\w.]*)|(#[A-Z/0]+[!?]?)|(<>|<=|>=|[-+*\/^&=<>%(),;{}#]))/iy,
  read(src) {
    const list = [];
    this.TOKEN.lastIndex = 0;
    for (let at = 0; src.slice(at).trim();) {
      this.TOKEN.lastIndex = at;
      const m = this.TOKEN.exec(src);
      if (!m) throw new Error('?');
      at = this.TOKEN.lastIndex;
      if (m[1]) list.push({ t: 'str', v: m[1].slice(1, -1).replace(/""/g, '"') });
      else if (m[2]) list.push({ t: 'num', v: +m[2] });
      else if (m[4]) list.push({ t: 'ref', sheet: m[3] ? m[3].slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : null, v: m[4].replace(/\$/g, '').toUpperCase() });
      else if (m[5]) list.push({ t: 'name', v: m[5].toUpperCase().replace(/^_XLFN\.(_XLWS\.)?/, '') });
      else if (m[6]) list.push({ t: 'err', v: new XErr(m[6]) });
      else list.push({ t: 'op', v: m[7] === ';' ? ',' : m[7], row: m[7] === ';' });
    }
    let i = 0;
    const is = v => list[i]?.t === 'op' && list[i].v === v, take = v => { if (!is(v)) throw new Error(v); i++; };
    const left = (next, ops) => () => { let a = next(); while (list[i]?.t === 'op' && ops.includes(list[i].v)) a = { t: 'bin', o: list[i++].v, a, b: next() }; return a; };
    const atom = () => {
      const k = list[i++];
      if (!k) throw new Error('end');
      if (k.t === 'op') {
        if (k.v === '(') { const e = compare(); take(')'); return e; }
        if (k.v === '-' || k.v === '+') return { t: 'neg', minus: k.v === '-', a: post() };
        if (k.v === '{') {                                                // {1,2;3,4}
          const rows = [[]];
          for (;;) {
            const e = post(); rows[rows.length - 1].push(e.t === 'neg' ? (e.minus ? -1 : 1) * e.a.v : e.v);
            if (is('}')) break;
            const row = list[i]?.row; take(','); if (row) rows.push([]);
          }
          i++; return { t: 'arr', v: { rows, w: rows[0].length, h: rows.length } };
        }
        throw new Error(k.v);
      }
      if (k.t === 'ref') {
        const [a, b] = k.v.split(':');
        if (!b) return { t: 'cell', sheet: k.sheet, ref: a };
        const whole = !/\d/.test(a), [c0, r0] = whole ? [colIndex(a), 0] : refAt(a), [c1, r1] = whole ? [colIndex(b), Infinity] : refAt(b);
        return { t: 'range', sheet: k.sheet, c0: Math.min(c0, c1), c1: Math.max(c0, c1), r0: Math.min(r0, r1), r1: Math.max(r0, r1) };
      }
      if (k.t !== 'name') return k;
      if (is('(')) {
        i++; const args = [];
        if (!is(')')) do { args.push(is(',') || is(')') ? { t: 'str', v: null } : compare()); } while (is(',') && ++i);
        take(')');
        return { t: 'fn', n: k.v, args };
      }
      if (k.v === 'TRUE' || k.v === 'FALSE') return { t: 'num', v: k.v === 'TRUE' };
      return { t: 'var', n: k.v };
    };
    const post = () => { let a = atom(); while (is('%') || is('#')) { a = is('%') ? { t: 'pct', a } : { t: 'fn', n: 'ANCHORARRAY', args: [a] }; i++; } return a; };
    const power = left(post, ['^']), times = left(power, ['*', '/']), plus = left(times, ['+', '-']), join = left(plus, ['&']);
    const compare = left(join, ['=', '<>', '<', '>', '<=', '>=']);
    const out = compare();
    if (i < list.length) throw new Error('more');
    return out;
  },
  REFS: /"(?:[^"]|"")*"|(?<![\w.$])((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?(?![\w(.])/g,
  /**
   * Rewrite the cells a formula points at.
   * `fn` gets a list of corners — one for a cell, two for a range — and gives
   * them back changed, or null when what it pointed at is gone.
   */
  mapRefs(src, fn) {
    return src.replace(this.REFS, (all, sheet, d1, c1, d2, r1, d3, c2, d4, r2) => {
      if (all[0] === '"') return all;
      const pts = [{ c: colIndex(c1.toUpperCase()), r: r1 - 1, fc: !!d1, fr: !!d2 }];
      if (c2) pts.push({ c: colIndex(c2.toUpperCase()), r: r2 - 1, fc: !!d3, fr: !!d4 });
      const out = fn(pts, sheet ? sheet.slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : null);
      if (!out || out.some(p => p.c < 0 || p.r < 0)) return '#REF!';
      return (sheet || '') + out.map(p => `${p.fc ? '$' : ''}${colName(p.c)}${p.fr ? '$' : ''}${p.r + 1}`).join(':');
    });
  },
  /** The same formula, copied `dc` columns and `dr` rows away. */
  slide(src, dc, dr) { return this.mapRefs(src, pts => pts.map(p => ({ ...p, c: p.fc ? p.c : p.c + dc, r: p.fr ? p.r : p.r + dr }))); }
};

/* ---------- formulas: a tree to an answer ---------- */
const SheetCalc = {
  book: null, memo: new Map(), busy: new Set(), spill: new Map(), reach: new WeakMap(),

  use(book) { this.book = book; this.again(); },
  again() {
    this.memo = new Map(); this.busy = new Set(); this.spill = new Map(); this.reach = new WeakMap(); this.names = null;
    this.spread();
    /* Top to bottom first, so a running balance thousands of rows long is a
       short step each time instead of one very deep one. */
    for (let s = 0; s < this.book.sheets.length; s++) {
      const list = this.formulas(this.book.sheets[s]);
      /* One that runs upwards is done from the bottom. Anything still too deep
         after both is marked, so nothing that leans on it is tried again. */
      for (const [order, last] of [[list], [[...list].reverse()], [list, true]]) {
        let deep = false;
        for (const ref of order) try { this.value(ref, s); } catch (e) {
          if (!(e instanceof RangeError)) throw e;
          deep = true; this.busy = new Set();
          if (!last) break;
          this.memo.set(s + '!' + ref, ERR.NUM);
        }
        if (!deep) break;
      }
    }
  },
  /**
   * Formulas whose answer is more than one cell. What they fill is found first,
   * over and over until nothing moves, because one can feed another and because
   * everything else reads those cells as if they had been typed.
   */
  spread() {
    const list = [];
    this.book.sheets.forEach((sheet, s) => { for (const ref of this.formulas(sheet)) if (SheetGrid.wide(SheetParse.tree(sheet.cells[ref].slice(1)))) list.push([ref, s]); });
    if (!list.length) return;
    let was = '';
    for (let n = 0; n < 8; n++) {
      this.memo = new Map(); this.busy = new Set(); this.next = new Map();
      for (const [ref, s] of list) try { this.value(ref, s); } catch (e) { if (!(e instanceof RangeError)) throw e; this.busy = new Set(); this.memo.set(s + '!' + ref, ERR.NUM); }
      this.spill = this.next; this.reach = new WeakMap(); let now = '';
      for (const [s, cells] of this.spill) {
        let w = 0, h = 0; for (const [ref, x] of cells) { const [c, r] = refAt(ref); if (c >= w) w = c + 1; if (r >= h) h = r + 1; now += `${s}!${ref}=${this.text(x.v)}|`; }
        this.reach.set(this.book.sheets[s].cells, [w, h]);
      }
      if (now === was) break;
      was = now;
    }
    this.next = null;
  },
  /** Lay an answer of many cells out from its own; it needs them empty. */
  pour(ref, s, got) {
    const [c0, r0] = refAt(ref), cells = this.book.sheets[s].cells, out = [], h = Math.min(got.h, 5000), w = Math.min(got.w, 500);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!y && !x) continue; const k = refOf(c0 + x, r0 + y); if ((cells[k] ?? '') !== '') return ERR.SPILL; out.push([k, got.rows[y]?.[x] ?? null]); }
    const to = this.next || this.spill; if (!to.has(s)) to.set(s, new Map());
    const all = to.get(s); for (const [k] of out) if (all.has(k) && all.get(k).from !== ref) return ERR.SPILL;
    for (const [k, v] of out) all.set(k, { v, from: ref });
    return got.rows[0]?.[0] ?? null;
  },
  /** The cell whose formula filled this one, or null. */
  source(ref, s = this.book.at) { return this.spill.get(s)?.get(ref)?.from || null; },

  lists: new WeakMap(),
  formulas(sheet) {
    let l = this.lists.get(sheet.cells);
    if (!l) {
      l = Object.keys(sheet.cells).filter(k => sheet.cells[k][0] === '=');
      if (l.length > 1) { const at = new Map(l.map(k => [k, refAt(k)])); l.sort((a, b) => at.get(a)[1] - at.get(b)[1] || at.get(a)[0] - at.get(b)[0]); }
      this.lists.set(sheet.cells, l);
    }
    return l;
  },
  sizes: new WeakMap(),
  /** [columns, rows] that hold something. */
  size(sheet) {
    let z = this.sizes.get(sheet.cells);
    if (!z) { z = [0, 0]; for (const k in sheet.cells) { const [c, r] = refAt(k); if (c >= z[0]) z[0] = c + 1; if (r >= z[1]) z[1] = r + 1; } this.sizes.set(sheet.cells, z); }
    const more = this.reach.get(sheet.cells);
    return more ? [Math.max(z[0], more[0]), Math.max(z[1], more[1])] : z;
  },

  /** number | string | boolean | XDate | XErr | null for an empty cell */
  value(ref, s = this.book.at) {
    const raw = this.book.sheets[s]?.cells[ref];
    if (raw === undefined || raw === '') return this.spill.size ? this.spill.get(s)?.get(ref)?.v ?? null : null;
    if (raw[0] !== '=' || raw.length < 2) { if (raw[0] === "'") return raw.slice(1); if (raw === 'TRUE' || raw === 'FALSE') return raw === 'TRUE'; if (raw[raw.length > 2 && raw[1] === ':' ? 1 : raw[2] === ':' ? 2 : 3] === ':') { const t = SheetDate.time(raw); if (t !== null) return new XDate(t); } return readNumber(raw) ?? raw; }
    const key = s + '!' + ref;
    if (this.memo.has(key)) return this.memo.get(key);
    if (this.busy.has(key)) return ERR.CYCLE;
    this.busy.add(key);
    const got = this.run(SheetParse.tree(raw.slice(1)), { s, ref });
    let v = SheetGrid.many(got) ? this.pour(ref, s, got) : this.one(got);
    if (v === null) v = 0;
    if (typeof v === 'number' && !Number.isFinite(v)) v = Number.isNaN(v) ? ERR.NUM : ERR.DIV0;
    this.busy.delete(key); this.memo.set(key, v);
    return v;
  },
  sheetNo(name, s) { return name === null ? s : this.book.sheets.findIndex(x => x.name.toLowerCase() === name.toLowerCase()); },

  run(t, at) {
    switch (t.t) {
      case 'num': case 'str': case 'err': case 'arr': return t.v;
      case 'var': return at.env && t.n in at.env ? at.env[t.n] : SheetGrid.named(t.n, at);
      case 'cell': { const s = this.sheetNo(t.sheet, at.s); return s < 0 ? ERR.REF : this.value(t.ref, s); }
      case 'range': {
        const s = this.sheetNo(t.sheet, at.s);
        if (s < 0) return ERR.REF;
        const [w, h] = this.size(this.book.sheets[s]), rows = [];
        const full = t.r1 === Infinity ? h - 1 : t.r1, r1 = Math.min(full, h - 1), c1 = Math.min(t.c1, w - 1);
        for (let r = t.r0; r <= r1; r++) {
          const row = [];
          // A total that takes in its own cell leaves itself out of the sum.
          for (let c = t.c0; c <= c1; c++) { const ref = refOf(c, r); row.push(s === at.s && ref === at.ref ? null : this.value(ref, s)); }
          rows.push(row);
        }
        return { rows, w: t.c1 - t.c0 + 1, h: full - t.r0 + 1, at: t, s };
      }
      case 'neg': return SheetGrid.each([this.run(t.a, at)], a => { const v = this.num(a); return v instanceof XErr ? v : t.minus ? -v : v; });
      case 'pct': return SheetGrid.each([this.run(t.a, at)], a => { const v = this.num(a); return v instanceof XErr ? v : v / 100; });
      case 'bin': return SheetGrid.each([this.run(t.a, at), this.run(t.b, at)], (a, b) => this.bin(t.o, a, b));
      case 'fn': {
        const f = SHEET_FN[t.n];
        if (!f) return ERR.NAME;
        if (f.lazy) return f(t.args, at);
        const args = t.args.map(a => this.run(a, at)), lift = SHEET_LIFT[t.n];
        const go = list => {
          if (!f.brave) for (const a of list) if (a instanceof XErr) return a;
          try { return f(...list) ?? null; } catch (e) { if (e instanceof XErr) return e; if (e instanceof RangeError) throw e; return ERR.VALUE; }
        };
        /* One cell's worth of work, asked of many: done for each of them. */
        if (lift !== undefined && args.some((a, i) => (lift === '*' || lift.includes(i)) && SheetGrid.many(a))) return SheetGrid.each(args, (...l) => go(l), lift);
        return go(args);
      }
    }
    return ERR.NAME;
  },
  one: v => v?.rows ? (v.rows[0]?.[0] ?? null) : v,
  num(v) {
    v = this.one(v);
    if (typeof v === 'number' || v instanceof XErr) return v;
    if (v === null) return 0;
    if (typeof v === 'boolean') return +v;
    if (v instanceof XDate) return v.n;
    if (v.trim() === '') return 0;
    const n = readNumber(v) ?? SheetDate.read(v) ?? SheetDate.time(v) ?? (/^-?0\d+$/.test(v) ? Number(v) : null);
    return n === null ? ERR.VALUE : n;
  },
  text(v) { v = this.one(v); return v === null ? '' : v instanceof XDate ? SheetGrid.day(v.n) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v instanceof XErr ? v.code : typeof v === 'number' ? String(+v.toPrecision(15)) : v; },
  bin(o, a, b) {
    if (a instanceof XErr) return a;
    if (b instanceof XErr) return b;
    if (o === '&') return this.text(a) + this.text(b);
    if ('+-*/^'.includes(o)) {
      const x = this.num(a), y = this.num(b);
      if (x instanceof XErr) return x;
      if (y instanceof XErr) return y;
      if (o === '/' && y === 0) return ERR.DIV0;
      const n = o === '+' ? x + y : o === '-' ? x - y : o === '*' ? x * y : o === '/' ? x / y : x ** y;
      const day = v => v instanceof XDate || (typeof v === 'string' && SheetDate.read(v) !== null);
      return (o === '+' && day(a) !== day(b)) || (o === '-' && day(a) && !day(b)) ? new XDate(n) : n;
    }
    const d = this.order(a, b);
    return o === '=' ? d === 0 : o === '<>' ? d !== 0 : o === '<' ? d < 0 : o === '>' ? d > 0 : o === '<=' ? d <= 0 : d >= 0;
  },
  /** Numbers and dates before words, words before yes and no, as Excel sorts. */
  order(a, b) {
    const plain = v => { if (v instanceof XDate) return v.n; if (typeof v === 'string') return SheetDate.read(v) ?? SheetDate.time(v) ?? v.toLowerCase(); return v; };
    a = plain(a); b = plain(b);
    if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
    if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
    const rank = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2;
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return typeof a === 'string' ? a.localeCompare(b, undefined, { numeric: true }) : a - b;
  },

  /* ---------- how it is shown ---------- */
  show(ref, s = this.book.at) {
    const sheet = this.book.sheets[s], raw = sheet.cells[ref], f = sheet.style[ref]?.nf;
    if ((raw === undefined || raw === '') && !this.spill.get(s)?.has(ref)) return '';
    const v = this.value(ref, s);
    if (v === null) return '';
    if (v instanceof XErr) return v.code;
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (f && f !== 'text') {
      if (f in SheetDate.LOOKS) { const n = v instanceof XDate ? v.n : typeof v === 'number' ? v : SheetDate.read(v) ?? SheetDate.time(v); return n === null ? v : SheetDate.dress(n, f); }
      const n = v instanceof XDate ? null : typeof v === 'number' ? v : null;
      if (n !== null) return this.dress(n, f, sheet.style[ref].dp);
    }
    if (raw && raw[0] !== '=') return raw[0] === "'" ? raw.slice(1) : raw;
    if (v instanceof XDate) return SheetGrid.day(v.n);
    return typeof v === 'number' ? String(+v.toFixed(Math.abs(v) < 1e-6 ? 12 : 6)) : v;
  },
  dress(n, f, dp) {
    if (f === 'pct') return (n * 100).toLocaleString('en-IN', { minimumFractionDigits: dp ?? 0, maximumFractionDigits: dp ?? 2 }) + '%';
    const s = Math.abs(n).toLocaleString(f === '$' || f === '€' || f === '£' ? 'en-US' : 'en-IN', { minimumFractionDigits: dp ?? 2, maximumFractionDigits: dp ?? 2 });
    return (n < 0 ? '-' : '') + (f === 'num' ? '' : f) + s;
  }
};

/* Every number in a list of arguments. In a range, words and blanks are passed
   over; typed straight into the formula, "5" counts as 5. */
const SheetArgs = {
  nums(args) {
    const out = [];
    for (const a of args) {
      if (a?.rows) for (const row of a.rows) for (const v of row) { if (v instanceof XErr) throw v; if (typeof v === 'number') out.push(v); else if (v instanceof XDate) out.push(v.n); }
      else if (a !== null) { const n = SheetCalc.num(a); if (n instanceof XErr) throw n; out.push(n); }
    }
    return out;
  },
  all: args => args.flatMap(a => a?.rows ? a.rows.flat() : [a]),
  n(v, or) { if (v === undefined || v === null) { if (or !== undefined) return or; return 0; } const n = SheetCalc.num(v); if (n instanceof XErr) throw n; return n; },
  s: v => SheetCalc.text(v),
  yes(v) { v = SheetCalc.one(v); if (v instanceof XErr) throw v; if (typeof v === 'string') return v.toLowerCase() === 'true' ? true : v.toLowerCase() === 'false' || v === '' ? false : (() => { throw ERR.VALUE; })(); return Boolean(v instanceof XDate ? v.n : v); },
  /** ">=10", "Food", "a*" — the way SUMIF and COUNTIF ask. */
  test(want) {
    want = SheetCalc.one(want);
    if (typeof want !== 'string') return v => want === null ? v === null || v === '' : v !== null && !(v instanceof XErr) && typeof v !== 'string' === true && SheetCalc.order(v, want) === 0 || (typeof v === 'string' && SheetCalc.order(v, want) === 0);
    const m = /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(want), op = m[1] || '=', n = readNumber(m[2]) ?? SheetDate.read(m[2]) ?? SheetDate.time(m[2]);
    if (/^(true|false)$/i.test(m[2])) return v => (v === /^true$/i.test(m[2]) || (typeof v === 'string' && v.toLowerCase() === m[2].toLowerCase())) === (op !== '<>');
    if (n !== null) return v => { const x = v instanceof XDate ? v.n : typeof v === 'number' ? v : typeof v === 'string' ? readNumber(v) ?? SheetDate.read(v) ?? SheetDate.time(v) : null; return x === null ? op === '<>' : SheetCalc.bin(op, x, n); };
    if (op === '=' || op === '<>') {
      const re = new RegExp('^' + m[2].replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~([*?])|([*?])/g, (_, lit, wild) => lit ? '\\' + lit : wild === '*' ? '.*' : '.') + '$', 'is');
      return v => re.test(SheetCalc.text(v)) === (op === '=');
    }
    return v => typeof v === 'string' && SheetCalc.bin(op, v, m[2]);
  },
  /** Rows that pass every test: [range, want, range, want …] */
  match(pairs) {
    const tests = [];
    for (let i = 0; i < pairs.length; i += 2) { if (!pairs[i]?.rows) throw ERR.VALUE; tests.push([pairs[i].rows, this.test(pairs[i + 1])]); }
    const h = Math.min(pairs[0].h, Math.max(...tests.map(t => t[0].length))), w = pairs[0].w, out = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (tests.every(([rows, ok]) => ok(rows[r]?.[c] ?? null))) out.push([r, c]);
    return out;
  },
  /** Where something is in one row or column: exact, or the last not past it. */
  seek(list, want, near) {
    if (!near) { const w = typeof want === 'string' && /[*?]/.test(want) ? this.test(want) : null; return list.findIndex(v => v !== null && (w ? w(v) : SheetCalc.order(v, want) === 0)); }
    let hit = -1;
    for (let i = 0; i < list.length; i++) if (list[i] !== null && SheetCalc.order(list[i], want) <= 0) hit = i;
    return hit;
  }
};

const SHEET_FN = (() => {
  const { nums, all, n, s, yes } = SheetArgs, A = SheetArgs, lazy = f => Object.assign(f, { lazy: true }), brave = f => Object.assign(f, { brave: true });
  const run = (t, at) => SheetCalc.run(t, at), one = v => SheetCalc.one(v), date = v => new XDate(v), p = v => SheetDate.parts(n(v));
  const sum = l => l.reduce((a, b) => a + b, 0), mean = l => { if (!l.length) throw ERR.DIV0; return sum(l) / l.length; };
  const round = (v, d, how) => { const k = 10 ** Math.trunc(d), x = Math.abs(v) * k; return Math.sign(v) * how(+x.toPrecision(15)) / k; };
  const spread = (l, less) => { if (l.length <= less) throw ERR.DIV0; const m = mean(l); return Math.sqrt(sum(l.map(v => (v - m) ** 2)) / (l.length - less)); };
  const months = (v, by) => { const q = p(v), last = new Date(Date.UTC(q.y, q.m + by, 0)).getUTCDate(); return [q.y, q.m + by, Math.min(q.d, last), last]; };
  const cells = (r, hits) => hits.map(([y, x]) => r.rows[y]?.[x] ?? null).filter(v => typeof v === 'number');
  const pay = (rate, count, now, later = 0, start = 0) => rate ? -(rate * (now * (1 + rate) ** count + later)) / ((1 + rate * start) * ((1 + rate) ** count - 1)) : -(now + later) / count;
  const F = {
    SUM: (...a) => sum(nums(a)), AVERAGE: (...a) => mean(nums(a)), MIN: (...a) => Math.min(...(nums(a).length ? nums(a) : [0])), MAX: (...a) => nums(a).reduce((x, y) => Math.max(x, y), nums(a)[0] ?? 0),
    COUNT: brave((...a) => all(a).filter(v => typeof v === 'number' || v instanceof XDate).length), COUNTA: brave((...a) => all(a).filter(v => v !== null && v !== '').length), COUNTBLANK: brave(r => r.rows ? r.w * r.h - r.rows.flat().filter(v => v !== null && v !== '').length : +(r === null)),
    PRODUCT: (...a) => nums(a).reduce((x, y) => x * y, 1), MEDIAN: (...a) => { const l = nums(a).sort((x, y) => x - y), m = l.length >> 1; if (!l.length) throw ERR.NUM; return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; },
    STDEV: (...a) => spread(nums(a), 1), LARGE: (r, k) => nums([r]).sort((x, y) => y - x)[n(k) - 1] ?? ERR.NUM, SMALL: (r, k) => nums([r]).sort((x, y) => x - y)[n(k) - 1] ?? ERR.NUM,
    RANK: (v, r, up) => { const l = nums([r]), x = n(v); return l.includes(x) ? 1 + l.filter(y => n(up) ? y < x : y > x).length : ERR.NA; },
    SUMPRODUCT: (...a) => { let t = 0; for (let r = 0; r < a[0].rows.length; r++) for (let c = 0; c < a[0].rows[r].length; c++) t += a.reduce((x, g) => { const v = g.rows[r]?.[c]; return x * (typeof v === 'number' ? v : 0); }, 1); return t; },
    ROUND: (v, d) => round(n(v), n(d), Math.round), ROUNDUP: (v, d) => round(n(v), n(d), Math.ceil), ROUNDDOWN: (v, d) => round(n(v), n(d), Math.floor), INT: v => Math.floor(n(v)), TRUNC: v => Math.trunc(n(v)),
    CEILING: (v, k) => Math.ceil(+(n(v) / n(k, 1)).toPrecision(15)) * n(k, 1), FLOOR: (v, k) => Math.floor(+(n(v) / n(k, 1)).toPrecision(15)) * n(k, 1),
    MOD: (a, b) => { const y = n(b); if (!y) throw ERR.DIV0; return n(a) - y * Math.floor(n(a) / y); }, ABS: v => Math.abs(n(v)), SQRT: v => n(v) < 0 ? ERR.NUM : Math.sqrt(n(v)), POWER: (a, b) => n(a) ** n(b), PI: () => Math.PI,
    IF: lazy((a, at) => { const q = run(a[0], at); if (SheetGrid.many(q)) return SheetGrid.each([q, a[1] ? run(a[1], at) : true, a[2] ? run(a[2], at) : false], (c, x, y) => { try { return c instanceof XErr ? c : yes(c) ? x : y; } catch (e) { if (e instanceof XErr) return e; throw e; } }); const c = one(q); if (c instanceof XErr) return c; try { return yes(c) ? a[1] ? run(a[1], at) : true : a[2] ? run(a[2], at) : false; } catch (e) { if (e instanceof XErr) return e; throw e; } }),
    IFS: lazy((a, at) => { for (let i = 0; i < a.length; i += 2) { const c = one(run(a[i], at)); if (c instanceof XErr) return c; if (c === true || (typeof c === 'number' && c)) return run(a[i + 1], at); } return ERR.NA; }),
    IFERROR: lazy((a, at) => { const v = run(a[0], at); return SheetGrid.many(v) ? SheetGrid.each([v, run(a[1], at)], (x, y) => x instanceof XErr ? y : x) : one(v) instanceof XErr ? run(a[1], at) : one(v); }), IFNA: lazy((a, at) => { const v = run(a[0], at); return SheetGrid.many(v) ? SheetGrid.each([v, run(a[1], at)], (x, y) => x === ERR.NA ? y : x) : one(v) === ERR.NA ? run(a[1], at) : one(v); }),
    SWITCH: (v, ...a) => { for (let i = 0; i + 1 < a.length; i += 2) if (SheetCalc.order(one(v), one(a[i])) === 0) return a[i + 1]; return a.length % 2 ? a[a.length - 1] : ERR.NA; }, CHOOSE: (k, ...a) => a[n(k) - 1] ?? ERR.VALUE,
    AND: (...a) => all(a).filter(v => v !== null).every(yes), OR: (...a) => all(a).filter(v => v !== null).some(yes), NOT: v => !yes(v),
    ISBLANK: brave(v => one(v) === null), ISNUMBER: brave(v => typeof one(v) === 'number' || one(v) instanceof XDate), ISTEXT: brave(v => typeof one(v) === 'string'), ISERROR: brave(v => one(v) instanceof XErr),
    CONCAT: (...a) => all(a).map(s).join(''), TEXTJOIN: (d, skip, ...a) => all(a).map(s).filter(v => !yes(skip) || v !== '').join(s(d)), LEN: v => s(v).length, UPPER: v => s(v).toUpperCase(), LOWER: v => s(v).toLowerCase(),
    PROPER: v => s(v).toLowerCase().replace(/(^|[^\p{L}\p{M}'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()), TRIM: v => s(v).trim().replace(/ +/g, ' '), LEFT: (v, k) => s(v).slice(0, n(k, 1)), RIGHT: (v, k) => n(k, 1) ? s(v).slice(-n(k, 1)) : '', MID: (v, a, k) => s(v).substr(n(a) - 1, n(k)),
    FIND: (a, b, k) => { const i = s(b).indexOf(s(a), n(k, 1) - 1); return i < 0 ? ERR.VALUE : i + 1; }, SEARCH: (a, b, k) => { const i = s(b).toLowerCase().indexOf(s(a).toLowerCase(), n(k, 1) - 1); return i < 0 ? ERR.VALUE : i + 1; },
    SUBSTITUTE: (v, a, b, k) => { if (!s(a)) return s(v); if (!n(k)) return s(v).split(s(a)).join(s(b)); let i = 0; return s(v).replace(new RegExp(s(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), m => ++i === n(k) ? s(b) : m); }, REPT: (v, k) => s(v).repeat(Math.max(0, n(k))), VALUE: v => n(v),
    TEXT: (v, f) => {
      f = s(f); const x = one(v);
      if (/[dmyh]/i.test(f) && !/[0#]/.test(f)) {
        const q = p(v), z = (k, w) => String(k).padStart(w, '0'), M = SheetDate.MONTHS[q.m - 1], up = t => t[0].toUpperCase() + t.slice(1), day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][q.w], long = new Date(Date.UTC(2000, q.m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
        return f.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss/gi, (t, i) => { const k = t.toLowerCase(), min = k[0] === 'm' && /h:?$/i.test(f.slice(0, i)); return { yyyy: q.y, yy: z(q.y % 100, 2), mmmm: long, mmm: up(M), mm: min ? z(q.i, 2) : z(q.m, 2), m: min ? q.i : q.m, dddd: day, ddd: day.slice(0, 3), dd: z(q.d, 2), d: q.d, hh: z(q.h, 2), h: q.h, ss: z(q.s, 2) }[k]; });
      }
      if (typeof x === 'string' && readNumber(x) === null) return x;
      const dp = (/\.([0#]+)/.exec(f)?.[1] || '').length, pct = f.includes('%'), wide = /^[^.]*?(0+)(?:\.|%|$)/.exec(f.replace(/[#,]/g, ''))?.[1].length || 1;
      const t = (Math.abs(n(v)) * (pct ? 100 : 1)).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp, useGrouping: f.includes(','), minimumIntegerDigits: Math.min(21, wide) });
      return (n(v) < 0 ? '-' : '') + (/^[^0#]*/.exec(f)[0].replace(/["\\]/g, '')) + t + (pct ? '%' : '');
    },
    SUMIF: (r, want, add) => { const g = add?.rows ? add : r; return sum(cells(g, A.match([r, want]))); }, SUMIFS: (g, ...a) => sum(cells(g, A.match(a))),
    COUNTIF: (r, want) => A.match([r, want]).length, COUNTIFS: (...a) => A.match(a).length, AVERAGEIF: (r, want, g) => mean(cells(g?.rows ? g : r, A.match([r, want]))), AVERAGEIFS: (g, ...a) => mean(cells(g, A.match(a))),
    MAXIFS: (g, ...a) => Math.max(0, ...cells(g, A.match(a))), MINIFS: (g, ...a) => { const l = cells(g, A.match(a)); return l.length ? Math.min(...l) : 0; },
    VLOOKUP: (v, r, k, near) => { const i = A.seek(r.rows.map(x => x[0]), one(v), near === undefined || yes(near)); return i < 0 ? ERR.NA : n(k) > r.w ? ERR.REF : r.rows[i][n(k) - 1] ?? null; },
    HLOOKUP: (v, r, k, near) => { const i = A.seek(r.rows[0] || [], one(v), near === undefined || yes(near)); return i < 0 ? ERR.NA : n(k) > r.h ? ERR.REF : r.rows[n(k) - 1]?.[i] ?? null; },
    MATCH: (v, l, kind) => { const flat = l.h === 1 ? l.rows[0] : l.rows.map(x => x[0]), i = A.seek(flat, one(v), kind === undefined || n(kind) !== 0); return i < 0 ? ERR.NA : i + 1; },
    INDEX: (r, y, x) => { if (!r?.rows) r = SheetGrid.of([[r]]); let a = n(y), b = x === undefined ? r.h > 1 && r.w > 1 ? 0 : 1 : n(x); if (r.h === 1 && x === undefined) { b = a; a = 1; } if ((!a || !b) && a <= r.h && b <= r.w) return SheetGrid.of(r.rows.slice(a ? a - 1 : 0, a || undefined).map(q => b ? [q[b - 1] ?? null] : q)); b = x === undefined ? 1 : n(x); a = n(y); if (r.h === 1 && x === undefined) { b = a; a = 1; } return a > r.h || b > r.w || a < 1 || b < 1 ? ERR.REF : r.rows[a - 1]?.[b - 1] ?? null; },
    ROW: lazy((a, at) => (a[0] ? a[0].t === 'range' ? a[0].r0 : refAt(a[0].ref)[1] : refAt(at.ref)[1]) + 1), COLUMN: lazy((a, at) => (a[0] ? a[0].t === 'range' ? a[0].c0 : refAt(a[0].ref)[0] : refAt(at.ref)[0]) + 1), ROWS: r => r?.h ?? 1, COLUMNS: r => r?.w ?? 1,
    TODAY: () => date(SheetDate.today()), NOW: () => date(SheetDate.today() + (Date.now() - new Date().setHours(0, 0, 0, 0)) / 864e5), DATE: (y, m, d) => date(SheetDate.serial(n(y), n(m), n(d))), DATEVALUE: v => date(n(v)),
    YEAR: v => p(v).y, MONTH: v => p(v).m, DAY: v => p(v).d, HOUR: v => p(v).h, MINUTE: v => p(v).i, WEEKDAY: (v, k) => n(k, 1) === 2 ? (p(v).w || 7) : p(v).w + 1, DAYS: (a, b) => n(a) - n(b),
    EDATE: (v, by) => { const [y, m, d] = months(v, n(by)); return date(SheetDate.serial(y, m, d)); }, EOMONTH: (v, by) => { const [y, m, , last] = months(v, n(by)); return date(SheetDate.serial(y, m, last)); },
    DATEDIF: (a, b, u) => { const x = p(a), y = p(b), m = (y.y - x.y) * 12 + y.m - x.m - (y.d < x.d ? 1 : 0); return { D: n(b) - n(a), M: m, Y: Math.floor(m / 12), YM: m % 12 }[s(u).toUpperCase()] ?? ERR.NUM; },
    NETWORKDAYS: (a, b, off) => { const skip = new Set(off ? nums([off]) : []); let k = 0; for (let d = Math.floor(n(a)); d <= n(b) && k < 1e5; d++) { const w = SheetDate.parts(d).w; if (w && w !== 6 && !skip.has(d)) k++; } return k; },
    PMT: (r, c, now, later, st) => pay(n(r), n(c), n(now), n(later), n(st)), FV: (r, c, each, now, st) => n(r) ? -(n(now) * (1 + n(r)) ** n(c) + n(each) * (1 + n(r) * n(st)) * ((1 + n(r)) ** n(c) - 1) / n(r)) : -(n(now) + n(each) * n(c)),
    PV: (r, c, each, later) => n(r) ? -(n(later) + n(each) * ((1 + n(r)) ** n(c) - 1) / n(r)) / (1 + n(r)) ** n(c) : -(n(later) + n(each) * n(c)), NPV: (r, ...a) => sum(nums(a).map((v, i) => v / (1 + n(r)) ** (i + 1))),
    IPMT: (r, k, c, now) => { const each = pay(n(r), n(c), n(now)); return -(n(now) * (1 + n(r)) ** (n(k) - 1) + each * ((1 + n(r)) ** (n(k) - 1) - 1) / n(r)) * n(r); }, PPMT: (r, k, c, now) => pay(n(r), n(c), n(now)) - F.IPMT(r, k, c, now)
  };
  F.AVG = F.AVERAGE; F.CONCATENATE = F.CONCAT; F['RANK.EQ'] = F.RANK; F['STDEV.S'] = F.STDEV;
  return F;
})();

/* ---------- a workbook, to and from what is stored ---------- */
const SheetBook = {
  blank: name => ({ name, cells: {}, style: {}, width: {}, frozen: [0, 0] }),

  /** Tidy for reading by people and by other parts of the app. */
  plain: raw => { const i = String(raw).indexOf(SHEET_TAIL); return i < 0 ? raw : raw.slice(0, i).replace(/\r\n$/, ''); },

  open(raw, formulas = null) {
    const fill = (sheet, csv) => { parseCsv(csv).forEach((row, r) => row.forEach((v, c) => { if (v !== '') sheet.cells[refOf(c, r)] = v; })); return sheet; };
    const cut = raw.indexOf(SHEET_TAIL);
    let more = null;
    if (cut >= 0) try { more = JSON.parse(raw.slice(cut + 1)); } catch { /* the values are still all there */ }
    const sheets = (more?.sheets || [{ name: 'Sheet 1' }]).map((m, i) => {
      const s = fill(this.blank(m.name || `Sheet ${i + 1}`), i ? m.csv || '' : raw);
      Object.assign(s.cells, m.f || {});
      const looks = more?.looks || [];
      for (const [k, v] of Object.entries(m.s || {})) for (const ref of this.span(v)) s.style[ref] = looks[k];
      for (const v of m.p ? this.span(m.p) : []) delete s.cells[v];
      s.width = m.w || {}; s.frozen = m.z || [0, 0]; SheetMarks.open(s, m);
      return s;
    });
    // Sheets saved before there was a tail kept their formulas on the record.
    if (!more && formulas) Object.assign(sheets[0].cells, formulas);
    return { sheets, at: Math.min(more?.at || 0, sheets.length - 1), ...(more?.names ? { names: more.names } : {}) };
  },

  /** Every word and number in it, on every tab, for searching. */
  words(raw) {
    raw = String(raw);
    const i = raw.indexOf(SHEET_TAIL);
    if (i < 0) return raw;
    try { return raw.slice(0, i) + JSON.parse(raw.slice(i + 1)).sheets.map(s => `\n${s.name}\n${s.csv || ''}`).join(''); } catch { return raw.slice(0, i); }
  },

  /** Room for a bold heading in Hindi or Telugu, whose letters are wider than their number says. */
  room(t) { return Math.min(200, Math.ceil([...t.replace(/[\p{M}\u200c]/gu, '')].length * (/[\u0C00-\u0C7F]/.test(t) ? 15 : 11.5) + 24)); },

  /**
   * A built-in template, dressed: bold headings that stay in view, room to
   * write, dates and amounts shown as such, and totals that stop above
   * themselves and grow as rows are added.
   */
  seed(raw) {
    let book = this.open(raw);
    const from = raw && TEMPLATE_LIBRARY.find(t => t.kind === 'sheet' && t.content === raw);
    if (!from) return book;
    // One in Hindi or Telugu is dressed by the English words in the same places.
    const say = from.like ? this.open(from.like).sheets[0].cells : book.sheets[0].cells;
    const [w, h] = SheetCalc.size(book.sheets[0]), first = r => say[refOf(0, r)] || '';
    let foot = 1;
    while (foot < h && !/^(totals?|average|books rated|enter)\b/i.test(first(foot))) foot++;
    const cells = { ...book.sheets[0].cells }, ends = foot < h && !/^enter/i.test(first(foot));
    for (const k in cells) if (cells[k][0] === '=' && refAt(k)[1] === foot) cells[k] = '=' + SheetParse.mapRefs(cells[k].slice(1), p => p[1] ? [p[0], { ...p[1], r: foot - 1 }] : p);
    book.sheets[0] = { ...book.sheets[0], cells };
    const add = Math.max(0, 10 - (foot - 1));
    if (add) {
      book = this.shift(book, 0, 'r', foot, add);
      const c2 = book.sheets[0].cells;
      for (let c = 0; c < w; c++) { const v = c2[refOf(c, foot - 1)]; if (v?.[0] === '=') for (let i = 0; i < add; i++) c2[refOf(c, foot + i)] = '=' + SheetParse.slide(v.slice(1), 0, i + 1); }
    }
    const s = { ...book.sheets[0], style: {}, width: {}, frozen: [1, 0] }, last = foot + add - 1;
    for (let c = 0; c < w; c++) {
      const t = say[refOf(c, 0)] || '', nf = /date|^issued|^due|by when|^started|^finished|last service/i.test(t) ? 'date'
        : /amount|price|value|cost|balance|debit|credit|^tax$|^total|^paid|planned|actual|difference|saved|target|needed|basic|allow|deduct|net pay|instalment|interest|principal|outstanding/i.test(t) ? 'num' : '';
      s.style[refOf(c, 0)] = { b: 1, bg: '#CFEFE6' };
      if (nf) for (let r = 1; r <= last + (ends && nf === 'num' ? 1 : 0); r++) s.style[refOf(c, r)] = { nf };
      if (ends) s.style[refOf(c, last + 1)] = { ...(s.style[refOf(c, last + 1)] || {}), b: 1, bg: '#EAF7F3' };
      if (/descr|detail|^item|client|^name|particular|customer|^task|party|categ|project|email|organi|work done|notes|title|goal|purpose/i.test(t)) s.width[colName(c)] = 150;
      else if (t.length > 11) s.width[colName(c)] = 124;
      if (from.like) s.width[colName(c)] = Math.max(s.width[colName(c)] || 96, this.room(s.cells[refOf(c, 0)] || ''));
    }
    return { ...book, sheets: [s] };
  },

  csv(book, s) {
    const sheet = book.sheets[s], [w, h] = SheetCalc.size(sheet), rows = [];
    for (let r = 0; r < h; r++) {
      const row = [];
      for (let c = 0; c < w; c++) {
        const raw = sheet.cells[refOf(c, r)] ?? '';
        row.push(csvCell((raw[0] === '=' && raw.length > 1) || (raw === '' && SheetCalc.spill.get(s)?.has(refOf(c, r))) ? SheetCalc.text(SheetCalc.value(refOf(c, r), s)) : raw));
      }
      rows.push(row.join(','));
    }
    return rows.join('\r\n');
  },

  save(book) {
    // Values are read from the book in use, so it has to be this one while it is written down.
    if (SheetCalc.book !== book) { const was = SheetCalc.book; SheetCalc.use(book); try { return this.save(book); } finally { if (was) SheetCalc.use(was); } }
    const looks = [], seen = new Map();
    const sheets = book.sheets.map((s, i) => {
      const f = {}, by = {};
      // In the same order every time, so that opening and saving leaves the file as it was.
      for (const k of Object.keys(s.cells).filter(k => s.cells[k][0] === '=' && s.cells[k].length > 1).sort()) f[k] = s.cells[k];
      for (const k in s.style) {
        const key = JSON.stringify(s.style[k]);
        if (key === '{}') continue;
        if (!seen.has(key)) { seen.set(key, looks.length); looks.push(s.style[k]); }
        (by[seen.get(key)] ||= []).push(k);
      }
      const out = { name: s.name };
      if (i) out.csv = this.csv(book, i);
      if (Object.keys(f).length) out.f = f;
      if (Object.keys(by).length) out.s = Object.fromEntries(Object.entries(by).map(([k, l]) => [k, this.pack(l)]));
      if (Object.keys(s.width).length) out.w = s.width;
      if (s.frozen[0] || s.frozen[1]) out.z = s.frozen;
      const poured = SheetCalc.spill.get(i); if (poured?.size && SheetCalc.book === book) out.p = this.pack([...poured.keys()]);
      SheetMarks.save(s, out);
      return out;
    });
    const extra = sheets.length > 1 || (book.names && Object.keys(book.names).length) || Object.keys(sheets[0]).length > 1 || sheets[0].name !== 'Sheet 1';
    return this.csv(book, 0) + (extra ? '\r\n' + SHEET_TAIL + JSON.stringify({ v: 1, at: book.at, looks, sheets, ...(book.names && Object.keys(book.names).length ? { names: book.names } : {}) }) : '');
  },
  /** A1,A2,A3,B1 -> A1:3 B1 — styled columns are long and mostly unbroken. */
  pack(list) {
    const cols = {};
    for (const k of list) { const [c, r] = refAt(k); (cols[c] ||= []).push(r + 1); }
    return Object.entries(cols).map(([c, rows]) => {
      rows.sort((a, b) => a - b);
      let out = '', from = rows[0], last = rows[0];
      for (let i = 1; i <= rows.length; i++) if (rows[i] === last + 1) last = rows[i]; else { out += `${out ? ' ' : ''}${colName(+c)}${from}${last > from ? ':' + last : ''}`; from = last = rows[i]; }
      return out;
    }).join(' ');
  },
  span: s => s.split(' ').flatMap(p => { const m = /^([A-Z]+)(\d+)(?::(\d+))?$/.exec(p), out = []; if (m) for (let r = +m[2]; r <= +(m[3] || m[2]); r++) out.push(m[1] + r); return out; }),

  /**
   * Put rows or columns in, or take them out, and keep every formula on the
   * workbook pointing at what it pointed at before.
   * @param by  how many; negative removes
   */
  shift(book, s, axis, at, by) {
    const name = book.sheets[s].name.toLowerCase(), key = axis, gone = by < 0 ? -by : 0;
    const move = (pts, on, own) => {
      if (!on) return pts;
      const p = pts.map(q => ({ ...q })), a = p[0], b = p[1];
      if (gone) {
        if (!b) { if (a[key] >= at && a[key] < at + gone) return null; if (a[key] >= at + gone) a[key] -= gone; return p; }
        if (a[key] >= at && b[key] < at + gone) return null;
        a[key] = a[key] < at ? a[key] : a[key] < at + gone ? at : a[key] - gone;
        b[key] = b[key] < at ? b[key] : b[key] < at + gone ? at - 1 : b[key] - gone;
        return p;
      }
      if (a[key] >= at) a[key] += by;
      // A new row just above a total belongs in the total.
      if (b && (b[key] >= at || (b[key] === at - 1 && own === at && b[key] > a[key] - 1))) b[key] += by;
      return p;
    };
    const sheets = book.sheets.map((sheet, i) => {
      const here = i === s, fresh = { ...sheet, cells: {}, style: here ? {} : sheet.style };
      const to = k => { const p = refAt(k), j = key === 'c' ? 0 : 1; if (gone && p[j] >= at && p[j] < at + gone) return null; if (p[j] >= at) p[j] += by; return refOf(p[0], p[1]); };
      let changed = here;
      for (const k in sheet.cells) {
        let v = sheet.cells[k];
        if (v[0] === '=') { const own = here ? refAt(k)[key === 'c' ? 0 : 1] : -1, n = '=' + SheetParse.mapRefs(v.slice(1), (p, on) => move(p, on === null ? here : on.toLowerCase() === name, own)); if (n !== v) changed = true; v = n; }
        const k2 = here ? to(k) : k;
        if (k2) fresh.cells[k2] = v;
      }
      if (here) {
        for (const k in sheet.style) { const k2 = to(k); if (k2) fresh.style[k2] = sheet.style[k]; }
        // New rows look like the row above them, new columns like the one before.
        if (!gone && at > 0) for (const k in sheet.style) { const p = refAt(k), j = key === 'c' ? 0 : 1; if (p[j] === at - 1 && !(j === 1 && p[1] === 0)) for (let n = 0; n < by; n++) { const q = [...p]; q[j] = at + n; fresh.style[refOf(...q)] = sheet.style[k]; } }
        SheetMarks.shift(fresh, sheet, key, at, by);
        if (key === 'c') { fresh.width = {}; for (const c in sheet.width) { const i2 = colIndex(c); if (gone && i2 >= at && i2 < at + gone) continue; fresh.width[colName(i2 >= at ? i2 + by : i2)] = sheet.width[c]; } }
      }
      return changed ? fresh : sheet;
    });
    const names = book.names && Object.fromEntries(Object.entries(book.names).map(([k, f]) => [k, SheetParse.mapRefs(f, (p, on) => move(p, on !== null && on.toLowerCase() === name, -1))]));
    return { ...book, sheets, ...(names ? { names } : {}) };
  }
};
