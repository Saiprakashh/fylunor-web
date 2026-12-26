/* Fylunor — choosing a ready-made sheet, and making it from its description.
 *
 * js/sheetready.js holds the descriptions. A sheet made here is an ordinary one:
 * real formulas, lists to choose from, colours that follow the words, and for
 * some a second tab with a live summary and a chart.
 */
const SheetStart = {
  KEY: 'fylunor.sheets.v1', MONEY: { '₹': '₹', '$': '$', '€': '€', '£': '£', num: 'None' }, PLAN: 20, FAR: 500,
  mem() { try { return { star: [], late: [], money: '₹', ...JSON.parse(localStorage.getItem(this.KEY)) }; } catch { return { star: [], late: [], money: '₹' }; } },
  keep(x) { try { localStorage.setItem(this.KEY, JSON.stringify({ ...this.mem(), ...x })); } catch { /* private mode */ } },

  /* ================= from words to a sheet ================= */
  all() {
    if (this.list) return this.list; this.list = []; let shelf = '', now = null;
    for (const l of SHEET_READY.split('\n')) {
      if (!l) continue; const k = l[0], t = l.slice(1);
      if (k === '>') shelf = t; else if (k === '*') { const [name, words = ''] = t.split('~'); this.list.push(now = { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), name, words, shelf, cols: null, top: [], rows: [], sum: null, calc: [] }); }
      else if (k === '^') now.top = t.split('|').map(x => this.part(x)); else if (k === '-') now.rows.push(t.split('|')); else if (k === '+') { const [row, val, how] = t.split('|'); now.sum = { row, val, how }; }
      else if (k === '?') { const [a, note = ''] = t.split('|'); now.calc.push({ ...this.part(a), note }); } else now.cols = l.split('|').map(x => this.part(x));
    }
    return this.list;
  },
  /** "Status:l=Paid,Due" or "Total:m={Qty}*{Rate}" or a plain name. */
  part(x) {
    const i = x.indexOf('='), head = i < 0 ? x : x.slice(0, i), m = /^(.*?):([a-z#])$/.exec(head), name = m ? m[1] : head, k = m ? m[2] : '', rest = i < 0 ? '' : x.slice(i + 1);
    return k === 'l' || k === 'k' ? { name, k, list: rest.split(',') } : { name, k, f: rest };
  },
  WIDE: { d: 104, x: 104, m: 116, n: 88, p: 84, c: 72, h: 84, o: 90, '#': 52, w: 220, l: 124, k: 38, t: 124, '': 140 },
  GOOD: /^(Paid|Done|Delivered|Closed|Won|Approved|Yes|P|Enough|Got|Offer|Low|A\+|A)$/, BAD: /^(Not paid|To pay|Late|Overdue|Absent|A|Lost|Refused|High|No|Cancelled|Buy more|Open|Needs help)$/, MID: /^(Partly paid|In progress|Pending|Asked|Not yet|Medium|H|Packed|Meeting|Interview|L)$/,
  today() { const d = new Date(); return SheetDate.serial(d.getFullYear(), d.getMonth() + 1, d.getDate()); },
  value(v, k) { v = (v ?? '').trim(); const m = /^t([+-]\d+)?$/.exec(v); return m && /[dx]/.test(k) ? SheetDate.show(this.today() + +(m[1] || 0)) : v; },
  look(k, money) { return { d: { nf: 'date2' }, x: { nf: 'date2' }, m: { nf: money }, p: { nf: 'pct', dp: 0 }, h: { nf: 'time' }, o: { nf: 'hours' }, w: { w: 1 }, k: { al: 'c' }, '#': { al: 'c' } }[k] || null; },

  make(t, money = this.mem().money) { return t.calc.length ? this.figures(t, money) : this.table(t, money); },
  /** A calculator: names on the left, yellow boxes to fill in, answers under them. */
  figures(t, money) {
    const s = SheetBook.blank(FileTools.sheetName(t.name, new Set())), at = new Map(t.calc.map((x, i) => [x.name, `$B$${i + 3}`])), names = [...at.keys()].sort((a, b) => b.length - a.length);
    s.cells.A1 = t.name; s.style.A1 = { b: 1, fs: 16 }; s.cells.B1 = 'Fill in the yellow boxes'; s.style.B1 = { c: '#5B6B69', va: 'b' };
    t.calc.forEach((x, i) => {
      const r = i + 3, made = x.f[0] === '='; let v = x.f; if (made) for (const n of names) v = v.split(`[${n}]`).join(at.get(n));
      s.cells[`A${r}`] = x.name; s.cells[`B${r}`] = made ? v : this.value(v, x.k); if (x.note) { s.cells[`C${r}`] = x.note; s.style[`C${r}`] = { c: '#5B6B69', w: 1 }; }
      s.style[`A${r}`] = { w: 1, ...(made && { b: 1 }) }; const dp = x.k === 'p' ? { dp: made ? 1 : (/\.(\d+)/.exec(v)?.[1] || '').length } : {}; s.style[`B${r}`] = { ...this.look(x.k, money), ...dp, b: 1, bd: 'trbl', bg: made ? '#CFEFE6' : '#FFF1B8', al: 'r' };
    });
    s.width = { A: 200, B: 136, C: 220 }; return { sheets: [s], at: 0 };
  },
  table(t, money) {
    const { cols } = t, s = SheetBook.blank(FileTools.sheetName(t.name, new Set())), H = t.top.length ? 3 : 0, first = H + 2, last = H + 1 + t.rows.length + this.PLAN, far = first + this.FAR - 1, col = new Map(cols.map((c, i) => [c.name, colName(i)])), names = [...col.keys()].sort((a, b) => b.length - a.length);
    const whole = f => { for (const n of names) f = f.split(`[${n}]`).join(`$${col.get(n)}$${first}:$${col.get(n)}$${far}`); return f; };
    const here = (f, r) => { f = whole(f).replace(/SUM\(([^(){},]+),first\)/g, (m, n) => `SUM($${col.get(n)}$${first}:${col.get(n)}${r})`); for (const n of names) f = f.split(`{${n}}`).join(col.get(n) + r); return f; };
    const typed = cols.filter(c => !(c.f || c.k === '#')), key = c => { const n = [...(c.f || '').matchAll(/\{([^{}]+)\}/g)].map(m => m[1]).filter(x => col.has(x)); return n.find(x => typed.some(q => q.name === x)) || n[0] || typed[0].name; };
    cols.forEach((c, i) => {
      const L = colName(i), num = /[mnpdxho]/.test(c.k) && c.k, made = Boolean(c.f), look = this.look(c.k, money); s.width[L] = Math.max(this.WIDE[c.k], c.k === 'k' ? 0 : Math.min(170, Math.ceil(c.name.length * 7.6) + 22), made && c.k === 'd' ? 104 : 0);
      s.cells[L + (H + 1)] = c.name; s.style[L + (H + 1)] = { b: 1, bg: '#0B6157', c: '#FFFFFF', ...(num ? { al: 'r' } : /[kc#]/.test(c.k) && c.k ? { al: 'c' } : {}) };
      for (let r = first; r <= last; r++) {
        const row = t.rows[r - first]; let v = '';
        if (c.k === '#') v = `=IF(${col.get(typed[0].name)}${r}="","",ROW()-${H + 1})`;
        else if (made) { let f = here(c.f, r); if (/\/|RANK|INDEX|DATEDIF|NETWORK/.test(f)) f = `IFERROR(${f},"")`; v = `=IF(${col.get(key(c))}${r}="","",${f})`; }
        else if (row) v = this.value(row[typed.indexOf(c)], c.k);
        if (v !== '') s.cells[L + r] = v; if (look) s.style[L + r] = look;
      }
      const on = `${L}${first}:${L}${far}`;
      if (c.k === 'c') { (s.checks ||= []).push({ on: `${L}${first}:${L}${last}`, k: 'tick' }); s.width[L] = Math.max(72, s.width[L]); }
      if (c.list) (s.checks ||= []).push({ on, k: 'list', v: c.list });
      const words = c.list || (/"[A-Z][\w +]*"/.test(c.f || '') ? [...c.f.matchAll(/"([A-Z][\w +]*)"/g)].map(m => m[1]) : []);
      for (const w of new Set(words)) { const h = c.k === 'k' ? { P: 'g', A: 'b', H: 'm', L: 'm' }[w] : this.BAD.test(w) && w !== 'A' ? 'b' : this.GOOD.test(w) ? 'g' : this.MID.test(w) ? 'm' : ''; if (h) (s.rules ||= []).push({ on, k: 'eq', a: w, ...{ g: { bg: '#CFEFE6', c: '#0B5E45' }, b: { bg: '#FFD9D3', c: '#A31515' }, m: { bg: '#FFF1B8', c: '#7A4B00' } }[h] }); }
      if (c.k === 'x') {
        const end = cols.find(q => q.list?.some(w => /^(Paid|Done|Closed|Delivered|Won)$/.test(w))), tick = cols.find(q => q.k === 'c' && /^(Paid|Done|Returned)$/.test(q.name)), but = end ? `,$${col.get(end.name)}${first}<>"${end.list.find(w => /^(Paid|Done|Closed|Delivered|Won)$/.test(w))}"` : tick ? `,$${col.get(tick.name)}${first}<>TRUE` : '';
        (s.rules ||= []).push({ on, k: 'f', a: `=AND($${L}${first}<>"",$${L}${first}<TODAY()${but})`, bg: '#FFD9D3', c: '#A31515' }, { on, k: 'f', a: `=AND($${L}${first}<>"",$${L}${first}<=TODAY()+7${but})`, bg: '#FFF1B8', c: '#7A4B00' });
      }
      if (made && c.k === 'p') (s.rules ||= []).push({ on, k: 'bars', bg: '#CFEFE6' });
    });
    /* What stands on top, over the columns wide enough for it. */
    const seats = cols.map((c, i) => i).filter(i => s.width[colName(i)] >= 100);
    t.top.forEach((x, i) => {
      const L = colName(seats[i] ?? i), of = cols.find(c => x.f.includes(`[${c.name}]`)), k = x.k || (/COUNT/.test(x.f) && !/SUM/.test(x.f) ? 'n' : of?.k === 'm' || /m/.test(cols.filter(c => x.f.includes(`[${c.name}]`)).map(c => c.k).join('')) ? 'm' : 'n'), f = whole(x.f);
      s.cells[`${L}1`] = x.name; s.style[`${L}1`] = { c: '#5B6B69', fs: 10, al: 'l' }; s.cells[`${L}2`] = `=${/AVERAGE|\//.test(f) ? `IFERROR(${f},0)` : f}`; s.style[`${L}2`] = { b: 1, fs: 14, al: 'l', c: '#0B6157', ...(this.look(k, money)?.nf && { nf: this.look(k, money).nf }), ...(k === 'p' && { dp: 0 }) };
      s.width[L] = Math.max(s.width[L], 128);
    });
    if (H) s.height = { 2: 12 };
    s.frozen = [H + 1, 0]; const book = { sheets: [s], at: 0 };
    if (t.sum) { const i = n => cols.findIndex(c => c.name === n); book.sheets.push(SheetSummary.make(book, 0, { c0: 0, c1: cols.length - 1, r0: H, r1: last - 1, total: 0, head: true }, { row: i(t.sum.row), col: null, val: i(t.sum.val), how: t.sum.how, chart: true })); }
    return book;
  },

  /* ================= choosing ================= */
  open() { this.now = { shelf: '', typed: '' }; this.paint(); },
  paint() {
    const s = this.now, n = this.all().length; this.eye?.disconnect(); Face.now = 'kinds/sheet';
    Sheet.open(`<h2 id="sheet-title">Create sheet</h2><p class="sheet-sub">${n} ready-made sheets that add up by themselves, or an empty one.</p>
      <div class="search tp-find"><svg><use href="#i-search"/></svg><input id="st-q" type="search" placeholder="Rent, stock, marks, EMI" aria-label="Search" autocomplete="off" value="${esc(s.typed)}"></div>
      <div class="tp-kinds" id="st-shelves"></div><div id="st-list"></div><button type="button" class="btn btn-ghost" id="st-more" style="width:100%;margin-top:var(--s4)">20 more, also in Hindi and Telugu</button>`);
    this.eye = new IntersectionObserver(seen => { for (const e of seen) if (e.isIntersecting && !e.target.firstChild) { this.eye.unobserve(e.target); this.draw(e.target); } }, { root: $('#sheet'), rootMargin: '300px 0px' });
    $('#st-shelves').onclick = e => { const b = e.target.closest('[data-shelf]'); if (b) { s.shelf = b.dataset.shelf; this.fill(); } };
    let wait = 0; $('#st-q').addEventListener('input', e => { clearTimeout(wait); wait = setTimeout(() => { s.typed = e.target.value; this.fill(); }, 120); });
    $('#st-more').onclick = () => Library.open('paper'); $('#st-list').onclick = e => this.tap(e); this.fill();
  },
  card(t) { const on = this.mem().star.includes(t.id); return `<div class="lb-card"><button type="button" class="lb-pick" data-id="${t.id}" aria-label="${esc(t.name)}"><span class="st-pic" aria-hidden="true"></span><b>${esc(t.name)}</b></button><button type="button" class="lb-star${on ? ' on' : ''}" data-star="${t.id}" aria-pressed="${on}" aria-label="Star ${esc(t.name)}">${icon(on ? 'i-star-on' : 'i-star')}</button></div>`; },
  fill() {
    const s = this.now, all = this.all(), m = this.mem(), list = $('#st-list'); if (!list) return; const shelves = [...new Set(all.map(t => t.shelf))], by = l => l.map(i => all.find(t => t.id === i)).filter(Boolean), star = by(m.star), late = by(m.late), want = Library.words(s.typed).split(' ').filter(Boolean);
    if (s.shelf === '*' && !star.length) s.shelf = '';
    const chip = (v, l, i = '') => `<button type="button" class="dp-chip${s.shelf === v ? ' on' : ''}" data-shelf="${esc(v)}" aria-pressed="${s.shelf === v}">${i}${esc(l)}</button>`, at = $('#st-shelves').scrollLeft;
    $('#st-shelves').innerHTML = chip('', 'All') + (star.length ? chip('*', 'Starred', icon('i-star-on')) : '') + shelves.map(x => chip(x, x)).join(''); $('#st-shelves').scrollLeft = at;
    const head = (t, n) => `<div class="lb-head"><h3>${esc(t)}</h3>${n ? `<span>${n}</span>` : ''}</div>`, grid = h => `<div class="lb-grid">${h}</div>`, cards = l => l.map(t => this.card(t)).join('');
    const empty = `<div class="lb-card"><button type="button" class="lb-pick" data-id="empty"><span class="st-pic is-new" aria-hidden="true">${icon('i-plus')}</span><b>Start empty</b></button></div>`; let html = '';
    if (want.length) {
      const pool = s.shelf === '*' ? star : s.shelf ? all.filter(t => t.shelf === s.shelf) : all, score = t => { const name = ` ${Library.words(t.name)}`, w = ` ${t.find ||= Library.words(`${t.name} ${t.words} ${t.shelf} ${(t.cols || t.calc).map(c => c.name).join(' ')}`)}`; let n = 0; for (const x of want) { if (name.includes(` ${x}`)) n += 10; else if (w.includes(` ${x}`)) n += 3; else return 0; } return n; };
      const got = pool.map(t => [score(t), t]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]); html = got.length ? head('Found', got.length) + grid(cards(got)) : `<p class="tiny lb-none" role="status">Nothing answers to that. Try another word.</p>${grid(empty)}`;
    } else if (s.shelf) { const got = s.shelf === '*' ? star : all.filter(t => t.shelf === s.shelf); html = head(s.shelf === '*' ? 'Starred' : s.shelf, got.length) + grid(cards(got)); }
    else { html = head(late.length ? 'Used lately' : 'Good to start with') + grid(empty + cards(late.length ? late.slice(0, 5) : by(['expense-tracker', 'monthly-budget', 'sales-register', 'customer-ledger', 'loan-instalment-emi']))); for (const f of shelves) { const got = all.filter(t => t.shelf === f); html += head(f, got.length) + grid(cards(got)); } }
    list.innerHTML = html; for (const el of $$('#st-list .st-pic:not(.is-new)')) this.eye.observe(el);
  },
  draw(el) { const id = el.closest('[data-id]')?.dataset.id, t = this.all().find(x => x.id === id); if (t) el.innerHTML = this.picture(this.make(t), 200, 170, .62); },
  /** The top left of a sheet, drawn small. */
  picture(book, W, H, k, tab = 0) {
    const was = SheetCalc.book, s = book.sheets[tab], [w, h] = [SheetCalc.use(book), SheetCalc.size(s)][1], J = SheetMarks.joined(s); let y = 4, out = '';
    const g = document.createElement('canvas').getContext('2d'), cut = (t, room, size, b) => { g.font = `${b ? 700 : 500} ${size}px Manrope, sans-serif`; if (g.measureText(t).width <= room) return t; while (t.length > 1 && g.measureText(t + '…').width > room) t = t.slice(0, -1); return t + '…'; };
    try {
      for (let r = 0; r < h && y < H; r++) {
        const rh = (s.height?.[r] || 27) * k; let x = 4;
        for (let c = 0; c < w && x < W; c++) {
          const ref = refOf(c, r), cw = (s.width[colName(c)] || 96) * k, st = s.style[ref] || {}, rule = SheetMarks.look(s, ref, c, r, tab), v = SheetCalc.value(ref, tab), text = typeof v === 'boolean' ? (v ? '✓' : '☐') : String(SheetCalc.show(ref, tab)), bg = rule?.bg || st.bg, size = 11 * k * (st.fs || 11) / 11, next = String(SheetCalc.show(refOf(c + 1, r), tab)), al = st.al || (typeof v === 'number' || v instanceof XDate || (st.nf in SheetDate.LOOKS && v !== null) ? 'r' : typeof v === 'boolean' ? 'c' : 'l'), room = (next || al !== 'l' || r > 2 ? cw : cw * 2) - 8 * k;
          out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cw.toFixed(1)}" height="${rh.toFixed(1)}" fill="${bg || '#fff'}" stroke="#D5E1DE" stroke-width=".6"/>`; if (rule?.bar) out += `<rect x="${x.toFixed(1)}" y="${(y + 1).toFixed(1)}" width="${(cw * rule.bar[0] / 100).toFixed(1)}" height="${(rh - 2).toFixed(1)}" fill="${rule.bar[1]}"/>`;
          if (text) out += `<text x="${(al === 'r' ? x + cw - 4 * k : al === 'c' ? x + cw / 2 : x + 4 * k).toFixed(1)}" y="${(y + rh / 2 + size * .36).toFixed(1)}" font-size="${size.toFixed(1)}" font-weight="${st.b || rule?.b ? 700 : 500}" fill="${rule?.c || st.c || '#14211F'}" text-anchor="${al === 'r' ? 'end' : al === 'c' ? 'middle' : 'start'}">${esc(cut(text, room, size, st.b))}</text>`; x += cw;
        }
        y += rh;
      }
    } finally { if (was) SheetCalc.use(was); }
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMin slice" font-family="Manrope, sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${out}</svg>`;
  },
  /** One tab of a workbook, small, for a tool to show what it will make. */
  see1(book, tab) { return `<div class="st-pic st-big" role="img" aria-label="The sheet, as it will be">${this.picture(book, 340, 230, .8, tab)}</div>`; },
  /** Which spreadsheet to work on. @returns its id, or null */
  async pick(title = 'Which spreadsheet?') {
    const list = State.files.filter(f => f.kind === 'sheet' && !f.vault && !f.kept && !f.deletedAt).slice(0, 30), id = await Dialog.choose({ title, options: [...list.map(f => ({ value: f.id, label: f.name, icon: 'i-sheet' })), { value: 'file', label: 'Choose another file', detail: 'Excel, CSV or OpenDocument', icon: 'i-import' }] });
    if (id !== 'file') return id || null; const f = await pickFile('.xlsx,.xls,.ods,.csv,.tsv'); if (!f) return null; const { rec } = await bringIn(f); if (rec?.kind !== 'sheet') { toast('That is not a spreadsheet'); return null; } await Workspace.reload(); return rec.id;
  },
  tap(e) {
    const star = e.target.closest('[data-star]'), b = e.target.closest('.lb-pick');
    if (star) { const id = star.dataset.star, l = this.mem().star, on = !l.includes(id); this.keep({ star: on ? [id, ...l] : l.filter(x => x !== id) }); for (const x of $$(`#st-list [data-star="${id}"]`)) { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.innerHTML = icon(on ? 'i-star-on' : 'i-star'); } return toast(on ? 'Starred' : 'Star taken off'); }
    if (!b) return; if (b.dataset.id === 'empty') { Sheet.close(); return Editor.open('sheet'); } this.see(b.dataset.id);
  },
  see(id) {
    const t = this.all().find(x => x.id === id), at = $('#sheet').scrollTop; let money = this.mem().money; this.eye?.disconnect();
    const book = this.make(t, money), uses = JSON.stringify(book).includes(`"nf":"${money}"`);
    Sheet.open(`<h2 id="sheet-title">${esc(t.name)}</h2><p class="sheet-sub">${esc(t.shelf)}</p><div class="st-pic st-big" id="st-big" role="img" aria-label="The sheet, as it will open"></div>
      <p class="tiny" style="margin-top:var(--s3)">${t.calc.length ? 'Fill in the yellow boxes and the answers change.' : `Columns: ${esc(t.cols.length > 14 ? `${t.cols[0].name}, 1 to 31, ${t.cols.slice(-2).map(c => c.name).join(', ')}` : t.cols.map(c => c.name).join(', '))}.${t.sum ? ' A second tab has a summary and a chart.' : ''} The first rows are examples.`}</p>
      ${uses ? `<p class="dp-label">Money in</p><div class="dp-seg" id="st-money">${Object.entries(this.MONEY).map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join('')}</div>` : ''}
      ${t.calc.length ? '' : '<label class="sh-switch"><input type="checkbox" id="st-bare"><span>Leave the example rows out</span></label>'}
      <div class="ds-go"><button type="button" class="btn btn-primary" id="st-use">Use this</button><button type="button" class="btn btn-ghost" id="st-back">Back</button></div>`);
    const build = () => this.make($('#st-bare')?.checked ? { ...t, rows: /^(Timetable|Meal plan)$/.test(t.name) ? t.rows.map(r => [r[0]]) : [] } : t, money);
    const show = () => { $('#st-big').innerHTML = this.picture(build(), 340, 290, .8); $$('#st-money button').forEach(b => { const on = b.dataset.v === money; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }; show();
    if ($('#st-money')) $('#st-money').onclick = e => { const b = e.target.closest('button'); if (b) { money = b.dataset.v; this.keep({ money }); show(); } }; if ($('#st-bare')) $('#st-bare').onchange = show;
    $('#st-use').onclick = () => { const b = build(); this.keep({ late: [id, ...this.mem().late.filter(x => x !== id)].slice(0, 12) }); Sheet.close(); this.start(t.name, b); };
    $('#st-back').onclick = () => { this.paint(); requestAnimationFrame(() => { $('#sheet').scrollTop = at; }); }; $('#sheet').scrollTop = 0;
  },
  start(name, book) { const was = SheetCalc.book; SheetCalc.use(book); const content = SheetBook.save(book); if (was) SheetCalc.use(was); return Editor.open('sheet', null, { name, content }); },
  /** One of them by name, for a tool that has its own button. */
  go(id) { const t = this.all().find(x => x.id === id); return this.start(t.name, this.make(t)); }
};
