/* Fylunor — spreadsheet editor with a real formula engine.
 *
 * Cells are stored raw (`{ A1: "=SUM(B1:B9)" }`) and evaluated on demand with
 * memoisation and cycle detection, so there is no dependency graph to keep in
 * sync — a cell is only ever as stale as the render that reads it.
 */

const COLS = 14, ROWS = 60;
const colName = i => {
  let s = '';
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
  return s;
};
const colIndex = name => [...name].reduce((a, c) => a * 26 + (c.charCodeAt(0) - 64), 0) - 1;

/* ---------- formula engine ---------- */
const SheetCalc = {
  data: {},
  memo: null,
  visiting: null,

  raw(ref) { return this.data[ref] ?? ''; },

  /** Computed value of a cell: number, string, or an #ERROR string. */
  value(ref) {
    if (this.memo.has(ref)) return this.memo.get(ref);
    if (this.visiting.has(ref)) return '#CYCLE';
    this.visiting.add(ref);

    let out;
    const raw = String(this.raw(ref)).trim();
    if (raw.startsWith('=')) {
      try { out = this.evaluate(raw.slice(1)); }
      catch (err) { out = err?.cycle ? '#CYCLE' : '#ERROR'; }
    } else if (raw === '') {
      out = '';
    } else {
      const n = Number(raw.replace(/,/g, ''));
      out = raw !== '' && !Number.isNaN(n) ? n : raw;
    }

    this.visiting.delete(ref);
    this.memo.set(ref, out);
    return out;
  },

  num(ref) { const v = this.value(ref); return typeof v === 'number' ? v : (Number(v) || 0); },

  expandRange(a, b) {
    const [, ac, ar] = a.match(/^([A-Z]+)(\d+)$/);
    const [, bc, br] = b.match(/^([A-Z]+)(\d+)$/);
    const c0 = Math.min(colIndex(ac), colIndex(bc)), c1 = Math.max(colIndex(ac), colIndex(bc));
    const r0 = Math.min(+ar, +br), r1 = Math.max(+ar, +br);
    const refs = [];
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) refs.push(colName(c) + r);
    return refs;
  },

  evaluate(expr) {
    // Ranges first: SUM(A1:A9) -> SUM([1,2,3])
    let js = expr.replace(/([A-Z]+\d+):([A-Z]+\d+)/g, (_, a, b) =>
      '[' + this.expandRange(a, b).map(r => this.num(r)).join(',') + ']');

    // Then bare cell references, but not function names
    js = js.replace(/\b([A-Z]+\d+)\b/g, (_, ref) => {
      const v = this.value(ref);
      if (v === '#CYCLE') { const e = new Error('cycle'); e.cycle = true; throw e; }
      return typeof v === 'number' ? String(v) : JSON.stringify(v ?? '');
    });

    // Operators Excel users expect but JS spells differently
    js = js.replace(/<>/g, '!==').replace(/(?<![<>!=])=(?!=)/g, '===');

    // Only allow the shapes we intend to run
    if (!/^[\s0-9+\-*/%().,<>=!&|'"\[\]A-Za-z_]*$/.test(js)) throw new Error('bad expr');
    const called = [...js.matchAll(/([A-Za-z_]\w*)\s*\(/g)].map(m => m[1].toUpperCase());
    if (called.some(f => !(f in SHEET_FN))) throw new Error('unknown fn');
    if (/\b(?:window|document|this|globalThis|Function|eval|constructor|import|fetch)\b/.test(js)) throw new Error('blocked');

    const names = Object.keys(SHEET_FN);
    const fn = new Function(...names, `"use strict"; return (${js.replace(/([A-Za-z_]\w*)\s*\(/g, (m, n) => (n.toUpperCase() in SHEET_FN ? n.toUpperCase() + '(' : m))});`);
    const out = fn(...names.map(n => SHEET_FN[n]));
    return typeof out === 'number' && !Number.isFinite(out) ? '#DIV/0' : out;
  },

  recalc() { this.memo = new Map(); this.visiting = new Set(); }
};

const flat = args => args.flat(Infinity).map(v => (typeof v === 'number' ? v : Number(v))).filter(v => !Number.isNaN(v));

const SHEET_FN = {
  SUM: (...a) => flat(a).reduce((x, y) => x + y, 0),
  AVERAGE: (...a) => { const f = flat(a); return f.length ? f.reduce((x, y) => x + y, 0) / f.length : 0; },
  AVG: (...a) => SHEET_FN.AVERAGE(...a),
  MIN: (...a) => { const f = flat(a); return f.length ? Math.min(...f) : 0; },
  MAX: (...a) => { const f = flat(a); return f.length ? Math.max(...f) : 0; },
  COUNT: (...a) => flat(a).length,
  ROUND: (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d,
  ABS: n => Math.abs(n),
  SQRT: n => Math.sqrt(n),
  POWER: (n, p) => n ** p,
  IF: (c, t, f = '') => (c ? t : f),
  AND: (...a) => a.flat(Infinity).every(Boolean),
  OR: (...a) => a.flat(Infinity).some(Boolean),
  NOT: v => !v,
  CONCAT: (...a) => a.flat(Infinity).join(''),
  LEN: s => String(s ?? '').length,
  UPPER: s => String(s ?? '').toUpperCase(),
  LOWER: s => String(s ?? '').toLowerCase(),
  TODAY: () => new Date().toLocaleDateString()
};

/* ---------- editor ---------- */
EDITORS.sheet = () => ({
  title: 'Spreadsheet',
  ext: 'csv',
  mime: 'text/csv',
  sel: 'A1',
  host: null,

  toolbar() {
    return `
      <div class="etool-group sheet-formula">
        <span class="sheet-ref" id="sheet-ref">A1</span>
        <input class="sheet-input" id="sheet-formula" placeholder="Value or =SUM(A1:A9)" aria-label="Formula bar">
      </div>
      <div class="etool-group">
        <button class="etool" data-sheet="csv-in" title="Import CSV">${icon('i-csv')}</button>
        <button class="etool" data-sheet="csv-out" title="Export CSV">${icon('i-import')}</button>
        <button class="etool" data-sheet="clear" title="Clear cell">⌫</button>
        <button class="etool" data-sheet="fns" title="Functions">ƒx</button>
      </div>`;
  },

  async mount(host, rec, content) {
    this.host = host;
    SheetCalc.data = {};
    const text = typeof content === 'string' ? content : (content ? await content.text() : '');
    if (text) this.fromCsv(text, rec.props?.formulas);

    // NB: not class="sheet" — that is the bottom-sheet overlay's class
    host.innerHTML = `<div class="sheet-wrap"><table class="sheetgrid" id="sheet-table"></table></div>`;
    this.render();

    this.onClick = e => {
      const td = e.target.closest('td[data-ref]');
      if (td) return this.select(td.dataset.ref);
      const tool = e.target.closest('[data-sheet]');
      if (tool && $('#editor-tools').contains(tool)) this.tool(tool.dataset.sheet);
    };
    document.addEventListener('click', this.onClick);

    this.onDbl = e => { const td = e.target.closest('td[data-ref]'); if (td) $('#sheet-formula').focus(); };
    host.addEventListener('dblclick', this.onDbl);

    const bar = $('#sheet-formula');
    this.onBar = e => {
      if (e.key === 'Enter') { this.commit(bar.value); this.move(0, 1); e.preventDefault(); }
      else if (e.key === 'Escape') { bar.value = SheetCalc.raw(this.sel); this.host.focus(); }
    };
    bar.addEventListener('keydown', this.onBar);
    this.onBarBlur = () => this.commit(bar.value);
    bar.addEventListener('blur', this.onBarBlur);

    this.onKey = e => {
      if (App.screen !== 'editor' || document.activeElement === bar) return;
      if (e.target.closest('input, textarea, [contenteditable]')) return;
      const map = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Tab: [1, 0], Enter: [0, 1] };
      if (map[e.key]) { e.preventDefault(); this.move(...map[e.key]); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.commit(''); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { bar.value = e.key; bar.focus(); e.preventDefault(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); Editor.save({ quiet: false }); }
    };
    document.addEventListener('keydown', this.onKey);

    this.select('A1');
  },

  render() {
    SheetCalc.recalc();
    let html = '<thead><tr><th class="corner"></th>';
    for (let c = 0; c < COLS; c++) html += `<th>${colName(c)}</th>`;
    html += '</tr></thead><tbody>';
    for (let r = 1; r <= ROWS; r++) {
      html += `<tr><th class="rowhead">${r}</th>`;
      for (let c = 0; c < COLS; c++) {
        const ref = colName(c) + r;
        const v = SheetCalc.value(ref);
        const cls = typeof v === 'number' ? ' class="num"' : (String(v).startsWith('#') && v !== '' ? ' class="err"' : '');
        html += `<td data-ref="${ref}"${cls}>${esc(fmt(v))}</td>`;
      }
      html += '</tr>';
    }
    $('#sheet-table').innerHTML = html + '</tbody>';
    this.paint();
  },

  paint() {
    $$('#sheet-table td.on').forEach(td => td.classList.remove('on'));
    const td = $(`#sheet-table td[data-ref="${this.sel}"]`);
    if (td) { td.classList.add('on'); td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  },

  select(ref) {
    this.sel = ref;
    $('#sheet-ref').textContent = ref;
    $('#sheet-formula').value = SheetCalc.raw(ref);
    this.paint();
  },

  move(dx, dy) {
    const [, c, r] = this.sel.match(/^([A-Z]+)(\d+)$/);
    const nc = Math.min(COLS - 1, Math.max(0, colIndex(c) + dx));
    const nr = Math.min(ROWS, Math.max(1, +r + dy));
    this.select(colName(nc) + nr);
  },

  commit(value) {
    const cur = SheetCalc.raw(this.sel);
    if (String(value) === String(cur)) return;
    if (value === '') delete SheetCalc.data[this.sel];
    else SheetCalc.data[this.sel] = value;
    this.render();
    Editor.markDirty();
  },

  tool(id) {
    if (id === 'clear') { $('#sheet-formula').value = ''; this.commit(''); }
    if (id === 'csv-out') { downloadBlob(new Blob([this.toCsv()], { type: 'text/csv' }), 'sheet.csv'); toast('CSV exported'); }
    if (id === 'csv-in') this.importCsv();
    if (id === 'fns') Sheet.open(`
      <h2 id="sheet-title">Functions</h2>
      <p class="sheet-sub">Type them in the formula bar, starting with =</p>
      <div class="card" style="margin-top:var(--s5);padding:var(--s4) var(--s5)">
        ${Object.keys(SHEET_FN).map(f => `<div class="opt-row"><code class="t">${f}()</code></div>`).join('')}
      </div>
      <p class="tiny" style="margin-top:var(--s4)">Ranges work too: <code>=SUM(A1:A20)</code>, <code>=IF(A1&gt;10,"high","low")</code></p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  importCsv() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv,text/plain';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      this.fromCsv(await f.text());
      this.render();
      this.select(this.sel);
      Editor.markDirty();
      toast(`Imported ${f.name}`);
    };
    input.click();
  },

  /* CSV round-trip. Formulas are preserved out-of-band in props so exporting a
     sheet gives plain values, while reopening it in Fylunor keeps the formulas. */
  fromCsv(text, formulas) {
    SheetCalc.data = {};
    parseCsv(text).forEach((row, r) => row.forEach((cell, c) => {
      if (cell !== '') SheetCalc.data[colName(c) + (r + 1)] = cell;
    }));
    if (formulas) Object.assign(SheetCalc.data, formulas);
  },

  toCsv() {
    SheetCalc.recalc();
    let maxR = 0, maxC = 0;
    for (const ref of Object.keys(SheetCalc.data)) {
      const [, c, r] = ref.match(/^([A-Z]+)(\d+)$/);
      maxR = Math.max(maxR, +r); maxC = Math.max(maxC, colIndex(c));
    }
    const rows = [];
    for (let r = 1; r <= maxR; r++) {
      const row = [];
      for (let c = 0; c <= maxC; c++) row.push(csvCell(SheetCalc.value(colName(c) + r)));
      rows.push(row.join(','));
    }
    return rows.join('\r\n');
  },

  serialize() { return this.toCsv(); },

  props() {
    const formulas = {};
    for (const [k, v] of Object.entries(SheetCalc.data)) if (String(v).startsWith('=')) formulas[k] = v;
    return { formulas, cells: Object.keys(SheetCalc.data).length };
  },

  destroy() {
    document.removeEventListener('click', this.onClick);
    document.removeEventListener('keydown', this.onKey);
    this.host?.removeEventListener('dblclick', this.onDbl);
    const bar = $('#sheet-formula');
    bar?.removeEventListener('keydown', this.onBar);
    bar?.removeEventListener('blur', this.onBarBlur);
  }
});

const fmt = v => (typeof v === 'number' ? (Number.isInteger(v) ? v : Math.round(v * 1e6) / 1e6) : v);
const csvCell = v => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
