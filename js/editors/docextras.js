/* Fylunor — charts, QR codes and quick text in the document editor.
 *
 * Part of js/editors/doc.js, which takes DocExtraTools in as its own. A chart
 * and a code are shapes once they are on the page, so js/editors/docshapes.js
 * already knows how to pick, drag, place and remove them. This is what is
 * different: the sheets that make and change what they show.
 */
const DocExtraTools = {
  /** Puts a new one in: in the cell or beside the shape being used, or on a line of its own. */
  dropIn(kind, change, range) {
    this.write(range);
    const el = DocShape.make(kind), by = this.shp && this.el.contains(this.shp) && !this.shp.closest('.free') && this.shp, cell = this.here('td,th');
    DocShape.set(el, change);
    if (by) { by.after(el); this.mine(el); }
    else if (cell) {
      const at = getSelection().getRangeAt(0), out = this.up(at.startContainer, '.eq,.fn,.shp,.xr,.tb'), wide = cell.getBoundingClientRect().width / this.colBox().width;
      if (out) at.setStartAfter(out);
      at.collapse(true); at.insertNode(el); this.mine(el);
      if (el.nextSibling?.nodeName === 'BR' && !el.nextSibling.nextSibling) el.nextSibling.remove();
      if (kind === 'qr' && wide < .9) DocShape.set(el, { w: Math.round(Math.min(100, DocShape.START.qr[0] / wide)) });
    } else { const p = document.createElement('p'); if (kind === 'chart') p.style.textAlign = 'center'; p.append(el); this.putBlocks([p]); }
    this.syncShapes(); this.pick(el); this.commit();
    el.scrollIntoView({ block: 'nearest' });
  },

  async addChart(from = null) {
    this.focus(); this.closePanel();
    if (this.here('pre')) return toast('A chart cannot go inside code');
    const range = this.range.cloneRange(), table = from && this.here('table');
    const got = await ChartSheet.open(from);
    if (!got || !this.el?.isConnected) return;
    if (!table) return this.dropIn('chart', { data: got }, range);
    // Made from a table: it goes under it, not in the cell the caret was in.
    const p = document.createElement('p'), el = DocShape.make('chart'); p.style.textAlign = 'center';
    DocShape.set(el, { data: got }); p.append(el); table.after(p);
    if (this.page.track) DocTrack.fresh([p]);
    this.syncShapes(); this.pick(el); this.commit(); el.scrollIntoView({ block: 'nearest' });
  },

  async addCode() {
    this.focus(); this.closePanel();
    if (this.here('pre')) return toast('A QR code cannot go inside code');
    const range = this.range.cloneRange(), got = await CodeSheet.open();
    if (got && this.el?.isConnected) this.dropIn('qr', got, range);
  },

  /** Edit, or a second tap on one that is picked. */
  async editData(o) {
    const s = DocShape.read(o), got = s.k === 'chart' ? await ChartSheet.open(s.data, true) : await CodeSheet.open(s);
    if (!got || !this.el?.contains(o)) return;
    this.pick(o);
    if (got.off) return this.act('shp-del');
    const change = s.k === 'chart' ? { data: got } : got;
    if (JSON.stringify(DocShape.read(o).data) === JSON.stringify(change.data) && (change.text ?? '') === s.text) return;
    if (this.page.track && !o.closest('.free')) {          // the old one stays, crossed out
      const el = o.cloneNode(true); el.classList.remove('is-picked'); DocShape.set(el, change);
      const own = o.closest('.ti');
      if (own && DocTrack.own(own)) DocShape.set(o, change);
      else { o.after(el); DocTrack.gone([o]); DocTrack.added([el]); const td = el.closest('.td'); if (td) td.after(el.closest('.ti') || el); this.syncShapes(); this.pick(el); }
    } else DocShape.set(o, change);
    this.commit();
  },

  /** A code printed too small has squares no phone can tell apart. */
  codeFine(o) {
    const s = DocShape.read(o); if (s.k !== 'qr') return;
    const c = DocQr.make(s.data), cell = o.closest('td,th'), col = this.colBox().width, pt = (cell ? cell.getBoundingClientRect().width / col : 1) * s.w * 4.5128 / (c.n + 8);
    if (pt < 1) toast('That is small for a QR code. Print one and try it before you use it');
  },

  /** The table the caret is in, as numbers for a chart. */
  tableChart() {
    const t = this.here('table'); if (!t) return;
    const say = c => { const n = c.cloneNode(true); n.querySelectorAll('.td,.fn,.shp').forEach(x => x.remove()); return n.textContent.replace(/\s+/g, ' ').trim(); };
    let rows = [...t.rows].filter(r => !r.dataset.pd).map(r => ({ sum: Boolean(r.querySelector('[data-sum]')), c: [...r.cells].flatMap(c => [say(c), ...Array(Math.max(0, c.colSpan - 1)).fill('')]) }));
    const isNum = v => { const n = DocChart.num(v); return n !== null && !Number.isNaN(n); };
    const head = rows.length > 1 && rows[0].c.slice(1).every(v => !isNum(v) || /^(19|20)\d\d$/.test(v)) ? rows.shift().c : null;
    // A total beside its parts would dwarf them.
    const kept = rows.filter(r => !r.sum && !/^(grand |sub ?)?total\b|^कुल|^మొత్తం/i.test(r.c.find(Boolean) || '')); if (kept.length) rows = kept;
    const wide = Math.max(0, ...rows.map(r => r.c.length)), cols = [...Array(wide).keys()].map(i => rows.map(r => r.c[i] || ''));
    const good = cols.map(v => { const full = v.filter(x => x && !/^[-–—]$/.test(x)); return full.length > 0 && full.every(isNum); }), serial = cols.findIndex((v, i) => good[i] && v.length > 1 && v.every((x, k) => +x === k + 1));
    let label = good.indexOf(false); const nums = good.map((g, i) => g && i !== serial ? i : -1).filter(i => i >= 0);
    if (label < 0 && nums.length > 1 && cols[nums[0]].every(v => /^(19|20)\d\d$/.test(v))) label = nums.shift();
    if (!nums.length) return toast('There are no numbers in this table yet');
    const use = nums.slice(0, DocChart.SETS), all = use.flatMap(i => cols[i]);
    this.addChart({ k: 'col', t: '', l: cols[label < 0 ? (serial < 0 ? nums[0] : serial) : label].map((v, i) => label < 0 ? String(i + 1) : v), s: use.map(i => ({ n: head?.[i] || (use.length > 1 ? `Column ${i + 1}` : ''), v: cols[i].map(v => { const n = DocChart.num(v); return Number.isNaN(n) ? null : n; }) })),
                    u: all.some(v => /₹|^Rs/i.test(v)) || head?.some(h => /₹/.test(h)) ? '₹' : all.filter(Boolean).every(v => /%$/.test(v)) ? '%' : '', p: 'mix', v: true });
  },

  /* ================= quick text ================= */
  async quickText() {
    this.focus(); this.closePanel();
    const range = this.range.cloneRange(), own = range.collapsed ? '' : this.pickedHtml(range);
    const got = await QuickText.open(own);
    if (!got || !this.el?.isConnected) return;
    // Added after what was picked: choosing one never deletes words.
    if (!range.collapsed) range.collapse(false);
    this.write(range);
    const plain = DocHtml.text(got);
    this.onPaste({ preventDefault() {}, clipboardData: { files: [], getData: t => t === 'text/html' ? got : plain } });
  },

  pickedHtml(range) {
    const d = document.createElement('div'); d.append(range.cloneContents());
    if (![...d.children].some(c => /^(P|H[1-3]|UL|OL|TABLE|BLOCKQUOTE|PRE|HR|LI|TR|TBODY)$/.test(c.tagName))) { const p = document.createElement('p'); p.append(...d.childNodes); d.append(p); }
    d.querySelectorAll('.is-picked').forEach(n => n.classList.remove('is-picked'));
    return DocHtml.clean(DocTrack.clear(d.innerHTML));
  }
};

/* ================= the chart sheet ================= */
const ChartSheet = {
  /* Shown faintly until a real number is typed. Never saved. */
  LIKE: { l: ['January', 'February', 'March', 'April'], v: [[120, 150, 90, 180], [80, 110, 130, 95]] },
  ICONS: {
    col: 'M4 20h16M6.5 20v-7M12 20V6M17.500 20v-10', bar: 'M4 4v16M4 7h9M4 12h14M4 17h7', stack: 'M4 20h16M8 20V7M8 13.500h.01M16 20V10M6 13h4M14 15h4',
    line: 'M4 20h16M4.500 15l5-5 4 3 6-7', pie: 'M12 3.500a8.500 8.500 0 1 0 8.500 8.500H12zM15.500 3.800a8.500 8.500 0 0 1 4.700 4.700h-4.700z', ring: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
  },

  /** The settings of a chart, or null. `now` is one to start from. */
  open(now = null, edit = false) {
    return new Promise(done => {
      const o = DocChart.read(now || { v: true }), show = v => v === null || v === undefined ? '' : String(v);
      const g = { l: [...o.l], s: o.s.map(s => ({ n: s.n, v: s.v.map(show) })) };
      while (g.l.length < 4 && !now) g.l.push('');
      if (!g.s.length) g.s.push({ n: '', v: [] });
      Sheet.open(`
        <h2 id="sheet-title">${edit ? 'Change chart' : 'Chart'}</h2>
        <div class="ch-see" id="ch-see"></div>
        <div class="dp-row is-scroll ch-kinds">${Object.entries(DocChart.KINDS).map(([k, l]) => `<button type="button" class="dp-chip" data-kind="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${this.ICONS[k]}"/></svg>${l}</button>`).join('')}</div>
        <input class="ds-input" id="ch-title" type="text" maxlength="140" value="${esc(o.t)}" placeholder="Title, like Sales this year" aria-label="Title of the chart" autocomplete="off">
        <div class="ch-grid" id="ch-grid"></div>
        <div class="dp-row ch-more"><button type="button" class="dp-chip" id="ch-row">${icon('i-plus')}Row</button><button type="button" class="dp-chip" id="ch-col">${icon('i-plus')}Column</button><button type="button" class="dp-chip" id="ch-less">${icon('i-minus')}Column</button><button type="button" class="dp-chip" id="ch-sign" aria-label="Make this number a loss, or a gain again" hidden>±</button></div>
        <p class="tiny" id="ch-why"></p>
        <div class="dp-two">
          <div><p class="dp-label">Numbers are in</p><div class="dp-seg" id="ch-unit">${Object.entries(DocChart.UNITS).map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join('')}</div></div>
          <div><p class="dp-label">Numbers on the chart</p><div class="dp-seg" id="ch-said"><button type="button" data-v="1">Show</button><button type="button" data-v="">Hide</button></div></div>
        </div>
        <p class="dp-label">Colours</p>
        <div class="dp-seg ch-pals" id="ch-pal">${Object.entries(DocChart.PALS).map(([k, [l, c]]) => `<button type="button" data-v="${k}"><i>${c.slice(0, 4).map(x => `<b style="background:${x}"></b>`).join('')}</i>${l}</button>`).join('')}</div>
        <div class="ds-go"><button type="button" class="btn btn-primary" id="ch-ok">${edit ? 'Save' : 'Add chart'}</button><button type="button" class="btn btn-ghost" id="ch-off">${edit ? 'Remove' : 'Cancel'}</button></div>`);
      const see = $('#ch-see'), grid = $('#ch-grid'), why = $('#ch-why'), hint = 'Type a name and its number on each row. You can also paste rows copied from a spreadsheet.';
      const bad = () => { for (const [j, s] of g.s.entries()) for (let i = 0; i < g.l.length; i++) if (Number.isNaN(DocChart.num(s.v[i]))) return [i, j]; return null; };
      const made = () => {
        const n = g.l.map((l, i) => l.trim() || g.s.some(s => (s.v[i] || '').trim()) ? i : -1).filter(i => i >= 0);
        return DocChart.read({ ...o, t: $('#ch-title').value, l: n.map(i => g.l[i]), s: g.s.map(s => ({ n: s.n, v: n.map(i => { const v = DocChart.num(s.v[i]); return Number.isNaN(v) ? null : v; }) })) });
      };
      const draw = () => {
        const c = made(), none = DocChart.empty(c), like = none ? { ...c, l: this.LIKE.l.map((l, i) => g.l[i] || l), s: g.s.slice(0, 2).map((s, i) => ({ n: s.n || (g.s.length > 1 ? `Column ${i + 1}` : ''), v: this.LIKE.v[i] })) } : c;
        see.classList.toggle('is-like', none);
        see.innerHTML = DocChart.svg(DocChart.read(like), 451.28, 248, DocShape.face);
        for (const b of $$('.ch-kinds [data-kind]')) { const on = b.dataset.kind === o.k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
        for (const [id, v] of [['unit', o.u], ['said', o.v ? '1' : ''], ['pal', o.p]]) for (const b of $$(`#ch-${id} button`)) { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
        const round = DocChart.round(o.k), x = bad();
        why.classList.toggle('is-bad', Boolean(x));
        why.textContent = x ? `“${g.s[x[1]].v[x[0]].trim()}” is not a number` : none ? hint : round && g.s.length > 1 ? 'A pie shows the first column of numbers only.' : round && c.s[0].v.some(v => v < 0) ? 'A pie leaves out numbers below zero.' : round && DocChart.slices(c).length < c.s[0].v.filter(v => v > 0).length ? 'The smallest ones are put together as Others.'
          : o.k === 'col' && Math.max(...c.l.map(l => l.length)) > 14 && c.l.length > 4 ? 'With long names, Bars gives them more room.' : hint;
        grid.querySelectorAll('.is-bad').forEach(n => n.classList.remove('is-bad'));
        if (x) grid.querySelector(`[data-r="${x[0]}"][data-c="${x[1]}"]`)?.classList.add('is-bad');
      };
      const cell = (r, c, v, like, l) => `<input type="text" data-r="${r}" data-c="${c}" value="${esc(v || '')}" placeholder="${esc(like)}" aria-label="${esc(l)}" ${c >= 0 && r >= 0 ? 'inputmode="decimal" class="is-num"' : 'maxlength="80"'} enterkeyhint="next" autocomplete="off">`;
      const table = () => {
        grid.style.setProperty('--n', g.s.length);
        grid.innerHTML = `<span></span>${g.s.map((s, c) => cell(-1, c, s.n, g.s.length > 1 ? `Column ${c + 1}` : 'Sales', `Name of column ${c + 1}`)).join('')}<span></span>` +
          g.l.map((l, r) => cell(r, -1, l, this.LIKE.l[r] || `Row ${r + 1}`, `Name of row ${r + 1}`) + g.s.map((s, c) => cell(r, c, s.v[r], String(this.LIKE.v[c % 2][r] ?? ''), `Row ${r + 1}, number ${c + 1}`)).join('') + `<button type="button" data-cut="${r}" aria-label="Remove row ${r + 1}">${icon('i-close')}</button>`).join('');
        $('#ch-less').hidden = g.s.length < 2; $('#ch-col').hidden = g.s.length >= DocChart.SETS; $('#ch-row').hidden = g.l.length >= DocChart.ROWS;
      };
      const go = (r, c) => { const n = grid.querySelector(`[data-r="${r}"][data-c="${c}"]`); n?.focus(); n?.select(); n?.scrollIntoView({ block: 'nearest' }); };
      const more = () => { if (g.l.length >= DocChart.ROWS) return false; g.l.push(''); table(); draw(); return true; };

      grid.addEventListener('input', e => { const r = +e.target.dataset.r, c = +e.target.dataset.c, v = e.target.value; if (r < 0) g.s[c].n = v; else if (c < 0) g.l[r] = v; else g.s[c].v[r] = v; draw(); });
      grid.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const r = +e.target.dataset.r, c = +e.target.dataset.c; if (Number.isNaN(r)) return;
        e.preventDefault();
        if (e.key === 'ArrowUp') return go(r - 1, c); if (e.key === 'ArrowDown') return go(r + 1, c);
        if (c < g.s.length - 1) return go(r, c + 1);
        if (r < g.l.length - 1 || more()) go(r + 1, r < 0 && g.l.some(Boolean) ? 0 : -1);
      });
      /* Rows copied from a spreadsheet come with tabs between them. */
      grid.addEventListener('paste', e => {
        const t = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n+$/, ''); if (!/[\t\n]/.test(t)) return;
        e.preventDefault();
        let rows = t.split('\n').map(x => x.split('\t').map(y => y.trim())), r = Math.max(0, +e.target.dataset.r), c = +e.target.dataset.c;
        const isNum = v => { const n = DocChart.num(v); return n !== null && !Number.isNaN(n); };
        if (rows.length > 1 && rows[0].length > 1 && rows[0].slice(1).every(v => !isNum(v)) && rows[1].slice(1).some(isNum)) { const h = rows.shift(); h.forEach((v, i) => { const k = c + i; if (k >= 0 && k < DocChart.SETS) { while (g.s.length <= k) g.s.push({ n: '', v: [] }); g.s[k].n = v; } }); r = 0; }
        rows = rows.slice(0, DocChart.ROWS - r);
        rows.forEach((x, i) => { while (g.l.length <= r + i) g.l.push(''); x.forEach((v, j) => { const k = c + j; if (k < 0) g.l[r + i] = v; else if (k < DocChart.SETS) { while (g.s.length <= k) g.s.push({ n: '', v: [] }); g.s[k].v[r + i] = v; } }); });
        table(); draw();
      });
      /* A phone's number keys have no minus. The keyboard must stay up, so the button never takes the focus. */
      const sign = $('#ch-sign'), cellNow = () => { const n = document.activeElement; return grid.contains(n) && n.matches('.is-num') ? n : null; };
      grid.addEventListener('focusin', e => { sign.hidden = !e.target.matches('.is-num'); });
      grid.addEventListener('focusout', () => setTimeout(() => { if (sign.isConnected && !cellNow()) sign.hidden = true; }, 150));
      sign.addEventListener('pointerdown', e => e.preventDefault());
      sign.addEventListener('mousedown', e => e.preventDefault());
      sign.addEventListener('click', () => {
        const n = cellNow(); if (!n) return;
        n.value = /^\s*[-−–]/.test(n.value) ? n.value.replace(/^\s*[-−–]\s*/, '') : `-${n.value.trim()}`;
        n.setSelectionRange(n.value.length, n.value.length); n.dispatchEvent(new Event('input', { bubbles: true }));
      });
      grid.addEventListener('click', e => { const b = e.target.closest('[data-cut]'); if (!b) return; const r = +b.dataset.cut; if (g.l.length > 1) { g.l.splice(r, 1); g.s.forEach(s => s.v.splice(r, 1)); } else { g.l[0] = ''; g.s.forEach(s => { s.v[0] = ''; }); } table(); draw(); });
      $('#ch-title').addEventListener('input', draw);
      $('#ch-title').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(0, -1); } });
      $('.ch-kinds').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) { o.k = b.dataset.kind; draw(); } });
      for (const [id, set] of [['unit', v => { o.u = v; }], ['said', v => { o.v = Boolean(v); }], ['pal', v => { o.p = v; }]]) $(`#ch-${id}`).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { set(b.dataset.v); draw(); } });
      $('#ch-row').addEventListener('click', () => { if (more()) go(g.l.length - 1, -1); });
      $('#ch-col').addEventListener('click', () => { g.s.push({ n: '', v: [] }); table(); draw(); go(-1, g.s.length - 1); });
      $('#ch-less').addEventListener('click', async () => {
        const last = g.s[g.s.length - 1];
        if (last.n.trim() || last.v.some(v => (v || '').trim())) { if (last.sure) { /* asked already */ } else { last.sure = true; return toast('That column has something in it. Tap again to remove it'); } }
        g.s.pop(); table(); draw();
      });
      $('#ch-ok').addEventListener('click', () => {
        const x = bad(), c = made();
        if (x) { go(...x); return toast(`“${g.s[x[1]].v[x[0]].trim()}” is not a number`); }
        if (DocChart.empty(c)) { go(0, g.l[0].trim() ? 0 : -1); return toast('Type at least one number first'); }
        if (DocChart.round(c.k) && !DocChart.slices(c).length) return toast('A pie needs numbers above zero');
        Sheet.close(); done(c);
      });
      $('#ch-off').addEventListener('click', () => { Sheet.close(); done(edit ? { off: true } : null); });
      table(); draw();
    });
  }
};

/* ================= the QR sheet ================= */
const CodeSheet = {
  LINE: { pay: 'Scan to pay', web: 'Scan to visit', chat: 'Message us', call: 'Call us', mail: 'Write to us', wifi: 'Join our Wi-Fi', words: '' },

  open(now = null) {
    return new Promise(done => {
      const was = now ? DocQr.read(now.data) : { kind: 'pay', f: {} };
      let kind = was.kind, line = now ? now.text : null; const f = { ...was.f };
      Sheet.open(`
        <h2 id="sheet-title">${now ? 'Change QR code' : 'QR code'}</h2>
        <div class="dp-row is-scroll ch-kinds">${Object.entries(DocQr.KINDS).map(([k, [l]]) => `<button type="button" class="dp-chip" data-kind="${k}">${l}</button>`).join('')}</div>
        <div class="qr-both"><div class="qr-see" id="qr-see"></div><p class="tiny" id="qr-why"></p></div>
        <div id="qr-form"></div>
        <label class="dp-label" for="qr-line">Words under it</label>
        <input class="ds-input" id="qr-line" type="text" maxlength="60" placeholder="None" autocomplete="off">
        <div class="ds-go"><button type="button" class="btn btn-primary" id="qr-ok">${now ? 'Save' : 'Add QR code'}</button><button type="button" class="btn btn-ghost" id="qr-off">${now ? 'Remove' : 'Cancel'}</button></div>`);
      const form = $('#qr-form'), see = $('#qr-see'), why = $('#qr-why'), under = $('#qr-line');
      const WHY = { pay: 'Opens any UPI app with your details filled in. The app cannot check a UPI ID, so scan it once yourself.', web: 'Opens the page.', chat: 'Opens a chat with you.', call: 'Ready to call.', mail: 'Starts an email to you.', wifi: 'Joins the network. Anyone who sees the page can read the password.', words: 'Shows the words.' };
      const read = () => { for (const n of form.querySelectorAll('[data-f]')) f[n.dataset.f] = n.value; return DocQr.write(kind, f); };
      const draw = () => {
        const w = read(), c = w.text && DocQr.bytes(w.text).length <= DocQr.MAX && DocQr.make(w.text);
        see.classList.toggle('is-like', !c);
        see.innerHTML = `<svg viewBox="0 0 100 100" role="img" aria-label="${c ? 'The code' : 'An example code'}"><path d="${DocQr.path(c || DocQr.make('https://example.com/'), 100)}" fill="#000" shape-rendering="crispEdges"/></svg>`;
        why.textContent = w.text && !c ? 'That is too long for a code people can scan. Make it shorter.' : WHY[kind];
        why.classList.toggle('is-bad', Boolean(w.text && !c));
      };
      const fields = () => {
        const type = { pa: 'email', am: 'decimal', to: kind === 'mail' ? 'email' : 'tel', url: 'url' };
        form.innerHTML = DocQr.KINDS[kind][1].map(([k, l, like]) => `<label class="dp-label" for="qr-${k}">${l}</label>${k === 'text' ? `<textarea class="ds-input" id="qr-${k}" data-f="${k}" rows="3" placeholder="${esc(like)}">${esc(f[k] || '')}</textarea>`
          : `<input class="ds-input" id="qr-${k}" data-f="${k}" type="text"${type[k] ? ` inputmode="${type[k]}"` : ''} value="${esc(f[k] || '')}" placeholder="${esc(like)}" maxlength="300" autocomplete="off"${/^(pa|url|pass|ssid)$/.test(k) || (k === 'to' && kind === 'mail') ? ' autocapitalize="off" autocorrect="off" spellcheck="false"' : ''}>`}`).join('');
        for (const b of $$('.ch-kinds [data-kind]')) { const on = b.dataset.kind === kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on && kind !== 'pay') b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
        under.value = line ?? this.LINE[kind];
        draw();
      };
      $('.ch-kinds').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (!b || b.dataset.kind === kind) return; read(); if (/^(chat|call|mail)$/.test(kind)) delete f.to; kind = b.dataset.kind; fields(); });
      form.addEventListener('input', draw);
      under.addEventListener('input', () => { line = under.value; });
      const ok = () => {
        const w = read();
        if (w.wrong) { $(`#qr-${w.at}`)?.focus(); return toast(w.wrong); }
        if (DocQr.bytes(w.text).length > DocQr.MAX) return toast('That is too long for a QR code. Make it shorter');
        Sheet.close(); done({ data: w.text, text: under.value.replace(/\s+/g, ' ').trim() });
      };
      form.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return; e.preventDefault(); const all = [...form.querySelectorAll('[data-f]')], n = all[all.indexOf(e.target) + 1]; if (n) n.focus(); else ok(); });
      $('#qr-ok').addEventListener('click', ok);
      $('#qr-off').addEventListener('click', () => { Sheet.close(); done(now ? { off: true } : null); });
      fields();
    });
  }
};

/* ================= quick text =================
   Things written again and again, saved once. Kept with the person's own
   templates, on this phone only. */
const QuickText = {
  IDEAS: [['Address', 'Your name\nHouse and street\nTown and PIN code\nPhone number'], ['Bank details', 'Account name:\nAccount number:\nIFSC:\nBank and branch:'], ['Terms', 'Payment is due within 15 days of the date above.'], ['Closing line', 'Thank you. Please call me if you have any questions.']],
  LONG: 40000,

  toHtml(t) { return t.replace(/\r/g, '').trim().split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join(''); },
  /** Plain enough to be changed in a box here without losing anything. */
  plain(html) {
    const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html;
    return d.body.querySelector(':not(p):not(br)') || d.body.querySelector('[style]') ? null : [...d.body.children].map(p => { p.querySelectorAll('br').forEach(b => b.replaceWith('\n')); return p.textContent; }).join('\n\n');
  },

  open(picked = '') {
    return new Promise(done => {
      const list = async () => {
        const all = await Storage.listWords();
        Sheet.open(`
          <h2 id="sheet-title">Quick text</h2>
          <p class="sheet-sub">${all.length ? 'Tap one to put it where your cursor is.' : 'Save what you write often, like your address or bank details. Then add it with one tap.'}</p>
          <div class="qt-list">${all.map(t => `<div><button type="button" data-use="${esc(t.id)}"><b>${esc(t.name)}</b><span>${esc(DocHtml.text(t.content).replace(/\s*\n\s*/g, ' · ').slice(0, 140) || 'A picture or a shape')}</span></button><button type="button" class="etool" data-more="${esc(t.id)}" aria-label="Change ${esc(t.name)}">${icon('i-write')}</button></div>`).join('')}</div>
          ${all.length ? '' : `<p class="dp-label">Start with</p><div class="dp-row">${this.IDEAS.map(([n], i) => `<button type="button" class="dp-chip" data-idea="${i}">${n}</button>`).join('')}</div>`}
          ${picked ? '<button type="button" class="btn btn-primary" id="qt-pick" style="width:100%;margin-top:var(--s4)">Save the words you picked</button>' : ''}
          <button type="button" class="btn ${picked ? 'btn-ghost' : 'btn-primary'}" id="qt-new" style="width:100%;margin-top:var(--s${picked ? 2 : 4})">Write a new one</button>
          <p class="tiny" style="margin-top:var(--s3)">${State.isSignedIn && Backup.prefs.saved ? 'Part of your Google Drive backup.' : 'Kept on this device only.'} ${all.length ? '<button type="button" class="fl-link" id="qt-out">Save a copy to a file</button> or ' : ''}<button type="button" class="fl-link" id="qt-in">${all.length ? 'add from one' : 'Bring back from a file'}</button></p>`);
        $('#qt-out')?.addEventListener('click', () => Saved.toFile());
        $('#qt-in').addEventListener('click', () => TemplateStudio.import(list));
        const of = id => all.find(t => t.id === id);
        for (const b of $$('.qt-list [data-use]')) b.addEventListener('click', () => { Sheet.close(); done(of(b.dataset.use).content); });
        for (const b of $$('.qt-list [data-more]')) b.addEventListener('click', () => form(of(b.dataset.more)));
        for (const b of $$('[data-idea]')) b.addEventListener('click', () => { const [name, text] = this.IDEAS[b.dataset.idea]; form({ name, content: '', like: text }); });
        $('#qt-new').addEventListener('click', () => form({ name: '', content: '' }));
        $('#qt-pick')?.addEventListener('click', () => form({ name: '', content: picked }));
      };
      const form = t => {
        const text = t.content ? this.plain(t.content) : '', fixed = text === null;
        Sheet.open(`
          <h2 id="sheet-title">${t.id ? 'Change quick text' : 'New quick text'}</h2>
          <label class="dp-label" for="qt-name">Name</label>
          <input class="ds-input" id="qt-name" type="text" maxlength="60" value="${esc(t.name)}" placeholder="Address" autocomplete="off">
          <label class="dp-label" for="qt-text">Words</label>
          ${fixed ? `<div class="qt-look">${DocHtml.clean(t.content)}</div><p class="tiny" style="margin-top:8px">It has styles or a table, so change it in a document: add it, change it, pick it, and save it again.</p>`
            : `<textarea class="ds-input" id="qt-text" rows="6" maxlength="6000" placeholder="${esc(t.like || 'What you write often')}">${esc(text)}</textarea>`}
          <div class="ds-go"><button type="button" class="btn btn-primary" id="qt-ok">Save</button><button type="button" class="btn btn-ghost" id="qt-off">${t.id ? 'Delete' : 'Back'}</button></div>`);
        const box = $('#qt-text'), name = $('#qt-name');
        if (!fixed && t.name && !text) box.focus(); else name.focus();
        $('#qt-ok').addEventListener('click', async () => {
          const words = fixed ? '' : box.value.trim(), content = fixed || words === (text || '').trim() && t.content ? t.content : this.toHtml(words);
          if (!fixed && !words) { box.focus(); return toast('Type the words first'); }
          if (content.length > this.LONG && /data:image/.test(content)) return toast('That has a large picture in it. Leave the picture out');
          const called = name.value.trim() || DocHtml.text(content).split('\n')[0].slice(0, 40) || 'Quick text';
          try { await Storage.saveWords({ id: t.id, name: called, content }); } catch { return toast('That could not be saved. Your phone may be full'); }
          toast(`“${called}” saved`); list();
        });
        $('#qt-off').addEventListener('click', async () => {
          if (!t.id) return list();
          if (await Dialog.confirm({ title: `Delete “${t.name}”?`, message: 'Documents you have already used it in keep their words.', ok: 'Delete', danger: true })) { await Storage.removeWords(t.id); toast('Deleted'); }
          list();
        });
      };
      list();
    });
  }
};
