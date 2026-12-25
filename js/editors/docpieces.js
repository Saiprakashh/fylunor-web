/* Fylunor — table designs, note boxes, columns, dotted tabs, bookmarks and lists
 * of tables, as the editor's own tools.
 *
 * Part of js/editors/doc.js, which takes DocPieceTools in as its own. What each
 * of them is, and how it is drawn, is in js/docplus.js.
 */
const DocPieceTools = {
  pieceAct(what, val, t) {
    this.focus();
    switch (what) {
      case 'design': return this.dressTable(val);
      case 'design-ink': return this.dressTable(null, val);
      case 'sum': this.tableEdit('sum', val); this.closePanel(); return this.commit();
      case 'cols': this.columns(+val); this.closePanel(); return this.commit();
      case 'next-col': return this.nextColumn();
      case 'note': return this.addNoteBox(val);
      case 'tab': return this.addTab(val);
      case 'tab-fill': case 'tab-to': return this.changeTab(what === 'tab-fill' ? { d: val } : { p: val, a: '' });
      case 'tab-at': return this.tabAt();
      case 'spot': return this.spots();
      case 'cover': return DocCover.open(this);
      case 'fix': this.closePanel(); return DocAuto.open();
      case 'read': return this.reading();
      case 'signs': this.signGroup = val; return this.openPanel('symbols');
      case 'edges': return DocSheets.page(this, 'pg-edges');
      case 'pic': return DocPicture.open(this, this.pic);
      case 'figs': return this.addFigs();
      case 'to-table': return this.textToTable();
      case 'to-text': return this.tableToText();
    }
  },

  /* ================= table designs ================= */
  designPanel() {
    const t = this.here('table'), now = t && DocDesign.of(t), colour = now?.colour || this.lastDesign || 'teal', [, ink, tint, line] = DocDesign.COLOURS[colour];
    // A small likeness of each: three rows, dressed the same way as the real thing.
    const look = kind => {
      let s = '';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const l = DocDesign.cell({ kind, ink, tint, line }, { r, c, rs: 1, cs: 1, cols: 3 }, 4, { head: !r }), x = 1 + c * 16, y = 1 + r * 8.5;
        if (l.fill) s += `<rect x="${x}" y="${y}" width="16" height="8.500" fill="${l.fill}"/>`;
        s += `<rect x="${x + 3}" y="${y + 3.2}" width="${c ? 7 : 10}" height="2" rx="1" fill="${l.ink || '#7b8b88'}"/>`;
        for (const [k, e] of Object.entries(l.edge)) s += `<path d="${{ t: `M${x} ${y}h16`, b: `M${x} ${y + 8.5}h16`, l: `M${x} ${y}v8.500`, r: `M${x + 16} ${y}v8.500` }[k]}" stroke="${e[1]}" stroke-width="${e[0]}"/>`;
      }
      return `<svg viewBox="0 0 50 36" aria-hidden="true">${s}</svg>`;
    };
    const plain = '<svg viewBox="0 0 50 36" aria-hidden="true"><path d="M1 1h48v34H1zM1 9.500h48M1 18h48M1 26.500h48M17 1v34M33 1v34" fill="none" stroke="#a9b9b6"/></svg>';
    return `<p class="dp-label">Design</p>
      <div class="dp-designs"><button type="button" class="dp-design${now ? '' : ' on'}" data-doc="x-design" data-val="" aria-pressed="${!now}">${plain}<span>No design</span></button>${Object.entries(DocDesign.KINDS).map(([k, l]) =>
        `<button type="button" class="dp-design${now?.kind === k ? ' on' : ''}" data-doc="x-design" data-val="${k}" aria-pressed="${now?.kind === k}">${look(k)}<span>${l}</span></button>`).join('')}</div>
      <p class="dp-label">Colour</p>
      <div class="dp-row">${Object.entries(DocDesign.COLOURS).map(([k, [l, c]]) => `<button type="button" class="dp-dot${colour === k ? ' on' : ''}" style="--c:${c}" data-doc="x-design-ink" data-val="${k}" aria-label="${l}" aria-pressed="${colour === k}"></button>`).join('')}</div>`;
  },

  dressTable(kind, colour) {
    const t = this.here('table'); if (!t || t.matches('.bx')) return;
    const now = DocDesign.of(t), to = kind ?? now?.kind ?? 'head', ink = colour || now?.colour || this.lastDesign || 'teal';
    this.lastDesign = ink;
    if (to && !now) {
      // A design is mostly its heading row, so the first row becomes one, and lines that were hidden come back.
      const g = DocHtml.grid(t); t.classList.remove('plain'); if (!t.classList.length) t.removeAttribute('class');
      if (g.rows > 1 && [...g.trs[0].children].every(c => c.tagName === 'TD')) this.tableEdit('head');
    }
    DocDesign.set(t, to, ink); DocDesign.flat(t);
    this.commit(); this.openPanel('design');
  },

  /* ================= what a column comes to ================= */
  sumPanel() {
    const cell = this.here('td,th'), now = cell?.hasAttribute('data-sum') ? DocSums.of(cell) : null;
    const it = (k, id, l) => `<button type="button" class="dp-tile${now === k ? ' on' : ''}" data-doc="x-sum" data-val="${k}">${icon(id)}<span>${l}</span></button>`;
    return `<p class="dp-label">${now === null ? 'Work out for this column' : 'This cell shows the'}</p>
      <div class="dp-tiles">${it('', 'i-sum', 'Total')}${it('avg', 'i-minus', 'Average')}${it('count', 'i-hash', 'Count')}${it('max', 'i-up', 'Highest')}${it('min', 'i-down', 'Lowest')}</div>
      <p class="tiny" style="margin-top:8px">It changes by itself when the numbers do.</p>`;
  },

  /** Cells in a column that have something in them, for counting. */
  filled(g, c, end) {
    const seen = new Set(); let n = 0;
    for (let r = 0; r < end; r++) {
      const x = g.at[r][c];
      if (!x || seen.has(x) || x.tagName === 'TH' || x.closest('tr[data-pd]') || DocDesign.total(x)) continue;
      seen.add(x); if (DocHtml.headText(x).trim() || x.querySelector('img')) n++;
    }
    return n;
  },

  /* ================= columns ================= */
  columnPanel() {
    const n = this.colsHere(), art = k => `<svg viewBox="0 0 50 36" aria-hidden="true">${Array.from({ length: k }, (_, i) => { const w = (44 - 4 * (k - 1)) / k; return [5, 11, 17, 23, 29].map(y => `<rect x="${3 + i * (w + 4)}" y="${y}" width="${y === 29 ? w * .6 : w}" height="2.400" rx="1.200" fill="currentColor"/>`).join(''); }).join('')}</svg>`;
    return `<p class="dp-label">Text in</p>
      <div class="dp-designs">${[[1, 'One column'], [2, 'Two columns'], [3, 'Three columns']].map(([k, l]) => `<button type="button" class="dp-design${n === k ? ' on' : ''}" data-doc="x-cols" data-val="${k}" aria-pressed="${n === k}">${art(k)}<span>${l}</span></button>`).join('')}</div>
      ${n > 1 ? `<div class="dp-row" style="margin-top:var(--s3)"><button type="button" class="dp-chip" data-doc="x-next-col">${icon('i-nextcol')}Carry on in the next column</button></div>` : '<p class="tiny" style="margin-top:8px">Pick some paragraphs first to change only those. Preview shows the columns side by side.</p>'}`;
  },

  colsHere() { const h = this.inTwo(); return h ? DocHtml.colsOf(h) : 1; },

  nextColumn() {
    if (this.colsHere() < 2) return toast('Choose two or three columns first');
    if (this.here('td,th,li')) return toast('Tap in a paragraph outside the table or list first');
    const h = document.createElement('hr'); h.className = 'cb';
    // What is after the caret goes with it, the way a page break is put in.
    this.putBlocks([h]); this.closePanel(); this.commit();
  },

  /* ================= tips and warnings ================= */
  notePanel() {
    return `<p class="dp-label">Box for a</p><div class="dp-tiles">${Object.entries(DocNote.KINDS).map(([k, [pic, fill, line, en]]) =>
      `<button type="button" class="dp-tile dp-noted" data-doc="x-note" data-val="${k}" style="--c:${fill};--l:${line}"><i aria-hidden="true">${pic}</i><span>${en}</span></button>`).join('')}</div>`;
  },

  addNoteBox(kind) {
    if (this.here('td,th')) return toast('Tap outside the table or box first');
    this.closePanel();
    const r = getSelection().getRangeAt(0), tops = r.collapsed ? [] : [...this.el.children].filter(c => r.intersectsNode(c)), words = tops.map(t => t.textContent).join(' ') || this.here(this.LEAF)?.textContent || this.el.textContent;
    const box = DocNote.make(kind, DocRefs.lang(words)), last = box.querySelector('td').lastElementChild;
    if (tops.length && !this.page.track && tops.every(t => t.matches('p:not(.free),ul,ol:not(.toc)'))) { tops[0].before(box); last.replaceWith(...tops); this.caretIn(tops[tops.length - 1], true); }
    else { this.putBlocks([box]); this.caretIn(last); }
    this.commit(); this.write(); box.scrollIntoView({ block: 'nearest' });
  },

  /* ================= dotted tabs ================= */
  tabPanel() {
    const it = (v, art, l) => `<button type="button" class="dp-design is-wide" data-doc="x-tab" data-val="${v}"><svg viewBox="0 0 100 22" aria-hidden="true">${art}</svg><span>${l}</span></button>`;
    const bit = (x, w) => `<rect x="${x}" y="9" width="${w}" height="3.600" rx="1.800" fill="currentColor"/>`, gap = (x, w, d) => `<path d="M${x} 12h${w}" stroke="currentColor" stroke-width="1.300" fill="none"${d ? ` stroke-dasharray="${d}"` : ''}/>`;
    return `<p class="dp-label">Jump to the right edge</p>
      <div class="dp-designs is-two">${it('end:dot', bit(4, 24) + gap(32, 46, '1.300 3') + bit(82, 14), 'With dots')}${it('end:line', bit(4, 24) + gap(32, 46) + bit(82, 14), 'With a line')}${it('end:dash', bit(4, 24) + gap(32, 46, '4 3') + bit(82, 14), 'With dashes')}${it('end:', bit(4, 24) + bit(82, 14), 'Just a gap')}</div>
      <p class="dp-label">Or</p>
      <div class="dp-designs is-two">${it('mid:', bit(4, 16) + bit(40, 20), 'To the middle')}${it('6:line', bit(4, 16) + gap(24, 34) + bit(62, 14), 'A line to write on')}</div>
      <p class="tiny" style="margin-top:8px">For menus, price lists and forms. Pick several lines to do them all at once.</p>`;
  },

  addTab(val) {
    const [p, d] = val.split(':'), make = () => DocTab.make({ p: +p || p, d });
    if (this.here('pre')) return toast('Tabs cannot go inside code');
    const list = getSelection().isCollapsed ? [] : this.selected().filter(b => b.matches('p,h1,h2,h3,li,blockquote,td,th') && b.textContent.trim());
    this.closePanel();
    if (list.length > 1) {
      // Lines that already have a gap in them ("Tea   20") get it there; the others at the end.
      for (const b of list) {
        const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), have = b.querySelector('.tb'); let done = false;
        if (have) { DocTab.set(have, { p: +p || p, d, a: '' }); continue; }
        for (let n = w.nextNode(); n && !done; n = w.nextNode()) {
          const m = !n.parentElement.closest('.eq,.xr,.shp,.fn,.td') && /[ \u00A0]*[\t\u2003]+[ \u00A0]*|[ \u00A0]{2,}|\s+[-–—:]\s+(?=\S*\d)|\s+(?=(?:₹|Rs\.?|\$|€|£)\s?\d)/.exec(n.data);
          if (m && m.index + m[0].length < n.length + (n.nextSibling ? 1 : 0) && (m.index || n.previousSibling)) { const after = n.splitText(m.index); after.data = after.data.slice(m[0].length); after.before(make()); done = true; }
        }
        if (!done) { if (b.lastChild?.nodeName === 'BR') b.lastChild.remove(); b.append(make()); }
      }
      this.caretIn(list[list.length - 1], true); return this.commit();
    }
    const at = getSelection().getRangeAt(0), out = this.up(at.startContainer, '.eq,.fn,.shp,.xr,.tb');
    if (out) { at.setStartAfter(out); at.collapse(true); } else at.collapse(true);
    const x = make(); at.insertNode(x); this.mine(x);
    if (x.nextSibling?.nodeType === 3 && !x.nextSibling.length) x.nextSibling.remove();
    if (x.nextSibling?.nodeName === 'BR' && x.nextSibling === x.parentElement.lastChild) x.nextSibling.remove();
    this.caretAfter(x); this.write(); this.commit();
  },

  /** Beside something that is picked whole. The browser needs a letter there to put the caret by. */
  caretAfter(x) {
    const r = document.createRange(), end = this.past(x); r.setStartAfter(end); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep();
  },

  tabBar(b) {
    const t = DocTab.read(this.mark), on = (act, l, v, yes) => b(act, l, '', v).replace('dp-chip"', `dp-chip${yes ? ' on' : ''}"`);
    return `${Object.entries(DocTab.FILLS).map(([k, [l]]) => on('x-tab-fill', l, k, t.d === k)).join('')}<span class="doc-sep"></span>${on('x-tab-to', 'Right edge', 'end', t.p === 'end')}${on('x-tab-to', 'Middle', 'mid', t.p === 'mid')}${on('x-tab-at', +t.p > 0 ? `At ${t.p} cm` : 'Measure…', '', +t.p > 0)}${b('mark-del', 'Remove', 'i-erase')}`;
  },
  changeTab(c) { const m = this.mark; if (!m?.matches('.tb')) return; DocTab.set(m, c); this.commit(); this.mark = m; this.refresh(); },
  async tabAt() {
    const m = this.mark, now = DocTab.read(m); if (!m) return;
    const v = await Dialog.ask({ title: 'How far along the line?', message: 'In centimetres from the left. What you type after it starts there.', value: +now.p > 0 ? String(now.p) : '6', ok: 'Move it' });
    if (v === null) return;
    const n = parseFloat(String(v).replace(',', '.'));
    if (!(n > 0)) return toast('Type a number, like 6');
    if (this.el?.contains(m)) { this.mark = m; this.changeTab({ p: Math.min(n, 60) }); }
  },
  syncTabs(only = null) {
    if (!(only || this.el).querySelector?.('.tb')) return;
    DocTab.draw(only || this.el);
    // Fonts arrive after the words do, and change how wide they are.
    if (!this.tabFonts) { this.tabFonts = true; document.fonts?.ready.then(() => { if (this.el?.isConnected) DocTab.draw(this.el); }); }
  },

  /* ================= bookmarks ================= */
  spots() {
    this.closePanel(); if (this.inside()) this.keep();
    const locked = Boolean(this.page.final), all = [...DocSpot.tidy(this.el)], node = this.range?.startContainer, here = node && this.up(node, 'p,h1,h2,h3,blockquote,li');
    const can = !locked && here && !here.closest('.toc') && !here.dataset.bk, first = here ? DocHtml.headText(here).replace(/\s+/g, ' ').trim().split(' ').slice(0, 5).join(' ') : '';
    const show = () => {
      Sheet.open(`
        <h2 id="sheet-title">Bookmarks</h2>
        <p class="sheet-sub">${all.length ? 'Tap one to go to it.' : 'Mark a place you want to come back to. Bookmarks do not print.'}</p>
        <div class="sx-list" id="bk-list">${all.map(([k, n], i) => `<div class="sx" data-i="${i}">
          <span class="sx-grip is-off bk-flag">${icon('i-bookmark')}</span>
          <button type="button" class="sx-go" data-go><b>${esc(k)}</b><small>${esc(DocHtml.headText(n).slice(0, 60)) || 'An empty line'}</small></button>
          ${locked ? '' : `<button type="button" class="icon-btn" data-name aria-label="Rename ${esc(k)}">${icon('i-write')}</button><button type="button" class="icon-btn" data-drop aria-label="Remove ${esc(k)}">${icon('i-close')}</button>`}
        </div>`).join('')}</div>
        ${can ? `<label class="dp-label" for="bk-name">Mark where you are now</label><input class="ds-input" id="bk-name" type="text" maxlength="40" autocomplete="off" value="${esc(this.freeSpot(first || 'Bookmark', all))}">
        <button type="button" class="btn btn-primary" style="margin-top:var(--s3)" id="bk-add">${icon('i-bookmark')}Add bookmark</button>` : ''}
        <button type="button" class="btn btn-ghost" style="margin-top:var(--s3)" data-act="close-sheet">Close</button>`);
      $('#bk-add')?.addEventListener('click', () => {
        const k = DocSpot.name($('#bk-name').value); if (!k) return toast('Give it a name');
        if (all.some(([n]) => n.toLowerCase() === k.toLowerCase())) return toast('There is already one with that name');
        here.dataset.bk = k; this.commit(); Sheet.close(); toast('Bookmarked');
      });
      $('#bk-list').addEventListener('click', async e => {
        const row = e.target.closest('.sx'); if (!row) return;
        const [k, n] = all[+row.dataset.i];
        if (e.target.closest('[data-go]')) { Sheet.close(); if (!locked) { this.el.inputMode = 'none'; this.caretIn(n); } n.scrollIntoView({ block: 'center' }); return this.refresh(); }
        if (e.target.closest('[data-drop]')) { n.removeAttribute('data-bk'); this.commit(); toast(`Removed ${k}`); return this.spots(); }
        if (e.target.closest('[data-name]')) {
          const v = await Dialog.ask({ title: 'Rename bookmark', value: k, ok: 'Rename' }), to = DocSpot.name(v); if (!to || to === k) return;
          if (all.some(([o]) => o !== k && o.toLowerCase() === to.toLowerCase())) return toast('There is already one with that name');
          n.dataset.bk = to; this.commit(); this.spots();
        }
      });
    };
    show();
  },
  freeSpot(k, all) { k = DocSpot.name(k); const has = n => all.some(([o]) => o.toLowerCase() === n.toLowerCase()); if (!has(k)) return k; for (let i = 2; ; i++) if (!has(`${k} ${i}`)) return `${k} ${i}`; },

  /* ================= lists of tables and pictures ================= */
  async addFigs() {
    const have = DocFigs.labels(this.el); this.closePanel();
    if (!have.length) return toast('Number a caption first: tap a picture or a table, then Caption');
    const label = have.length < 2 ? have[0] : await Dialog.choose({ title: 'List of which?', options: have.map(l => ({ value: l, label: `${l} (${DocFigs.list(this.el, l).length})`, icon: 'i-list' })) });
    if (!label) return;
    const old = [...this.el.querySelectorAll('ol.figs')].find(o => o.dataset.l === label);
    if (old) { old.scrollIntoView({ block: 'center' }); return toast('That list is already here'); }
    const o = document.createElement('ol'); o.className = 'toc figs'; o.dataset.l = label;
    this.putBlocks([o]); this.commit();
  },

  /* ================= words to a table, and back ================= */
  CUTS: {
    tab: ['Gaps', /[ \u00A0]*[\t\u2003]+[ \u00A0]*|[ \u00A0]{2,}/g], comma: ['Commas', /\s*,\s+|\s*,(?!\d)|(?<!\d),\s*/g], semi: ['Semicolons', /\s*;\s*/g], bar: ['Bars |', /\s*\|\s*/g],
    dash: ['Dashes', /\s+[-–—]+\s+/g], colon: ['Colons', /\s*:\s+/g], none: ['Lines only', /(?!)/g]
  },
  /** The lines picked, each as a box of its own with its formatting. */
  pickedLines() {
    const tops = [...new Set(this.selected().map(b => [...this.el.children].find(c => c.contains(b))))].filter(Boolean), lines = [];
    if (!tops.length || tops.some(t => !t.matches('p:not(.free),h1,h2,h3,blockquote,ul,ol:not(.toc)'))) return null;
    for (const b of tops.flatMap(t => /^[UO]L$/.test(t.tagName) ? [...t.querySelectorAll('li')] : [t])) {
      const c = document.createElement('div'); c.append(...[...b.cloneNode(true).childNodes].filter(n => !/^[UO]L$/.test(n.nodeName)));
      c.querySelectorAll('.td').forEach(x => x.remove()); c.querySelectorAll('.tb').forEach(x => x.replaceWith('\t')); c.querySelectorAll('.ti').forEach(x => x.replaceWith(...x.childNodes));
      let row = document.createElement('div');
      for (const n of [...c.childNodes]) if (n.nodeName === 'BR') { lines.push(row); row = document.createElement('div'); } else row.append(n);
      lines.push(row);
    }
    return { tops, lines: lines.filter(l => l.textContent.trim() || l.querySelector('img,.eq,.shp')) };
  },
  cutLine(line, how) {
    const re = this.CUTS[how][1], bits = [], w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT); let all = '';
    for (let n = w.nextNode(); n; n = w.nextNode()) if (!n.parentElement.closest('.eq,.shp,.xr,.fn')) { bits.push([n, all.length]); all += n.data; }
    let cuts = [...all.matchAll(re)].filter(m => m[0]).map(m => [m.index, m.index + m[0].length]);
    if (how === 'bar') cuts = cuts.filter(([a, b]) => all.slice(0, a).trim() && all.slice(b).trim());        // the bars round a line are not cells
    if (how === 'bar' && !cuts.length && !all.replace(/[|\s:-]/g, '')) return [];
    cuts = cuts.filter(([a]) => a > 0).slice(0, 11);
    const spot = (r, i, set) => { const b = [...bits].reverse().find(x => x[1] <= i) || bits[0]; r[set](b[0], Math.min(b[0].length, i - b[1])); };
    const out = []; let from = 0;
    for (const [a, b] of [...cuts, [null, null]]) {
      const r = document.createRange(); r.selectNodeContents(line);
      if (from) spot(r, from, 'setStart'); if (a !== null) spot(r, a, 'setEnd');
      const d = document.createElement('div'); d.append(r.cloneContents());
      if (how === 'bar') for (const [n, f] of [[d.firstChild, /^\s*\|\s*/], [d.lastChild, /\s*\|\s*$/]]) if (n?.nodeType === 3) n.data = n.data.replace(f, '');
      out.push(d); from = b;
    }
    return out;
  },
  /** The mark that cuts the lines into the most even rows. */
  bestCut(lines) {
    let best = ['none', 0];
    for (const k of ['tab', 'bar', 'semi', 'comma', 'dash', 'colon']) {
      const n = lines.map(l => this.cutLine(l, k).length).filter(Boolean), most = Math.max(...n), even = n.filter(x => x === most).length / n.length;
      const s = most > 1 ? even + (even > .7 ? 1 : 0) : 0; if (s > best[1]) best = [k, s];
    }
    return best[0];
  },

  textToTable() {
    this.closePanel();
    if (this.here('td,th')) return toast('These words are already in a table');
    const got = this.pickedLines();
    if (!got?.lines.length) return toast('Pick the lines you want in the table first');
    let how = this.bestCut(got.lines), head = got.lines.length > 2;
    const rows = () => { const r = got.lines.map(l => this.cutLine(l, how)).filter(x => x.length), n = Math.max(1, ...r.map(x => x.length)); return { r, n }; };
    const make = () => {
      const { r, n } = rows(), t = document.createElement('table');
      t.innerHTML = `<tbody>${r.map((_, i) => `<tr>${(head && !i ? '<th></th>' : '<td></td>').repeat(n)}</tr>`).join('')}</tbody>`;
      r.forEach((cells, i) => [...t.rows[i].cells].forEach((c, k) => { if (cells[k]) c.append(...cells[k].childNodes); if (!c.textContent.trim() && !c.querySelector('img,.eq,.shp')) c.innerHTML = '<br>'; }));
      return t;
    };
    Sheet.open(`
      <h2 id="sheet-title">Make a table</h2>
      <p class="sheet-sub">Each line becomes a row. What parts the columns?</p>
      <div class="dp-row" id="tt-how"></div>
      <button type="button" class="rec tt-head" id="tt-head" role="switch" aria-checked="${head}"><span class="rec-body"><span class="t">First line is the headings</span></span><span class="switch${head ? ' on' : ''}" aria-hidden="true"><i></i></span></button>
      <div class="tt-look doc-surface" id="tt-look" aria-label="Preview"></div>
      <button type="button" class="btn btn-primary" id="tt-go">${icon('i-sheet')}Make the table</button>`);
    const draw = () => {
      $('#tt-how').innerHTML = Object.entries(this.CUTS).map(([k, [l]]) => `<button type="button" class="dp-chip${k === how ? ' on' : ''}" data-k="${k}" aria-pressed="${k === how}">${l}</button>`).join('');
      const t = make(), more = t.rows.length - 6; while (t.rows.length > 6) t.rows[6].remove();
      $('#tt-look').replaceChildren(t); if (more > 0) { const p = document.createElement('p'); p.className = 'tiny'; p.textContent = `and ${more} more ${more === 1 ? 'row' : 'rows'}`; $('#tt-look').append(p); }
    };
    draw();
    $('#tt-how').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { how = b.dataset.k; draw(); } });
    $('#tt-head').addEventListener('click', e => { head = !head; const b = e.currentTarget; b.querySelector('.switch').classList.toggle('on', head); b.setAttribute('aria-checked', head); draw(); });
    $('#tt-go').addEventListener('click', () => {
      const t = make(); Sheet.close();
      this.swapBlocks(got.tops, [t]); this.caretIn(t.querySelector('th,td')); this.commit(); this.refresh();
    });
  },

  async tableToText() {
    const t = this.here('table'); if (!t || t.matches('.bx')) return;
    this.closePanel(); if (this.inside()) this.keep();
    const how = await Dialog.choose({ title: 'Turn the table into text', message: 'Each row becomes a line. What goes between the cells?', options: [
      { value: 'dots', label: 'Dots, like a price list', icon: 'i-more' }, { value: 'gap', label: 'A gap', icon: 'i-minus' }, { value: 'comma', label: 'Commas', icon: 'i-list' }, { value: 'dash', label: 'Dashes', icon: 'i-minus' }, { value: 'lines', label: 'Every cell on its own line', icon: 'i-align-l' }] });
    if (!how || !this.el?.contains(t)) return;
    const g = DocHtml.grid(t), out = [], full = c => c.textContent.trim() || c.querySelector('img,.eq,.shp');
    for (const tr of g.trs) {
      if (tr.hasAttribute('data-pd')) continue;
      const cells = [...tr.children].filter(c => g.pos.has(c)).map(c => {
        const d = document.createElement('div'), n = c.cloneNode(true);
        for (const b of [...n.children].some(k => k.matches('p,ul,ol,h1,h2,h3')) ? n.querySelectorAll('p,li,h1,h2,h3') : [n]) { if (!full(b)) continue; if (d.childNodes.length) d.append(' '); d.append(...[...b.childNodes].filter(x => x.nodeName !== 'BR' || x.nextSibling)); }
        d.querySelectorAll('br').forEach(x => x.replaceWith(' ')); return d;
      }), kept = cells.filter(full);
      if (!kept.length) continue;
      const bold = [...tr.children].every(c => c.tagName === 'TH'), put = list => { const p = document.createElement('p'), host = bold ? p.appendChild(document.createElement('b')) : p; list.forEach((c, i) => { if (i) host.append(...this.between(how, i, list.length)); host.append(...c.childNodes); }); out.push(p); };
      if (how === 'lines') kept.forEach(c => put([c])); else put(how === 'comma' || how === 'dash' ? kept : cells);
    }
    if (!out.length) out.push(Object.assign(document.createElement('p'), { innerHTML: '<br>' }));
    this.swapBlocks([t], out); this.caretIn(out[0]); this.commit();
  },
  between(how, i, n) {
    if (how === 'comma') return [', ']; if (how === 'dash') return [' – '];
    if (how === 'dots' && i === n - 1) return [DocTab.make()];
    return ['\u2003'];
  },

  /** New blocks in the place of old ones, which stay crossed out while changes are tracked. */
  swapBlocks(old, now) {
    const at = old[0], track = this.page.track && !at.closest('.free');
    if (track) { const was = old.filter(o => !DocTrack.ownBlock?.(o, 'data-pi')); DocTrack.fresh(now); old[old.length - 1].after(...now); DocTrack.stale(was); old.filter(o => !was.includes(o)).forEach(o => o.remove()); }
    else { at.before(...now); old.forEach(o => o.remove()); }
    const last = now[now.length - 1];
    if (/^TABLE$/.test(last.tagName) && (!last.nextElementSibling || last.nextElementSibling.tagName === 'TABLE')) { const p = document.createElement('p'); p.innerHTML = '<br>'; last.after(p); }
  }
};
