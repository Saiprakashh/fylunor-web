/* Fylunor — the spreadsheet editor.
 *
 * What a sheet is and how it adds up lives in sheetcalc.js; this is the grid
 * and the tools round it. Only the cells on screen are ever in the page, so a
 * sheet of twenty thousand rows scrolls like one of twenty.
 *
 * Nothing here changes a cell in place. Every edit makes new `cells` and
 * `style` objects, which is what lets undo simply hand the old ones back.
 */

const SHEET_INKS = [['', 'Normal'], ['#C81E1E', 'Red'], ['#B45309', 'Brown'], ['#0B7A55', 'Green'], ['#1D4ED8', 'Blue'], ['#7E22CE', 'Purple'], ['#FFFFFF', 'White']];
const SHEET_FILLS = [['', 'None'], ['#CFEFE6', 'Mint'], ['#FFF1B8', 'Yellow'], ['#FFD9D3', 'Red'], ['#D6E8FF', 'Blue'], ['#E8DDFB', 'Purple'], ['#0B6157', 'Teal']];
const SHEET_HELP = [
  ['Add up', [['SUM', 'Adds numbers', 'A1:A9'], ['AVERAGE', 'The average', 'A1:A9'], ['COUNT', 'How many numbers', 'A1:A9'], ['COUNTA', 'How many filled cells', 'A1:A9'], ['MIN', 'The smallest', 'A1:A9'], ['MAX', 'The largest', 'A1:A9'], ['ROUND', 'Rounds to 2 places', 'A1,2']]],
  ['Only some rows', [['SUMIF', 'Adds rows that match', 'B1:B9,"Food",D1:D9'], ['COUNTIF', 'Counts cells that match', 'B1:B9,"Paid"'], ['AVERAGEIF', 'Average of rows that match', 'B1:B9,"Food",D1:D9'], ['SUMIFS', 'Adds rows passing two tests', 'D1:D9,B1:B9,"Food",C1:C9,">100"']]],
  ['Decide and look up', [['IF', 'One answer or another', 'A1>10,"Yes","No"'], ['IFERROR', 'Something else on an error', 'A1/B1,0'], ['VLOOKUP', 'Finds a row by its first column', 'A1,D1:F9,2,FALSE'], ['XLOOKUP', 'Finds in one column, gives from another', 'A1,D1:D9,F1:F9'], ['INDEX', 'The cell at a row and column', 'A1:C9,2,3']]],
  ['Dates', [['TODAY', 'Today', ''], ['DATE', 'A date from year, month, day', '2026,12,31'], ['DAYS', 'Days between two dates', 'B1,A1'], ['EDATE', 'Some months later', 'A1,3'], ['DATEDIF', 'Full years between', 'A1,B1,"Y"'], ['NETWORKDAYS', 'Working days between', 'A1,B1']]],
  ['Words', [['CONCAT', 'Joins words', 'A1," ",B1'], ['PROPER', 'Capital On Each Word', 'A1'], ['TRIM', 'Removes extra spaces', 'A1'], ['LEFT', 'The first letters', 'A1,3'], ['TEXT', 'A number written your way', 'A1,"#,##0.00"']]],
  ['Money', [['PMT', 'The instalment on a loan', '9%/12,60,-500000'], ['FV', 'What saving monthly grows to', '7%/12,120,-5000']]]
];

EDITORS.sheet = () => ({
  title: 'Spreadsheet', ext: 'csv', mime: 'text/csv',
  book: null, sel: { c: 0, r: 0, c2: 0, r2: 0 }, past: [], ahead: [], editing: false, filter: null, more: 0,

  get sheet() { return this.book.sheets[this.book.at]; },

  toolbar() {
    const b = (act, id, label, extra = '') => `<button class="etool" type="button" data-sh="${act}" title="${label}" aria-label="${label}" ${extra}>${icon(id)}</button>`;
    const p = (name, id, label) => b('panel', id, label, `data-val="${name}" aria-expanded="false"`);
    return `
      <div class="doc-panel" id="sh-panel" hidden></div>
      <div class="doc-ctx" id="sh-ctx" hidden></div>
      <div class="sh-line">
        <span class="sheet-ref" id="sheet-ref">A1</span>
        <input class="sheet-input" id="sheet-formula" placeholder="Type, or = for a sum" aria-label="What is in this cell" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next">
        <button class="etool sh-ok" type="button" data-sh="ok" id="sh-ok" aria-label="Done" hidden>${icon('i-check')}</button>
      </div>
      <div class="doc-bar" role="toolbar" aria-label="Spreadsheet tools">
        <span class="doc-history">${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}<span class="doc-sep"></span></span>
        <button class="etool is-bold" type="button" data-sh="bold" title="Bold" aria-label="Bold" aria-pressed="false">B</button>
        ${p('colour', 'i-bucket', 'Colour and alignment')}
        <button class="etool sh-num" type="button" data-sh="panel" data-val="number" title="Number format" aria-label="Number format" aria-expanded="false">₹%</button>
        ${b('sum', 'i-sum', 'Add up')}
        ${p('cells', 'i-rows', 'Rows and columns')}${p('sort', 'i-sort', 'Sort and filter')}${p('more', 'i-more', 'More')}
      </div>
      <div class="sh-tabs" id="sh-tabs" role="tablist" aria-label="Sheets" hidden></div>`;
  },

  async mount(host, rec, content) {
    this.host = host; this.need = null; this.face = null;
    const raw = typeof content === 'string' ? content : content ? await content.text() : '';
    this.book = rec.id || raw.includes(SHEET_TAIL) ? SheetBook.open(raw, rec.props?.formulas) : SheetBook.seed(raw);
    this.fresh = !rec.id && !raw;
    SheetCalc.use(this.book);
    this.H = Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize) * 2.15);

    // NB: not class="sheet" — that is the bottom-sheet overlay's class
    host.innerHTML = `
      <div class="sheet-wrap no-swipe" id="sh-wrap" tabindex="-1"><div class="sh-room" id="sh-room"><table class="sheetgrid" id="sheet-table"></table><i class="sh-grip" id="sh-grip" hidden></i></div></div>
      <div class="doc-status sh-status" id="sh-status">
        <span class="doc-history"><button type="button" data-sh="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-sh="redo" aria-label="Redo">${icon('i-redo')}</button></span>
        <button type="button" id="sh-said" data-sh="total" hidden></button>
      </div>`;
    this.wrap = $('#sh-wrap', host); this.room = $('#sh-room', host); this.table = $('#sheet-table', host); this.grip = $('#sh-grip', host); this.bar = $('#sheet-formula');

    this.off = [];
    const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); this.off.push(() => el.removeEventListener(ev, fn, opt)); };
    on($('#screen-editor'), 'click', e => { const t = e.target.closest('[data-sh]'); if (t) this.act(t.dataset.sh, t.dataset.val, t); });
    const tools = $('#editor-tools');
    on(tools, 'pointerdown', e => { if (!e.target.closest('input')) e.preventDefault(); });
    on(tools, 'mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); });
    on(this.wrap, 'scroll', () => { this.wait ||= requestAnimationFrame(() => { this.wait = 0; this.render(); }); }, { passive: true });
    on(this.wrap, 'mousedown', e => { if (this.editing) e.preventDefault(); });
    on(this.wrap, 'click', e => this.tapped(e));
    on(this.wrap, 'pointerdown', e => this.press(e));
    on(this.grip, 'touchstart', e => e.preventDefault(), { passive: false });
    on(this.bar, 'focus', () => this.startEdit());
    on(this.bar, 'blur', () => this.endEdit());
    on(this.bar, 'input', () => { this.pointed = null; this.echo(); });
    on(this.bar, 'keydown', e => this.barKey(e));
    on(this.bar, 'paste', e => { const t = e.clipboardData?.getData('text/plain') || ''; if (/[\t\n]/.test(t.trimEnd())) { e.preventDefault(); this.quit(); this.paste(t); } });
    on(document, 'keydown', e => this.key(e));
    on(document, 'copy', e => { if (this.mine()) { e.preventDefault(); e.clipboardData.setData('text/plain', this.take()); } });
    on(document, 'cut', e => { if (this.mine()) { e.preventDefault(); e.clipboardData.setData('text/plain', this.take()); this.wipe(); } });
    on(document, 'paste', e => { if (this.mine()) { e.preventDefault(); this.paste(e.clipboardData.getData('text/plain')); } });
    const ro = new ResizeObserver(() => { this.render(); if (this.editing) this.reveal(); });
    ro.observe(this.wrap); this.off.push(() => ro.disconnect());

    this.measure(); this.tabs(); this.select(0, 0); this.buttons(); this.context();
  },

  mine() { return App.screen === 'editor' && !Sheet.isOpen && !document.activeElement?.closest('input, textarea, [contenteditable]') && getSelection().isCollapsed; },

  /* ================= the grid ================= */
  /** Where every column starts. Called when a width or the size changes. */
  measure() {
    const [w, h] = SheetCalc.size(this.sheet);
    this.cols = Math.max(26, w + 4, this.sel.c2 + 3);
    this.rows = Math.max(100, h + 40, this.sel.r2 + 20) + this.more;
    this.grow = Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);   // larger text, wider columns; the file keeps the plain width
    this.lefts = [0];
    for (let c = 0; c < this.cols; c++) this.lefts.push(this.lefts[c] + this.width(c));
    this.view = null; this.where = null;
    if (this.filter && this.filter.at === this.book.at) {
      const f = this.filter; this.view = [];
      for (let r = 0; r < this.rows; r++) if (r < f.top || r > f.bottom || f.keep.has(SheetCalc.show(refOf(f.c, r)))) this.view.push(r);
      this.where = new Map(this.view.map((r, i) => [r, i]));
    }
    const n = this.view ? this.view.length : this.rows;
    this.room.style.width = `${this.lefts[this.cols] + 46}px`; this.room.style.height = `${(n + 1) * this.H}px`;
    this.table.style.width = this.room.style.width;
    this.shown = '';
  },
  /** As wide as asked, or as the numbers in it need. A name may be cut short;
   *  an amount with its end missing is a wrong amount. Only the screen's width
   *  changes: the sheet, and an Excel file made from it, keep their own. */
  width(c) { return Math.max(Math.round((this.sheet.width[colName(c)] || 96) * (this.grow || 1)), this.need?.[`${this.book.at}/${c}`] || 0); },
  span(text, bold) {
    const css = this.face ||= (s => [`${s.fontSize} ${s.fontFamily}`, document.createElement('canvas').getContext('2d')])(getComputedStyle(this.table));
    css[1].font = `${bold ? 700 : 400} ${css[0]}`;
    return css[1].measureText(String(text).replace(/\d/g, '0')).width + 22;
  },
  line(r) { return this.where ? this.where.get(r) ?? -1 : r; },
  rowAt(i) { return this.view ? this.view[i] : i; },

  render(force) {
    if (!this.book || !this.wrap.clientHeight) return;
    const { H } = this, [fr, fc] = this.sheet.frozen, total = this.view ? this.view.length : this.rows, L = this.lefts;
    const top = this.wrap.scrollTop, left = this.wrap.scrollLeft, tall = this.wrap.clientHeight, wide = this.wrap.clientWidth;
    if (!this.view && top + tall > (total - 12) * H) { this.more += 200; this.measure(); return this.render(true); }
    const r0 = Math.max(fr, Math.floor(top / H) - 6 + fr), r1 = Math.min(total, Math.ceil((top + tall) / H) + 6);
    let c0 = fc, c1;
    while (c0 < this.cols - 1 && L[c0 + 1] < left - 440 + L[fc]) c0++;   // far enough back for words that run on
    for (c1 = c0; c1 < this.cols && L[c1] < left + wide + 100; c1++);
    const now = [r0, r1, c0, c1, fr, fc].join();
    if (!force && now === this.shown) return;
    this.shown = now;
    let grew = false;

    const { sel, sheet } = this, box = this.box(), list = []; for (let c = 0; c < fc; c++) list.push(c); for (let c = c0; c < c1; c++) list.push(c);
    const inCol = c => c >= box.c0 && c <= box.c1, gap = L[c0] - L[fc], rest = L[this.cols] - L[c1];
    const row = (r, i, stuck) => {
      const at = stuck ? `top:${(i + 1) * H}px;` : '';
      let h = `<tr><th class="rowhead${r >= box.r0 && r <= box.r1 ? ' lit' : ''}${stuck ? ' stay' : ''}" data-row="${r}" style="${at}">${r + 1}</th>`;
      let runs = -1;
      list.forEach((c, j) => {
        if (j === fc) h += gap ? `<td class="sh-gap${stuck ? ' stay' : ''}" style="${at}"></td>` : '';
        const ref = refOf(c, r), s = sheet.style[ref], raw = sheet.cells[ref], v = raw === undefined ? null : SheetCalc.value(ref), text = raw === undefined ? '' : SheetCalc.show(ref);
        let cls = '', css = at;
        if (v instanceof XErr) cls += ' err'; else if ((typeof v === 'number' || v instanceof XDate || (s?.nf === 'date' && v !== null)) && s?.nf !== 'text') cls += ' num';
        if (cls && text) { const w = Math.min(420, Math.ceil(this.span(text, s?.b))); if (w > this.width(c)) { (this.need ||= {})[`${this.book.at}/${c}`] = w; grew = true; } }
        /* Words too long for their cell run on over the empty ones beside it, as on paper. */
        let words = text ? esc(String(text)) : '';
        if (words && j >= fc && typeof v === 'string' && (!s?.al || s.al === 'l') && text.length * 11 > this.width(c)) {
          const w = this.span(text, s?.b); let n = c + 1;
          if (w > this.width(c)) while (n < this.cols && L[n] - L[c] < w && [undefined, ''].includes(sheet.cells[refOf(n, r)])) n++;
          if (n > c + 1) { runs = n - 1; cls += ' runs'; words = `<span style="max-width:${L[n] - L[c] - 14}px">${words}</span>`; }
        }
        if (c < runs) cls += ' under';
        if (j < fc) { cls += ' hold'; css += `left:${46 + L[c]}px;`; }
        if (stuck) cls += ' stay';
        if (c === sel.c && r === sel.r) cls += ' on'; else if (inCol(c) && r >= box.r0 && r <= box.r1) cls += ' in';
        if (s) { if (s.b) css += 'font-weight:700;'; if (s.i) css += 'font-style:italic;'; if (s.u) css += 'text-decoration:underline;'; if (s.bg) { css += `--fill:${s.bg};`; cls += ' fill'; } if (s.c) css += `color:${s.c};`; if (s.al) css += `text-align:${{ l: 'left', c: 'center', r: 'right' }[s.al]};`; }
        h += `<td data-ref="${ref}"${cls ? ` class="${cls.slice(1)}"` : ''}${css ? ` style="${css}"` : ''}>${words}</td>`;
      });
      return h + (rest ? `<td class="sh-gap${stuck ? ' stay' : ''}" style="${at}"></td>` : '') + '</tr>';
    };
    let html = '<colgroup><col style="width:46px">';
    list.forEach((c, j) => { if (j === fc && gap) html += `<col style="width:${gap}px">`; html += `<col style="width:${this.width(c)}px">`; });
    html += (rest ? `<col style="width:${rest}px">` : '') + `</colgroup><thead><tr><th class="corner" data-all></th>`;
    list.forEach((c, j) => { if (j === fc && gap) html += '<th class="sh-gap"></th>'; html += `<th data-col="${c}" class="${inCol(c) ? 'lit' : ''}${j < fc ? ' hold' : ''}"${j < fc ? ` style="left:${46 + L[c]}px"` : ''}>${colName(c)}${this.filter?.at === this.book.at && this.filter.c === c ? icon('i-filter') : ''}</th>`; });
    html += (rest ? '<th class="sh-gap"></th>' : '') + '</tr></thead><tbody>';
    for (let i = 0; i < Math.min(fr, total); i++) html += row(this.rowAt(i), i, true);
    if (r0 > fr) html += `<tr style="height:${(r0 - fr) * H}px" aria-hidden="true"></tr>`;
    for (let i = r0; i < r1; i++) html += row(this.rowAt(i), i, false);
    if (grew) { this.measure(); return this.render(true); }
    this.table.style.setProperty('--row', `${H}px`);
    this.table.innerHTML = html + '</tbody>';
    if (this.editing) this.echo();
    const y = this.line(box.r1), x = box.c1;
    this.grip.hidden = y < 0 || this.editing || (y >= fr && y * H < top + (fr - 1) * H) || (x >= fc && L[x + 1] < left + L[fc]);
    this.grip.style.transform = `translate(${46 + L[Math.min(x, this.cols - 1) + 1]}px, ${(y + 2) * H}px)`;
  },
  box() { const s = this.sel; return { c0: Math.min(s.c, s.c2), c1: Math.max(s.c, s.c2), r0: Math.min(s.r, s.r2), r1: Math.max(s.r, s.r2) }; },
  get ref() { return refOf(this.sel.c, this.sel.r); },
  get many() { return this.sel.c !== this.sel.c2 || this.sel.r !== this.sel.r2; },
  /** Chosen cells that could hold something; a whole column stops where it ends. */
  chosen(all = false) {
    const b = this.box(), [w, h] = SheetCalc.size(this.sheet), out = [];
    const r1 = !all && b.r1 - b.r0 > 2000 ? Math.max(b.r0, h - 1) : b.r1, c1 = !all && b.c1 - b.c0 > 100 ? Math.max(b.c0, w - 1) : b.c1;
    for (let r = b.r0; r <= r1; r++) if (this.line(r) >= 0) for (let c = b.c0; c <= c1; c++) out.push(refOf(c, r));
    return out;
  },

  select(c, r, c2 = c, r2 = r) {
    this.sel = { c, r, c2, r2 };
    $('#sheet-ref').textContent = this.many ? `${refOf(this.box().c0, this.box().r0)}:${refOf(this.box().c1, this.box().r1)}` : this.ref;
    if (!this.editing) this.bar.value = this.sheet.cells[this.ref] ?? '';
    if (Math.max(c, c2) >= this.cols - 1 || Math.max(r, r2) >= this.rows - 1) this.measure();
    this.render(true); this.said(); this.pressed();
  },
  reveal(c = this.sel.c, r = this.sel.r) {
    const { H, wrap } = this, [fr, fc] = this.sheet.frozen, y = this.line(r), x0 = this.lefts[c], x1 = this.lefts[c + 1];
    if (y >= fr) { if (y * H < wrap.scrollTop + fr * H) wrap.scrollTop = (y - fr) * H; else if ((y + 2) * H > wrap.scrollTop + wrap.clientHeight - 6) wrap.scrollTop = (y + 2) * H - wrap.clientHeight + 6; }
    if (c >= fc) { if (x0 < wrap.scrollLeft + this.lefts[fc]) wrap.scrollLeft = x0 - this.lefts[fc]; else if (x1 + 46 > wrap.scrollLeft + wrap.clientWidth) wrap.scrollLeft = x1 + 46 - wrap.clientWidth + 8; }
  },
  move(dx, dy, more) {
    const s = this.sel, c = Math.max(0, (more ? s.c2 : s.c) + dx);
    let i = this.line(more ? s.r2 : s.r) + dy;
    i = Math.max(0, this.view ? Math.min(this.view.length - 1, i) : i);
    const r = this.rowAt(i);
    more ? this.select(s.c, s.r, c, r) : this.select(c, r);
    this.reveal(c, r);
  },
  pressed() {
    const s = this.sheet.style[this.ref] || {}, b = $('#editor-tools [data-sh="bold"]');
    b?.classList.toggle('on', !!s.b); b?.setAttribute('aria-pressed', !!s.b);
    if (['colour', 'number', 'sort'].includes(this.panel)) this.openPanel(this.panel);
  },
  /** What the chosen cells come to. */
  said() {
    const el = $('#sh-said'); let n = 0, sum = 0, full = 0;
    if (this.many) for (const ref of this.chosen()) { const v = this.sheet.cells[ref] === undefined ? null : SheetCalc.value(ref); if (v !== null) full++; if (typeof v === 'number') { n++; sum += v; } }
    el.hidden = !full;
    const f = v => (+v.toFixed(2)).toLocaleString('en-IN');
    this.totals = n ? `Sum ${f(sum)} · Average ${f(sum / n)} · ${n} number${n === 1 ? '' : 's'}` : `${full} filled`;
    el.textContent = n ? `Sum ${f(sum)}` : `${full} filled`;
  },

  /* ---------- fingers and mouse ---------- */
  tapped(e) {
    if (this.dragged) { this.dragged = false; return; }
    const t = e.target.closest('td[data-ref], th[data-row], th[data-col], th[data-all]');
    if (!t) return;
    if (this.editing && !t.dataset.ref) this.quit();
    if (t.dataset.col) return this.select(+t.dataset.col, 0, +t.dataset.col, this.rows - 1);
    if (t.dataset.row) return this.select(0, +t.dataset.row, this.cols - 1, +t.dataset.row);
    if ('all' in t.dataset) { const [w, h] = SheetCalc.size(this.sheet); return this.select(0, 0, Math.max(0, w - 1), Math.max(0, h - 1)); }
    const [c, r] = refAt(t.dataset.ref);
    if (this.editing) {
      if (this.point(t.dataset.ref)) return;
      if (t.dataset.ref === this.ref) return;
      this.commit(this.bar.value); this.select(c, r);
      this.bar.value = this.sheet.cells[this.ref] ?? ''; this.bar.select();
      return;
    }
    if (e.shiftKey) return this.select(this.sel.c, this.sel.r, c, r);
    // A second tap on the same cell is how a phone asks to type in it.
    if (!this.many && c === this.sel.c && r === this.sel.r) return this.bar.focus();
    if (this.panel === 'find' || this.panel === 'more') this.closePanel();
    this.select(c, r);
  },
  press(e) {
    const grip = e.target === this.grip, cell = e.target.closest('td[data-ref]');
    if (!grip && !(e.pointerType === 'mouse' && !e.button && cell && !this.editing)) return;
    if (grip) e.preventDefault();
    const from = grip ? this.sel : null, start = cell && refAt(cell.dataset.ref), [x0, y0] = [e.clientX, e.clientY];
    let x = x0, y = y0, live = grip, tick;
    const to = () => {
      const r = this.wrap.getBoundingClientRect(), at = document.elementFromPoint(Math.min(r.right - 6, Math.max(r.left + 50, x)), Math.min(r.bottom - 6, Math.max(r.top + this.H + 4, grip ? y - 6 : y)))?.closest('td[data-ref]');
      if (!at) return;
      const [c, w] = refAt(at.dataset.ref), s = from || { c: start[0], r: start[1] };
      if (c !== this.sel.c2 || w !== this.sel.r2 || !live) { live = true; this.select(s.c, s.r, c, w); }
    };
    const move = ev => { x = ev.clientX; y = ev.clientY; if (live || Math.hypot(x - x0, y - y0) > 6) to(); };
    // Holding near an edge keeps the sheet moving.
    tick = setInterval(() => {
      if (!live) return;
      const r = this.wrap.getBoundingClientRect(), dx = x > r.right - 30 ? 24 : x < r.left + 60 ? -24 : 0, dy = y > r.bottom - 30 ? 24 : y < r.top + this.H + 16 ? -24 : 0;
      if (dx || dy) { this.wrap.scrollBy(dx, dy); this.render(); to(); }
    }, 60);
    const end = () => {
      clearInterval(tick); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
      if (live && !grip) { this.dragged = true; setTimeout(() => { this.dragged = false; }, 50); }
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  },

  /* ================= typing ================= */
  startEdit() {
    if (this.editing) return;
    this.editing = true; this.pointed = null; this.was = this.sheet.cells[this.ref] ?? '';
    if (this.many) this.select(this.sel.c, this.sel.r);
    if (this.panel && this.panel !== 'functions') this.closePanel();
    $('#sh-ok').hidden = false; this.grip.hidden = true;
    setTimeout(() => this.editing && this.reveal(), 300);
  },
  endEdit() {
    if (!this.editing) return;
    this.editing = false; $('#sh-ok').hidden = true;
    this.commit(this.bar.value); this.render(true);
  },
  /** Stop typing and keep what was typed. */
  quit() { if (this.editing) { this.bar.blur(); this.endEdit(); } },
  echo() { const td = $(`td[data-ref="${this.ref}"]`, this.table); if (td) { td.textContent = this.bar.value; td.classList.remove('num', 'err'); } },
  /** While a formula is being typed, a tap on a cell puts that cell into it. */
  point(ref) {
    const b = this.bar, v = b.value;
    if (v[0] !== '=' || ref === this.ref) return false;
    let a = b.selectionStart, z = b.selectionEnd;
    if (this.pointed && z === this.pointed[1]) a = this.pointed[0];
    else if (!/[=(,;+\-*/^&<>:]\s*$/.test(v.slice(0, a))) return false;
    b.setRangeText(ref, a, z, 'end'); this.pointed = [a, a + ref.length]; this.echo();
    return true;
  },
  commit(v) {
    v = v.trim() === '' ? '' : v;
    if (v[0] === '=' && v.length > 1) {
      const bare = v.replace(/"[^"]*"/g, ''), open = (bare.match(/\(/g) || []).length - (bare.match(/\)/g) || []).length;
      if (open > 0) v += ')'.repeat(open);
      v = v.replace(/"(?:[^"]|"")*"|'[^']+'|[a-z]+/gi, m => /^["']/.test(m) ? m : m.toUpperCase());
    }
    if (v === (this.sheet.cells[this.ref] ?? '')) return;
    this.change({ [this.ref]: v });
  },
  barKey(e) {
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      this.commit(this.bar.value);
      this.move(e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0, e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0);
      this.was = this.sheet.cells[this.ref] ?? ''; this.bar.value = this.was; this.bar.select(); this.pointed = null; this.render(true);
    } else if (e.key === 'Escape') { e.stopPropagation(); this.bar.value = this.was; this.quit(); }
  },
  key(e) {
    if (App.screen !== 'editor' || Sheet.isOpen) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && k === 's') { e.preventDefault(); this.quit(); return void Editor.save({ quiet: false }); }
    if (ctrl && k === 'f') { e.preventDefault(); this.quit(); return this.openPanel('find'); }
    if (e.target.closest?.('input, textarea, [contenteditable]')) return;
    const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Tab: [e.shiftKey ? -1 : 1, 0], Enter: [0, e.shiftKey ? -1 : 1], PageDown: [0, 20], PageUp: [0, -20] }[e.key];
    if (go) { if (e.target.closest?.('button') && (e.key === 'Enter' || e.key === 'Tab')) return; e.preventDefault(); return this.move(...go, e.shiftKey && e.key.startsWith('Arrow')); }
    if (ctrl && k === 'z') { e.preventDefault(); return this.act(e.shiftKey ? 'redo' : 'undo'); }
    if (ctrl && k === 'y') { e.preventDefault(); return this.act('redo'); }
    if (ctrl && 'biu'.includes(k)) { e.preventDefault(); return this.toggle(k); }
    if (ctrl && k === 'a') { e.preventDefault(); const [w, h] = SheetCalc.size(this.sheet); return this.select(0, 0, Math.max(0, w - 1), Math.max(0, h - 1)); }
    if (ctrl && k === 'd') { e.preventDefault(); return this.act('fill', 'down'); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return this.wipe(); }
    if (e.key === 'F2') { e.preventDefault(); return this.bar.focus(); }
    if (e.key === 'Escape') return void this.back();
    if (e.key.length === 1 && !ctrl && !e.altKey) { this.bar.focus(); this.bar.value = e.key; this.echo(); e.preventDefault(); }
  },
  back() {
    if (this.editing) { this.quit(); return true; }
    if (this.panel) { this.closePanel(); return true; }
    if (this.many) { this.select(this.sel.c, this.sel.r); return true; }
    return false;
  },

  /* ================= changing things ================= */
  /** Put a new workbook in place and remember the old one. */
  put(book, { widths = true } = {}) {
    this.past.push(this.book); this.ahead = [];
    if (this.past.length > 100) this.past.shift();
    this.show(book, widths);
  },
  show(book, widths = true) {
    const same = book.sheets.length === this.book.sheets.length && book.at === this.book.at;
    this.book = book; SheetCalc.use(book);
    if (this.filter && (!same || !this.sheet)) this.filter = null;
    if (widths) this.measure();
    if (!same) this.tabs();
    this.fresh = false;
    if (!this.editing) this.bar.value = this.sheet.cells[this.ref] ?? '';
    this.render(true); this.said(); this.buttons(); this.context(); this.pressed();
    Editor.markDirty();
  },
  /** cells and looks: { A1: 'text' | '' } and { A1: { …look } | null } */
  change(cells, style) {
    const s = { ...this.sheet };
    if (cells) { s.cells = { ...s.cells }; for (const k in cells) if (cells[k] === '' || cells[k] === undefined) delete s.cells[k]; else s.cells[k] = cells[k]; }
    if (style) { s.style = { ...s.style }; for (const k in style) if (!style[k] || !Object.keys(style[k]).length) delete s.style[k]; else s.style[k] = style[k]; }
    this.put(this.swap(s));
  },
  swap(s) { return { ...this.book, sheets: this.book.sheets.map((x, i) => i === this.book.at ? s : x) }; },
  wipe() { this.change(Object.fromEntries(this.chosen().filter(k => this.sheet.cells[k] !== undefined).map(k => [k, '']))); },
  /** Give the chosen cells a look; an empty value takes that part away. */
  look(part) {
    const out = {}, b = this.box(), tall = b.r1 - b.r0 > 2000 ? Math.max(200, SheetCalc.size(this.sheet)[1] + 50) : null;
    const list = tall ? this.chosen(true).filter(k => refAt(k)[1] < tall) : this.chosen(true);
    for (const k of list) { const l = { ...(this.sheet.style[k] || {}), ...part }; for (const p in l) if (l[p] === '' || l[p] === null || l[p] === 0 && p !== 'dp') delete l[p]; out[k] = l; }
    this.change(null, out);
  },
  toggle(p) { this.look({ [p]: this.sheet.style[this.ref]?.[p] ? '' : 1 }); },
  buttons() {
    $$('#screen-editor [data-sh="undo"]').forEach(b => { b.disabled = !this.past.length; });
    $$('#screen-editor [data-sh="redo"]').forEach(b => { b.disabled = !this.ahead.length; });
  },

  /* ---------- copy and paste ---------- */
  take() {
    const b = this.box(), refs = this.chosen(), rows = {};
    for (const k of refs) (rows[refAt(k)[1]] ||= []).push(k);
    const text = Object.values(rows).map(l => l.map(k => { const v = SheetCalc.show(k); return /[\t\n"]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join('\t')).join('\n');
    this.clip = { text, c: b.c0, r: b.r0, list: refs.map((k, i) => { const [c, r] = refAt(k); return { c: c - b.c0, r: Object.keys(rows).indexOf(String(r)), from: [c, r], v: this.sheet.cells[k] ?? '', s: this.sheet.style[k] || null }; }), w: b.c1 - b.c0 + 1, h: Object.keys(rows).length };
    return text;
  },
  paste(text) {
    const own = this.clip && (!text || text.replace(/\r/g, '') === this.clip.text), b = this.box(), cells = {}, style = {};
    let w, h;
    if (own) {
      const { list } = this.clip; ({ w, h } = this.clip);
      // One copied cell or row fills the whole chosen area.
      const nx = Math.max(1, Math.floor((b.c1 - b.c0 + 1) / w)), ny = b.r1 - b.r0 > 5000 ? 1 : Math.max(1, Math.floor((b.r1 - b.r0 + 1) / h));
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (const p of list) {
        const c = b.c0 + x * w + p.c, r = b.r0 + y * h + p.r, k = refOf(c, r);
        cells[k] = p.v[0] === '=' ? '=' + SheetParse.slide(p.v.slice(1), c - p.from[0], r - p.from[1]) : p.v; style[k] = p.s;
      }
      w *= nx; h *= ny;
    } else {
      if (!text) return toast('Nothing to paste. Copy something first.');
      const rows = parseCsv(text.includes('\t') ? text : text.split(/\r?\n/).map(csvCell).join('\n'));
      h = rows.length; w = Math.max(...rows.map(r => r.length));
      rows.forEach((row, y) => row.forEach((v, x) => { cells[refOf(b.c0 + x, b.r0 + y)] = v; }));
    }
    this.change(cells, own ? style : null);
    this.select(b.c0, b.r0, b.c0 + w - 1, b.r0 + h - 1);
  },
  fill(way) {
    const b = this.box(), down = way === 'down', cells = {}, style = {};
    if (down ? b.r0 === b.r1 : b.c0 === b.c1) return toast(down ? 'Choose the cell and the ones below it first' : 'Choose the cell and the ones beside it first');
    const [, h] = SheetCalc.size(this.sheet), r1 = Math.min(b.r1, b.r1 - b.r0 > 2000 ? Math.max(h - 1, b.r0) : b.r1);
    for (let a = down ? b.c0 : b.r0; a <= (down ? b.c1 : r1); a++) {
      const at = i => down ? refOf(a, i) : refOf(i, a), from = down ? b.r0 : b.c0, to = down ? r1 : b.c1;
      const v = this.sheet.cells[at(from)] ?? '', next = this.sheet.cells[at(from + 1)], n = readNumber(v), n2 = next === undefined ? null : readNumber(next), day = SheetDate.read(v);
      // 1 and 2 go on to 3 and 4; a date goes on to the next day.
      const step = n !== null && n2 !== null ? n2 - n : day !== null ? 1 : 0;
      for (let i = from + 1; i <= to; i++) {
        const k = i - from;
        cells[at(i)] = v[0] === '=' ? '=' + SheetParse.slide(v.slice(1), down ? 0 : k, down ? k : 0) : day !== null ? SheetDate.show(day + k) : step ? String(+(n + step * k).toPrecision(15)) : v;
        style[at(i)] = this.sheet.style[at(from)] || null;
      }
    }
    this.change(cells, style);
  },

  /* ---------- sort and filter ---------- */
  /** The table round the chosen cell, its headings, and a total row left alone. */
  block() {
    const b = this.box(), S = this.sheet, has = (c, r) => (S.cells[refOf(c, r)] ?? '') !== '';
    let { c0, c1, r0, r1 } = b;
    const [w, h] = SheetCalc.size(S);
    if (b.r1 - b.r0 > 0 && b.r1 - b.r0 < 2000) { r1 = Math.min(r1, h - 1); c1 = Math.min(c1, w - 1); }
    else {
      const rowHas = r => { for (let c = c0; c <= c1; c++) if (has(c, r)) return true; return false; }, colHas = c => { for (let r = r0; r <= r1; r++) if (has(c, r)) return true; return false; };
      if (b.r1 > h - 1) { r0 = 0; r1 = Math.max(0, h - 1); } c1 = Math.min(c1, Math.max(c0, w - 1));
      for (let grew = true; grew;) {
        grew = false;
        while (r0 > 0 && rowHas(r0 - 1)) { r0--; grew = true; } while (r1 < h - 1 && rowHas(r1 + 1)) { r1++; grew = true; }
        while (c0 > 0 && colHas(c0 - 1)) { c0--; grew = true; } while (c1 < w - 1 && colHas(c1 + 1)) { c1++; grew = true; }
      }
    }
    const kind = (c, r) => { const v = SheetCalc.value(refOf(c, r)); return v === null ? '' : typeof v === 'string' && SheetDate.read(v) === null ? 'word' : 'num'; };
    let words = 0, nums = 0, below = 0;
    for (let c = c0; c <= c1; c++) { const k = kind(c, r0); if (k === 'word') words++; if (k === 'num') nums++; for (let r = r0 + 1; r <= Math.min(r1, r0 + 8); r++) if (kind(c, r) === 'num') { below++; break; } }
    const head = r1 > r0 && !nums && words > 0 && (below > 0 || !!S.style[refOf(c0, r0)]?.b || S.frozen[0] === r0 + 1);
    let total = 0;       // how many rows at the end are totals or notes, as a note may sit under a total
    for (let r = r1; r > r0 + 1 && r > r1 - 3; r--) if (Array.from({ length: c1 - c0 + 1 }, (_, i) => S.cells[refOf(c0 + i, r)]).some(sheetEnds)) total = r1 - r + 1;
    return { c0, c1, r0, r1, head, total };
  },
  sort(up) {
    const { c } = this.sel, t = this.block(), S = this.sheet, top = t.r0 + (t.head ? 1 : 0), end = t.r1 - t.total;
    if (end <= top) return toast('Tap a cell inside a table first');
    if (this.filter) { this.filter = null; this.measure(); }
    const rows = Array.from({ length: end - top + 1 }, (_, i) => top + i), key = new Map(rows.map(r => [r, SheetCalc.value(refOf(c, r))]));
    const order = [...rows].sort((a, b) => { const x = key.get(a), y = key.get(b), ex = x === null || x === '' || x instanceof XErr, ey = y === null || y === '' || y instanceof XErr; return ex || ey ? ex - ey : (up ? 1 : -1) * SheetCalc.order(x, y); });
    const cells = {}, style = {};
    order.forEach((from, i) => { for (let k = t.c0; k <= t.c1; k++) { const a = refOf(k, from), b = refOf(k, top + i), v = S.cells[a] ?? ''; cells[b] = v[0] === '=' ? '=' + SheetParse.slide(v.slice(1), 0, top + i - from) : v; style[b] = S.style[a] || null; } });
    this.change(cells, style);
    toast(`Sorted by column ${colName(c)}${t.head ? ', headings kept on top' : ''}`);
  },
  askFilter() {
    const { c } = this.sel, t = this.block(), top = t.r0 + (t.head ? 1 : 0), end = t.r1 - t.total, count = new Map();
    if (end <= top) return toast('Tap a cell inside a table first');
    for (let r = top; r <= end; r++) { const v = SheetCalc.show(refOf(c, r)); count.set(v, (count.get(v) || 0) + 1); }
    const now = this.filter?.c === c && this.filter.at === this.book.at ? this.filter.keep : null, list = [...count.keys()].sort((a, b) => SheetCalc.order(readNumber(String(a)) ?? a, readNumber(String(b)) ?? b)).slice(0, 300);
    const title = t.head ? SheetCalc.show(refOf(c, t.r0)) || `column ${colName(c)}` : `column ${colName(c)}`;
    Sheet.open(`<div id="sf-all"><h2 id="sheet-title">Show only some rows</h2><p class="sheet-sub">By ${esc(title)}. The others are hidden, not deleted.</p>
      <div class="sf-list">${list.map((v, i) => `<label><input type="checkbox" data-i="${i}" ${!now || now.has(v) ? 'checked' : ''}><span>${v === '' ? '<em>Empty</em>' : esc(String(v))}</span><small>${count.get(v)}</small></label>`).join('')}</div>
      <div class="ds-go"><button class="btn btn-primary" data-sf="go">Show these</button><button class="btn btn-ghost" data-sf="none">Untick all</button></div></div>`);
    $('#sf-all').onclick = e => {
      const b = e.target.closest('[data-sf]'); if (!b) return;
      const boxes = $$('#sf-all input');
      if (b.dataset.sf === 'none') { const any = boxes.some(x => x.checked); boxes.forEach(x => { x.checked = !any; }); b.textContent = any ? 'Tick all' : 'Untick all'; return; }
      const keep = new Set(boxes.filter(x => x.checked).map(x => list[+x.dataset.i]));
      if (!keep.size) return toast('Tick at least one');
      Sheet.close();
      this.filter = keep.size === count.size ? null : { at: this.book.at, c, top, bottom: end, keep };
      this.wrap.scrollTop = 0; this.measure(); this.select(c, t.r0); this.context();
    };
  },

  /* ---------- tabs ---------- */
  tabs() {
    const el = $('#sh-tabs'), l = this.book.sheets;
    el.hidden = l.length < 2;
    el.innerHTML = l.map((s, i) => `<button type="button" role="tab" data-sh="tab" data-val="${i}" class="${i === this.book.at ? 'on' : ''}" aria-selected="${i === this.book.at}">${esc(s.name)}</button>`).join('') + `<button type="button" data-sh="add-tab" aria-label="Add a sheet">${icon('i-plus')}</button>`;
    $('.on', el)?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  },
  goTab(i) {
    this.quit(); this.filter = null; this.more = 0;
    this.book = { ...this.book, at: i }; SheetCalc.use(this.book);
    this.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.wrap.scrollTo(0, 0);
    this.measure(); this.tabs(); this.select(0, 0); this.context();
  },
  context() {
    const el = $('#sh-ctx'), chip = (act, val, body) => `<button type="button" class="dp-chip" data-sh="${act}" data-val="${val}">${body}</button>`;
    let html = '';
    if (this.filter) html = `<span class="doc-say">Showing <b>${this.view.filter(r => r >= this.filter.top && r <= this.filter.bottom).length}</b> of ${this.filter.bottom - this.filter.top + 1} rows</span>${chip('unfilter', '', 'Show all')}`;
    else if (this.fresh) html = chip('file', '', `${icon('i-import')}Open Excel or CSV`) + chip('templates', '', `${icon('i-template')}Templates`);
    el.innerHTML = html; el.hidden = !html || !!this.panel;
  },

  /* ================= panels ================= */
  panels: {
    colour() {
      const l = this.sheet.style[this.ref] || {}, dot = (k, [v, n]) => `<button type="button" class="dp-dot${v ? '' : ' is-none'}${(l[k] || '') === v ? ' on' : ''}" ${v ? `style="--c:${v}"` : ''} data-sh="look" data-val="${k}:${v}" aria-label="${n}" aria-pressed="${(l[k] || '') === v}"></button>`;
      return `<p class="dp-label">Fill</p><div class="dp-row">${SHEET_FILLS.map(f => dot('bg', f)).join('')}</div><p class="dp-label">Text</p><div class="dp-row">${SHEET_INKS.map(f => dot('c', f)).join('')}</div>
        <div class="dp-two" style="margin-top:var(--s3)"><div class="dp-seg">${[['l', 'i-align-l', 'Left'], ['c', 'i-align-c', 'Centre'], ['r', 'i-align-r', 'Right']].map(([v, ic, n]) => `<button type="button" class="${l.al === v ? 'on' : ''}" data-sh="look" data-val="al:${l.al === v ? '' : v}" aria-label="${n}">${icon(ic)}</button>`).join('')}</div>
        <div class="dp-row">${[['i', '<i>I</i>', 'Italic'], ['u', '<u>U</u>', 'Underline']].map(([v, g, n]) => `<button type="button" class="dp-chip${l[v] ? ' on' : ''}" data-sh="toggle" data-val="${v}" aria-label="${n}">${g}</button>`).join('')}<button type="button" class="dp-chip" data-sh="plain">Plain</button></div></div>`;
    },
    number() {
      const l = this.sheet.style[this.ref] || {};
      return `<div class="dp-row">${[['', 'As typed'], ['num', '1,234.00'], ['₹', '₹ Rupees'], ['pct', '12%'], ['date', 'Date'], ['text', 'Text'], ['$', '$'], ['€', '€'], ['£', '£']].map(([v, n]) => `<button type="button" class="dp-chip${(l.nf || '') === v ? ' on' : ''}" data-sh="look" data-val="nf:${v}" aria-pressed="${(l.nf || '') === v}">${n}</button>`).join('')}</div>
        <div class="dp-row"><span class="dp-label" style="margin:0;align-self:center">Decimal places</span><div class="dp-step"><button type="button" class="etool" data-sh="places" data-val="-1" aria-label="Fewer">${icon('i-minus')}</button><output>${l.dp ?? (l.nf === 'pct' ? 0 : 2)}</output><button type="button" class="etool" data-sh="places" data-val="1" aria-label="More">${icon('i-plus')}</button></div></div>`;
    },
    cells() {
      const b = this.box(), n = b.r1 - b.r0 + 1, m = b.c1 - b.c0 + 1, [fr, fc] = this.sheet.frozen, chip = (act, val, t, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sh="${act}" data-val="${val}">${t}</button>`;
      const rows = n > 500 ? 1 : n, cols = m > 25 ? 1 : m;
      return `<p class="dp-label">Rows</p><div class="dp-row">${chip('row', 'above', 'Add above')}${chip('row', 'below', 'Add below')}${chip('row', 'delete', rows > 1 && n <= 500 ? `Delete ${rows} rows` : 'Delete row')}</div>
        <p class="dp-label">Columns</p><div class="dp-row">${chip('col', 'left', 'Add before')}${chip('col', 'right', 'Add after')}${chip('col', 'delete', cols > 1 ? `Delete ${cols} columns` : 'Delete column')}${chip('wide', '-1', 'Narrower')}${chip('wide', '1', 'Wider')}${chip('wide', '0', 'Fit')}</div>
        <p class="dp-label">Keep in view</p><div class="dp-row">${chip('freeze', 'row', 'Top row', fr > 0)}${chip('freeze', 'col', 'First column', fc > 0)}</div>
        <p class="dp-label">Repeat</p><div class="dp-row">${chip('fill', 'down', 'Fill down')}${chip('fill', 'right', 'Fill across')}</div>`;
    },
    sort() {
      const n = colName(this.sel.c);
      return `<p class="dp-label">By column ${n}</p><div class="dp-row"><button type="button" class="dp-chip" data-sh="sort" data-val="1">A to Z, small to large</button><button type="button" class="dp-chip" data-sh="sort" data-val="">Z to A, large to small</button></div>
        <div class="dp-row"><button type="button" class="dp-chip" data-sh="filter">${icon('i-filter')}Show only some rows</button>${this.filter ? '<button type="button" class="dp-chip" data-sh="unfilter">Show all</button>' : ''}</div>`;
    },
    more() {
      const tile = (act, ic, l, v = '') => `<button type="button" class="dp-tile" data-sh="${act}" data-val="${v}">${icon(ic)}${l}</button>`;
      return `<div class="dp-tiles">${tile('panel', 'i-search', 'Find and replace', 'find')}${tile('panel', 'i-sum', 'Functions', 'functions')}${tile('chart', 'i-chart', 'Chart')}
        ${tile('copy', 'i-copy', 'Copy')}${tile('cut', 'i-minus', 'Cut')}${tile('paste', 'i-import', 'Paste')}${tile('wipe', 'i-erase', 'Empty cells')}
        ${tile('add-tab', 'i-plus', 'Add a sheet')}${tile('name-tab', 'i-type', 'Name this sheet')}${this.book.sheets.length > 1 ? tile('drop-tab', 'i-trash', 'Delete this sheet') : ''}
        ${tile('save-as', 'i-share', 'Excel, PDF, CSV')}${tile('file', 'i-sheet', 'Open a file')}</div>`;
    },
    functions() {
      return `<p class="tiny">Tap one to put it in the chosen cell, then change the parts in brackets.</p>${SHEET_HELP.map(([g, l]) => `<p class="dp-label">${g}</p><div class="sh-fns">${l.map(([f, d]) => `<button type="button" data-sh="fn" data-val="${f}"><b>${f}</b><span>${d}</span></button>`).join('')}</div>`).join('')}`;
    },
    find() {
      return `<div class="dp-find"><input id="sf-find" type="search" placeholder="Find" aria-label="Find" autocomplete="off" value="${esc(this.seek?.q || '')}"><output id="sf-hits"></output>
        <button type="button" class="etool" data-sh="hit" data-val="-1" aria-label="Previous">${icon('i-up')}</button><button type="button" class="etool" data-sh="hit" data-val="1" aria-label="Next">${icon('i-down')}</button>
        <input id="sf-put" type="text" placeholder="Replace with" aria-label="Replace with" autocomplete="off"><button type="button" class="dp-chip" data-sh="swap-one">Replace</button><button type="button" class="dp-chip" data-sh="swap-all">All</button></div>`;
    }
  },
  openPanel(name) {
    const el = $('#sh-panel'), fresh = this.panel !== name;
    this.panel = name; el.innerHTML = this.panels[name].call(this); el.hidden = false;
    $('#sh-ctx').hidden = true;
    $$('#editor-tools [data-sh="panel"]').forEach(b => b.setAttribute('aria-expanded', b.dataset.val === name));
    if (fresh) el.scrollTop = 0;
    if (name === 'find') {
      const f = $('#sf-find'); f.focus();
      f.addEventListener('input', () => this.find(f.value));
      f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.hit(1); } if (e.key === 'Escape') this.closePanel(); });
    }
  },
  closePanel() {
    if (!this.panel) return;
    this.panel = null; this.seek = null;
    const el = $('#sh-panel'); el.hidden = true; el.innerHTML = '';
    $$('#editor-tools [data-sh="panel"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    this.context();
  },
  find(q) {
    const low = q.toLowerCase(), S = this.sheet;
    const list = !q ? [] : Object.keys(S.cells).filter(k => String(SheetCalc.show(k)).toLowerCase().includes(low) || S.cells[k].toLowerCase().includes(low)).map(k => [k, refAt(k)]).sort((a, b) => a[1][1] - b[1][1] || a[1][0] - b[1][0]).map(x => x[0]);
    this.seek = { q, list, at: -1 };
    if (list.length) this.hit(1); else $('#sf-hits').textContent = q ? 'None' : '';
  },
  hit(by) {
    const s = this.seek; if (!s?.list.length) return;
    s.at = (s.at + by + s.list.length) % s.list.length;
    const [c, r] = refAt(s.list[s.at]); if (this.line(r) < 0) { this.filter = null; this.measure(); }
    this.select(c, r); this.reveal(); $('#sf-hits').textContent = `${s.at + 1} of ${s.list.length}`;
  },
  replace(all) {
    const s = this.seek, to = $('#sf-put').value; if (!s?.list.length) return toast('Nothing found to replace');
    const re = new RegExp(s.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), out = {};
    for (const k of all ? s.list : [s.list[Math.max(0, s.at)]]) { const v = this.sheet.cells[k] ?? '', n = v.replace(re, () => to); if (n !== v) out[k] = n; }
    const n = Object.keys(out).length; if (!n) return toast('That is the answer of a formula, so it cannot be replaced');
    this.change(out); toast(`${n} cell${n === 1 ? '' : 's'} changed`); this.find(s.q);
  },

  /* ================= buttons ================= */
  async act(a, val) {
    if (this.editing && a !== 'fn' && a !== 'panel' && a !== 'sum') this.quit();
    const b = this.box();
    switch (a) {
      case 'undo': if (this.past.length) { this.ahead.push(this.book); this.show(this.past.pop()); if (this.sel.c2 >= this.cols) this.select(0, 0); } return;
      case 'redo': if (this.ahead.length) { this.past.push(this.book); this.show(this.ahead.pop()); } return;
      case 'ok': return;
      case 'panel': return this.panel === val ? this.closePanel() : this.openPanel(val);
      case 'bold': return this.toggle('b');
      case 'toggle': return this.toggle(val);
      case 'plain': { const out = {}; for (const k of this.chosen(true)) if (this.sheet.style[k]) out[k] = null; return this.change(null, out); }
      case 'look': {
        const at = val.indexOf(':'), k = val.slice(0, at), v = val.slice(at + 1), part = { [k]: v };
        // White words belong with the dark fill, and dark ones with the rest.
        if (k === 'bg' && v === '#0B6157') part.c = '#FFFFFF'; else if (k === 'bg' && this.sheet.style[this.ref]?.c === '#FFFFFF') part.c = '';
        if (k === 'nf') part.dp = null;
        return this.look(part);
      }
      case 'places': { const l = this.sheet.style[this.ref] || {}; return this.look({ nf: l.nf && l.nf !== 'date' && l.nf !== 'text' ? l.nf : 'num', dp: Math.min(6, Math.max(0, (l.dp ?? (l.nf === 'pct' ? 0 : 2)) + +val)) }); }
      case 'sum': return this.sum();
      case 'total': return toast(this.totals);
      case 'row': case 'col': {
        const r = a === 'row', n = Math.min(r ? 500 : 25, r ? b.r1 - b.r0 + 1 : b.c1 - b.c0 + 1), one = (r ? b.r1 - b.r0 : b.c1 - b.c0) >= (r ? 500 : 25) ? 1 : n, at = r ? b.r0 : b.c0;
        if (this.filter) { this.filter = null; }
        this.put(SheetBook.shift(this.book, this.book.at, r ? 'r' : 'c', val === 'below' || val === 'right' ? at + one : at, val === 'delete' ? -one : one));
        if (val === 'below') this.select(this.sel.c, at + one); else if (val === 'right') this.select(at + one, this.sel.r); else this.select(r ? this.sel.c : at, r ? at : this.sel.r);
        return this.panel === 'cells' && this.openPanel('cells');
      }
      case 'wide': {
        const width = { ...this.sheet.width };
        for (let c = b.c0; c <= Math.min(b.c1, this.cols - 1); c++) width[colName(c)] = +val ? Math.min(420, Math.max(40, Math.round(this.width(c) / this.grow) + 16 * val)) : Math.ceil(this.fits(c) / this.grow);
        return this.put(this.swap({ ...this.sheet, width }));
      }
      case 'freeze': { const f = [...this.sheet.frozen], i = val === 'row' ? 0 : 1; f[i] = f[i] ? 0 : 1; this.put(this.swap({ ...this.sheet, frozen: f })); return this.openPanel('cells'); }
      case 'fill': return this.fill(val);
      case 'sort': this.closePanel(); return this.sort(!!val);
      case 'filter': this.closePanel(); return this.askFilter();
      case 'unfilter': this.filter = null; this.measure(); this.select(this.sel.c, this.sel.r); this.reveal(); this.closePanel(); return this.context();
      case 'fn': return this.useFn(val);
      case 'hit': return this.hit(+val);
      case 'swap-one': return this.replace(false);
      case 'swap-all': return this.replace(true);
      case 'copy': case 'cut': {
        const text = this.take();
        try { await navigator.clipboard.writeText(text); } catch { /* still kept here for Paste */ }
        if (a === 'cut') this.wipe();
        this.closePanel(); return toast(a === 'cut' ? 'Cut' : 'Copied');
      }
      case 'paste': { let t = ''; try { t = (await navigator.clipboard.readText()).replace(/\r/g, ''); } catch { /* not allowed: use what was copied here */ } this.closePanel(); return this.paste(t); }
      case 'wipe': this.closePanel(); return this.wipe();
      case 'tab': return this.goTab(+val);
      case 'add-tab': {
        this.closePanel();
        let n = this.book.sheets.length + 1; while (this.book.sheets.some(s => s.name === `Sheet ${n}`)) n++;
        this.put({ sheets: [...this.book.sheets, SheetBook.blank(`Sheet ${n}`)], at: this.book.sheets.length });
        return this.select(0, 0);
      }
      case 'name-tab': {
        const old = this.sheet.name, name = (await Dialog.ask({ title: 'Name this sheet', value: old, ok: 'Save' }))?.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
        if (!name || name === old) return;
        if (this.book.sheets.some((s, i) => i !== this.book.at && s.name.toLowerCase() === name.toLowerCase())) return toast('Another sheet has that name');
        const put = `'${name.replace(/'/g, "''")}'!`, re = /"(?:[^"]|"")*"|('(?:[^']|'')+'|[A-Za-z_][\w.]*)!/g;
        this.put({ ...this.book, sheets: this.book.sheets.map((s, i) => {
          const cells = {}; for (const k in s.cells) cells[k] = s.cells[k][0] === '=' ? s.cells[k].replace(re, (all, n) => n && n.replace(/^'|'$/g, '').replace(/''/g, "'").toLowerCase() === old.toLowerCase() ? put : all) : s.cells[k];
          return { ...s, cells, name: i === this.book.at ? name : s.name };
        }) });
        return this.tabs();
      }
      case 'drop-tab': {
        if (!await Dialog.confirm({ title: `Delete “${this.sheet.name}”?`, message: 'You can bring it back with Undo until you close this file.', ok: 'Delete', danger: true })) return;
        this.closePanel(); this.more = 0;
        this.put({ sheets: this.book.sheets.filter((_, i) => i !== this.book.at), at: Math.max(0, this.book.at - 1) });
        return this.select(0, 0);
      }
      case 'chart': this.closePanel(); return SheetChart.open(this);
      case 'save-as': this.closePanel(); return this.download();
      case 'file': this.closePanel(); return openSheetFile();
      case 'templates': return Library.open('paper');
    }
  },

  /** The numbers above, or to the left, or the ones chosen. */
  sum() {
    if (this.editing) { if (this.bar.value) return this.useFn('SUM'); this.quit(); }
    const S = this.sheet, b = this.box(), num = (c, r) => c >= 0 && r >= 0 && typeof SheetCalc.value(refOf(c, r)) === 'number';
    if (this.many) {
      const across = b.r0 === b.r1, out = {}, end = Math.min(b.r1, SheetCalc.size(S)[1] - 1);
      if (across) { const c = (S.cells[refOf(b.c1, b.r0)] ?? '') === '' ? b.c1 : b.c1 + 1; out[refOf(c, b.r0)] = `=SUM(${refOf(b.c0, b.r0)}:${refOf(c - 1, b.r0)})`; }
      else { let r = end + 1; const free = Array.from({ length: b.c1 - b.c0 + 1 }, (_, i) => S.cells[refOf(b.c0 + i, end)] ?? '').every(v => v === ''); if (free) r = end; for (let c = b.c0; c <= b.c1; c++) out[refOf(c, r)] = `=SUM(${refOf(c, b.r0)}:${refOf(c, r - 1)})`; }
      if (Object.keys(out).some(k => (S.cells[k] ?? '') !== '')) return toast('The next cell is not empty, so the total was not put there');
      this.change(out); const [c, r] = refAt(Object.keys(out)[0]); return this.select(c, r);
    }
    const { c, r } = this.sel; let a = r - 1, z = c - 1;
    while (a >= 0 && !num(c, a) && (S.cells[refOf(c, a)] ?? '') === '' && r - a < 4) a--;
    const last = a; while (num(c, a)) a--;
    while (num(z, r)) z--;
    const v = last > a ? `=SUM(${refOf(c, a + 1)}:${refOf(c, r - 1)})` : z < c - 1 ? `=SUM(${refOf(z + 1, r)}:${refOf(c - 1, r)})` : '=SUM(';
    if (v.endsWith('(')) { this.bar.focus(); this.bar.value = v; this.echo(); return toast('Tap the cells to add up, or type them'); }
    this.change({ [this.ref]: v });
  },
  useFn(f) {
    const eg = SHEET_HELP.flatMap(g => g[1]).find(x => x[0] === f)?.[2] ?? '', inside = this.many && /^A1:A9$/.test(eg);
    this.closePanel();
    if (this.editing && this.bar.value) { const v = this.bar.value; this.bar.setRangeText(`${v[0] === '=' ? '' : '='}${f}(`, this.bar.selectionStart, this.bar.selectionEnd, 'end'); return this.echo(); }
    if (inside) { const b = this.box(), r1 = Math.min(b.r1, Math.max(b.r0, SheetCalc.size(this.sheet)[1] - 1)); this.select(b.c0, r1 + 1); this.change({ [this.ref]: `=${f}(${refOf(b.c0, b.r0)}:${refOf(b.c1, r1)})` }); return; }
    this.bar.focus(); this.bar.value = `=${f}(${eg})`; this.echo();
    // The part to change is ready to be typed over, or tapped over.
    const a = f.length + 2; this.bar.setSelectionRange(a, a + eg.length); this.pointed = eg ? [a, a + eg.length] : null;
  },
  fits(c) {
    let w = 40;
    const h = Math.min(3000, SheetCalc.size(this.sheet)[1]);
    for (let r = 0; r < h; r++) { const k = refOf(c, r); if (this.sheet.cells[k] === undefined) continue; w = Math.max(w, this.span(SheetCalc.show(k), this.sheet.style[k]?.b)); }
    return Math.min(420, Math.ceil(w));
  },

  async download() { this.quit(); return SheetOut.ask($('#editor-title').value.trim() || 'Spreadsheet', SheetBook.save(this.book)); },
  serialize() {
    // Typing that has not been finished yet is saved without being taken away.
    if (this.editing && this.bar.value !== (this.sheet.cells[this.ref] ?? '')) {
      const cells = { ...this.sheet.cells, [this.ref]: this.bar.value }, book = this.swap({ ...this.sheet, cells }); SheetCalc.use(book); const out = SheetBook.save(book); SheetCalc.use(this.book); return out;
    }
    return SheetBook.save(this.book);
  },
  props() { const { formulas, ...rest } = Editor.rec?.props || {}; return { ...rest, cells: Object.keys(this.book.sheets[0].cells).length }; },
  destroy() { this.off?.forEach(f => f()); cancelAnimationFrame(this.wait); }
});

/* ---------- leaving the app ---------- */
const SheetOut = {
  base: name => name.replace(/\.(csv|xlsx?|ods)$/i, ''),
  ask(name, raw, formulas) {
    Sheet.open(`<div id="so-all"><h2 id="sheet-title">Save a copy</h2><p class="sheet-sub">${esc(this.base(name))}</p>
      <div class="ds-formats">${[['xlsx', 'Excel', 'Everything'], ['pdf', 'PDF', 'To print or send'], ['csv', 'CSV', 'Values only']].map(([v, a, b]) => `<button type="button" data-so="${v}"><b>${a}</b><span>${b}</span></button>`).join('')}</div></div>`);
    $('#so-all').onclick = async e => {
      const v = e.target.closest('[data-so]')?.dataset.so; if (!v) return;
      Sheet.close();
      try { const f = await this.make(v, name, raw, formulas); downloadBlob(f.blob, f.name); } catch (err) { console.error(err); toast('That could not be saved: ' + err.message); }
    };
  },
  async make(kind, name, raw, formulas) {
    const base = this.base(name);
    if (kind === 'xlsx') return { blob: (await Office.xlsx(raw, { formulas, sheetName: base })).blob, name: `${base}.xlsx` };
    if (kind === 'csv') return { blob: new Blob(['\uFEFF' + SheetBook.plain(raw)], { type: 'text/csv' }), name: `${base}.csv` };
    return { blob: await this.pdf(base, raw, formulas), name: `${base}.pdf` };
  },
  /** Every tab as a ruled table, on its side when it is wide. */
  async pdf(title, raw, formulas) {
    const L = PdfOps.lib, doc = await L.PDFDocument.create(), book = SheetBook.open(raw, formulas), was = SheetCalc.book; doc.setTitle(title);
    const font = await doc.embedFont(L.StandardFonts.Helvetica), bold = await doc.embedFont(L.StandardFonts.HelveticaBold), pics = new Map();
    const rgb = h => L.rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
    SheetCalc.use(book);
    try {
      for (let s = 0; s < book.sheets.length; s++) {
        const sheet = book.sheets[s], [w, h] = SheetCalc.size(sheet);
        if (!w) continue;
        const wide = Array.from({ length: w }, (_, c) => (sheet.width[colName(c)] || 96) * .75), all = wide.reduce((a, b) => a + b, 0), side = all > 530, W = side ? 841.9 : 595.3, HH = side ? 595.3 : 841.9, m = 32;
        const k = Math.max(.5, Math.min(1, (W - 2 * m) / all)), size = 9 * k, rowH = 18 * k;
        // Too wide even when made smaller: the rest of the columns go on more pages.
        const groups = []; let g = [], x = 0;
        wide.forEach((v, c) => { if (g.length && x + v * k > W - 2 * m + .5) { groups.push(g); g = []; x = 0; } g.push(c); x += v * k; }); groups.push(g);
        for (const cols of groups) {
          const head = Math.max(sheet.frozen[0], sheet.style.A1?.b ? 1 : 0); let page, y;
          const draw = async r => {
            let at = m, done = -1;
            for (const [i, c] of cols.entries()) {
              if (i <= done) continue;
              const ref = refOf(c, r), st = sheet.style[ref] || {}, own = wide[c] * k, text = String(SheetCalc.show(ref, s)), v = SheetCalc.value(ref, s); let cw = own;
              /* Words too long for their cell run on over the empty ones beside it, as on the screen. */
              if (text && typeof v === 'string' && (!st.al || st.al === 'l')) {
                const t = text.replace(/\s*\n\s*/g, ' '); let need; try { need = (st.b ? bold : font).widthOfTextAtSize(t, size); } catch { need = PdfMark.measure({ text: t, size }).w; }
                for (done = i; need > cw - 6 && done + 1 < cols.length; done++) { const next = refOf(cols[done + 1], r); if (![undefined, ''].includes(sheet.cells[next]) || sheet.style[next]?.bg) break; cw += wide[cols[done + 1]] * k; }
              }
              if (st.bg) page.drawRectangle({ x: at, y: y - rowH, width: own, height: rowH, color: rgb(st.bg) });
              page.drawRectangle({ x: at, y: y - rowH, width: cw, height: rowH, borderWidth: .4, borderColor: L.rgb(.78, .84, .83) });
              if (text) {
                const f = st.b ? bold : font, room = cw - 6; let t = text.replace(/\s*\n\s*/g, ' '), tw = 0, ok = true;
                try { tw = f.widthOfTextAtSize(t, size); } catch { ok = false; }
                const al = st.al || (typeof v === 'number' || v instanceof XDate ? 'r' : 'l'), put = z => al === 'r' ? at + cw - 3 - z : al === 'c' ? at + (cw - z) / 2 : at + 3;
                if (ok) { while (t.length > 1 && tw > room) { t = t.replace(/….?$/, '').slice(0, -1) + '…'; tw = f.widthOfTextAtSize(t, size); } page.drawText(t, { x: put(tw), y: y - rowH / 2 - size * .34, size, font: f, color: st.c ? rgb(st.c) : L.rgb(.08, .13, .13) }); }
                else {
                  const key = [t, size, st.c, room].join('|'); let p = pics.get(key);
                  if (!p) { let u = t; while (u.length > 1 && PdfMark.measure({ text: u, size }).w > room) u = u.replace(/…$/, '').slice(0, -1) + '…'; p = await PdfMark.picture(doc, [u], size, st.c || '#142121'); p.words = u; pics.set(key, p); }
                  const px = put(Math.min(room, p.w)), py = y - rowH / 2 - p.h / 2;
                  page.drawImage(p.image, { x: px, y: py, width: p.w, height: p.h }); PdfWords.put(doc, page, p.words, px, py + p.h - size * .95, size, p.w - 1);
                }
              }
              at += cw;
            }
            y -= rowH;
          };
          const fresh = async first => { page = doc.addPage([W, HH]); y = HH - m; if (first) { const t = book.sheets.length > 1 ? sheet.name : title; try { page.drawText(t, { x: m, y: y - 10, size: 13, font: bold }); } catch { const p = await PdfMark.picture(doc, [t], 13, '#111111'); page.drawImage(p.image, { x: m, y: y - 14, width: p.w, height: p.h }); PdfWords.put(doc, page, t, m, y - 14 + p.h - 13 * .95, 13, p.w - 1); } y -= 26; } else for (let r = 0; r < head; r++) await draw(r); };
          await fresh(true);
          for (let r = 0; r < h; r++) { if (y - rowH < m) await fresh(false); await draw(r); }
        }
      }
      if (!doc.getPageCount()) throw new Error('the sheet is empty');
      return new Blob([await doc.save()], { type: 'application/pdf' });
    } finally { if (was) SheetCalc.use(was); }
  }
};
