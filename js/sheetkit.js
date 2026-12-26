/* Fylunor — tools for a whole spreadsheet at a time: cleaning, splitting,
 * summing up, matching two lists, a bank statement, a loan and shared bills.
 *
 * Each reads the list it finds in the file (js/sheetcalc.js holds the cells) and
 * gives a new file. What it can write as a formula it does, so the answers go
 * on changing after a person changes the numbers.
 */
const SheetList = {
  /** The list in a workbook: where its headings are, and its rows. Total lines at the end are left out. */
  find(book, tab = null, bank = false) {
    const was = SheetCalc.book; SheetCalc.use(book);
    try {
      const has = i => Object.values(book.sheets[i].cells).some(v => v !== ''), i = tab ?? Math.max(0, book.sheets.findIndex((s, k) => !s.off && has(k))), s = book.sheets[i], [w, h] = SheetCalc.size(s), show = (c, r) => String(SheetCalc.show(refOf(c, r), i)).trim();
      if (!w) return null;
      const row = r => Array.from({ length: w }, (_, c) => show(c, r)), full = l => l.filter(Boolean).length; let r0 = -1;
      if (bank) for (let r = 0; r < Math.min(h, 80); r++) { const l = row(r).join(' | '); if (/date|दिनांक|తేదీ/i.test(l) && /narration|descri|particular|detail|remark|transaction/i.test(l) && full(row(r)) > 2) { r0 = r; break; } }
      if (r0 < 0) { const most = Math.max(...Array.from({ length: Math.min(h, 60) }, (_, r) => full(row(r)))), need = Math.max(1, Math.min(2, most), Math.ceil(most * .6)); for (let r = 0; r < h; r++) if (full(row(r)) >= need) { r0 = r; break; } }
      const top = row(r0), c0 = Math.max(0, top.findIndex(Boolean)); let c1 = w - 1; while (c1 > c0 && !Array.from({ length: Math.min(h - r0, 200) }, (_, k) => show(c1, r0 + k)).some(Boolean)) c1--;
      const head = top.filter(Boolean).every(t => readNumber(t) === null && SheetDate.read(t) === null); let r1 = h - 1; while (r1 > r0 && !full(row(r1))) r1--; let total = 0; while (r1 > r0 + 1 && /^(grand\s+|sub\s*)?total\b|^कुल|^మొత్తం/i.test(row(r1).find(Boolean) || '')) { r1--; total++; }
      return { i, sheet: s, c0, c1, r0, r1, head, total, names: Array.from({ length: c1 - c0 + 1 }, (_, k) => (head && top[c0 + k]) || `Column ${colName(c0 + k)}`) };
    } finally { if (was) SheetCalc.use(was); }
  },
  /** Every row of it: { raw: [typed text], show: [as shown], v: [values] }. Formulas give their answers. */
  rows(book, t) {
    const was = SheetCalc.book; SheetCalc.use(book);
    try { const out = []; for (let r = t.r0 + (t.head ? 1 : 0); r <= t.r1; r++) { const o = { r, raw: [], show: [], v: [] }; for (let c = t.c0; c <= t.c1; c++) { const k = refOf(c, r); o.raw.push(this.still(k, t.i)); o.show.push(String(SheetCalc.show(k, t.i)).trim()); o.v.push(SheetCalc.value(k, t.i)); } if (o.show.some(Boolean)) out.push(o); } return out; } finally { if (was) SheetCalc.use(was); }
  },
  still(k, i) {
    const raw = SheetCalc.book.sheets[i].cells[k], v = SheetCalc.value(k, i); if (raw !== undefined && raw[0] !== '=') return raw;
    if (v === null || v instanceof XErr) return v ? `'${v.code}` : ''; if (v instanceof XDate) return SheetGrid.day(v.n); if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'number') return String(+v.toPrecision(15));
    return /^[=']/.test(v) || readNumber(v) !== null ? `'${v}` : v;
  },
  looks(t) { return t.names.map((_, k) => { const l = t.sheet.style[refOf(t.c0 + k, t.r0 + 1)] || {}; return Object.fromEntries(['nf', 'dp', 'al'].filter(x => l[x] !== undefined).map(x => [x, l[x]])); }); },
  HEAD: { b: 1, bg: '#0B6157', c: '#FFFFFF' },
  /** A tab from headings and rows of typed text. */
  tab(name, names, rows, looks = []) {
    const s = SheetBook.blank(name), put = (c, r, v) => { if (v !== '' && v !== undefined && v !== null) s.cells[refOf(c, r)] = String(v); };
    names.forEach((n, c) => { put(c, 0, /^[=']/.test(n) ? `'${n}` : n); s.style[refOf(c, 0)] = this.HEAD; let long = n.length + 2; for (let r = 0; r < rows.length; r++) { const v = rows[r][c]; put(c, r + 1, v); if (looks[c] && Object.keys(looks[c]).length) s.style[refOf(c, r + 1)] = looks[c]; if (r < 300 && v && String(v)[0] !== '=') long = Math.max(long, String(v).length); } s.width[colName(c)] = Math.min(280, Math.max(looks[c]?.nf ? 112 : 72, Math.round(long * 7.4) + 18)); });
    s.frozen = [1, 0]; return s;
  },
  options: t => t.names.map((n, k) => [String(k), n]),
  /** Which column a name is most likely in. */
  col: (t, re, no = null) => t.names.findIndex(n => re.test(n) && !(no && no.test(n))),
  key: s => String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ''),
  need(f, bank) { f.list = f.list && f.listBank === Boolean(bank) ? f.list : this.find(f.book, null, bank); f.listBank = Boolean(bank); if (!f.list) throw new Error(`${f.name} has nothing in it.`); return f.list; },
  /** The number in a cell of a bank's list: 1,200.00 Dr */
  sum(v, shown) { if (typeof v === 'number') return v; const m = /^\(?([-−]?)\s*(?:₹|rs\.?|inr|\$)?\s*([-−]?)([\d,]*\.?\d+)\)?\s*(dr|cr|d|c)?\.?$/i.exec(String(shown).trim()); if (!m) return null; const n = +m[3].replace(/,/g, ''); return (m[1] || m[2] || /^\(/.test(shown) || /^d/i.test(m[4] || '') ? -1 : 1) * n; }
};

ToolKit.add({
  'sheet-tidy': {
    title: 'Clean up a list', sub: 'Repeats, extra spaces, empty rows and mixed-up dates.', takes: 'sheet', many: true, sample: 0, go: 'Clean it up',
    fields: job => [
      { id: 'space', type: 'switch', label: 'Take out extra spaces', value: true }, { id: 'nums', type: 'switch', label: 'Turn numbers kept as words into numbers', value: true }, { id: 'rows', type: 'switch', label: 'Take out empty rows', value: true }, { id: 'twin', type: 'switch', label: 'Take out rows that come twice', value: true },
      { id: 'by', type: 'choose', label: 'A row comes twice when', options: [['', 'Everything in it is the same'], ...(job.files[0] ? SheetList.options(SheetList.need(job.files[0])).map(([v, n]) => [v, `${n} is the same`]) : [])], when: v => v.twin },
      { id: 'case', type: 'pick', label: 'Letters', options: [['', 'As they are'], ['title', 'Each Word'], ['up', 'CAPITALS'], ['low', 'small']] }, { id: 'date', type: 'pick', label: 'Dates', options: [['', 'As they are'], ['date', '23/12/2026'], ['date2', '23 Dec 2026'], ['date3', '2026-12-23']] },
      { id: 'fill', type: 'switch', label: 'Fill empty cells from the one above', hint: 'For lists where a name is written only once.' }
    ],
    clean(f, v) {
      const t = SheetList.need(f), n = { cells: 0, twin: 0, rows: 0, fill: 0 }; let book = { ...f.book, sheets: f.book.sheets.map(s => ({ ...s, cells: { ...s.cells }, style: { ...s.style } })) };
      book.sheets.forEach((s, i) => {
        for (const k in s.cells) {
          const old = s.cells[k]; if (!old || old[0] === '=') continue; let x = old; const [, r] = refAt(k);
          if (v.space) x = x.replace(/[\u200B\uFEFF\u00AD]/g, '').replace(/[\u00A0\t ]+/g, ' ').trim();
          if (v.nums) { const y = x.replace(/^'/, '').trim(), z = y.replace(/^(?:₹|Rs\.?|INR)\s*/i, '').replace(/\/-$/, ''); if ((x[0] === "'" || z !== y) && readNumber(z) !== null && !/^0\d/.test(z) && z.replace(/\D/g, '').length < 12) x = z; }
          if (v.case && !(i === t.i && t.head && r === t.r0) && readNumber(x) === null && SheetDate.read(x) === null) x = v.case === 'up' ? x.toUpperCase() : v.case === 'low' ? x.toLowerCase() : x.toLowerCase().replace(/(^|[\s(.\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
          if (v.date && readNumber(x) === null) { const d = SheetDate.read(x); if (d !== null) { if (s.style[k]?.nf !== v.date) { s.style[k] = { ...(s.style[k] || {}), nf: v.date }; if (x === old) n.cells++; } x = SheetDate.show(d); } }
          if (x !== old) { n.cells++; if (x === '') delete s.cells[k]; else s.cells[k] = x; }
        }
      });
      const s = book.sheets[t.i], body = t.r0 + (t.head ? 1 : 0);
      if (v.fill) for (let c = t.c0; c <= t.c1; c++) { let last = ''; for (let r = body; r <= t.r1; r++) { const k = refOf(c, r), x = s.cells[k]; if (x === undefined || x === '') { if (last && last[0] !== '=' && Array.from({ length: t.c1 - t.c0 + 1 }, (_, q) => s.cells[refOf(t.c0 + q, r)]).some(Boolean)) { s.cells[k] = last; n.fill++; } } else last = x; } }
      const drop = [], had = new Set(), was = SheetCalc.book; SheetCalc.use(book);
      try { for (let r = body; r <= t.r1; r++) { const l = []; for (let c = t.c0; c <= t.c1; c++) l.push(String(SheetCalc.show(refOf(c, r), t.i)).trim().toLowerCase()); if (!l.some(Boolean)) { if (v.rows) { drop.push(r); n.rows++; } continue; } if (v.twin) { const k = v.by === '' || v.by === undefined || !(+v.by in l) ? l.join('\u0001') : l[+v.by]; if (!k) continue; if (had.has(k)) { drop.push(r); n.twin++; } else had.add(k); } } } finally { if (was) SheetCalc.use(was); }
      if (drop.length) {
        if (book.sheets.some(q => Object.values(q.cells).some(x => x[0] === '='))) for (let j = drop.length - 1; j >= 0;) { let a = j; while (a && drop[a - 1] === drop[a] - 1) a--; book = SheetBook.shift(book, t.i, 'r', drop[a], -(j - a + 1)); j = a - 1; }
        else { const gone = new Set(drop), to = new Map(); let m = 0; for (let r = 0; r < SheetCalc.size(s)[1] + 1; r++) if (gone.has(r)) m++; else to.set(r, r - m); const move = o => Object.fromEntries(Object.entries(o).flatMap(([k, x]) => { const [c, r] = refAt(k); return gone.has(r) ? [] : [[refOf(c, to.get(r) ?? r - m), x]]; })); book.sheets[t.i] = { ...s, cells: move(s.cells), style: move(s.style), ...(s.notes && { notes: move(s.notes) }) }; }
      }
      const said = [[n.cells, 'cell cleaned', 'cells cleaned'], [n.twin, 'repeated row taken out', 'repeated rows taken out'], [n.rows, 'empty row taken out', 'empty rows taken out'], [n.fill, 'empty cell filled', 'empty cells filled']].filter(x => x[0]).map(x => `${x[0]} ${x[0] === 1 ? x[1] : x[2]}`).join(', ');
      return { book, said };
    },
    live(job) { const { book, said } = this.clean(job.files[0], job.v); return `<p class="tk-hint">${said ? `${esc(said)}.` : 'Nothing to clean with these settings.'}</p>${SheetStart.see1(book, job.files[0].list.i)}`; },
    async run(files, v) { const out = [], said = []; for (const f of files) { const r = ToolKit.T['sheet-tidy'].clean(f, v); if (r.said) { out.push(FileTools.sheet(`${ToolKit.base(f.name)} (clean)`, r.book)); said.push(files.length > 1 ? `${f.name}: ${r.said}` : r.said); } } return { files: out, note: out.length ? `${said.join('. ')}.` : 'There was nothing to clean.' }; }
  },

  'sheet-split': {
    title: 'Split a spreadsheet', sub: 'One file or tab for each person, class, shop or month.', takes: 'sheet', sample: 0, go: 'Split it',
    fields: job => { const t = SheetList.need(job.files[0]), tabs = job.files[0].book.sheets.length; return [
      { id: 'way', type: 'pick', label: 'Split', options: [['col', 'By what is in a column'], ['rows', 'After so many rows'], ...(tabs > 1 ? [['tabs', 'Each tab by itself']] : [])] },
      { id: 'col', type: 'choose', label: 'Column', options: SheetList.options(t), value: String(Math.max(0, SheetList.col(t, /class|category|kind|status|dept|branch|city|customer|name|shop|group/i))), when: v => v.way === 'col' },
      { id: 'n', type: 'number', label: 'Rows in each', value: 100, min: 1, max: 100000, when: v => v.way === 'rows' }, { id: 'to', type: 'pick', label: 'Into', options: [['files', 'Separate files'], ['tabs', 'Tabs of one file']], when: v => v.way !== 'tabs' }]; },
    parts(f, v) {
      const t = SheetList.need(f), rows = SheetList.rows(f.book, t), out = new Map();
      if (v.way === 'rows') { const n = Math.max(1, Math.floor(+v.n) || 1); rows.forEach((r, i) => { const k = Math.floor(i / n); if (!out.has(k)) out.set(k, { name: `Rows ${k * n + 1} to ${Math.min(rows.length, (k + 1) * n)}`, rows: [] }); out.get(k).rows.push(r.raw); }); }
      else { const c = +v.col, day = rows.length && rows.filter(r => r.v[c] instanceof XDate || SheetDate.read(r.show[c]) !== null).length > rows.length * .7; for (const r of rows) { let name = r.show[c] || 'Empty'; if (day) { const d = r.v[c] instanceof XDate ? r.v[c].n : SheetDate.read(r.show[c]); if (d !== null) name = SheetDate.dress(d, 'date4'); } const k = name.toLowerCase(); if (!out.has(k)) out.set(k, { name, rows: [] }); out.get(k).rows.push(r.raw); } }
      return { t, list: [...out.values()] };
    },
    live(job) { if (job.v.way === 'tabs') return `<p class="tk-hint">${job.files[0].book.sheets.length} files.</p>`; const { list } = this.parts(job.files[0], job.v); return `<p class="tk-hint">${list.length} part${list.length === 1 ? '' : 's'}: ${esc(list.slice(0, 6).map(p => `${p.name} (${p.rows.length})`).join(', '))}${list.length > 6 ? ' and more' : ''}</p>`; },
    async run([f], v) {
      const base = ToolKit.base(f.name);
      if (v.way === 'tabs') return f.book.sheets.map((s, i) => { const was = SheetCalc.book; SheetCalc.use(f.book); const cells = {}; try { for (const k in s.cells) cells[k] = s.cells[k][0] === '=' && (s.cells[k].includes('!') || f.book.names) ? SheetList.still(k, i) : s.cells[k]; } finally { if (was) SheetCalc.use(was); } return FileTools.sheet(`${base} ${s.name}`, { sheets: [{ ...s, cells, off: undefined }], at: 0 }); });
      const { t, list } = ToolKit.T['sheet-split'].parts(f, v); if (list.length < 2) return { files: [], note: 'Everything would go in one part. Choose another column or fewer rows.' };
      if (list.length > (v.to === 'tabs' ? 150 : 200)) return { files: [], note: `That would make ${list.length} parts. Choose a column where the same words come again.` };
      const used = new Set(), looks = SheetList.looks(t), tabs = list.map(p => SheetList.tab(FileTools.sheetName(p.name, used), t.names, p.rows, looks));
      return v.to === 'tabs' ? [FileTools.sheet(`${base} (split)`, { sheets: tabs, at: 0 })] : tabs.map(s => FileTools.sheet(`${base} ${s.name}`, { sheets: [s], at: 0 }));
    }
  },

  'sheet-summary': {
    title: 'Summary table', sub: 'Totals for each name, kind or month, with a chart.', takes: 'sheet', sample: 0, go: 'Make the summary',
    fields: job => { const f = job.files[0], t = SheetList.need(f), o = SheetList.options(t), g = SheetSummary.guess(f.book, t.i, t); return [{ id: 'row', type: 'choose', label: 'One line for each', options: o, value: String(g.row - t.c0) }, { id: 'col', type: 'choose', label: 'Across the top', options: [['', 'Nothing'], ...o] }, { id: 'how', type: 'choose', label: 'Work out', options: SheetSummary.HOW, value: g.how }, { id: 'val', type: 'choose', label: 'Of', options: o, value: String(g.val - t.c0), when: v => v.how !== 'count' }]; },
    build(f, v) { const t = SheetList.need(f); if (v.col !== '' && v.col === v.row) throw new Error('Choose two different columns.'); const s = SheetSummary.make(f.book, t.i, { ...t, total: t.total }, { row: t.c0 + +v.row, col: v.col === '' ? null : t.c0 + +v.col, how: v.how, val: t.c0 + +v.val, chart: true }); return { ...f.book, sheets: [...f.book.sheets, s], at: f.book.sheets.length }; },
    live(job) { try { const b = this.build(job.files[0], job.v); return SheetStart.see1(b, b.at); } catch (e) { return `<p class="tk-hint">${esc(e.message)}</p>`; } },
    async run([f], v) { return { files: [FileTools.sheet(`${ToolKit.base(f.name)} (summary)`, ToolKit.T['sheet-summary'].build(f, v))], note: 'The summary is on a tab of its own and changes when the list changes.' }; }
  },

  'sheet-match': {
    title: 'Match two lists', sub: 'What is in both, what is missing, and details brought across.', takes: 'sheet', two: ['Choose the first list', 'Now the second list'], many: true, min: 2, sample: 0, go: 'Match them',
    fields: job => { const [a, b] = job.files.map(f => SheetList.need(f)), g = ToolKit.T['sheet-match'].guess(job.files); return [{ id: 'a', type: 'choose', label: `Match by, in ${job.files[0].name}`, options: SheetList.options(a), value: String(g[0]) }, { id: 'b', type: 'choose', label: `And in ${job.files[1].name}`, options: SheetList.options(b), value: String(g[1]) }]; },
    /** The two columns with most in common. */
    guess(files) { const [A, B] = files.map(f => { const t = SheetList.need(f), rows = SheetList.rows(f.book, t).slice(0, 400); return t.names.map((n, c) => [SheetList.key(n), new Set(rows.map(r => SheetList.key(r.show[c])).filter(Boolean))]); }); let best = [0, 0], top = -1; A.forEach(([n, x], i) => B.forEach(([m, y], j) => { let same = 0; for (const k of x) if (y.has(k)) same++; const z = same / Math.max(1, Math.min(x.size, y.size)) * Math.min(1, x.size / 3) + (n === m ? .4 : 0); if (z > top) { top = z; best = [i, j]; } })); return best; },
    match(files, v) {
      const [a, b] = files.map(f => { const t = SheetList.need(f); return { t, rows: SheetList.rows(f.book, t), looks: SheetList.looks(t) }; }), ka = +v.a, kb = +v.b, by = new Map(); for (const r of b.rows) { const k = SheetList.key(r.show[kb]); if (k && !by.has(k)) by.set(k, r); }
      const seen = new Set(), both = [], onlyA = []; for (const r of a.rows) { const k = SheetList.key(r.show[ka]), m = k && by.get(k); if (m) { seen.add(k); both.push([r, m]); } else onlyA.push(r); }
      const onlyB = b.rows.filter(r => !seen.has(SheetList.key(r.show[kb]))), more = b.t.names.map((n, i) => i).filter(i => i !== kb), low = new Set(a.t.names.map(n => n.toLowerCase())), names = more.map(i => low.has(b.t.names[i].toLowerCase()) ? `${b.t.names[i]} (second)` : b.t.names[i]);
      return { a, b, both, onlyA, onlyB, more, names };
    },
    live(job) { const m = this.match(job.files, job.v), [x, y] = job.files.map(f => ToolKit.base(f.name)); return `<div class="tk-sums"><div><b>${m.both.length}</b><span>In both</span></div><div><b>${m.onlyA.length}</b><span>Only in ${esc(x)}</span></div><div><b>${m.onlyB.length}</b><span>Only in ${esc(y)}</span></div></div>`; },
    async run(files, v) {
      const m = ToolKit.T['sheet-match'].match(files, v), { a, b } = m; if (!m.both.length) return { files: [], note: 'Nothing is the same in those two columns. Choose others.' };
      const put = (n, names, rows, looks) => SheetList.tab(n, names, rows, looks), sheets = [put('In both', [...a.t.names, ...m.names], m.both.map(([r, q]) => [...r.raw, ...m.more.map(i => q.raw[i])]), [...a.looks, ...m.more.map(i => b.looks[i])]), put('Only in first', a.t.names, m.onlyA.map(r => r.raw), a.looks), put('Only in second', b.t.names, m.onlyB.map(r => r.raw), b.looks)];
      return { files: [FileTools.sheet(`${ToolKit.base(files[0].name)} matched`, { sheets, at: 0 })], note: `${m.both.length} in both, ${m.onlyA.length} only in the first, ${m.onlyB.length} only in the second. Capital letters and spaces made no difference.` };
    }
  },

  'sheet-bank': {
    title: 'Where the money went', sub: 'A bank statement, put into kinds and added up.', takes: 'sheet', sample: 0, go: 'Add it up',
    KINDS: [['Food', /swiggy|zomato|restaurant|cafe|coffee|bakery|dhaba|pizza|burger|kfc|mcdonald|domino|starbucks|biryani|tiffin|eatsure/], ['Groceries', /bigbasket|blinkit|zepto|instamart|dmart|d mart|grocer|kirana|supermarket|super market|provision|vegetable|milk|dairy|reliance fresh|ratnadeep|more retail|jiomart/], ['Travel', /uber|ola\b|rapido|irctc|railway|metro|redbus|makemytrip|goibibo|indigo|air india|airline|bus\b|cab\b|taxi|fastag|toll|parking/], ['Fuel', /petrol|diesel|fuel|hpcl|bpcl|iocl|indian ?oil|bharat petroleum|hindustan petroleum|shell\b/], ['Bills', /electric|power|water|gas\b|broadband|internet|airtel|jio\b|vodafone|bsnl|recharge|dth|postpaid|prepaid|tsspdcl|apspdcl|bescom|bill/], ['Rent', /\brent\b|landlord|maintenance|society/], ['Health', /pharm|medic|hospital|clinic|doctor|apollo|1mg|netmeds|diagnos|dental/], ['Shopping', /amazon|flipkart|myntra|ajio|meesho|nykaa|shop|store|mall|retail|lifestyle|croma|decathlon|ikea/], ['Fun', /netflix|spotify|hotstar|prime video|cinema|movie|bookmyshow|pvr|inox|youtube|game/], ['School', /school|college|tuition|fees?\b|university|course|udemy|exam/], ['Loan and EMI', /\bemi\b|loan|finance|bajaj|nach|ecs\b/], ['Insurance and savings', /insur|\blic\b|premium|mutual|sip\b|zerodha|groww|ppf|nps|deposit|\bfd\b|\brd\b/], ['Cash taken out', /\batm\b|cash w|withdrawal|\bnwd\b|\batw\b/], ['Bank charges', /charge|penalty|\bgst\b|annual fee|\bamc\b/]],
    IN: [['Salary', /salary|payroll|wages/], ['Interest', /interest|int\.? ?(pd|cr)/], ['Money back', /refund|cashback|reversal|\brev\b/]],
    kind(words, out) { const w = words.toLowerCase().replace(/[^a-z0-9.]+/g, ' '); for (const [k, re] of out ? this.KINDS : this.IN) if (re.test(w)) return k; return out ? 'Other' : 'Money received'; },
    read(f) {
      const t = SheetList.need(f, true), C = SheetList.col, rows = SheetList.rows(f.book, t), num = c => rows.filter(r => SheetList.sum(r.v[c], r.show[c]) !== null).length;
      let day = C(t, /date|दिनांक|తేదీ/i, /value/i); if (day < 0) day = C(t, /date/i); let what = C(t, /narration|descri|particular|detail|remark/i); if (what < 0) { let long = -1; t.names.forEach((_, c) => { const n = rows.slice(0, 100).reduce((a, r) => a + (SheetList.sum(r.v[c], r.show[c]) === null ? r.show[c].length : 0), 0); if (c !== day && n > long) { long = n; what = c; } }); }
      const out = C(t, /debit|withdraw|paid out|money out|spent|\bdr\b/i, /balance|date/i), inn = C(t, /credit|deposit|paid in|money in|received|\bcr\b/i, /balance|date/i); let amt = out < 0 && inn < 0 ? C(t, /amount|amt|value|₹|rs/i, /balance|date/i) : -1; if (out < 0 && inn < 0 && amt < 0) amt = t.names.findIndex((_, c) => c !== day && num(c) > rows.length * .7);
      if (day < 0 || what < 0 || (out < 0 && inn < 0 && amt < 0)) throw new Error('This does not look like a bank statement: it needs a date, details and an amount in columns.');
      const kind = C(t, /type|dr\/?cr|cr\/?dr/i), list = [];
      for (const r of rows) { const d = r.v[day] instanceof XDate ? Math.floor(r.v[day].n) : SheetDate.read(r.show[day].replace(/\s+\d{1,2}:.*$/, '')); if (d === null) { if (list.length && r.show.filter(Boolean).length === 1 && r.show[what]) list[list.length - 1].what += ` ${r.show[what]}`; continue; } let o = 0, i = 0; if (amt >= 0) { const n = SheetList.sum(r.v[amt], r.show[amt]); if (n === null) continue; const minus = n < 0 || (kind >= 0 && /^\s*(d|debit|dr|withdraw)/i.test(r.show[kind])); if (minus) o = Math.abs(n); else i = n; } else { o = out < 0 ? 0 : Math.abs(SheetList.sum(r.v[out], r.show[out]) || 0); i = inn < 0 ? 0 : Math.abs(SheetList.sum(r.v[inn], r.show[inn]) || 0); } if (o || i) list.push({ d, what: r.show[what].replace(/\s+/g, ' '), o, i }); }
      if (!list.length) throw new Error('No payments were found in this file.'); for (const x of list) x.kind = this.kind(x.what, x.o > 0); return list;
    },
    live(job) {
      let l; try { l = this.read(job.files[0]); } catch (e) { return `<p class="tk-hint">${esc(e.message)}</p>`; }
      const by = new Map(); let o = 0, i = 0; for (const x of l) { o += x.o; i += x.i; if (x.o) by.set(x.kind, (by.get(x.kind) || 0) + x.o); } const list = [...by].sort((a, b) => b[1] - a[1]), f = n => Math.round(n).toLocaleString('en-IN');
      return `<div class="tk-sums"><div><b>${f(o)}</b><span>Went out</span></div><div><b>${f(i)}</b><span>Came in</span></div><div><b>${l.length}</b><span>Payments</span></div></div><div class="tk-bars">${list.slice(0, 8).map(([k, n]) => `<div><span>${esc(k)}</span><i style="--w:${(n / list[0][1] * 100).toFixed(1)}%"></i><b>${f(n)}</b></div>`).join('')}</div>`;
    },
    fields: () => [{ type: 'note', label: 'The kinds are guessed from the words. Change any of them in the sheet and the totals follow. For a PDF statement, use PDF to Excel first.' }],
    async run([f]) {
      const l = ToolKit.T['sheet-bank'].read(f), s = SheetList.tab('Payments', ['Date', 'Details', 'Kind', 'Went out', 'Came in'], l.map(x => [SheetDate.show(x.d), /^[=']/.test(x.what) ? `'${x.what}` : x.what, x.kind, x.o || '', x.i || '']), [{ nf: 'date2' }, {}, {}, { nf: '₹' }, { nf: '₹' }]);
      s.checks = [{ on: `C2:C${l.length + 200}`, k: 'list', v: [...new Set([...ToolKit.T['sheet-bank'].KINDS.map(k => k[0]), 'Other', ...ToolKit.T['sheet-bank'].IN.map(k => k[0]), 'Money received'])] }]; s.width.B = 280; s.width.C = 150;
      const t = { c0: 0, c1: 4, r0: 0, r1: l.length, total: 0, head: true }, one = { sheets: [s], at: 0 }, a = SheetSummary.make(one, 0, t, { row: 2, col: null, how: 'sum', val: 3, chart: true, most: true }); a.name = 'By kind'; a.cells.A1 = 'Where the money went'; const b = SheetSummary.make(one, 0, t, { row: 0, col: null, how: 'sum', val: 3, chart: true }); b.name = 'By month'; b.cells.A1 = 'What went out each month';
      return { files: [FileTools.sheet(`${ToolKit.base(f.name)} (added up)`, { sheets: [a, b, s], at: 0 })], note: `${l.length} payments. Check the kinds on the Payments tab: they were guessed from the words.` };
    }
  },

  'sheet-loan': {
    title: 'Loan plan', sub: 'Every instalment to the last, and what paying extra saves.', takes: 'none', sample: 0, go: 'Make the plan',
    fields: [{ id: 'sum', type: 'number', label: 'Loan', value: 500000, min: 1, step: 'any' }, { id: 'rate', type: 'number', label: 'Interest in a year, %', value: 9, min: 0, max: 60, step: 'any' }, { id: 'years', type: 'number', label: 'Years', value: 5, min: 1, max: 40, step: 'any' }, { id: 'extra', type: 'number', label: 'Extra paid each month', value: 0, min: 0, step: 'any' }, { id: 'from', type: 'text', label: 'First instalment on', value: '' , placeholder: '05/01/2027' }],
    plan({ sum, rate, years, extra }) { const n = Math.max(1, Math.min(480, Math.round(years * 12))), r = rate / 1200, emi = r ? sum * r / (1 - (1 + r) ** -n) : sum / n, go = more => { let left = sum, m = 0, i = 0; while (left > .005 && m < 600) { const a = left * r; i += a; left -= Math.min(left, emi - a + more); m++; } return [m, i]; }; return { n, r, emi, plain: go(0), more: go(extra) }; },
    live(job) { const v = job.v; if (!(v.sum > 0) || !(v.years > 0) || !(v.rate >= 0)) return ''; const p = this.plan(v), f = n => Math.round(n).toLocaleString('en-IN'); return `<div class="tk-sums"><div><b>${f(p.emi)}</b><span>Each month</span></div><div><b>${f(p.more[1])}</b><span>Interest in all</span></div><div><b>${p.more[0]}</b><span>Instalments</span></div></div>${v.extra > 0 ? `<p class="tk-hint">Paying ${f(v.extra)} more each month ends it ${p.plain[0] - p.more[0]} months sooner and saves ${f(p.plain[1] - p.more[1])}.</p>` : ''}`; },
    async run(_, v) {
      if (!(v.sum > 0) || !(v.years > 0) || !(v.rate >= 0)) throw new Error('Fill in the loan, the interest and the years.'); const day = v.from ? SheetDate.read(v.from) : SheetStart.today() + 30; if (day === null) throw new Error('Write the date like 05/01/2027.');
      const p = ToolKit.T['sheet-loan'].plan(v), s = SheetBook.blank('Loan plan'), box = { bg: '#FFF1B8', bd: 'trbl', b: 1 }, H = 8, put = (k, x, st) => { s.cells[k] = String(x); if (st) s.style[k] = st; };
      [['Loan', v.sum, { ...box, nf: '₹' }], ['Interest in a year', `${v.rate}%`, { ...box, nf: 'pct', dp: 2 }], ['Months', p.n, box], ['Extra each month', v.extra || 0, { ...box, nf: '₹' }], ['First instalment on', SheetDate.show(day), { ...box, nf: 'date2' }]].forEach(([a, b, st], i) => { put(`A${i + 1}`, a); put(`C${i + 1}`, b, st); });
      const big = { b: 1, bg: '#CFEFE6', bd: 'trbl', nf: '₹' }, last = H + p.n; [['Each month', '=IF(C2=0,C1/C3,PMT(C2/12,C3,-C1))'], ['Interest in all', `=SUM(E${H + 1}:E${last})`], ['Paid in all', `=SUM(D${H + 1}:D${last})+SUM(G${H + 1}:G${last})`]].forEach(([a, f], i) => { put(`E${i + 1}`, a); put(`G${i + 1}`, f, big); }); put('E4', 'Ends on'); put('G4', `=IFERROR(XLOOKUP(TRUE,H${H + 1}:H${last}<0.01,B${H + 1}:B${last}),"")`, { ...big, nf: 'date2' });
      ['No.', 'Date', 'Loan before', 'Instalment', 'Interest in it', 'Loan in it', 'Extra', 'Loan after'].forEach((n, c) => put(refOf(c, H - 1), n, { ...SheetList.HEAD, ...(c > 1 && { al: 'r' }) }));
      for (let k = 0; k < p.n; k++) { const r = H + 1 + k, m = { nf: '₹' }, before = k ? `H${r - 1}` : '$C$1'; put(`A${r}`, k + 1); put(`B${r}`, `=EDATE($C$5,A${r}-1)`, { nf: 'date2' }); put(`C${r}`, `=${before}`, m); put(`E${r}`, `=C${r}*$C$2/12`, m); put(`D${r}`, `=MIN($G$1,C${r}+E${r})`, m); put(`F${r}`, `=D${r}-E${r}`, m); put(`G${r}`, `=MIN($C$4,C${r}-F${r})`, m); put(`H${r}`, `=ROUND(C${r}-F${r}-G${r},6)`, m); }
      s.width = { A: 52, B: 104, C: 118, D: 112, E: 112, F: 112, G: 118, H: 118 }; s.frozen = [H, 0]; s.rules = [{ on: `A${H + 1}:H${last}`, k: 'f', a: `=$C${H + 1}<0.01`, c: '#B8C6C3' }];
      const y = SheetBook.blank('Year by year'), Y = Math.ceil(p.n / 12); ['Year', 'Loan paid back', 'Interest', 'Loan left'].forEach((n, c) => { y.cells[refOf(c, 0)] = n; y.style[refOf(c, 0)] = { ...SheetList.HEAD, ...(c && { al: 'r' }) }; });
      for (let k = 0; k < Y; k++) { const r = k + 2, a = H + 1 + k * 12, z = Math.min(last, a + 11), L = `'Loan plan'!`; Object.assign(y.cells, { [`A${r}`]: `Year ${k + 1}`, [`B${r}`]: `=SUM(${L}F${a}:G${z})`, [`C${r}`]: `=SUM(${L}E${a}:E${z})`, [`D${r}`]: `=${L}H${z}` }); for (const c of 'BCD') y.style[c + r] = { nf: '₹' }; } y.width = { A: 80, B: 130, C: 120, D: 130 }; y.frozen = [1, 0]; y.charts = [{ on: `A1:C${Y + 1}`, k: 'stack', t: 'What each year pays for', at: 'F1', w: 380, h: 260, u: '₹', p: 'teal', v: 0 }];
      return { files: [FileTools.sheet('Loan plan', { sheets: [s, y], at: 0 })], note: 'Change the yellow boxes and every instalment is worked out again. Your bank may round a little differently.' };
    }
  },

  'sheet-bills': {
    title: 'Split bills', sub: 'Who paid, who owes, and the fewest payments to settle.', takes: 'none', sample: 0, go: 'Make the sheet',
    fields: [{ id: 'paid', type: 'area', label: 'Who paid what, one on each line', rows: 6, placeholder: 'Asha 1200 dinner\nRavi 800 petrol\nMeena 450 tickets only Meena, Asha' }, { id: 'also', type: 'text', label: 'Others who share but paid nothing', placeholder: 'Kiran, John' }, { type: 'note', label: 'Everything is shared equally by everyone. End a line with “only” and names to share it among those.' }],
    work(v) {
      const names = new Map(), who = t => { const k = t.trim().replace(/\s+/g, ' '), l = k.toLowerCase(); if (!k) return null; if (!names.has(l)) names.set(l, k); return l; }, list = [], bad = [];
      for (const line of (v.paid || '').split('\n')) { if (!line.trim()) continue; const m = /^\s*(\D+?)\s*(?:\b(?:paid|gave|spent)\b\s*)?[:=-]?\s*(?:₹|rs\.?|\$|€|£)?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/-)?\s*(.*)$/i.exec(line); if (!m) { bad.push(line.trim()); continue; } const o = /^(.*?)(?:\bonly\b|\bshared by\b)\s*(?:for\s+)?(.+)$/i.exec(m[3]); list.push({ who: who(m[1]), n: +m[2].replace(/,/g, ''), what: (o ? o[1] : m[3]).replace(/^for\s+/i, '').trim(), only: o ? o[2].split(/,|\band\b|&/i).map(who).filter(Boolean) : null }); }
      for (const n of (v.also || '').split(/,|\band\b/i)) who(n);
      const all = [...names.keys()], paid = new Map(all.map(k => [k, 0])), owes = new Map(all.map(k => [k, 0])); for (const x of list) { paid.set(x.who, paid.get(x.who) + x.n); const l = x.only || all; for (const k of l) owes.set(k, owes.get(k) + x.n / l.length); }
      const left = all.map(k => [k, Math.round((paid.get(k) - owes.get(k)) * 100)]), give = left.filter(x => x[1] < 0).sort((a, b) => a[1] - b[1]), take = left.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), pay = [];
      for (let i = 0, j = 0; i < give.length && j < take.length;) { const n = Math.min(-give[i][1], take[j][1]); if (n > 0) pay.push([give[i][0], take[j][0], n / 100]); give[i][1] += n; take[j][1] -= n; if (give[i][1] >= 0) i++; if (take[j][1] <= 0) j++; }
      return { names, all, list, bad, paid, owes, pay: pay.filter(p => p[2] >= .01) };
    },
    live(job) { const w = this.work(job.v), f = n => (+n.toFixed(2)).toLocaleString('en-IN'); if (!w.list.length) return w.bad.length ? `<p class="tk-hint">Each line needs a name and an amount.</p>` : ''; return `${w.bad.length ? `<p class="tk-hint">Not understood: ${esc(w.bad.slice(0, 3).join('; '))}</p>` : ''}<p class="tk-hint">${f(w.list.reduce((a, x) => a + x.n, 0))} in all, shared by ${w.all.length}.</p><div class="tk-pays">${w.pay.map(([a, b, n]) => `<div><span><b>${esc(w.names.get(a))}</b> pays <b>${esc(w.names.get(b))}</b></span><strong>${f(n)}</strong></div>`).join('') || '<div><span>Nobody owes anything.</span></div>'}</div>`; },
    async run(_, v) {
      const w = ToolKit.T['sheet-bills'].work(v); if (!w.list.length) throw new Error('Write who paid what first, like: Asha 1200 dinner'); if (w.all.length < 2) throw new Error('Add at least one more person to share with.'); const N = k => w.names.get(k), L = w.list.length + 1, m = { nf: 'num', dp: 2 }, safe = t => /^[=']/.test(t) ? `'${t}` : t;
      const pay = SheetList.tab('Who pays whom', ['From', 'To', 'Amount', 'Done'], w.pay.map(([a, b, n]) => [N(a), N(b), n, 'FALSE']), [{}, {}, m, {}]); pay.checks = [{ on: `D2:D${Math.max(2, w.pay.length + 1)}`, k: 'tick' }]; if (!w.pay.length) pay.cells.A2 = 'Nobody owes anything';
      const each = SheetList.tab('Each person', ['Name', 'Paid', 'Share', 'Gets back or owes'], w.all.map((k, i) => [N(k), `=SUMIF('What was spent'!A2:A${L},A${i + 2},'What was spent'!C2:C${L})`, +w.owes.get(k).toFixed(2), `=B${i + 2}-C${i + 2}`]), [{}, m, m, m]); each.rules = [{ on: `D2:D${w.all.length + 1}`, k: 'lt', a: '0', c: '#A31515' }];
      const spent = SheetList.tab('What was spent', ['Who paid', 'For', 'Amount', 'Shared by'], w.list.map(x => [N(x.who), safe(x.what), x.n, x.only ? x.only.map(N).join(', ') : 'Everyone']), [{}, {}, m, {}]);
      return { files: [FileTools.sheet('Shared bills', { sheets: [pay, each, spent], at: 0 })], note: w.pay.map(([a, b, n]) => `${N(a)} pays ${N(b)} ${(+n.toFixed(2)).toLocaleString('en-IN')}`).join('. ') + (w.pay.length ? '.' : 'Nobody owes anything.') };
    }
  },

  'sheet-form': { title: 'Fill as a form', sub: 'A list filled in one row at a time, with big boxes.', takes: 'sheet', open: async () => { const id = await SheetStart.pick(); if (!id) return; await Editor.open('sheet', id); const e = Editor.active; if (!e?.block) return; const t = SheetList.find(e.book, e.book.at); if (!t?.head || t.r1 <= t.r0) return toast('Write headings in the first row, then use this again'); e.select(t.c0, t.r0 + 1); SheetForm.open(e); } },
  'sheet-khata': { title: 'Customer ledger', takes: 'sheet', open: () => SheetStart.go('customer-ledger') },
  'sheet-marks': { title: 'Marks and grades', takes: 'sheet', open: () => SheetStart.go('marks-and-grades') },
  'sheet-attend': { title: 'Attendance', takes: 'sheet', open: () => SheetStart.go('attendance-for-a-month') }
});
