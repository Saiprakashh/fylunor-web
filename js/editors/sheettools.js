/* Fylunor — the tools round the spreadsheet grid.
 *
 * Part of js/editors/sheet.js, which takes SheetTools in as its own and shows
 * SHEET_PANELS under its buttons. js/sheetmore.js says what a rule, a list or a
 * chart in a sheet is; this is where people make and change them.
 */

/* Every function worth telling about: name, what it does, and how it looks filled in. */
const SheetHelp = {
  TEXT: `Add up
SUM|Adds numbers|A1:A9
AVERAGE|The average|A1:A9
COUNT|How many numbers|A1:A9
COUNTA|How many filled cells|A1:A9
COUNTBLANK|How many empty cells|A1:A9
COUNTUNIQUE|How many different ones|A1:A9
MIN|The smallest|A1:A9
MAX|The largest|A1:A9
MEDIAN|The one in the middle|A1:A9
MODE|The one that comes most|A1:A9
SUMPRODUCT|Multiplies row by row, then adds|B1:B9,C1:C9
SUBTOTAL|Adds only the rows that show|9,A1:A9
LARGE|The second largest, and so on|A1:A9,2
SMALL|The second smallest, and so on|A1:A9,2
RANK|Its place among the others|A1,A1:A9
PERCENTILE|Below this are 90% of them|A1:A9,0.9
QUARTILE|A quarter of them are below this|A1:A9,1
STDEV|How spread out they are|A1:A9
=Only some rows
SUMIF|Adds rows that match|B1:B9,"Food",D1:D9
SUMIFS|Adds rows passing two tests|D1:D9,B1:B9,"Food",C1:C9,">100"
COUNTIF|Counts cells that match|B1:B9,"Paid"
COUNTIFS|Counts rows passing two tests|B1:B9,"Paid",C1:C9,">100"
AVERAGEIF|Average of rows that match|B1:B9,"Food",D1:D9
AVERAGEIFS|Average of rows passing two tests|D1:D9,B1:B9,"Food",C1:C9,">100"
MAXIFS|The largest of rows that match|D1:D9,B1:B9,"Food"
MINIFS|The smallest of rows that match|D1:D9,B1:B9,"Food"
=Lists that fill by themselves
FILTER|Only the rows you want|A1:D9,B1:B9="Paid","None"
SORT|A list in order|A1:D9,2,1
SORTBY|A list in the order of another|A1:A9,C1:C9,-1
UNIQUE|Each one once|A1:A9
SEQUENCE|Numbers in a row|10,1,1,1
TRANSPOSE|Rows become columns|A1:C5
TAKE|The first few rows|A1:C9,5
DROP|All but the first few rows|A1:C9,1
CHOOSECOLS|Only some columns|A1:D9,1,4
VSTACK|One list under another|A1:B5,D1:E5
HSTACK|One list beside another|A1:A5,D1:D5
TOCOL|Everything in one column|A1:C5,1
WRAPROWS|One list folded into rows|A1:A12,3
=Find and look up
XLOOKUP|Finds in one column, gives from another|A1,D1:D9,F1:F9,"Not found"
VLOOKUP|Finds a row by its first column|A1,D1:F9,2,FALSE
HLOOKUP|Finds a column by its first row|A1,D1:H3,2,FALSE
INDEX|The cell at a row and column|A1:C9,2,3
MATCH|Which place it is in|A1,D1:D9,0
XMATCH|Which place, from either end|A1,D1:D9
LOOKUP|The last one not above it|A1,D1:D9,E1:E9
CHOOSE|The first, second or third|A1,"Low","Middle","High"
OFFSET|Cells some way from here|A1,1,0,5,1
INDIRECT|The cell whose name is written|"A"&B1
ROW|The number of this row|
COLUMN|The number of this column|
=Decide
IF|One answer or another|A1>10,"Yes","No"
IFS|The first that is true|A1>=90,"A",A1>=75,"B",TRUE,"C"
SWITCH|An answer for each value|A1,1,"One",2,"Two","Other"
AND|Whether all are true|A1>0,B1>0
OR|Whether any is true|A1>0,B1>0
NOT|The other way round|A1>0
IFERROR|Something else on an error|A1/B1,0
IFNA|Something else when not found|VLOOKUP(A1,D1:E9,2,FALSE),"None"
ISBLANK|Whether it is empty|A1
ISNUMBER|Whether it is a number|A1
LET|Give a part a name|x,A1*2,x+x*18%
=Rounding and numbers
ROUND|Rounds to 2 places|A1,2
ROUNDUP|Always up|A1,0
ROUNDDOWN|Always down|A1,0
MROUND|To the nearest 5|A1,5
CEILING|Up to the next 10|A1,10
FLOOR|Down to the last 10|A1,10
INT|The whole part|A1
MOD|What is left after dividing|A1,3
ABS|Without the minus|A1
POWER|To the power of|A1,2
SQRT|Square root|A1
RANDBETWEEN|Any number between two|1,100
GCD|Largest number that divides both|A1,B1
LCM|Smallest number both divide|A1,B1
=Dates and times
TODAY|Today|
NOW|Today and the time|
DATE|A date from year, month, day|2026,12,31
DAYS|Days between two dates|B1,A1
EDATE|Some months later|A1,3
EOMONTH|The last day of a month|A1,0
DATEDIF|Full years between|A1,B1,"Y"
NETWORKDAYS|Working days between|A1,B1
NETWORKDAYS.INTL|Working days, only Sunday off|A1,B1,11
WORKDAY|Some working days later|A1,10
WEEKDAY|Which day of the week|A1,2
WEEKNUM|Which week of the year|A1
YEAR|The year|A1
MONTH|The month|A1
DAY|The day|A1
TIME|A time from hours and minutes|9,30,0
HOUR|The hour|A1
MINUTE|The minutes|A1
YEARFRAC|Part of a year between|A1,B1
=Words
CONCAT|Joins words|A1," ",B1
TEXTJOIN|Joins many with something between|", ",TRUE,A1:A9
INWORDS|An amount in words|A1,"rupees only"
TEXT|A number written your way|A1,"#,##0.00"
UPPER|ALL CAPITALS|A1
LOWER|all small letters|A1
PROPER|Capital On Each Word|A1
TRIM|Removes extra spaces|A1
CLEAN|Removes marks that cannot be seen|A1
LEFT|The first letters|A1,3
RIGHT|The last letters|A1,4
MID|Letters from the middle|A1,2,5
LEN|How many letters|A1
FIND|Where a word starts|"-",A1
SUBSTITUTE|Changes one word for another|A1,"old","new"
REPLACE|Changes letters by place|A1,1,3,"X"
TEXTBEFORE|What is before a mark|A1,"@"
TEXTAFTER|What is after a mark|A1,"@"
TEXTSPLIT|Cut into cells at a mark|A1,","
VALUE|Words into a number|A1
REPT|The same again and again|"★",A1
=Loans and savings
PMT|The instalment on a loan|9%/12,60,-500000
IPMT|Interest in one instalment|9%/12,1,60,-500000
PPMT|Loan paid back in one instalment|9%/12,1,60,-500000
NPER|How many instalments|9%/12,-10000,500000
RATE|The interest being charged|60,-10624,500000
FV|What saving monthly grows to|7%/12,120,-5000
PV|What it is worth today|7%/12,120,-5000
CUMIPMT|Interest over many instalments|9%/12,60,500000,1,12
NPV|Worth of money to come|10%,B1:B5
IRR|The return each year|A1:A6
XIRR|The return, with dates|B1:B6,A1:A6
RRI|Growth each year|5,A1,B1
SLN|Loss in value each year|A1,B1,10
DB|Loss in value, more at first|A1,B1,10,1
EFFECT|The true yearly interest|12%,12`,
  get groups() { if (!this.list) { this.list = []; for (const [i, l] of this.TEXT.split('\n').entries()) { if (!i || l[0] === '=') { this.list.push([l.replace(/^=/, ''), []]); continue; } const p = l.split('|'); this.list[this.list.length - 1][1].push([p[0], p[1], p.slice(2).join('|')]); } } return this.list; },
  of(f) { this.map ||= new Map(this.groups.flatMap(g => g[1]).map(x => [x[0], x])); return this.map.get(f); }
};

const SheetUI = {
  chip: (act, val, t, on, more = '') => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sh="${act}" data-val="${val}"${on === undefined ? '' : ` aria-pressed="${!!on}"`}${more}>${t}</button>`,
  tile: (act, ic, l, v = '') => `<button type="button" class="dp-tile" data-sh="${act}" data-val="${v}">${icon(ic)}${l}</button>`,
  step: (act, out, less, more) => `<div class="dp-step"><button type="button" class="etool" data-sh="${act}" data-val="-1" aria-label="${less}">${icon('i-minus')}</button><output>${out}</output><button type="button" class="etool" data-sh="${act}" data-val="1" aria-label="${more}">${icon('i-plus')}</button></div>`,
  EDGES: [['all', 'All lines', 'M4 4h16v16H4zM12 4v16M4 12h16'], ['out', 'Round the outside', 'M4 4h16v16H4z'], ['b', 'Line under', 'M4 20h16'], ['t', 'Line above', 'M4 4h16'], ['B', 'Thick line under', 'M4 19h16'], ['tB', 'Total line', 'M4 5h16M4 19h16'], ['none', 'No lines', 'M5 5l14 14M19 5L5 19']],
  SIZES: [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36]
};

const SHEET_PANELS = {
  colour() {
    const l = this.sheet.style[this.ref] || {}, { chip, step, EDGES } = SheetUI, dot = (k, [v, n]) => `<button type="button" class="dp-dot${v ? '' : ' is-none'}${(l[k] || '') === v ? ' on' : ''}" ${v ? `style="--c:${v}"` : ''} data-sh="look" data-val="${k}:${v}" aria-label="${n}" aria-pressed="${(l[k] || '') === v}"></button>`;
    const any = (k, n) => `<label class="dp-dot dp-any" aria-label="${n}"><input type="color" data-any="${k}" value="${(l[k] || '#0B7A6B').toLowerCase()}"></label>`;
    return `<p class="dp-label">Fill</p><div class="dp-row">${SHEET_FILLS.map(f => dot('bg', f)).join('')}${any('bg', 'Any fill colour')}</div><p class="dp-label">Text</p><div class="dp-row">${SHEET_INKS.map(f => dot('c', f)).join('')}${any('c', 'Any text colour')}</div>
      <div class="dp-two" style="margin-top:var(--s3)"><div class="dp-seg">${[['l', 'i-align-l', 'Left'], ['c', 'i-align-c', 'Centre'], ['r', 'i-align-r', 'Right']].map(([v, ic, n]) => `<button type="button" class="${l.al === v ? 'on' : ''}" data-sh="look" data-val="al:${l.al === v ? '' : v}" aria-label="${n}">${icon(ic)}</button>`).join('')}</div>
      <div class="dp-row">${[['i', '<i>I</i>', 'Italic'], ['u', '<u>U</u>', 'Underline'], ['st', '<s>S</s>', 'Crossed out']].map(([v, g, n]) => chip('toggle', v, g, !!l[v], ` aria-label="${n}"`)).join('')}</div></div>
      <div class="dp-two" style="margin-top:var(--s3)"><div><p class="dp-label" style="margin-top:0">Text size</p>${step('size', l.fs || 11, 'Smaller', 'Larger')}</div><div><p class="dp-label" style="margin-top:0">Long words</p><div class="dp-seg"><button type="button" class="${l.w ? '' : 'on'}" data-sh="look" data-val="w:">One line</button><button type="button" class="${l.w ? 'on' : ''}" data-sh="look" data-val="w:1">Fold</button></div></div></div>
      <p class="dp-label">Lines</p><div class="dp-row">${EDGES.map(([v, n, d]) => `<button type="button" class="dp-chip is-sym" data-sh="edge" data-val="${v}" aria-label="${n}" title="${n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${/B/.test(v) ? 3 : 1.8}" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}</div>
      <div class="dp-row">${chip('table', '', `${icon('i-rows')}Make it a table`)}${chip('brush', '', `${icon('i-brush')}Copy this look`)}${chip('plain', '', 'Plain')}</div>`;
  },
  number() {
    const l = this.sheet.style[this.ref] || {}, { chip, step } = SheetUI, one = ([v, n]) => chip('look', `nf:${v}`, n, (l.nf || '') === v), day = SheetDate.serial(2026, 12, 23) + .7291667;
    return `<div class="dp-row">${[['', 'As typed'], ['num', '1,234.00'], ['₹', '₹ Rupees'], ['pct', '12%'], ['text', 'Text'], ['$', '$'], ['€', '€'], ['£', '£']].map(one).join('')}</div>
      <p class="dp-label">Dates and times</p><div class="dp-row">${Object.keys(SheetDate.LOOKS).map(k => one([k, k === 'hours' ? '38:30 hours' : SheetDate.dress(day, k)])).join('')}</div>
      <div class="dp-row"><span class="dp-label" style="margin:0;align-self:center">Decimal places</span>${step('places', l.dp ?? (l.nf === 'pct' ? 0 : 2), 'Fewer', 'More')}</div>`;
  },
  cells() {
    const b = this.box(), n = b.r1 - b.r0 + 1, m = b.c1 - b.c0 + 1, [fr, fc] = this.sheet.frozen, { chip } = SheetUI, S = this.sheet, rows = n > 500 ? 1 : n, cols = m > 25 ? 1 : m;
    const hid = (S.hideR?.length || 0) + (S.hideC?.length || 0), joined = this.joinedIn(b.c0, b.r0, b.c1, b.r1);
    return `<p class="dp-label">Rows</p><div class="dp-row">${chip('row', 'above', 'Add above')}${chip('row', 'below', 'Add below')}${chip('dup', '', 'Copy row')}${chip('row', 'delete', rows > 1 && n <= 500 ? `Delete ${rows} rows` : 'Delete row')}${chip('hide', 'r', rows > 1 ? 'Hide them' : 'Hide row')}${chip('tall', '-1', 'Shorter')}${chip('tall', '1', 'Taller')}</div>
      <p class="dp-label">Columns</p><div class="dp-row">${chip('col', 'left', 'Add before')}${chip('col', 'right', 'Add after')}${chip('col', 'delete', cols > 1 ? `Delete ${cols} columns` : 'Delete column')}${chip('hide', 'c', cols > 1 ? 'Hide them' : 'Hide column')}${chip('wide', '-1', 'Narrower')}${chip('wide', '1', 'Wider')}${chip('wide', '0', 'Fit')}</div>
      ${hid ? `<div class="dp-row" style="margin-top:var(--s3)">${chip('unhide', '', `Show ${hid} hidden`)}</div>` : ''}
      <p class="dp-label">Cells</p><div class="dp-row">${this.many ? chip('join', '', 'Join into one') : ''}${joined ? chip('unjoin', '', 'Split joined cells') : ''}${chip('fill', 'down', 'Fill down')}${chip('fill', 'right', 'Fill across')}${chip('freeze-values', '', 'Keep answers, drop formulas')}</div>
      <p class="dp-label">Keep in view</p><div class="dp-row">${chip('freeze', 'row', 'Top row', fr > 0)}${chip('freeze', 'col', 'First column', fc > 0)}${chip('freeze', 'here', `All above and before ${this.ref}`)}</div>`;
  },
  sort() {
    const n = colName(this.sel.c), { chip } = SheetUI;
    return `<p class="dp-label">By column ${n}</p><div class="dp-row">${chip('sort', '1', 'A to Z, small to large')}${chip('sort', '', 'Z to A, large to small')}${chip('sort-more', '', 'By more columns')}</div>
      <div class="dp-row">${chip('filter', '', `${icon('i-filter')}Show only some rows`)}${this.filter ? chip('unfilter', '', 'Show all') : ''}</div>
      <p class="dp-label">Tidy the list</p><div class="dp-row">${chip('dedupe', '', 'Remove repeats')}${chip('split', '', 'Split into columns')}${chip('tidy', '', 'Clean the words')}</div>`;
  },
  more() {
    const { tile } = SheetUI, many = this.book.sheets.filter(s => !s.off).length > 1, off = this.book.sheets.some(s => s.off);
    return `<div class="dp-tiles">${tile('scan', 'i-scan', 'Scan a table')}${tile('chart', 'i-chart', 'Chart')}${tile('pivot', 'i-summarise', 'Summary table')}${tile('rules', 'i-brush', 'Colour rules')}${tile('check', 'i-list', 'Drop-down lists')}${tile('form', 'i-form', 'Fill as a form')}${tile('panel', 'i-sum', 'Functions', 'functions')}
      ${tile('panel', 'i-search', 'Find and replace', 'find')}${tile('note', 'i-comment', 'Note on a cell')}${tile('names', 'i-tag', 'Named cells')}</div>
      <p class="dp-label">Copy and paste</p><div class="dp-tiles">${tile('copy', 'i-copy', 'Copy')}${tile('cut', 'i-minus', 'Cut')}${tile('paste', 'i-import', 'Paste')}${tile('paste-as', 'i-hash', 'Paste values only', 'values')}${tile('paste-as', 'i-bucket', 'Paste look only', 'look')}${tile('wipe', 'i-erase', 'Empty cells')}</div>
      <p class="dp-label">Sheets</p><div class="dp-tiles">${tile('add-tab', 'i-plus', 'Add a sheet')}${tile('name-tab', 'i-type', 'Name this sheet')}${tile('copy-tab', 'i-copy', 'Copy this sheet')}${many ? tile('move-tab', 'i-turn-l', 'Move left', '-1') + tile('move-tab', 'i-turn-r', 'Move right', '1') + tile('hide-tab', 'i-quiet', 'Hide this sheet') : ''}${off ? tile('show-tabs', 'i-rows', 'Show hidden sheets') : ''}${this.book.sheets.length > 1 ? tile('drop-tab', 'i-trash', 'Delete this sheet') : ''}</div>
      <p class="dp-label">Size on the screen</p>${SheetUI.step('zoom', `${Math.round(this.zoom * 100)}%`, 'Smaller', 'Larger')}
      <p class="dp-label">File</p><div class="dp-tiles">${tile('save-as', 'i-share', 'Excel, PDF, CSV')}${tile('file', 'i-sheet', 'Open a file')}${tile('templates', 'i-template', 'Ready-made sheets')}</div>`;
  },
  functions() {
    return `<div class="dp-find sh-seek"><input id="sf-fn" type="search" placeholder="What do you want to do?" aria-label="Find a function" autocomplete="off"></div><div id="sf-fns">${this.fnList('')}</div>`;
  }
};

const SheetTools = {
  /* ================= buttons ================= */
  async tool(a, val, b) {
    const S = this.sheet, chosen = () => this.chosen(true);
    switch (a) {
      case 'size': { const now = S.style[this.ref]?.fs || 11, L = SheetUI.SIZES, i = L.findIndex(x => x >= now); return this.look({ fs: (v => v === 11 ? '' : v)(L[Math.max(0, Math.min(L.length - 1, i + +val))]) }); }
      case 'edge': {
        const out = {}, tall = b.r1 - b.r0 > 2000 ? Math.max(200, SheetCalc.size(S)[1]) : Infinity;
        for (const k of chosen()) {
          const [c, r] = refAt(k); if (r > tall) continue;
          const had = S.style[k]?.bd || '', bd = val === 'none' ? '' : val === 'all' ? 'trbl' : val === 'out' ? (r === b.r0 ? 't' : '') + (c === b.c1 ? 'r' : '') + (r === b.r1 ? 'b' : '') + (c === b.c0 ? 'l' : '') : (/t/.test(val) && r === b.r0 ? 't' : '') + (/B/.test(val) && r === b.r1 ? 'B' : /b/.test(val) && r === b.r1 ? 'b' : '');
          const all = val === 'none' ? '' : [...new Set([...had].filter(x => !bd.toLowerCase().includes(x.toLowerCase())).concat([...bd]))].join('');
          const l = { ...(S.style[k] || {}) }; if (all) l.bd = all; else delete l.bd; out[k] = l;
        }
        return this.change(null, out);
      }
      case 'table': {
        const t = this.block(), out = {}; if (t.r1 <= t.r0) return toast('Tap a cell inside a table first');
        for (let r = t.r0; r <= t.r1; r++) for (let c = t.c0; c <= t.c1; c++) { const k = refOf(c, r), l = { ...(S.style[k] || {}), bd: 'trbl' }; if (r === t.r0) Object.assign(l, { b: 1, bg: '#0B6157', c: '#FFFFFF' }); else if (r > t.r1 - t.total) Object.assign(l, { b: 1, bg: '#CFEFE6' }); else if ((r - t.r0) % 2 === 0) l.bg = '#F1F9F6'; else if (l.bg === '#F1F9F6') delete l.bg; out[k] = l; }
        const s = { ...S, style: { ...S.style, ...out }, frozen: t.r0 === 0 ? [1, S.frozen[1]] : S.frozen }; return this.put(this.swap(s));
      }
      case 'brush': this.brush = Object.fromEntries(this.chosen(true).slice(0, 5000).map(k => { const [c, r] = refAt(k); return [`${c - b.c0},${r - b.r0}`, S.style[k] || null]; })); this.brush.size = [b.c1 - b.c0 + 1, b.r1 - b.r0 + 1]; this.closePanel(); return this.context();
      case 'brush-off': this.brush = null; return this.context();
      case 'join': return this.joinCells(b);
      case 'unjoin': return this.put(this.swap({ ...S, joins: (S.joins || []).filter(j => !SheetMarks.meet(SheetMarks.box(j), b)) }));
      case 'hide': {
        const r = val === 'r', k = r ? 'hideR' : 'hideC', from = r ? b.r0 : b.c0, to = Math.min(r ? b.r1 : b.c1, from + (r ? 5000 : 200)); if (to - from + 1 >= (r ? this.rows : this.cols)) return toast('Some have to stay in view');
        const list = new Set(S[k] || []); for (let i = from; i <= to; i++) list.add(i);
        this.put(this.swap({ ...S, [k]: [...list].sort((x, y) => x - y) })); toast(`${r ? 'Rows' : 'Columns'} hidden. “Show hidden” brings them back.`);
        let i = to + 1; return r ? this.select(this.sel.c, i) : this.select(i, this.sel.r);
      }
      case 'unhide': { const s = { ...S }; delete s.hideR; delete s.hideC; return this.put(this.swap(s)); }
      case 'tall': { const h = { ...(S.height || {}) }; for (let r = b.r0; r <= Math.min(b.r1, b.r0 + 500); r++) { const i = this.line(r); if (i >= 0) h[r] = Math.min(400, Math.max(22, Math.round((this.Y(i + 1) - this.Y(i)) / this.grow) + 12 * val)); } return this.put(this.swap({ ...S, height: h })); }
      case 'dup': {
        const n = Math.min(100, b.r1 - b.r0 + 1), book = SheetBook.shift(this.book, this.book.at, 'r', b.r1 + 1, n), s = { ...book.sheets[book.at], cells: { ...book.sheets[book.at].cells }, style: { ...book.sheets[book.at].style } }, w = SheetCalc.size(S)[0];
        for (let r = 0; r < n; r++) for (let c = 0; c < w; c++) { const from = refOf(c, b.r0 + r), to = refOf(c, b.r1 + 1 + r), v = s.cells[from]; if (v !== undefined) s.cells[to] = v[0] === '=' ? '=' + SheetParse.slide(v.slice(1), 0, n) : v; if (s.style[from]) s.style[to] = s.style[from]; else delete s.style[to]; }
        this.filter = null; this.put({ ...book, sheets: book.sheets.map((x, i) => i === book.at ? s : x) }); return this.select(this.sel.c, b.r1 + 1);
      }
      case 'freeze-values': { const out = {}; for (const k of this.chosen()) if (S.cells[k]?.[0] === '=' && S.cells[k].length > 1) out[k] = this.still(k); for (const k of this.chosen()) if (SheetCalc.source(k) && out[SheetCalc.source(k)] !== undefined) out[k] = this.still(k); const n = Object.keys(out).length; if (!n) return toast('There are no formulas in the chosen cells'); this.change(out); return toast(`${n} answer${n === 1 ? '' : 's'} kept, without the formula`); }
      case 'paste-as': { let t = ''; try { t = (await navigator.clipboard.readText()).replace(/\r/g, ''); } catch { /* what was copied here is used */ } this.closePanel(); return this.paste(t, val); }
      case 'zoom': this.zoom = Math.min(2, Math.max(.6, Math.round((this.zoom + .1 * val) * 10) / 10)); this.face = null; this.need = null; this.measure(); this.render(true); if (this.view || this.tops) this.reveal(); return this.openPanel('more');
      case 'sort-more': this.closePanel(); return this.askSort();
      case 'dedupe': this.closePanel(); return this.askRepeats();
      case 'split': this.closePanel(); return this.askSplit();
      case 'tidy': return this.tidy();
      case 'pivot': this.closePanel(); return this.askSummary();
      case 'rules': this.closePanel(); return this.askRules();
      case 'check': this.closePanel(); return this.askCheck();
      case 'note': this.closePanel(); return this.askNote();
      case 'names': this.closePanel(); return this.askNames();
      case 'form': this.closePanel(); return SheetForm.open(this);
      case 'hint-fn': return this.finish(val);
      case 'hint-word': this.bar.value = val; this.echo(); this.commit(val); this.move(0, 1); this.was = this.sheet.cells[this.ref] ?? ''; this.bar.value = this.was; this.bar.select(); this.hint(); return this.render(true);
      case 'copy-tab': {
        let n = 2, name; do name = `${S.name.replace(/ \d+$/, '').slice(0, 27)} ${n++}`; while (this.book.sheets.some(s => s.name.toLowerCase() === name.toLowerCase()));
        this.closePanel(); const at = this.book.at + 1; this.put({ ...this.book, sheets: [...this.book.sheets.slice(0, at), { ...S, name }, ...this.book.sheets.slice(at)], at }); return this.select(0, 0);
      }
      case 'move-tab': { const l = [...this.book.sheets], i = this.book.at; let j = i + +val; while (l[j]?.off) j += +val; if (!l[j]) return toast(+val < 0 ? 'It is already the first' : 'It is already the last'); [l[i], l[j]] = [l[j], l[i]]; this.put({ ...this.book, sheets: l, at: j }); return this.openPanel('more'); }
      case 'hide-tab': { const at = this.book.sheets.findIndex((s, i) => i !== this.book.at && !s.off); if (at < 0) return; this.closePanel(); this.put({ ...this.book, sheets: this.book.sheets.map((s, i) => i === this.book.at ? { ...s, off: 1 } : s), at }); toast(`“${S.name}” is hidden. Formulas can still use it.`); return this.select(0, 0); }
      case 'show-tabs': this.closePanel(); this.put({ ...this.book, sheets: this.book.sheets.map(s => s.off ? { ...s, off: undefined } : s) }); return this.tabs();
      case 'chart-off': { const i = this.picked; this.picked = null; return this.put(this.swap({ ...S, charts: S.charts.filter((_, k) => k !== i) })); }
      case 'chart-pic': return SheetChart.save(SheetMarks.chart(S.charts[this.picked]), this);
    }
  },

  /* ================= small helpers ================= */
  /** A filter or something hidden changed: the sums that leave rows out change with it. */
  refresh() { SheetCalc.use(this.book); this.measure(); },
  joinedIn(c0, r0, c1, r1) { return (this.sheet.joins || []).some(j => SheetMarks.meet(SheetMarks.box(j), { c0, r0, c1, r1 })); },
  /** What a cell comes to, as something that can be typed. */
  still(k) {
    const v = SheetCalc.value(k), raw = this.sheet.cells[k]; if (raw !== undefined && raw[0] !== '=') return raw;
    if (v === null) return ''; if (v instanceof XErr) return `'${v.code}`; if (v instanceof XDate) return SheetGrid.day(v.n); if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'number') return String(+v.toPrecision(15));
    return /^[=']/.test(v) || readNumber(v) !== null ? `'${v}` : v;
  },
  /** Mon goes on to Tue, January to February, Week 1 to Week 2. */
  series(v) {
    for (const l of [['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']])
      for (const list of [l, l.map(x => x.slice(0, 3))]) { const i = list.findIndex(x => x.toLowerCase() === v.trim().toLowerCase()); if (i >= 0) return k => { const t = list[(i + k) % list.length]; return v === v.toUpperCase() ? t.toUpperCase() : v === v.toLowerCase() ? t.toLowerCase() : t; }; }
    const m = /^(.*?\D)(\d{1,9})$/.exec(v); return m ? k => m[1] + String(+m[2] + k).padStart(m[2].length, '0') : null;
  },
  joinCells(b) {
    const S = this.sheet, [, h] = SheetCalc.size(S), at = refOf(b.c0, b.r0); b = { ...b, r1: Math.min(b.r1, Math.max(b.r0, b.r1 - b.r0 > 500 ? h - 1 : b.r1)), c1: Math.min(b.c1, b.c0 + 60) };
    const words = [], cells = {}; let own = null;
    for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) { const k = refOf(c, r), t = S.cells[k]; if (t === undefined || t === '') continue; words.push(SheetCalc.show(k)); own ??= t; cells[k] = ''; }
    // Nothing typed is lost: what was in the others is put behind the first.
    if (words.length) cells[at] = words.length === 1 ? (own[0] === '=' && S.cells[at] !== own ? this.still(Object.keys(cells)[0]) : own) : words.join(' ');
    const s = { ...S, cells: { ...S.cells }, style: { ...S.style, [at]: { ...(S.style[at] || {}), al: S.style[at]?.al || 'c' } }, joins: [...(S.joins || []).filter(j => !SheetMarks.meet(SheetMarks.box(j), b)), SheetMarks.name(b)] };
    for (const k in cells) if (cells[k] === '') delete s.cells[k]; else s.cells[k] = cells[k];
    this.put(this.swap(s)); this.select(b.c0, b.r0); if (words.length > 1) toast('Joined. The words of all of them were kept.');
  },
  brushOn() {
    const [w, h] = this.brush.size, b = this.box(), out = {}, wide = this.many ? b.c1 - b.c0 + 1 : w, tall = this.many ? Math.min(3000, b.r1 - b.r0 + 1) : h;
    for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) out[refOf(b.c0 + x, b.r0 + y)] = this.brush[`${x % w},${y % h}`];
    this.brush = null; this.change(null, out);
  },
  /** Extra spaces, marks nobody can see and numbers kept as words. */
  tidy() {
    const list = this.many ? this.chosen() : Object.keys(this.sheet.cells), out = {};
    for (const k of list) { const v = this.sheet.cells[k]; if (!v || v[0] === '=') continue; let t = v.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, m => m === '\u200C' || m === '\u200D' ? m : '').replace(/[\u00A0\t ]+/g, ' ').trim(); if (t[0] === "'" && readNumber(t.slice(1).trim()) !== null && !/^'0\d/.test(t) && t.length < 13) t = t.slice(1).trim(); if (t !== v) out[k] = t; }
    const n = Object.keys(out).length; if (!n) return toast('There was nothing to clean'); this.change(out); toast(`${n} cell${n === 1 ? '' : 's'} cleaned: extra spaces gone, numbers that were words are numbers`);
  },

  /* ================= typing help ================= */
  /** Second tap on a cell: a list to choose from, a tick, or the keyboard. */
  type() {
    const check = SheetMarks.check(this.sheet, this.sel.c, this.sel.r);
    if (check?.k === 'tick') return this.change({ [this.ref]: SheetCalc.value(this.ref) === true ? 'FALSE' : 'TRUE' });
    if (check?.k === 'list' && this.sheet.cells[this.ref]?.[0] !== '=') return this.choose(check);
    this.bar.focus(); this.hint();
  },
  choose(check) {
    const list = SheetMarks.choices(check), now = SheetCalc.show(this.ref), ref = this.ref; if (!list.length) return toast('This list has nothing in it yet');
    Sheet.open(`<div id="sq-all"><h2 id="sheet-title">Choose for ${ref}</h2>${list.length > 12 ? '<input class="ds-input" id="sq-seek" type="search" placeholder="Find" aria-label="Find in the list" autocomplete="off" style="margin-top:var(--s3)">' : ''}
      <div class="sq-list">${list.map((v, i) => `<button type="button" data-i="${i}" aria-pressed="${v === now}">${esc(v)}${v === now ? icon('i-check') : ''}</button>`).join('')}</div>${now ? '<button type="button" class="btn btn-ghost" data-i="" style="width:100%;margin-top:var(--s3)">Leave it empty</button>' : ''}</div>`);
    $('#sq-seek')?.addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); $$('#sq-all .sq-list button').forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); }); });
    $('#sq-all').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; Sheet.close(); const v = b.dataset.i === '' ? '' : list[+b.dataset.i]; this.change({ [ref]: readNumber(v) === null && /^[=']/.test(v) ? `'${v}` : v }); };
  },
  /** While typing: functions that start this way, what a function wants, or words used above. */
  hint() {
    const el = $('#sh-ctx'); if (!this.editing || this.panel) return;
    const v = this.bar.value, at = this.bar.selectionStart ?? v.length, before = v.slice(0, at), chip = (act, val, body) => `<button type="button" class="dp-chip" data-sh="${act}" data-val="${esc(val)}">${body}</button>`;
    let html = '';
    if (v[0] === '=') {
      const quiet = before.replace(/"(?:[^"]|"")*"?/g, m => ' '.repeat(m.length)), m = /(?:^=|[=(,+\-*/&<>^ ])([A-Za-z][A-Za-z.]*)$/.exec(quiet);
      const names = m ? Object.keys(SHEET_FN).filter(f => f.startsWith(m[1].toUpperCase())).sort((a, b) => (SheetHelp.of(b) ? 1 : 0) - (SheetHelp.of(a) ? 1 : 0) || a.length - b.length).slice(0, 8) : [];
      if (names.length && !(names.length === 1 && names[0] === m[1].toUpperCase() && !SheetHelp.of(names[0]))) html = names.map(f => chip('hint-fn', f, f)).join('');
      else { let deep = 0, name = ''; for (let i = quiet.length - 1; i >= 0; i--) { if (quiet[i] === ')') deep++; else if (quiet[i] === '(') { if (deep) deep--; else { name = /([A-Za-z][A-Za-z.\d]*)$/.exec(quiet.slice(0, i))?.[1].toUpperCase() || ''; break; } } } const h = SheetHelp.of(name); if (h) html = `<span class="doc-say"><b>${h[0]}</b> ${esc(h[1].toLowerCase())}. Like ${h[0]}(${esc(h[2])})</span>`; }
    } else if (v.trim().length && !readNumber(v)) {
      const low = v.toLowerCase(), seen = new Set(), S = this.sheet, [, h] = SheetCalc.size(S);
      for (let r = this.sel.r - 1, n = 0; r >= 0 && n < 2000 && seen.size < 5; r--, n++) { const t = S.cells[refOf(this.sel.c, r)]; if (t && t.length > v.length && !/^[=']/.test(t) && t.toLowerCase().startsWith(low)) seen.add(t); }
      for (let r = this.sel.r + 1; r < h && r < this.sel.r + 500 && seen.size < 5; r++) { const t = S.cells[refOf(this.sel.c, r)]; if (t && t.length > v.length && !/^[=']/.test(t) && t.toLowerCase().startsWith(low)) seen.add(t); }
      html = [...seen].map(t => chip('hint-word', t, esc(t.length > 30 ? t.slice(0, 29) + '…' : t))).join('');
    }
    el.innerHTML = html; el.hidden = !html;
  },
  finish(f) {
    const b = this.bar, at = b.selectionStart ?? b.value.length, from = at - /[A-Za-z.]*$/.exec(b.value.slice(0, at))[0].length, open = b.value[at] !== '(';
    b.setRangeText(f + (open ? '(' : ''), from, at, 'end'); if (/^(TODAY|NOW|PI|RAND|TRUE|FALSE|NA)$/.test(f)) b.setRangeText(')', b.selectionStart, b.selectionEnd, 'end');
    this.pointed = null; this.echo(); this.hint();
  },
  fnList(q) {
    q = q.trim().toLowerCase(); const words = q.split(/\s+/), hit = ([f, d], g) => !q || words.every(w => f.toLowerCase().includes(w) || d.toLowerCase().includes(w) || g.toLowerCase().includes(w));
    const known = SheetHelp.groups.map(([g, l]) => [g, l.filter(x => hit(x, g))]).filter(g => g[1].length), rest = q ? Object.keys(SHEET_FN).filter(f => f.toLowerCase().startsWith(q) && !SheetHelp.of(f)).slice(0, 20) : [];
    return known.map(([g, l]) => `<p class="dp-label">${g}</p><div class="sh-fns">${l.map(([f, d]) => `<button type="button" data-sh="fn" data-val="${f}"><b>${f}</b><span>${d}</span></button>`).join('')}</div>`).join('') + (rest.length ? `<p class="dp-label">Others</p><div class="sh-fns">${rest.map(f => `<button type="button" data-sh="fn" data-val="${f}"><b>${f}</b></button>`).join('')}</div>` : '') || (known.length || rest.length ? '' : '<p class="tiny" style="margin-top:var(--s3)">Nothing by that name. Try one word, like loan, date or join.</p>');
  },

  /* ================= pop-ups ================= */
  /** The headings of the table round the chosen cell: [[column, name]]. */
  heads(t) { return Array.from({ length: t.c1 - t.c0 + 1 }, (_, i) => [t.c0 + i, (t.head && String(SheetCalc.show(refOf(t.c0 + i, t.r0))).trim()) || `Column ${colName(t.c0 + i)}`]); },
  pop(title, sub, body, go, extra = '') { Sheet.open(`<div id="sp-all" class="sh-pop"><h2 id="sheet-title">${title}</h2>${sub ? `<p class="sheet-sub">${sub}</p>` : ''}${body}<div class="ds-go"><button type="button" class="btn btn-primary" data-go>${go}</button>${extra || '<button type="button" class="btn btn-ghost" data-act="close-sheet">Cancel</button>'}</div></div>`); return $('#sp-all'); },
  picker: (id, list, now, label) => `<label class="sh-field"><span>${label}</span><select id="${id}">${list.map(([v, n]) => `<option value="${esc(String(v))}"${String(v) === String(now) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`,
  askSort() {
    const t = this.block(); if (t.r1 - t.total <= t.r0 + (t.head ? 1 : 0)) return toast('Tap a cell inside a table first');
    const heads = this.heads(t), none = [['', 'Nothing more'], ...heads], ways = [['1', 'A to Z, small to large'], ['', 'Z to A, large to small']];
    const el = this.pop('Sort by more columns', 'Rows that are the same in the first are put in order by the second.', [0, 1, 2].map(i => `<div class="dp-two sh-pair">${this.picker(`ss-${i}`, i ? none : heads, i ? '' : this.sel.c, i ? 'Then by' : 'Sort by')}${this.picker(`sw-${i}`, ways, '1', 'Order')}</div>`).join(''), 'Sort');
    el.onclick = e => { if (!e.target.closest('[data-go]')) return; const keys = [0, 1, 2].map(i => [$(`#ss-${i}`).value, !!$(`#sw-${i}`).value]).filter(k => k[0] !== '').map(([c, u]) => [+c, u]); Sheet.close(); this.sort(true, keys); };
  },
  askRepeats() {
    const t = this.block(), top = t.r0 + (t.head ? 1 : 0), end = t.r1 - t.total; if (end <= top) return toast('Tap a cell inside a table first');
    if (this.joinedIn(t.c0, top, t.c1, end)) return toast('There are joined cells in this table. Split them first.');
    const heads = this.heads(t), S = this.sheet;
    const find = cols => { const had = new Set(), out = []; for (let r = top; r <= end; r++) { const k = cols.map(c => String(SheetCalc.show(refOf(c, r))).trim().toLowerCase()).join('\u0001'); if (!k.replace(/\u0001/g, '')) continue; if (had.has(k)) out.push(r); had.add(k); } return out; };
    const el = this.pop('Remove repeats', 'A row is a repeat when these are the same. The first one stays.', `<div class="sf-list">${heads.map(([c, n]) => `<label><input type="checkbox" value="${c}" checked><span>${esc(n)}</span></label>`).join('')}</div><p class="tiny" id="sd-say" aria-live="polite"></p>`, 'Remove them');
    const list = () => { const c = $$('#sp-all input:checked').map(x => +x.value), l = c.length ? find(c) : []; $('#sd-say').textContent = !c.length ? 'Tick at least one column.' : l.length ? `${l.length} repeat${l.length === 1 ? '' : 's'} found.` : 'No repeats found.'; $('#sp-all [data-go]').disabled = !l.length; return l; };
    list(); el.onchange = list;
    el.onclick = e => {
      if (!e.target.closest('[data-go]')) return; const drop = new Set(list()), cells = {}, style = {}; let to = top; Sheet.close();
      for (let r = top; r <= end; r++) if (!drop.has(r)) { for (let c = t.c0; c <= t.c1; c++) { const a = refOf(c, r), k = refOf(c, to), v = S.cells[a] ?? ''; cells[k] = v[0] === '=' ? '=' + SheetParse.slide(v.slice(1), 0, to - r) : v; style[k] = S.style[a] || null; } to++; }
      for (let r = to; r <= end; r++) for (let c = t.c0; c <= t.c1; c++) cells[refOf(c, r)] = '';
      this.filter = null; this.change(cells, style); toast(`${drop.size} repeat${drop.size === 1 ? '' : 's'} removed. Undo brings ${drop.size === 1 ? 'it' : 'them'} back.`);
    };
  },
  askSplit() {
    const b = this.box(), c = this.sel.c, S = this.sheet, [w, h] = SheetCalc.size(S), t = this.block(), r0 = this.many ? b.r0 : t.r0 + (t.head ? 1 : 0), r1 = Math.min(h - 1, this.many ? b.r1 : t.r1 - t.total), rows = []; for (let r = r0; r <= r1; r++) if (S.cells[refOf(c, r)]) rows.push(r);
    if (!rows.length) return toast('Tap the column with the words to split first');
    const text = r => String(SheetCalc.show(refOf(c, r))), guess = [',', ';', '|', ' - ', '-', '/', ':', ' '].find(d => rows.slice(0, 50).filter(r => text(r).includes(d)).length > Math.min(50, rows.length) * .6) || ' ';
    const el = this.pop('Split into columns', `Cuts the words in column ${colName(c)}. The pieces go into new columns after it.`, `<p class="dp-label">Cut at every</p><div class="dp-row" id="sx-by">${[[' ', 'Space'], [',', 'Comma'], ['-', 'Dash'], ['/', 'Slash'], [';', 'Semicolon'], ['|', '|'], [':', 'Colon'], ['own', 'Something else']].map(([v, n]) => `<button type="button" class="dp-chip" data-by="${v}">${n}</button>`).join('')}</div><input class="ds-input" id="sx-own" placeholder="What to cut at" aria-label="What to cut at" autocomplete="off" style="margin-top:var(--s3)" hidden><label class="sh-switch"><input type="checkbox" id="sx-one"><span>Only at the first one</span></label><div class="sh-see" id="sx-see"></div>`, 'Split');
    let by = guess.trim() || ' ';
    const cut = t => { const d = by === 'own' ? $('#sx-own').value : by; if (!d) return [t]; if ($('#sx-one').checked) { const i = t.trim().indexOf(d); return i < 0 ? [t] : [t.trim().slice(0, i), t.trim().slice(i + d.length)].map(x => x.trim()); } return (d === ' ' ? t.trim().split(/\s+/) : t.split(d)).map(x => x.trim()); };
    const see = () => { $$('#sx-by .dp-chip').forEach(x => { const on = x.dataset.by === by; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); $('#sx-own').hidden = by !== 'own'; $('#sx-see').innerHTML = `<table>${rows.slice(0, 4).map(r => `<tr>${cut(text(r)).slice(0, 6).map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`; };
    see(); el.oninput = see;
    el.onclick = e => {
      const x = e.target.closest('[data-by]'); if (x) { by = x.dataset.by; see(); if (by === 'own') $('#sx-own').focus(); return; }
      if (!e.target.closest('[data-go]')) return; const parts = rows.map(r => cut(text(r))), n = Math.min(20, Math.max(...parts.map(p => p.length))); if (n < 2) return toast('There is nothing to cut at in these cells');
      Sheet.close(); let book = this.book; const free = Array.from({ length: n - 1 }, (_, i) => rows.every(r => !S.cells[refOf(c + 1 + i, r)]) && !(t.head && S.cells[refOf(c + 1 + i, t.r0)])).every(Boolean); if (!free) book = SheetBook.shift(book, book.at, 'c', c + 1, n - 1);
      const s = { ...book.sheets[book.at], cells: { ...book.sheets[book.at].cells } }; rows.forEach((r, i) => { for (let k = 0; k < n; k++) { const v = k === n - 1 ? parts[i].slice(k).join(by === 'own' ? $('#sx-own')?.value || ' ' : by) : parts[i][k] ?? '', q = refOf(c + k, r); if (v === '') delete s.cells[q]; else s.cells[q] = /^[=']/.test(v) ? `'${v}` : v; } });
      if (t.head && r0 > t.r0) { const name = String(SheetCalc.show(refOf(c, t.r0))); for (let k = 1; k < n; k++) { const q = refOf(c + k, t.r0); if (name) s.cells[q] = `${name} ${k + 1}`; s.style = { ...s.style, [q]: S.style[refOf(c, t.r0)] || {} }; } }
      this.put({ ...book, sheets: book.sheets.map((x, i) => i === book.at ? s : x) }); toast(`Split into ${n} columns`);
    };
  },

  /* ---------- a summary of the table ---------- */
  askSummary() {
    const t = this.block(); if (!t.head || t.r1 - t.total <= t.r0) return toast('Tap a cell inside a table with headings first');
    const heads = this.heads(t), opt = SheetSummary.guess(this.book, this.book.at, t), cols = heads.map(([c, n]) => [c, n]);
    const el = this.pop('Summary table', 'One line for each, on a sheet of its own. It changes by itself when the table changes.', `<div class="dp-two sh-pair">${this.picker('sv-row', cols, opt.row, 'One line for each')}${this.picker('sv-col', [['', 'Nothing'], ...cols], '', 'Across the top')}</div><div class="dp-two sh-pair">${this.picker('sv-how', SheetSummary.HOW, opt.how, 'Work out')}${this.picker('sv-val', cols, opt.val, 'Of')}</div><label class="sh-switch"><input type="checkbox" id="sv-chart" checked><span>Put a chart beside it</span></label>`, 'Make the summary');
    const tune = () => { $('#sv-val').closest('label').hidden = $('#sv-how').value === 'count'; }; tune(); el.onchange = tune;
    el.onclick = e => {
      if (!e.target.closest('[data-go]')) return; const v = { row: +$('#sv-row').value, col: $('#sv-col').value === '' ? null : +$('#sv-col').value, how: $('#sv-how').value, val: +$('#sv-val').value, chart: $('#sv-chart').checked };
      if (v.col === v.row) return toast('Choose two different columns'); Sheet.close();
      const s = SheetSummary.make(this.book, this.book.at, t, v); this.put({ ...this.book, sheets: [...this.book.sheets, s], at: this.book.sheets.length }); this.select(0, 0); this.wrap.scrollTo(0, 0);
    };
  },

  /* ---------- colour rules ---------- */
  askRules() {
    const S = this.sheet, list = S.rules || [], b = this.box(), on = this.many ? SheetMarks.name({ ...b, r1: b.r1 - b.r0 > 5000 ? 5000 : b.r1, c1: Math.min(b.c1, b.c0 + 60) }) : (t => SheetMarks.name({ c0: this.sel.c, c1: this.sel.c, r0: t.r0 + (t.head ? 1 : 0), r1: Math.max(t.r1 - t.total, t.r0 + 1) }))(this.block());
    Sheet.open(`<div id="sr-all" class="sh-pop"><h2 id="sheet-title">Colour rules</h2><p class="sheet-sub">Cells take a colour by what is in them, and change by themselves.</p>
      ${list.length ? `<div class="sr-list">${list.map((r, i) => `<div><i style="background:${r.k === 'scale' ? `linear-gradient(90deg,${(r.p || ['#F9C6C0', '#FFF1B8', '#B5E3D0']).join(',')})` : r.bg || '#fff'};color:${r.c || '#14211F'}">${r.k === 'scale' || r.k === 'bars' ? '' : 'Ab'}</i><span><b>${esc(SheetMarks.say(r))}</b><small>${r.on.replace(':', ' to ')}</small></span><button type="button" class="etool" data-drop="${i}" aria-label="Remove this rule">${icon('i-trash')}</button></div>`).join('')}</div>` : ''}
      <button type="button" class="btn btn-primary" data-new style="width:100%;margin-top:var(--s4)">${icon('i-plus')}New rule for ${on.replace(':', ' to ')}</button></div>`);
    $('#sr-all').onclick = e => {
      const d = e.target.closest('[data-drop]'); if (d) { this.put(this.swap({ ...S, rules: list.filter((_, i) => i !== +d.dataset.drop) })); return this.askRules(); }
      if (e.target.closest('[data-new]')) this.newRule(on);
    };
  },
  LOOKS: [['#CFEFE6', '#0B5E45', 'Green'], ['#FFD9D3', '#A31515', 'Red'], ['#FFF1B8', '#7A4B00', 'Yellow'], ['#D6E8FF', '#1D4ED8', 'Blue'], ['#E8DDFB', '#6B21A8', 'Purple'], ['', '#C81E1E', 'Red words']],
  newRule(on) {
    const groups = [['Numbers', ['gt', 'lt', 'between', 'eq', 'top', 'low', 'above', 'below']], ['Words', ['has', 'hasnt', 'starts', 'empty', 'filled', 'dup', 'uniq']], ['Dates', ['past', 'today', 'soon']], ['All of them', ['scale', 'bars']], ['Your own', ['f']]];
    const el = this.pop('New colour rule', '', `<label class="sh-field"><span>For these cells</span><input class="ds-input" id="sn-on" value="${on}" autocapitalize="characters" autocomplete="off"></label>
      <label class="sh-field"><span>When the cell is</span><select id="sn-k">${groups.map(([g, l]) => `<optgroup label="${g}">${l.map(k => `<option value="${k}">${SheetMarks.RULES[k]}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <div class="dp-two sh-pair"><label class="sh-field" id="sn-af"><span id="sn-as">Than</span><input class="ds-input" id="sn-a" autocomplete="off"></label><label class="sh-field" id="sn-bf"><span>And</span><input class="ds-input" id="sn-b" autocomplete="off"></label></div>
      <p class="dp-label" id="sn-cl">Then</p><div class="dp-row dp-looks" id="sn-look">${this.LOOKS.map(([bg, c, n], i) => `<button type="button" data-l="${i}" aria-label="${n}" style="background:${bg || '#fff'};color:${c};border-color:transparent">Ab</button>`).join('')}</div><p class="tiny" id="sn-say" aria-live="polite"></p>`, 'Add the rule');
    let l = 0; const kinds = { a: { gt: 'Than', lt: 'Than', between: 'From', eq: 'This', has: 'The words', hasnt: 'The words', starts: 'The words', top: 'How many', low: 'How many', soon: 'How many days', f: 'Formula, for the first cell' } };
    const read = () => { const k = $('#sn-k').value, [bg, c] = this.LOOKS[l], at = $('#sn-on').value.trim().toUpperCase().replace(/\$/g, '').replace(/\s+TO\s+/, ':'); if (!/^[A-Z]{1,3}\d{1,6}(:[A-Z]{1,3}\d{1,6})?$/.test(at)) return 'Write the cells like B2:B40.'; const r = { on: SheetMarks.name(SheetMarks.box(at)), k }, a = $('#sn-a').value.trim(), q = $('#sn-b').value.trim(); if (kinds.a[k]) { if (!a) return 'Fill in the box above.'; r.a = k === 'f' && a[0] !== '=' ? `=${a}` : a; } if (k === 'between') { if (!q) return 'Fill in both boxes.'; r.b = q; } if (/^(gt|lt|between)$/.test(k) && [a, q].some(x => x && x[0] !== '=' && readNumber(x) === null && SheetDate.read(x) === null)) return 'That needs a number or a date.'; if (k === 'bars') r.bg = bg || '#9ADBC9'; else if (k !== 'scale') { if (bg) r.bg = bg; r.c = c; } return r; };
    const tune = () => { const k = $('#sn-k').value, r = read(); $('#sn-af').hidden = !kinds.a[k]; $('#sn-bf').hidden = k !== 'between'; $('#sn-as').textContent = kinds.a[k] || ''; $('#sn-a').placeholder = { soon: '7', top: '10', low: '10', f: '=$C2="Late"', has: 'Late' }[k] || '1000'; $('#sn-cl').hidden = $('#sn-look').hidden = k === 'scale'; $$('#sn-look button').forEach((x, i) => { x.style.borderColor = i === l ? 'var(--accent)' : 'var(--line-strong)'; x.setAttribute('aria-pressed', i === l); });
      if (typeof r === 'string') { $('#sn-say').textContent = ''; return; } const box = SheetMarks.box(r.on); let n = 0, h = SheetCalc.size(this.sheet)[1]; if (k !== 'scale' && k !== 'bars') { for (let y = box.r0; y <= Math.min(box.r1, h - 1); y++) for (let x = box.c0; x <= Math.min(box.c1, box.c0 + 60); x++) if (SheetMarks.hit(r, refOf(x, y), this.book.at)) n++; $('#sn-say').textContent = `${n} cell${n === 1 ? ' fits' : 's fit'} now.`; } else $('#sn-say').textContent = k === 'bars' ? 'Longer bars for larger numbers.' : 'Red for the lowest, yellow in the middle, green for the highest.'; };
    tune(); el.oninput = tune; el.onchange = tune;
    el.onclick = e => { const x = e.target.closest('[data-l]'); if (x) { l = +x.dataset.l; return tune(); } if (!e.target.closest('[data-go]')) return; const r = read(); if (typeof r === 'string') return toast(r); Sheet.close(); this.put(this.swap({ ...this.sheet, rules: [r, ...(this.sheet.rules || [])] })); toast('The rule is on'); };
  },

  /* ---------- lists to choose from ---------- */
  askCheck() {
    const S = this.sheet, now = SheetMarks.check(S, this.sel.c, this.sel.r), t = this.block(), b = this.box(), h = SheetCalc.size(S)[1];
    const on = this.many ? SheetMarks.name({ ...b, r1: b.r1 - b.r0 > 5000 ? Math.max(b.r0, h + 200) : b.r1 }) : now ? now.on : SheetMarks.name({ c0: this.sel.c, c1: this.sel.c, r0: t.head && this.sel.r === t.r0 ? t.r0 + 1 : this.sel.r, r1: Math.max(this.sel.r, t.total ? t.r1 - t.total : t.r1 + 50) });
    const used = [], c0 = this.sel.c; for (let r = t.r0 + (t.head ? 1 : 0); r <= t.r1 - t.total && used.length < 30; r++) { const v = String(SheetCalc.show(refOf(c0, r))).trim(); if (v && !used.includes(v)) used.push(v); }
    let k = now?.k || 'list';
    const kinds = [['list', 'A list'], ['tick', 'Tick box'], ['num', 'Number'], ['whole', 'Whole number'], ['date', 'Date'], ['len', 'Length']];
    const el = this.pop('What may be typed', 'Choose from a list instead of typing, or stop wrong numbers and dates.', `<label class="sh-field"><span>For these cells</span><input class="ds-input" id="sk-on" value="${on}" autocapitalize="characters" autocomplete="off"></label>
      <div class="dp-row" id="sk-k" style="margin-top:var(--s3)">${kinds.map(([v, n]) => `<button type="button" class="dp-chip" data-k="${v}">${n}</button>`).join('')}</div>
      <label class="sh-field" id="sk-lf"><span>One choice on each line, or cells like =A1:A9</span><textarea class="ds-input" id="sk-v" rows="5">${esc(typeof now?.v === 'string' ? now.v : (now?.v || (used.length > 1 && used.length < 25 ? used : ['Paid', 'Not paid'])).join('\n'))}</textarea></label>
      <div class="dp-two sh-pair" id="sk-mm"><label class="sh-field"><span id="sk-al">From</span><input class="ds-input" id="sk-a" value="${esc(now?.a || '')}" autocomplete="off"></label><label class="sh-field"><span id="sk-bl">To</span><input class="ds-input" id="sk-b" value="${esc(now?.b || '')}" autocomplete="off"></label></div><p class="tiny" id="sk-say"></p>`, 'Save', now ? '<button type="button" class="btn btn-ghost" data-off>Take it away</button>' : '');
    const tune = () => { $$('#sk-k .dp-chip').forEach(x => { const o = x.dataset.k === k; x.classList.toggle('on', o); x.setAttribute('aria-pressed', o); }); $('#sk-lf').hidden = k !== 'list'; $('#sk-mm').hidden = k === 'list' || k === 'tick'; $('#sk-say').textContent = k === 'tick' ? 'Tap a box to tick it. Ticked is TRUE, so =COUNTIF(A1:A9,TRUE) counts them.' : k === 'list' ? 'Tap a cell twice to choose.' : 'Leave a side empty for no limit.'; $('#sk-a').placeholder = k === 'date' ? '01/01/2026' : '0'; $('#sk-b').placeholder = k === 'date' ? '31/12/2026' : '100'; }; tune();
    el.onclick = e => {
      const x = e.target.closest('[data-k]'); if (x) { k = x.dataset.k; return tune(); }
      const off = e.target.closest('[data-off]'); if (!off && !e.target.closest('[data-go]')) return;
      const at = $('#sk-on').value.trim().toUpperCase().replace(/\$/g, '').replace(/\s+TO\s+/, ':'); if (!/^[A-Z]{1,3}\d{1,6}(:[A-Z]{1,3}\d{1,6})?$/.test(at)) return toast('Write the cells like B2:B40');
      const box = SheetMarks.box(at), rest = SheetMarks.clear(S.checks, box), c = { on: SheetMarks.name(box), k };
      if (!off) {
        if (k === 'list') { const v = $('#sk-v').value.trim(); if (!v) return toast('Write at least one choice'); c.v = v[0] === '=' ? v : [...new Set(v.split('\n').map(q => q.trim()).filter(Boolean))].slice(0, 500); if (typeof c.v === 'string' && !/^=[^()]*[A-Z]+\d*(:[A-Z]+\d*)?$/i.test(c.v.replace(/\$/g, ''))) return toast('Write the cells like =A1:A9'); }
        else if (k !== 'tick') { for (const q of ['a', 'b']) { const v = $(`#sk-${q}`).value.trim(); if (!v) continue; if (v[0] !== '=' && (k === 'date' ? SheetDate.read(v) : readNumber(v)) === null) return toast(k === 'date' ? 'Write the date like 23/12/2026' : 'That needs a number'); c[q] = v; } }
        rest.push(c);
      }
      Sheet.close(); this.put(this.swap({ ...S, checks: rest })); if (off) return toast('Anything can be typed there again');
      let bad = 0; for (let r = box.r0; r <= Math.min(box.r1, h - 1); r++) for (let q = box.c0; q <= box.c1; q++) if (SheetMarks.wrong(c, S.cells[refOf(q, r)] ?? '', this.book.at)) bad++;
      toast(bad ? `Saved. ${bad} cell${bad === 1 ? ' already has' : 's already have'} something else in ${bad === 1 ? 'it' : 'them'}, and ${bad === 1 ? 'it was' : 'they were'} left alone.` : 'Saved');
    };
  },
  askNote() {
    const k = this.ref, now = this.sheet.notes?.[k] || '', el = this.pop(`Note on ${k}`, 'It shows when the cell is chosen, and goes with an Excel file.', `<textarea class="ds-input" id="so-t" rows="4" maxlength="2000" aria-label="Note" style="margin-top:var(--s3)">${esc(now)}</textarea>`, 'Save', now ? '<button type="button" class="btn btn-ghost" data-off>Remove</button>' : '');
    el.onclick = e => { const off = e.target.closest('[data-off]'); if (!off && !e.target.closest('[data-go]')) return; const t = off ? '' : $('#so-t').value.trim(), notes = { ...(this.sheet.notes || {}) }; if (t) notes[k] = t; else delete notes[k]; Sheet.close(); this.put(this.swap({ ...this.sheet, notes })); };
  },
  askNames() {
    const names = this.book.names || {}, b = this.box(), abs = r => { const [c, y] = refAt(r); return `$${colName(c)}$${y + 1}`; }, here = `'${this.sheet.name.replace(/'/g, "''")}'!${abs(refOf(b.c0, b.r0))}${this.many ? ':' + abs(refOf(b.c1, Math.min(b.r1, 99999))) : ''}`, plain = f => f.replace(/\$/g, '').replace(/^'?([^'!]+)'?!/, '$1, ');
    const el = this.pop('Named cells', 'Give a cell a name, then use it in a formula: =Price*GST', `${Object.keys(names).length ? `<div class="sr-list">${Object.entries(names).map(([n, f]) => `<div><span><b>${esc(n)}</b><small>${esc(plain(f))}</small></span><button type="button" class="etool" data-drop="${esc(n)}" aria-label="Remove ${esc(n)}">${icon('i-trash')}</button></div>`).join('')}</div>` : ''}<label class="sh-field"><span>Name for ${esc(plain(here))}</span><input class="ds-input" id="sm-n" placeholder="GST" autocomplete="off" maxlength="40"></label>`, 'Add');
    el.onclick = e => {
      const d = e.target.closest('[data-drop]'); if (d) { const l = { ...names }; delete l[d.dataset.drop]; this.put({ ...this.book, names: l }); return this.askNames(); }
      if (!e.target.closest('[data-go]')) return; const n = $('#sm-n').value.trim().replace(/\s+/g, '_');
      if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) || /^[A-Za-z]{1,3}\d+$/.test(n) || SHEET_FN[n.toUpperCase()] || /^(true|false|r|c)$/i.test(n)) return toast('Use letters only, like Price or GST_rate');
      const l = Object.fromEntries(Object.entries(names).filter(([k]) => k.toLowerCase() !== n.toLowerCase())); Sheet.close(); this.put({ ...this.book, names: { ...l, [n]: here } }); toast(`Use ${n} in a formula now`);
    };
  },

  /* ================= charts on the sheet ================= */
  drawCharts() {
    const el = $('#sh-charts', this.host); if (!el) return; const list = this.sheet.charts || [];
    el.innerHTML = list.map((ch, i) => {
      const [c, r] = refAt(ch.at); let y = this.line(r); if (y < 0) y = Math.max(0, this.view.findIndex(q => q > r));
      const w = ch.w * this.grow, h = ch.h * this.grow, key = JSON.stringify([ch, w | 0, SheetMarks.chart(ch)]);
      if (this.drawn?.[i]?.[0] !== key) (this.drawn ||= [])[i] = [key, DocChart.svg(SheetMarks.chart(ch), ch.w * .82, ch.h * .82, DocShape.face)];
      return `<div class="sh-chart${this.picked === i ? ' on' : ''}" data-i="${i}" role="button" tabindex="0" style="left:${46 + this.lefts[Math.min(c, this.cols - 1)]}px;top:${this.H + this.Y(y)}px;width:${w}px;height:${h}px">${this.drawn[i][1]}${this.picked === i ? '<b class="sh-size" aria-hidden="true"></b>' : ''}</div>`;
    }).join('');
  },
  pickChart(i) { this.picked = i; this.drawCharts(); this.grip.hidden = i !== null; this.context(); if (i === null) this.render(true); },
  /** Moves the grid until this chart is in view. */
  bring(ch) { const [c, r] = refAt(ch.at), i = Math.max(0, this.line(r)); this.wrap.scrollLeft = Math.max(0, this.lefts[Math.min(c, this.cols - 1)] - this.lefts[this.sheet.frozen[1]] - Math.max(8, (this.wrap.clientWidth - 46 - ch.w * this.grow) / 2)); this.wrap.scrollTop = Math.max(0, this.Y(i) - this.Y(this.stays()[0]) - this.H); this.render(true); },
  chartDown(e) {
    const el = e.target.closest('.sh-chart'); if (!el || +el.dataset.i !== this.picked) return;
    e.preventDefault(); const i = this.picked, ch = this.sheet.charts[i], size = !!e.target.closest('.sh-size'), x0 = e.clientX, y0 = e.clientY, sx = this.wrap.scrollLeft, sy = this.wrap.scrollTop, L = el.offsetLeft, T = el.offsetTop, W = el.offsetWidth, HH = el.offsetHeight; let moved = false;
    const move = ev => {
      const dx = ev.clientX - x0 + this.wrap.scrollLeft - sx, dy = ev.clientY - y0 + this.wrap.scrollTop - sy; if (!moved && Math.hypot(dx, dy) < 5) return; moved = true;
      if (size) { el.style.width = `${Math.max(180, W + dx)}px`; el.style.height = `${Math.max(130, HH + dy)}px`; } else { el.style.left = `${Math.max(46, L + dx)}px`; el.style.top = `${Math.max(this.H, T + dy)}px`; }
    };
    const end = ev => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); if (!moved || !this.sheet.charts?.[i]) return;
      this.dragged = true; setTimeout(() => { this.dragged = false; }, 50); let next;
      if (size) next = { ...ch, w: Math.round(el.offsetWidth / this.grow), h: Math.round(el.offsetHeight / this.grow) };
      else { const x = el.offsetLeft - 46; let c = 0; while (c < this.cols - 2 && (this.lefts[c] + this.lefts[c + 1]) / 2 < x) c++; next = { ...ch, at: refOf(c, this.rowAt(this.lineAt(Math.max(0, el.offsetTop - this.H + this.H / 2)))) }; }
      this.put(this.swap({ ...this.sheet, charts: this.sheet.charts.map((q, k) => k === i ? next : q) }));
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  }
};

/* =========================================================
   A summary that keeps itself up to date
   ========================================================= */
const SheetSummary = {
  HOW: [['sum', 'The total'], ['count', 'How many rows'], ['average', 'The average'], ['max', 'The largest'], ['min', 'The smallest'], ['share', 'The share of all']],
  /** What a person most likely wants: the first column with a few different words, and the last with numbers. */
  guess(book, s, t) {
    const was = SheetCalc.book; SheetCalc.use(book);
    try {
      let row = t.c0, best = -1, val = null, most = -9;
      for (let c = t.c0; c <= t.c1; c++) { const v = [], seen = new Set(); let n = 0, words = 0, full = 0; for (let r = t.r0 + 1; r <= Math.min(t.r1 - t.total, t.r0 + 400); r++) { const x = SheetCalc.value(refOf(c, r), s); if (x === null || x === '') continue; full++; if (typeof x === 'number') n++; else if (typeof x === 'string' && SheetDate.read(x) === null) { words++; seen.add(x.toLowerCase()); } } if (n > full * .7 && full) { const nf = book.sheets[s].style[refOf(c, t.r0 + 1)]?.nf, name = String(SheetCalc.show(refOf(c, t.r0), s)), z = (/^[₹$€£]$/.test(nf) ? 3 : 0) + (/amount|total|pay|cost|price|sale|spent|value|राशि|మొత్తం/i.test(name) ? 2 : 0) - (nf in SheetDate.LOOKS ? 2 : 0) - (/(^|\b)(no|sl|id|roll|phone|mobile|year|pin)\b/i.test(name) ? 4 : 0) + c / 100; if (z > most) { most = z; val = c; } } const score = words > full * .7 && full > 1 ? (seen.size < full ? 2 - seen.size / full : .2) : -1; if (score > best) { best = score; row = c; } }
      return { row, val: val ?? t.c1, how: val === null ? 'count' : 'sum' };
    } finally { if (was) SheetCalc.use(was); }
  },
  /** Whether a column holds dates, which are put together by month. */
  dates(book, s, t, c) { const was = SheetCalc.book; SheetCalc.use(book); try { let d = 0, n = 0; for (let r = t.r0 + 1; r <= Math.min(t.r1 - t.total, t.r0 + 200); r++) { const v = SheetCalc.value(refOf(c, r), s); if (v === null || v === '') continue; n++; if ((v instanceof XDate && v.n > 366) || (typeof v === 'string' && SheetDate.read(v) !== null)) d++; } return n > 0 && d / n > .8; } finally { if (was) SheetCalc.use(was); } },
  /** The last row new lines may go down to: 500 more, or as far as nothing else is written. */
  free(sheet, t) { let end = t.r1 + 501; for (const k in sheet.cells) { const [c, r] = refAt(k); if (r > t.r1 && r < end && c >= t.c0 && c <= t.c1 && sheet.cells[k] !== '') end = r; } return end; },
  /** @param v { row, col, val, how, chart, most: the largest first and nothing at nought }  @returns a new sheet of live formulas */
  make(book, s, t, v) {
    const from = book.sheets[s], tab = `'${from.name.replace(/'/g, "''")}'!`, top = t.r0 + 2, end = t.total ? t.r1 - t.total + 1 : this.free(from, t), R = c => `${tab}$${colName(c)}$${top}:$${colName(c)}$${end}`, was = SheetCalc.book;
    SheetCalc.use(book); const name = c => String(SheetCalc.show(refOf(c, t.r0), s)).trim() || `Column ${colName(c)}`, nf = Object.keys(from.style).map(k => [refAt(k), from.style[k]]).find(([[c, r], l]) => c === v.val && r > t.r0 && l.nf)?.[1]; const names = [name(v.row), v.col === null ? '' : name(v.col), name(v.val)]; if (was) SheetCalc.use(was);
    const dRow = this.dates(book, s, t, v.row), dCol = v.col !== null && this.dates(book, s, t, v.col);
    const each = (c, d) => v.most && c === v.row && !d ? (l => `SORTBY(${l},SUMIFS(${R(v.val)},${R(c)},${l}),-1)`)(`UNIQUE(FILTER(${R(c)},(${R(c)}<>"")*(${R(v.val)}>0)))`) : d ? `SORT(UNIQUE(EOMONTH(FILTER(${R(c)},${R(c)}<>"")+0,-1)+1))` : `SORT(UNIQUE(FILTER(${R(c)},${R(c)}<>"")))`, test = (c, d, at) => d ? `${R(c)},">="&${at},${R(c)},"<"&EDATE(${at},1)` : `${R(c)},${at}`;
    const work = tests => ({ sum: `SUMIFS(${R(v.val)},${tests})`, share: `SUMIFS(${R(v.val)},${tests})/SUM(${R(v.val)})`, count: `COUNTIFS(${tests})`, average: `IFERROR(AVERAGEIFS(${R(v.val)},${tests}),"")`, max: `MAXIFS(${R(v.val)},${tests})`, min: `MINIFS(${R(v.val)},${tests})` })[v.how];
    const all = { sum: `SUM(${R(v.val)})`, share: '1', count: `COUNTA(${R(v.row)})`, average: `AVERAGE(${R(v.val)})`, max: `MAX(${R(v.val)})`, min: `MIN(${R(v.val)})` }[v.how];
    const said = { sum: `Total ${names[2]}`, share: `Share of ${names[2]}`, count: 'How many', average: `Average ${names[2]}`, max: `Largest ${names[2]}`, min: `Smallest ${names[2]}` }[v.how];
    let n = 1, title = 'Summary'; while (book.sheets.some(x => x.name.toLowerCase() === title.toLowerCase())) title = `Summary ${++n}`;
    const o = SheetBook.blank(title), c = o.cells, look = v.how === 'share' ? { nf: 'pct', dp: 1 } : v.how === 'count' ? {} : nf ? { nf: nf.nf, ...(nf.dp !== undefined && { dp: nf.dp }) } : { nf: 'num', dp: v.how === 'average' ? 2 : 0 }, head = { b: 1, bg: '#0B6157', c: '#FFFFFF' };
    c.A1 = `${said} by ${names[0]}${v.col === null ? '' : ` and ${names[1]}`}`.replace(/^=/, ''); o.style.A1 = { b: 1, fs: 14 };
    c.A3 = names[0]; o.style.A3 = head; c.A4 = 'All'; o.style.A4 = { b: 1, bg: '#CFEFE6' }; c.A5 = `=${each(v.row, dRow)}`;
    let wide = 2;
    if (v.col === null) { c.B3 = said; o.style.B3 = { ...head, al: 'r' }; c.B4 = `=${all}`; o.style.B4 = { b: 1, bg: '#CFEFE6', ...look }; c.B5 = `=${work(test(v.row, dRow, 'A5#'))}`; }
    else {
      c.B3 = 'All'; c.B4 = `=${all}`; c.B5 = `=${work(test(v.row, dRow, 'A5#'))}`; c.C3 = `=TRANSPOSE(${each(v.col, dCol)})`; c.C4 = `=${work(test(v.col, dCol, 'C3#'))}`; c.C5 = `=${work(`${test(v.row, dRow, 'A5#')},${test(v.col, dCol, 'C3#')}`)}`; wide = 26;
      for (let i = 1; i < wide; i++) { o.style[refOf(i, 2)] = { ...head, al: 'r', ...(dCol && i > 1 && { nf: 'date4' }) }; o.style[refOf(i, 3)] = { b: 1, bg: '#CFEFE6', ...look }; }
    }
    for (let r = 4; r < 304; r++) { if (dRow) o.style[refOf(0, r)] = { nf: 'date4', al: 'l' }; if (Object.keys(look).length) for (let i = 1; i < wide; i++) o.style[refOf(i, r)] = look; }
    o.width = { A: 150, B: 130 }; o.frozen = [4, v.col === null ? 0 : 1]; if (v.col !== null) o.style.A1.w = 1;
    SheetCalc.use({ sheets: [...book.sheets, o], at: 0, ...(book.names && { names: book.names }) }); const at = book.sheets.length, rows = [...(SheetCalc.spill.get(at)?.entries() || [])].filter(([, x]) => x.from === 'A5').length + 1, cols = [...(SheetCalc.spill.get(at)?.entries() || [])].filter(([, x]) => x.from === 'C3').length + 1;
    if (v.col !== null) for (let i = 2 + cols; i < wide; i++) for (const r of [2, 3]) delete o.style[refOf(i, r)];
    if (v.chart) { const w = v.col === null ? 2 : 2 + Math.min(6, cols), last = Math.min(4 + rows, 44); o.charts = [{ on: v.col === null ? `A5:B${last}` : `A5:${colName(w - 1)}${last}`, head: 0, k: v.col === null ? dRow ? 'line' : rows > 8 ? 'bar' : 'col' : 'col', t: c.A1, at: refOf(v.col === null ? 2 : 2 + cols, 4), w: 360, h: Math.min(420, Math.max(240, rows > 8 && !dRow ? rows * 20 + 80 : 240)), u: /^[₹$]$/.test(look.nf) ? look.nf : v.how === 'share' ? '' : '', p: 'teal', v: 1 }]; if (v.col !== null) Object.assign(o.charts[0], { on: `A3:${colName(1 + Math.min(6, cols))}${last}`, head: 1, k: 'stack' }); }
    if (was) SheetCalc.use(was);
    return o;
  }
};

/* =========================================================
   Filling a list one row at a time: big boxes instead of small cells
   ========================================================= */
const SheetForm = {
  open(ed) {
    const t = ed.block(); if (!t.head) return toast('Tap a cell inside a table with headings first');
    this.ed = ed; this.t = t; const end = t.r1 - t.total; this.r = ed.sel.r > t.r0 && ed.sel.r <= end ? ed.sel.r : t.r0 + 1; if (end < t.r0 + 1) { this.t = { ...t, r1: t.r0 + 1, total: 0 }; }
    this.show();
  },
  get end() { return this.t.r1 - this.t.total; },
  show() {
    const { ed, t, r } = this, S = ed.sheet, n = this.end - t.r0;
    const field = ([c, name]) => {
      const k = refOf(c, r), raw = S.cells[k] ?? '', check = SheetMarks.check(S, c, r), f = raw[0] === '=' && raw.length > 1, col = this.like(c), id = `sf-${c}`;
      if (f || SheetCalc.source(k)) return `<div class="sh-field"><span>${esc(name)}</span><output class="ds-input is-made">${esc(String(SheetCalc.show(k))) || '&nbsp;'}</output></div>`;
      if (check?.k === 'tick') return `<label class="sh-switch"><input type="checkbox" data-c="${c}" ${SheetCalc.value(k) === true ? 'checked' : ''}><span>${esc(name)}</span></label>`;
      if (check?.k === 'list') { const l = SheetMarks.choices(check), now = String(SheetCalc.show(k)); return `<label class="sh-field"><span>${esc(name)}</span><select id="${id}" data-c="${c}"><option value=""></option>${(l.includes(now) || !now ? l : [now, ...l]).map(v => `<option${v === now ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`; }
      const day = col === 'date' || check?.k === 'date', d = day ? SheetDate.read(raw) : null, p = d !== null && SheetDate.parts(d);
      if (day && (d !== null || !raw)) return `<label class="sh-field"><span>${esc(name)}</span><input class="ds-input" type="date" data-c="${c}" data-day value="${p ? `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}` : ''}"></label>`;
      return `<label class="sh-field"><span>${esc(name)}</span><input class="ds-input" data-c="${c}" value="${esc(raw.replace(/^'/, ''))}" ${col === 'num' || /^(num|whole)$/.test(check?.k || '') ? 'inputmode="decimal"' : ''} enterkeyhint="next" autocomplete="off"></label>`;
    };
    Sheet.open(`<div id="sf-form" class="sh-pop"><h2 id="sheet-title">Row ${r - t.r0} of ${n}</h2><p class="sheet-sub">${esc(S.name)}</p><div class="dp-seg sf-top"><button type="button" data-f="-1" ${r <= t.r0 + 1 ? 'disabled' : ''}>Row before</button><button type="button" data-f="1" ${r >= this.end ? 'disabled' : ''}>Next row</button></div>
      <div class="sf-fields">${ed.heads(t).map(field).join('')}</div><div class="ds-go"><button type="button" class="btn btn-primary" data-f="new">${icon('i-plus')}Save and add a row</button><button type="button" class="btn btn-ghost" data-f="done">Done</button></div></div>`);
    const el = $('#sf-form'); el.onclick = e => { const b = e.target.closest('[data-f]'); if (b) this.go(b.dataset.f); };
    el.onkeydown = e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); const l = $$('#sf-form :is(input, select)'), i = l.indexOf(e.target); if (l[i + 1]) l[i + 1].focus(); else this.go('new'); };
  },
  /** What the rest of the column holds, so the right keyboard comes up. */
  like(c) {
    const { ed, t } = this, S = ed.sheet; let num = 0, day = 0, n = 0; const nf = S.style[refOf(c, this.r)]?.nf || S.style[refOf(c, t.r0 + 1)]?.nf; if (/^date/.test(nf || '')) return 'date'; if (nf && nf !== 'text' && !(nf in SheetDate.LOOKS)) return 'num';
    for (let r = t.r0 + 1; r <= Math.min(this.end, t.r0 + 40); r++) { const v = S.cells[refOf(c, r)]; if (!v || v[0] === '=') continue; n++; if (readNumber(v) !== null) num++; else if (SheetDate.read(v) !== null) day++; }
    return n && day / n > .6 ? 'date' : n && num / n > .7 ? 'num' : '';
  },
  /** @returns false when something may not go in */
  keep() {
    const { ed, r } = this, S = ed.sheet, out = {};
    for (const el of $$('#sf-form [data-c]')) {
      const c = +el.dataset.c, k = refOf(c, r); let v = el.type === 'checkbox' ? (el.checked ? 'TRUE' : S.cells[k] === undefined ? '' : 'FALSE') : 'day' in el.dataset ? (el.value ? SheetDate.show(SheetDate.serial(...el.value.split('-').map(Number))) : '') : el.value.trim();
      const was = S.cells[k] ?? ''; if (was[0] === "'" && was.slice(1) === v) continue; if (v === was) continue;
      const wrong = SheetMarks.wrong(SheetMarks.check(S, c, r), v, ed.book.at); if (wrong) { toast(wrong); el.focus(); return false; }
      out[k] = v;
    }
    if (Object.keys(out).length) ed.change(out); return true;
  },
  go(to) {
    if (!this.keep()) return; const { ed, t } = this;
    if (to === 'done') { Sheet.close(); ed.select(t.c0, this.r); return ed.reveal(); }
    if (to !== 'new') { this.r += +to; return this.show(); }
    // An empty row already waiting is used before a new one is made.
    const S = ed.sheet; for (let r = t.r0 + 1; r <= this.end; r++) { let free = true; for (let c = t.c0; c <= t.c1; c++) { const v = S.cells[refOf(c, r)] ?? ''; if (v !== '' && v[0] !== '=' && v !== 'FALSE') { free = false; break; } } if (free) { this.r = r; return this.show(); } }
    this.r = SheetRows.add(ed, t); this.t = { ...t, r1: t.r1 + 1 }; this.show();
  }
};
const SheetRows = {
  /** One more row at the end of a table, with its formulas, above any total. @returns its row */
  add(ed, t) {
    const at = t.r1 - t.total + 1, was = at - 1; let book = SheetBook.shift(ed.book, ed.book.at, 'r', at, 1); const s = { ...book.sheets[book.at], cells: { ...book.sheets[book.at].cells } };
    for (let c = t.c0; c <= t.c1; c++) { const v = s.cells[refOf(c, was)]; if (v?.[0] === '=' && was > t.r0) s.cells[refOf(c, at)] = '=' + SheetParse.slide(v.slice(1), 0, 1); }
    // Rules and lists that ended at the last row now take in the new one.
    for (const k of ['rules', 'checks']) if (s[k]) s[k] = s[k].map(x => { const b = SheetMarks.box(x.on); return b.r1 === was && b.r0 < b.r1 ? { ...x, on: SheetMarks.name({ ...b, r1: at }) } : x; });
    ed.filter = null; ed.put({ ...book, sheets: book.sheets.map((x, i) => i === book.at ? s : x) }); return at;
  }
};
