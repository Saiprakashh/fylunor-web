/* Fylunor — putting the rows of a table in order.
 *
 * Part of js/editors/doc.js, which takes DocSortTools in as its own. By the
 * column the cursor is in, as numbers, dates or words, whichever it holds.
 * Headings stay on top and totals at the bottom; rows held together by a joined
 * cell move together; a row that runs right across starts a part of its own.
 */
const DocSortTools = {
  TOTAL: /\b(sub-?\s?|grand )?totals?\b|(?<![\p{L}\p{M}])(कुल|योग|उप-?योग|మొత్తం|ఉప ?మొత్తం)(?![\p{L}\p{M}])/iu,
  SERIAL: /^(s\.?|sl\.?|sr\.?|serial)?\s*(no|num|number|#)?\.?$|^(क्र(म|मांक)?|क्रम संख्या|క్ర(మ)?|క్రమ సంఖ్య|వరుస సంఖ్య)\.?\s*(सं|संख्या|నం|సం|సంఖ్య)?\.?$/iu,

  SCALES: [[1e7, /(\d)\s*(crores?|cr\b\.?|करोड़|करोड|కోట్లు|కోటి)/iu], [1e6, /(\d)\s*(millions?|mn\b)/iu], [1e5, /(\d)\s*(lakhs?|lacs?\b|लाख|లక్షలు|లక్ష)/iu], [1e3, /(\d)\s*(thousands?|k\b|हज़ार|हजार|వేలు|వేయి)/iu]],

  /** What the table is made of, for the column the cursor is in. */
  sortable() {
    const cell = this.here('td,th'); if (!cell) return null;
    const table = cell.closest('table'), g = DocHtml.grid(table), c = g.pos.get(cell).c, own = r => [...g.trs[r].children].filter(x => g.pos.has(x));
    const text = x => x ? DocHtml.headText(x).replace(/\s+/g, ' ').trim() : '', full = x => text(x) || x?.querySelector('img,.shp,.eq,.tb');
    let top = 0; while (top < g.rows && own(top).length && own(top).every(x => x.tagName === 'TH')) top++;
    for (let r = 0; r < top; r++) for (const x of own(r)) top = Math.max(top, r + g.pos.get(x).rs);
    // Headings that are only bold, as in many Word files, are headings too.
    const bold = r => { const l = own(r).filter(full); return l.length > 1 && l.every(x => { const w = document.createTreeWalker(x, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim() && !n.parentElement.closest('b,strong')) return false; return !!text(x); }); };
    if (!top && g.rows > 2 && bold(0) && !bold(1)) top = 1;
    let end = g.rows;
    for (let r = Math.max(top, 1); r < g.rows; r++) if (own(r).some(x => x.hasAttribute('data-sum')) || this.TOTAL.test(text(own(r).find(full)))) { end = r; break; }
    // What a joined cell ties to the total stays with it.
    for (let r = end - 1; r >= top; r--) for (const x of g.at[r]) if (x && g.pos.get(x).r + g.pos.get(x).rs > end) end = Math.min(end, Math.max(top, g.pos.get(x).r));
    // Rows that move as one, in parts.
    const parts = [[]];
    for (let r = top; r < end;) {
      if (g.cols > 1 && own(r).length === 1 && g.pos.get(own(r)[0]).cs === g.cols && g.pos.get(own(r)[0]).rs === 1 && full(own(r)[0])) { parts.push([]); r++; continue; }
      let to = r + 1; for (let y = r; y < to; y++) for (const x of g.at[y]) if (x) to = Math.max(to, Math.min(end, g.pos.get(x).r + g.pos.get(x).rs));
      parts[parts.length - 1].push({ rows: g.trs.slice(r, to), r, text: text(g.at[r][c]), any: own(r).some(full) });
      r = to;
    }
    if (parts.length < 2 && !top && parts[0].length > 1) {      // a first line of words over numbers is a heading
      const l = parts[0], k = this.kindOf(l.slice(1).map(b => b.text)); if (k !== 'word' && l[0].text && this.sortKey(l[0].text, k) === null) { l.shift(); top = 1; }
    }
    const all = parts.flat();
    return { table, g, c, cell, top, end, parts, all, kind: this.kindOf(all.map(b => b.text)), name: top ? text(g.at[top - 1][c]) : '' };
  },

  /** Every name for the months and days there is, in the languages here. */
  names() {
    return this._names ||= (() => {
      const m = new Map(), d = new Map(), plain = t => t.toLowerCase().replace(/\.$/, '');
      for (const l of ['en-IN', 'en-US', 'hi-IN', 'te-IN']) for (const how of ['long', 'short']) {
        for (let i = 0; i < 12; i++) m.set(plain(new Date(2024, i, 15).toLocaleDateString(l, { month: how })), i + 1);
        for (let i = 0; i < 7; i++) d.set(plain(new Date(2024, 0, 1 + i).toLocaleDateString(l, { weekday: how })), i + 1);
      }
      m.set('sept', 9); return { m, d };
    })();
  },

  /** What a cell comes to when it is read as a number, a date and so on; null when it is not one. */
  sortKey(t, kind) {
    t = t.replace(/[\u0966-\u096F]/g, x => x.charCodeAt(0) - 0x966).replace(/[\u0C66-\u0C6F]/g, x => x.charCodeAt(0) - 0xC66).trim();
    const { m, d } = this.names(), low = t.toLowerCase().replace(/[.,]$/, '');
    if (kind === 'number') {
      if (SheetDate.read(t) !== null) return null;
      let by = 1; for (const [v, re] of this.SCALES) if (re.test(t)) { by = v; t = t.replace(re, '$1 ').trim(); break; }
      const n = this.number(t); return n && n.v * by;
    }
    if (kind === 'time') { const x = /^(\d{1,2})[:.](\d\d)\s*([ap])?\.?(?:m\.?)?(?:\s*[-–].*)?$/i.exec(t); if (!x || +x[2] > 59 || +x[1] > 24 || !(x[3] || t.includes(':'))) return null; return ((x[3] ? +x[1] % 12 : +x[1]) + (/p/i.test(x[3] || '') ? 12 : 0)) * 60 + +x[2]; }
    if (kind === 'month') return m.get(low) ?? null;
    if (kind === 'day') return d.get(low) ?? null;
    const n = SheetDate.read(t); if (n !== null) return n;
    const w = low.replace(/(\d)(st|nd|rd|th)\b/g, '$1').split(/[\s,/-]+/).filter(Boolean), y = w.findIndex(x => /^\d{4}$/.test(x)), at = w.findIndex(x => m.has(x.replace(/\.$/, '')));
    if (at < 0 || y < 0 || w.some((x, i) => i !== at && !/^\d+$/.test(x) && !d.has(x))) return null;
    const day = w.find((x, i) => i !== y && i !== at && /^\d{1,2}$/.test(x)); return SheetDate.serial(+w[y], m.get(w[at].replace(/\.$/, '')), +day || 1);
  },
  kindOf(list) {
    const l = list.filter(Boolean); if (!l.length) return 'word';
    for (const k of ['date', 'time', 'month', 'day', 'number']) { const n = l.filter(t => this.sortKey(t, k) !== null).length; if (n === l.length || (n > 2 && n / l.length >= .75)) return k; }
    return 'word';
  },

  sortPanel() {
    const s = this.sortable(); if (!s) return '';
    const names = { number: ['Smallest first', 'Largest first'], date: ['Oldest first', 'Newest first'], time: ['Earliest first', 'Latest first'], month: ['January first', 'December first'], day: ['Monday first', 'Sunday first'], word: ['A to Z', 'Z to A'] }[s.kind];
    if (!s.top && DocFill.localeAt(s.table) && s.kind === 'word') names.splice(0, 2, 'First to last letter', 'Last to first letter');
    return `<p class="dp-label">${s.name ? `By “${esc(s.name.slice(0, 40))}”` : 'By the column you are in'}</p>
      <div class="dp-row">${names.map((l, i) => `<button type="button" class="dp-chip" data-doc="sort" data-val="${i ? 'down' : 'up'}">${icon(i ? 'i-down' : 'i-up')}${l}</button>`).join('')}</div>
      <p class="tiny" style="margin-top:8px">Tap in another column to use that one.${s.top ? ' Headings stay on top.' : ''}${s.end < s.g.rows ? ' The total stays at the bottom.' : ''}</p>`;
  },

  sortRows(way) {
    const s = this.sortable(); if (!s) return;
    const { g, c, kind, table } = s;
    if (s.all.length < 2 || s.parts.every(p => p.length < 2)) return toast(g.rows - s.top > 1 && s.all.length ? 'These rows are joined by a cell, so they cannot be moved apart' : 'There are not enough rows to put in order');
    if (!s.all.some(b => b.text)) return toast('There is nothing in this column to go by');
    const by = new Intl.Collator([DocFill.localeAt(table, this.el), 'en'].filter(Boolean), { numeric: true, sensitivity: 'base' }), sign = way === 'down' ? -1 : 1;
    const rank = b => b.key !== null ? 0 : b.text ? 1 : b.any ? 2 : 3;
    for (const b of s.all) b.key = !b.text ? null : kind === 'word' ? b.text : this.sortKey(b.text, kind);
    // 1, 2, 3 under "S. No." counts the rows, so it stays where it is.
    let count = [];
    for (let k = 0; k < g.cols && !count.length; k++) {
      const l = s.all.map(b => b.rows.length === 1 && g.at[b.r][k]); if (k === c || !s.top || !this.SERIAL.test(DocHtml.headText(g.at[s.top - 1][k] || table.ownerDocument.createElement('td')).trim())) continue;
      const full = l.filter(x => x && DocHtml.headText(x).trim());
      if (full.length > 1 && l.every(x => x && g.pos.get(x).cs === 1) && full.every((x, i) => parseInt(this.sortKey(DocHtml.headText(x), 'number'), 10) === i + 1)) count = l.map(x => ({ x, col: k }));
    }
    const was = s.all.map(b => b.r).join(), now = [];
    for (const p of s.parts) {
      if (!p.length) continue;
      const box = p[0].rows[0].parentNode, last = p[p.length - 1].rows, after = last[last.length - 1].nextSibling;
      const l = p.map((b, i) => ({ b, i })).sort((a, z) => rank(a.b) - rank(z.b) || (rank(a.b) === 0 ? sign * (kind === 'word' ? by.compare(a.b.key, z.b.key) : a.b.key - z.b.key) : 0) || a.i - z.i).map(x => x.b);
      for (const b of l) { now.push(b); for (const tr of b.rows) box.insertBefore(tr, after); }
    }
    this.closePanel();
    if (now.map(b => b.r).join() === was) { this.caretIn(s.cell, true); return toast('Already in that order'); }
    if (count.length) {
      const marks = count.map(({ x }) => { const h = document.createComment(''); x.replaceWith(h); return h; });      // each row's own place for its number
      now.forEach((b, i) => { marks[s.all.indexOf(b)].replaceWith(count[i].x); });
    }
    this.caretIn(s.cell.isConnected ? s.cell : table.querySelector('td'), true);
    this.commit();
    toast(this.page.track ? 'In order. A new order is not shown as a change' : 'In order. Undo puts it back');
  }
};
