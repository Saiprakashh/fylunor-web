/* Fylunor — more things a page can hold, said once for everyone who draws them.
 *
 * The screen, the PDF and Word all ask here, so they cannot disagree:
 *
 *   DocDesign   a table's design: table[data-ds="bands"][data-dc="teal"]
 *   DocTab      a jump along the line, with dots or a line in the gap:
 *               span.tb[data-p="end|mid|7.5"][data-a="r"][data-d="dot|line|dash"]
 *   DocSpot     a bookmark, said on the paragraph it marks: p[data-bk="Name"]
 *   DocFigs     a list of tables or pictures: ol.toc.figs[data-l="Table"]
 *   DocSums     what a cell can work out: td[data-sum="|avg|count|max|min"]
 *   DocNote     tips and warnings, which are text boxes with a look of their own
 */
const DocDesign = {
  /* name: [label, strong, pale, line] */
  COLOURS: {
    teal: ['Teal', '#0b6157', '#e6f2ef', '#a8cdc5'], navy: ['Navy', '#1f3a5f', '#e8eef6', '#afc0d6'], blue: ['Blue', '#1d5fa8', '#e6f0fa', '#a9c8e8'],
    purple: ['Purple', '#5b3a9e', '#f0ebfa', '#c8b9ea'], red: ['Red', '#9f2a2a', '#fbebea', '#e2b3b1'], orange: ['Orange', '#a85a0a', '#fdf0e1', '#ecc89c'], grey: ['Grey', '#3f4b49', '#eef1f0', '#c0c9c7']
  },
  KINDS: { head: 'Strong heading', bands: 'Striped', lines: 'Clean lines', soft: 'Soft', frame: 'Framed', side: 'First column' },
  is(kind, colour) { return Object.hasOwn(this.KINDS, kind || '') && Object.hasOwn(this.COLOURS, colour || ''); },
  /** The design a table wears, or null. */
  of(table) {
    const kind = table.getAttribute('data-ds'), colour = table.getAttribute('data-dc');
    if (!this.is(kind, colour)) return null;
    const [, ink, tint, line] = this.COLOURS[colour];
    return { kind, colour, ink, tint, line };
  },
  set(table, kind, colour) {
    if (!this.is(kind, colour)) { table.removeAttribute('data-ds'); table.removeAttribute('data-dc'); return; }
    table.setAttribute('data-ds', kind); table.setAttribute('data-dc', colour);
  },
  /** All the rows in one body, or the stripes would start again after the headings. */
  flat(table) { const h = table.querySelector(':scope > thead'), b = table.querySelector(':scope > tbody'); if (h && b) { b.prepend(...h.children); h.remove(); } },
  /**
   * How one cell is dressed. `p` is its place { r, c, rs, cs }. Rows are counted
   * from the top of the table, headings and all, so css/docplus.css can do the
   * same with nth-child. Edges are [points, colour]; only the ones to draw.
   */
  cell(d, p, rows, { head = false, total = false } = {}) {
    const { kind, ink, tint, line } = d, thin = [.6, line], out = { fill: '', ink: '', bold: head || total, edge: {} }, e = out.edge, last = p.r + p.rs >= rows;
    if (kind === 'head' || kind === 'soft') Object.assign(e, { r: thin, b: thin, ...(p.c ? {} : { l: thin }), ...(p.r ? {} : { t: thin }) });
    else e.b = thin;
    if (kind === 'lines') { e.b = head ? [1.4, ink] : last ? [1, ink] : thin; out.ink = head ? ink : ''; }
    else if (kind === 'soft') { if (head) { out.fill = tint; out.ink = ink; e.b = [1.2, ink]; } }
    else if (head) { out.fill = ink; out.ink = '#ffffff'; }
    if (kind === 'bands') { if (!head && p.r % 2 === 0) out.fill = tint; if (last) e.b = [1, ink]; }
    if (kind === 'side' && !head && !p.c) { out.fill = tint; out.ink = ink; out.bold = true; }
    if (kind === 'frame') { const w = [1.4, ink]; if (!p.r) e.t = w; if (last) e.b = w; if (!p.c) e.l = w; if (p.c + p.cs >= p.cols) e.r = w; }
    if (total) e.t = [1, ink];
    return out;
  },
  /** The same for a cell of a real table, or null when it has no design. */
  look(table, g, td) {
    const d = this.of(table), p = d && g.pos.get(td); if (!p) return null;
    const out = this.cell(d, { ...p, cols: g.cols }, g.rows, { head: td.tagName === 'TH', total: this.total(td) }), own = DocHtml.hex(td.style.backgroundColor);
    if (own) { out.fill = own; out.ink = ''; }              // a colour chosen for one cell beats the design
    return out;
  },
  total(td) { return td.tagName === 'TD' && Boolean(td.parentElement.querySelector(':scope > td[data-sum]')); },
  /** Written into the cells themselves, for files that know nothing of designs. */
  bake(root) {
    for (const t of root.querySelectorAll('table[data-ds]')) {
      const g = DocHtml.grid(t), all = [...g.pos.keys()].map(td => [td, this.look(t, g, td)]);
      for (const [td, l] of all) {
        if (!l) continue;
        if (l.fill) td.style.backgroundColor = l.fill;
        if (l.ink) for (const h of [...td.children].some(k => k.matches(DocHtml.BLOCK)) ? td.querySelectorAll('p,li') : [td]) { const s = root.ownerDocument.createElement('span'); s.style.color = l.ink; s.append(...h.childNodes); h.append(s); }
      }
      this.set(t);
    }
  },
  /** What Word keeps it as, so that it comes back whole. */
  said(d) { return `Table design: ${d.kind} ${d.colour}`; },
  heard(text) { const m = /^Table design: (\w+) (\w+)$/.exec(text || ''); return m && this.is(m[1], m[2]) ? [m[1], m[2]] : null; }
};

const DocTab = {
  FILLS: { dot: ['Dots', 'dot'], line: ['Line', 'underscore'], dash: ['Dashes', 'hyphen'], '': ['Nothing', ''] },
  make({ p = 'end', a = '', d = 'dot' } = {}, doc = document) {
    const x = doc.createElement('span'); x.className = 'tb'; this.set(x, { p, a, d }); return x;
  },
  set(x, { p, a, d }) {
    if (p !== undefined) x.setAttribute('data-p', p === 'mid' ? 'mid' : +p > 0 ? Math.max(.5, Math.min(60, Math.round(p * 10) / 10)) : 'end');
    if (a !== undefined) if (a === 'r') x.setAttribute('data-a', 'r'); else x.removeAttribute('data-a');
    if (d !== undefined) if (this.FILLS[d] && d) x.setAttribute('data-d', d); else x.removeAttribute('data-d');
    return x;
  },
  read(x) { const p = x.getAttribute('data-p') || 'end'; return { p: +p > 0 ? +p : p === 'mid' ? 'mid' : 'end', a: x.getAttribute('data-a') === 'r' ? 'r' : '', d: this.FILLS[x.getAttribute('data-d')] ? x.getAttribute('data-d') : '' }; },
  from(n, doc) { return this.make(this.read(n), doc); },
  /** Where it goes to on a line `width` points long, and which part of what follows lands there. */
  at(t, width) { return t.p === 'end' ? [width, 'r'] : t.p === 'mid' ? [width / 2, 'c'] : [Math.min(width, t.p * DocHtml.CM), t.a === 'r' ? 'r' : 'l']; },

  /** On the screen each is as wide as its gap. */
  draw(root) {
    const all = root.matches?.('.tb') ? [root] : [...root.querySelectorAll('.tb')], boxes = new Set(all.map(t => t.closest('p,h1,h2,h3,blockquote,li,td,th')));
    for (const box of boxes) {
      if (!box?.offsetWidth) continue;
      const cs = getComputedStyle(box), k = box.getBoundingClientRect().width / box.offsetWidth || 1, pt = 96 / 72, px = v => parseFloat(v) || 0;
      const mine = [...box.querySelectorAll('.tb')].filter(t => t.closest('p,h1,h2,h3,blockquote,li,td,th') === box);
      for (const t of mine) { t.style.width = '7px'; if (t.contentEditable !== 'false') t.contentEditable = 'false'; }
      const left = box.getBoundingClientRect().left + (px(cs.borderLeftWidth) + px(cs.paddingLeft)) * k, wide = box.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight);
      mine.forEach((t, i) => {
        const at = t.getBoundingClientRect(), x = (at.left - left) / k, r = document.createRange(); r.setStartAfter(t);
        if (mine[i + 1]) r.setEndBefore(mine[i + 1]); else { const sub = [...box.children].find(c => /^(UL|OL)$/.test(c.tagName)); if (sub) r.setEndBefore(sub); else r.setEnd(box, box.childNodes.length); }
        let end = at.right; for (const q of r.getClientRects()) if (q.top < at.bottom && q.bottom > at.top) end = Math.max(end, q.right);
        const after = (end - at.right) / k, [to, how] = this.at(this.read(t), wide / pt), w = to * pt - x - (how === 'r' ? after : how === 'c' ? after / 2 : 0);
        t.style.width = `${Math.max(7, Math.floor((w - .6) * 10) / 10)}px`;
      });
    }
  },

  /** Lines of a PDF, once it is known what is on each. */
  fit(line, width) {
    const all = line.items; let x = 0;
    all.forEach((it, i) => {
      if (it.tab) {
        let after = 0; for (let j = i + 1; j < all.length && !all[j].tab; j++) after += all[j].w;
        const [to, how] = this.at(it.tab, width), w = Math.max(it.w, Math.min(it.w + width - line.w, to - x - (how === 'r' ? after : how === 'c' ? after / 2 : 0)));
        line.w += w - it.w; it.w = w;
      }
      x += it.w;
    });
  },
  pdf(job, p, it, x, y) {
    const { d } = it.tab, r = it.r, a = x + 2, b = x + it.w - 2;
    if (!d || b - a < 3) return;
    if (d === 'dot') {
      const step = DocPdf.latinWidth(job, r, '.') * 1.9; let t = 0;
      // From the far end, so the dots of one line stand under those of the last.
      for (let c = b - step; c > a; c -= step) if (t++ < 400) DocPdf.say(job, p, { ...r, b: false, i: false }, '.', c, y);
    } else p.drawLine({ start: { x: a, y: y - (d === 'line' ? 1.6 : -r.size * .25) }, end: { x: b, y: y - (d === 'line' ? 1.6 : -r.size * .25) }, thickness: .7, color: DocPdf.colour(r.color), ...(d === 'dash' ? { dashArray: [3, 2.5] } : {}) });
  },

  /** The stops a paragraph needs in Word, which keeps them apart from the jumps. */
  word(node, left, wide) {
    const all = [...node.querySelectorAll('.tb')].filter(t => t.closest('p,h1,h2,h3,blockquote,li,td,th') === node || node.matches('div'));
    if (!all.length) return '';
    const seen = new Map();
    for (const t of all) { const s = this.read(t), [to, how] = this.at(s, wide - left), pos = Math.round((left + to) * 20); if (!seen.has(pos)) seen.set(pos, `<w:tab w:val="${{ l: 'left', c: 'center', r: 'right' }[how]}"${s.d ? ` w:leader="${this.FILLS[s.d][1]}"` : ''} w:pos="${pos}"/>`); }
    return `<w:tabs>${[...seen].sort((a, b) => a[0] - b[0]).map(x => x[1]).join('')}</w:tabs>`;
  },
  /** One of Word's stops as one of ours. `room` is the width of the text there, in points. */
  heard({ pos, val, leader }, left, room) {
    const wide = room - left, to = pos - left, d = { dot: 'dot', middleDot: 'dot', underscore: 'line', heavy: 'line', hyphen: 'dash' }[leader] || '';
    if (/^(right|end|decimal)$/.test(val) && Math.abs(to - wide) < Math.max(12, wide * .04)) return { p: 'end', d };
    if (val === 'center' && Math.abs(to - wide / 2) < Math.max(12, wide * .04)) return { p: 'mid', d };
    return { p: Math.max(.5, Math.round(to / DocHtml.CM * 10) / 10), a: /^(right|end|decimal)$/.test(val) ? 'r' : '', d };
  },
  /** In a plain line of text. */
  plain(t) { return { dot: ' ........ ', line: ' ________ ', dash: ' - - - - ' }[this.read(t).d] || '\u2003'; }
};

const DocSpot = {
  ON: /^(p|h1|h2|h3|blockquote|li)$/, AT: 'p[data-bk],h1[data-bk],h2[data-bk],h3[data-bk],blockquote[data-bk],li[data-bk]',
  name(s) { return String(s || '').replace(/["<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); },
  /** One of each: a paragraph cut in two leaves its bookmark with the part that says something. */
  tidy(root) {
    const have = new Map();
    for (const n of root.querySelectorAll('[data-bk]')) {
      const k = this.name(n.getAttribute('data-bk')), was = have.get(k);
      if (!k || !n.matches(this.AT)) { n.removeAttribute('data-bk'); continue; }
      if (!was) { have.set(k, n); continue; }
      if (!was.textContent.trim() && n.textContent.trim()) { was.removeAttribute('data-bk'); have.set(k, n); } else n.removeAttribute('data-bk');
    }
    return have;
  },
  /** Word's bookmarks have no spaces and never start with a number. */
  toWord(k) { const s = k.replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').slice(0, 38); return /^[\p{L}]/u.test(s) ? s : `B_${s}`.slice(0, 40); },
  fromWord(n) { return /^(_|OLE_LINK\d|kix\.|id\.|h\.|bookmark\d*$|docs-internal)/i.test(n || '') ? '' : this.name(String(n || '').replace(/^B_(?=[^\p{L}])/u, '').replace(/_/g, ' ')); }
};

const DocFigs = {
  /** Every number there is, in order, crossed out ones apart: the PDF tells pages by place in this list. */
  all(root) { return [...root.querySelectorAll('.xr[data-k="n"]')].filter(x => !x.closest('.td,.toc')); },
  /** Everything numbered with one word: [{ el, text }]. */
  list(root, label) {
    return this.all(root).filter(x => x.getAttribute('data-l') === label).map(el => ({ el, text: DocHtml.headText(el.closest('p,h1,h2,h3,li,blockquote,td,th') || el) }));
  },
  labels(root) { return [...new Set(this.all(root).map(x => x.getAttribute('data-l')))]; },
  /** What each line of a list says, and what it is about. */
  rows(root, toc) { return toc.matches('.figs') ? this.list(root, toc.getAttribute('data-l')).map(f => ({ ...f, lv: 1 })) : DocHtml.heads(root).map(h => ({ el: h, text: DocHtml.headText(h), lv: +h.tagName[1] })); }
};

const DocSums = {
  KINDS: { '': ['Total', 'कुल', 'మొత్తం'], avg: ['Average', 'औसत', 'సగటు'], count: ['Count', 'संख्या', 'సంఖ్య'], max: ['Highest', 'अधिकतम', 'అత్యధికం'], min: ['Lowest', 'न्यूनतम', 'అత్యల్పం'] },
  /** The same sums in Word's own words, so a total goes on adding up there and comes back as one. */
  FIELDS: { '': 'SUM', avg: 'AVERAGE', count: 'COUNT', max: 'MAX', min: 'MIN' },
  toWord(kind) { return ` =${this.FIELDS[kind]}(ABOVE) `; },
  fromWord(code) { const m = /^\s*=\s*(SUM|AVERAGE|COUNT|MAX|MIN)\s*\(\s*ABOVE\s*\)/i.exec(code || ''); return m ? Object.keys(this.FIELDS).find(k => this.FIELDS[k] === m[1].toUpperCase()) : null; },
  of(td) { const k = td.getAttribute('data-sum'); return Object.hasOwn(this.KINDS, k || '') ? k || '' : ''; },
  word(kind, locale) { return this.KINDS[kind][{ 'hi-IN': 1, 'te-IN': 2 }[locale] || 0]; },
  isWord(t) { return Object.values(this.KINDS).flat().includes(String(t).trim()); }
};

const DocNote = {
  /* kind: [picture, fill, line, English, Hindi, Telugu] */
  KINDS: {
    tip: ['💡', '#e6f6ec', '#2f8f5b', 'Tip', 'सुझाव', 'చిట్కా'], note: ['ℹ️', '#e6f0fa', '#1d5fa8', 'Note', 'ध्यान दें', 'గమనిక'], warn: ['⚠️', '#fff4d6', '#b7791f', 'Warning', 'चेतावनी', 'హెచ్చరిక'],
    stop: ['⛔', '#fdeaea', '#b3261e', 'Important', 'ज़रूरी', 'ముఖ్యం'], key: ['📌', '#f0ebfa', '#5b3a9e', 'Remember', 'याद रखें', 'గుర్తుంచుకోండి'], done: ['✅', '#e6f2ef', '#0b6157', 'Done', 'हो गया', 'పూర్తయింది']
  },
  word(kind, lang) { return this.KINDS[kind][{ hi: 4, te: 5 }[lang] || 3]; },
  make(kind, lang, doc = document) {
    const [pic, fill, line] = this.KINDS[kind], t = DocShape.makeBox(doc);
    DocShape.set(t, { w: 100, fill, line, lw: 1, round: false });
    t.querySelector('td').innerHTML = `<p><b>${pic} ${this.word(kind, lang)}</b></p><p><br></p>`;
    return t;
  }
};
