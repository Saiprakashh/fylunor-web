/* Fylunor — working on a document that is already written.
 *
 * Picking a sentence or a section, moving and sorting paragraphs, capitals,
 * one look for the whole document, reading aloud, going back to an earlier
 * version, comparing, and putting two documents together.
 *
 * Every one of them is one step back with Undo, and every one that changes
 * words leaves marks when changes are being tracked.
 */
const DOC_LOOKS = [
  ['', 'Usual', 'sans', {}],
  ['classic', 'Classic', 'cambria', { title: { size: 26, align: 'center' }, subtitle: { align: 'center', italic: true }, h1: { size: 17, before: 20 }, h2: { size: 14 }, h3: { size: 12, italic: true }, p: { size: 11.5, lh: 1.5 }, li: { size: 11.5, lh: 1.5 } }],
  ['modern', 'Modern', 'calibri', { title: { size: 30, color: '#0b6157' }, h1: { size: 19, color: '#0b6157' }, h2: { size: 14.5, color: '#0b8a78' }, h3: { size: 12, color: '#44524f' }, p: { lh: 1.4 }, li: { lh: 1.4 } }],
  ['report', 'Formal report', 'cambria', { title: { size: 24, color: '#1f3a5f' }, h1: { size: 16, color: '#1f3a5f', before: 24, after: 8 }, h2: { size: 13, color: '#2f5b8c', before: 16 }, h3: { size: 11.5, color: '#2f5b8c' }, p: { after: 9 } }],
  ['elegant', 'Elegant', 'garamond', { title: { size: 32, font: 'playfair', bold: false, align: 'center' }, subtitle: { size: 13.5, align: 'center', italic: true }, h1: { size: 19, font: 'playfair', bold: false, before: 24 }, h2: { size: 15, font: 'playfair', bold: false }, h3: { size: 12.5, italic: true, bold: false }, p: { size: 12.5, lh: 1.5 }, li: { size: 12.5, lh: 1.5 } }],
  ['compact', 'Compact', 'calibri', { title: { size: 20, after: 4 }, subtitle: { size: 11, after: 8 }, h1: { size: 14, before: 10, after: 3 }, h2: { size: 12, before: 8, after: 2 }, h3: { size: 10.5, before: 6, after: 2 }, p: { size: 10, lh: 1.2, after: 4 }, li: { size: 10, lh: 1.2, after: 1 }, blockquote: { size: 10, lh: 1.2, after: 6 } }],
  ['easy', 'Easy to read', 'sans', { title: { size: 30 }, h1: { size: 22, before: 26, after: 10 }, h2: { size: 18, before: 20, after: 8 }, h3: { size: 15.5, before: 16, after: 6 }, p: { size: 14, lh: 1.7, after: 12 }, li: { size: 14, lh: 1.7, after: 6 }, blockquote: { size: 14, lh: 1.7 }, caption: { size: 12 } }],
  ['academic', 'Academic', 'serif', { title: { size: 16, align: 'center' }, subtitle: { size: 12, align: 'center' }, h1: { size: 13, align: 'center', before: 18 }, h2: { size: 12, before: 14 }, h3: { size: 12, italic: true }, p: { size: 12, lh: 2, after: 0 }, li: { size: 12, lh: 2, after: 0 }, blockquote: { size: 12, lh: 2, italic: false }, caption: { size: 11 } }],
  ['bold', 'Bold', 'poppins', { title: { size: 34, font: 'oswald', color: '#b3261e' }, h1: { size: 21, font: 'oswald', color: '#b3261e' }, h2: { size: 15.5, font: 'oswald' }, h3: { size: 12 }, p: { size: 10.5, lh: 1.55 }, li: { size: 10.5, lh: 1.55 } }]
];

const DocWorkTools = {
  chip(act, label, id = '', val = '') { return `<button type="button" class="dp-chip" data-doc="w-${act}" data-val="${val}">${id ? icon(id) : ''}${label}</button>`; },

  arrangePanel() {
    const c = (...a) => this.chip(...a);
    return `
      <p class="dp-label">Select</p><div class="dp-row">${c('pick', 'Word', '', 'word')}${c('pick', 'Sentence', '', 'sentence')}${c('pick', 'Paragraph', '', 'para')}${c('pick', 'Section', '', 'section')}${c('pick', 'Everything', '', 'all')}</div>
      <p class="dp-label">Paragraph</p><div class="dp-row">${c('move', 'Up', 'i-up', -1)}${c('move', 'Down', 'i-down', 1)}${c('twice', 'Duplicate', 'i-copy')}${c('drop', 'Delete', 'i-trash')}</div>
      <p class="dp-label">Capitals</p><div class="dp-row">${c('case', 'Sentence case', '', 'sentence')}${c('case', 'Each Word', '', 'title')}${c('case', 'UPPER', '', 'upper')}${c('case', 'lower', '', 'lower')}</div>
      <p class="dp-label">Sort lines</p><div class="dp-row">${c('sort', 'A to Z', 'i-sort', 1)}${c('sort', 'Z to A', 'i-sort', -1)}</div>`;
  },

  workAct(what, val) {
    switch (what) {
      case 'arrange': return this.openPanel('arrange');
      case 'pick': return this.grab(val);
      case 'move': return this.shift(+val);
      case 'twice': return this.twice();
      case 'drop': return this.dropBlocks();
      case 'case': return this.capitals(val);
      case 'sort': return this.sortLines(+val);
      case 'looks': return this.looks();
      case 'alike': return this.alike();
      case 'check': return DocCheckSheet.open(this);
      case 'tidy': return DocCheckSheet.tidy(this);
      case 'read': return this.readAloud();
      case 'rd-prev': return this.readFrom(this.reader?.i - 1);
      case 'rd-next': return this.readFrom(this.reader?.i + 1);
      case 'rd-play': return this.readPause();
      case 'rd-speed': return this.readSpeed();
      case 'rd-stop': return this.readStop();
      case 'history': return this.history();
      case 'compare': return this.compare();
      case 'join': return this.joinDoc();
      case 'final': return this.finish(true);
      case 'again': return this.finish(false);
      case 'find-opt': { const o = this.finding; o[val] = !o[val]; for (const b of $$('#doc-panel [data-doc="w-find-opt"]')) { b.classList.toggle('on', o[b.dataset.val]); b.setAttribute('aria-pressed', o[b.dataset.val]); } return this.find($('#df-find').value); }
      case 'find-list': return this.findList();
    }
  },

  /* ================= selecting ================= */
  select(r) { this.write(r); this.refresh(); },

  /** Where the caret is, though a panel or a sheet has had the focus since. */
  spot() { if (!this.inside()) this.focus(); return getSelection().getRangeAt(0); },

  grab(what) {
    const at = this.spot(), r = document.createRange();
    if (what === 'all') r.selectNodeContents(this.el);
    else if (what === 'section') {
      const list = this.sectionAt(at.startContainer);
      if (!list) return toast('This part has no heading above it');
      r.setStartBefore(list[0]); r.setEndAfter(list[list.length - 1]);
    } else {
      const b = this.up(at.startContainer, this.LEAF), f = b && DocTrack.flat(b);
      if (!f?.text) return toast('Tap some words first');
      const o = DocTrack.offset(b, at.startContainer, at.startOffset, f);
      let s = 0, e = f.text.length;
      if (what === 'word') { const w = [...f.text.matchAll(/[\p{L}\p{N}\p{M}\u200C\u200D'’-]+/gu)].find(m => m.index <= o && m.index + m[0].length >= o); if (!w) return toast('Tap a word first'); s = w.index; e = s + w[0].length; }
      if (what === 'sentence') { const w = this.sentences(f.text).find(([x, y]) => o >= x && o <= y) || [s, e]; [s, e] = w; }
      r.setStart(...DocTrack.place(b, s, f)); r.setEnd(...DocTrack.place(b, e, f));
    }
    getSelection().removeAllRanges(); getSelection().addRange(r); this.keep(); this.refresh();
  },

  /** Where each sentence of some text starts and ends. A full stop inside "Rs. 500" does not end one. */
  sentences(text) {
    const out = []; let s = 0;
    for (const m of text.matchAll(/[.!?\u0964\u0965]+["'”’)\]]*(?=\s|$)|\n/g)) {
      const e = m.index + m[0].length, before = text.slice(s, m.index), next = text.slice(e).trimStart();
      if (m[0] === '.' && (/(^|[\s(])(\p{L}|Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|No|Nos|Rs|vs|etc|e\.g|i\.e|Co|Ltd|Pvt|Inc|Fig|Sec|Art|approx|dept|govt)$/iu.test(before) && !/^$/.test(next) || /^\p{Ll}/u.test(next))) continue;
      out.push([s, m[0] === '\n' ? m.index : e]); s = e; while (/\s/.test(text[s] || '')) s++;
    }
    if (s < text.trimEnd().length) out.push([s, text.trimEnd().length]);
    return out.filter(([a, b]) => b > a);
  },

  /** A heading and all that is under it, as far as the next one of its size. */
  partOf(h) {
    const lv = n => /^H[1-3]$/.test(n.tagName) ? (n.classList.contains('title') ? 0 : +n.tagName[1]) : 9, out = [h];
    for (let n = h.nextElementSibling; n && lv(n) > lv(h); n = n.nextElementSibling) out.push(n);
    return out;
  },
  sectionAt(node) {
    let n = [...this.el.children].find(c => c.contains(node));
    while (n && !/^H[1-3]$/.test(n.tagName)) n = n.previousElementSibling;
    return n ? this.partOf(n) : null;
  },

  /* ================= moving paragraphs ================= */
  /** The paragraphs or points the selection touches, whole, with the same parent. */
  units() {
    this.spot();
    const list = this.selected();
    if (!list.length) return [];
    const li = list.map(b => b.closest('li'));
    if (li[0] && li.every(x => x && x.parentElement === li[0].parentElement)) return [...new Set(li)];
    const r = getSelection().getRangeAt(0);
    return [...this.el.children].filter(c => list.some(b => c.contains(b)) || (r.intersectsNode(c) && !r.collapsed)).filter((c, i, l) => !(i === l.length - 1 && i && r.endOffset === 0 && c.contains(r.endContainer) && !r.collapsed && DocTrack.offset(c, r.endContainer, r.endOffset) === 0));
  },

  /** The caret, kept in the same letters while the paragraphs round it move. */
  holding(go) {
    const s = getSelection(), m = this.inside() ? [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset] : null;
    go();
    if (m && this.el.contains(m[0]) && this.el.contains(m[2])) try { s.setBaseAndExtent(...m); this.keep(); } catch { /* it went with the paragraph */ }
  },

  /** A copy that is nobody's twin: what is pointed at stays the first one. */
  copyOf(nodes) {
    return nodes.map(n => { const c = n.cloneNode(true); for (const x of [c, ...c.querySelectorAll('[data-id]')]) x.removeAttribute('data-id'); for (const x of c.querySelectorAll('span.cm')) x.replaceWith(...x.childNodes); const h = document.createElement('div'); h.innerHTML = DocTrack.clear(c.outerHTML); return h.firstElementChild; }).filter(Boolean);
  },

  /** Takes paragraphs away: crossed out when changes are tracked. */
  away(nodes) {
    if (!this.page.track) { const up = nodes[0].parentElement; for (const n of nodes) n.remove(); if (up !== this.el && !up.children.length) DocTrack.away(up); if (!this.el.firstElementChild) this.el.innerHTML = '<p><br></p>'; return; }
    const r = document.createRange(); r.setStartBefore(nodes[0]); r.setEndAfter(nodes[nodes.length - 1]);
    this.strike(r);
  },

  /** Puts some paragraphs somewhere else. `at` is what they will stand before, or null for the end of `host`. */
  relocate(nodes, at, host = nodes[0].parentElement) {
    if (!this.page.track) return this.holding(() => { if (at) at.before(...nodes); else host.append(...nodes); });
    // With tracking on, a move is seen as what it is: gone from there, new here.
    const ids = nodes.map(n => n.dataset.id), copy = DocTrack.fresh(this.copyOf(nodes));
    if (at) at.before(...copy); else host.append(...copy);
    this.away(nodes);
    copy.forEach((c, i) => { if (ids[i]) c.dataset.id = ids[i]; });
    this.caretIn(copy[0]);
  },

  shift(by) {
    const u = this.units();
    if (!u.length) return toast('Tap a paragraph first');
    const n = by < 0 ? u[0].previousElementSibling : u[u.length - 1].nextElementSibling;
    if (!n) return toast(by < 0 ? 'It is already first' : 'It is already last');
    this.relocate(u, by < 0 ? n : n.nextElementSibling);
    this.commit(); (this.here(this.LEAF) || u[0]).scrollIntoView({ block: 'nearest' });
  },

  twice() {
    const u = this.units();
    if (!u.length) return toast('Tap a paragraph first');
    const c = this.copyOf(u); if (this.page.track) DocTrack.fresh(c);
    u[u.length - 1].after(...c); this.caretIn(c[0]); this.commit();
  },

  dropBlocks() {
    const u = this.units();
    if (!u.length) return toast('Tap a paragraph first');
    const near = u[u.length - 1].nextElementSibling || u[0].previousElementSibling;
    this.away(u); if (near?.isConnected && !this.page.track) this.caretIn(near);
    this.commit(); toast(u.length === 1 ? 'Deleted. Undo brings it back' : `${u.length} deleted. Undo brings them back`);
  },

  sortLines(by) {
    let u = this.units();
    if (u.length === 1 && u[0].tagName === 'LI') u = [...u[0].parentElement.children];
    if (u.length === 1 && /^(UL|OL)$/.test(u[0].tagName)) u = [...u[0].children];
    if (u.length < 2) return toast('Select the lines to sort first');
    if (u.some(n => /^(TABLE|HR)$/.test(n.tagName))) return toast('Only lines and lists can be sorted here. Tap a table to sort its rows');
    const c = new Intl.Collator(DocFill.localeAt(this.el) || undefined, { numeric: true, sensitivity: 'base' }), say = n => { const x = n.cloneNode(true); x.querySelectorAll('ul,ol,.td').forEach(s => s.remove()); return x.textContent.trim(); };
    const want = u.map((n, i) => [say(n), i, n]).sort((a, b) => c.compare(a[0], b[0]) * by || a[1] - b[1]).map(x => x[2]);
    if (want.every((n, i) => n === u[i])) return toast('They are in that order already');
    this.relocate(want, u[u.length - 1].nextElementSibling, u[0].parentElement);
    this.commit();
  },

  /* ================= capitals ================= */
  capitals(how) {
    const at = this.spot(); if (at.collapsed) this.grab('word');
    const r = getSelection().getRangeAt(0), list = this.textIn(r), all = list.map(([n, a, b]) => n.nodeValue.slice(a, b)).join('');
    if (!all.trim()) return;
    if (!/\p{Lu}|\p{Ll}/u.test(all)) return toast('These letters have no capitals');
    let fresh = true, was = null;
    const out = list.map(([n, a, b]) => {
      const t = n.nodeValue.slice(a, b), box = this.up(n, this.LEAF); if (box !== was) { fresh = true; was = box; }
      if (how === 'upper') return t.toLocaleUpperCase();
      if (how === 'lower') return t.toLocaleLowerCase();
      if (how === 'title') { const mid = a > 0 && /[\p{L}\p{M}'’]/u.test(n.nodeValue[a - 1]); return t.toLocaleLowerCase().replace(/(^|[^\p{L}\p{M}'’])(\p{Ll})/gu, (m, p, l, i) => !i && !p && mid ? m : p + l.toLocaleUpperCase()); }
      // A word already all in capitals beside ordinary words is short for something. All shouting is not.
      const loud = !/\p{Ll}/u.test(all);
      return t.replace(/[\p{L}\p{M}'’]+|[.!?](?=\s|$)|[^\p{L}\p{M}'’.!?]+|./gu, w => {
        if (/^[.!?]$/.test(w)) { fresh = true; return w; }
        if (!/\p{L}/u.test(w)) return w;
        const first = fresh; fresh = false;
        if (!loud && w.length > 1 && w === w.toLocaleUpperCase()) return w;
        const low = w.toLocaleLowerCase(); return first || /^i(['’]|$)/.test(low) ? low[0].toLocaleUpperCase() + low.slice(1) : low;
      });
    });
    const path = this.path();
    for (let i = list.length - 1; i >= 0; i--) {
      const [n, a, b] = list[i]; if (n.nodeValue.slice(a, b) === out[i]) continue;
      const q = document.createRange(); q.setStart(n, a); q.setEnd(n, b);
      if (this.page.track && this.swap(q, out[i])) continue;
      n.replaceData(a, b - a, out[i]);
    }
    if (!this.page.track) this.goto(path);
    this.commit();
  },

  /* ================= one look for all of it ================= */
  /** Takes off what was set by hand, so the paragraph's own style shows. */
  plainly(blocks, whole = false) {
    const P = ['font-size', 'font-family', 'color', 'font-weight', 'font-style'], drop = (n, list) => { for (const p of list) n.style.removeProperty(p); if (!n.getAttribute('style')) n.removeAttribute('style'); };
    for (const b of blocks) {
      drop(b, ['line-height', 'margin-top', 'margin-bottom', 'font-size', 'font-family', 'color']);
      const text = b.textContent.trim();
      for (const s of [...b.querySelectorAll('span[style],font')]) {
        if (s.closest('.shp,.eq') || (whole && s.textContent.trim() !== text)) continue;
        drop(s, whole ? P : P.slice(0, 3)); if (s.tagName === 'SPAN' && !s.attributes.length) s.replaceWith(...s.childNodes);
      }
    }
  },
  KINDS: { title: 'h1.title', subtitle: 'p.subtitle', caption: 'p.caption', h1: 'h1:not(.title)', h2: 'h2', h3: 'h3', blockquote: 'blockquote', pre: 'pre', p: 'p:not(.subtitle,.caption,.free)', li: 'li' },
  /** Every paragraph of a kind that is part of the text, rather than in a table or a box. */
  ofKind(k) { return [...this.el.querySelectorAll(this.KINDS[k])].filter(n => !n.closest('table,.free,.toc') && (k !== 'p' || !n.closest('li'))); },
  kindHere() { const n = this.now(), li = this.here('li'); return li ? 'li' : n.block; },

  /** Every heading of this size, or all the body text, made to look like this one. */
  alike() {
    this.spot();
    const k = this.kindHere(), b = this.here('li') || this.here('p,h1,h2,h3,blockquote,pre');
    if (!b || b.closest('table,.free,.toc')) return toast('Tap a heading or a paragraph of the text first');
    const nodes = []; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim() && n.parentElement.closest('li,p,h1,h2,h3,blockquote,pre') === b && !n.parentElement.closest('.shp,.eq,.fn')) nodes.push(getComputedStyle(n.parentElement));
    if (!nodes.length) return toast('Tap one with words in it first');
    const most = f => { const m = new Map(); for (const c of nodes) m.set(f(c), (m.get(f(c)) || 0) + 1); return [...m].sort((x, y) => y[1] - x[1])[0][0]; };
    const now = this.now(), pt = c => Math.round(parseFloat(c.fontSize) * 1.5) / 2, sized = b.querySelector('[style*="font-size"]'), ink = DocHtml.hex(most(c => c.color)), usual = DocHtml.hex(getComputedStyle(this.el).color), key = most(c => DocHtml.fontKey(c.fontFamily) || ''), base = DocHtml.page(this.page).font;
    const t = { ...this.type[k], size: sized || !this.type[k] ? most(c => (DocHtml.pt(`${parseFloat(c.fontSize)}px`) || pt(c))) : this.type[k].size, lh: parseFloat(b.style.lineHeight) || this.type[k].lh, before: now.top, after: now.bottom, bold: nodes.every(c => +c.fontWeight >= 600), italic: nodes.every(c => c.fontStyle === 'italic'), color: ink === usual ? '' : ink, align: now.align };
    if (key && key !== base) t.font = key; else delete t.font;
    const all = this.ofKind(k), side = b.style.textAlign;
    this.closePanel();
    this.plainly(all, true);
    if (t.bold) for (const h of all) if (/^H/.test(h.tagName)) for (const x of [...h.querySelectorAll('b')]) x.replaceWith(...x.childNodes);
    for (const n of all) n.style.textAlign = /^(p|li|pre)$/.test(k) ? side : ''; for (const n of all) if (!n.getAttribute('style')) n.removeAttribute('style');
    const type = DocHtml.typeDiff({ ...this.type, [k]: t });
    this.setPage({ type }); this.commit();
    const what = DOC_STYLES.find(x => x[0] === k)?.[1] || 'List';
    toast(`${all.length} × ${what}, all alike now`);
  },

  looks() {
    this.closePanel();
    const start = { type: this.page.type, font: this.page.font }, html = this.el.innerHTML, hand = this.el.querySelectorAll('[style*="font"],[style*="color"],[style*="line-height"]').length;
    const same = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
    let cur = DOC_LOOKS.find(([, , f, t]) => f === DocHtml.page(this.page).font && same(DocHtml.typeDiff(t), DocHtml.typeDiff(this.page.type)))?.[0], strip = false, ink = null;
    const css = f => DocHtml.FONTS[f].css.replace(/"/g, "'"), face = ([id, l, font, own]) => {
      const t = DocHtml.type({ type: own }), line = (k, s) => `<i style="font:${t[k].italic ? 'italic ' : ''}${t[k].bold ? 700 : 400} ${Math.max(6, t[k].size * .46)}px/1.25 ${css(t[k].font || font)};color:${t[k].color || '#14201e'};text-align:${t[k].align || 'left'}">${s}</i>`;
      return `<button type="button" role="radio" aria-checked="${cur === id}" data-look="${id}"><span>${line('title', 'Title')}${line('h1', 'Heading')}${line('p', 'Words in a line of the text, and one more line.')}</span><b>${l}</b></button>`;
    };
    Sheet.open(`
      <h2 id="sheet-title">Look of the whole document</h2>
      <p class="sheet-sub">Headings, text and lists change together. Word and PDF files get the same look.</p>
      <div class="lk-grid" role="radiogroup" aria-label="Look">${DOC_LOOKS.map(face).join('')}</div>
      <p class="dp-label">Colour of headings</p>
      <div class="dp-row" id="lk-ink">${DOC_COLOURS.slice(0, 9).map(([v, l]) => `<button type="button" class="dp-dot" style="--c:${v}" data-ink="${v}" aria-label="${l}"></button>`).join('')}</div>
      ${hand ? `<button type="button" class="rec lk-hand" role="switch" aria-checked="false" id="lk-hand"><span class="rec-body"><span class="t">Also change what was set by hand</span><span class="d">Sizes, fonts and colours chosen for single words or lines are taken off. Bold and italic stay.</span></span><span class="switch"><i></i></span></button>` : ''}
      <div class="ds-go"><button type="button" class="btn btn-primary" id="lk-ok">Done</button><button type="button" class="btn btn-ghost" id="lk-no">Cancel</button></div>`);
    const put = () => {
      const l = DOC_LOOKS.find(x => x[0] === cur), type = structuredClone(l ? l[3] : start.type || {}), font = l ? l[2] : start.font;
      if (ink) for (const k of ['title', 'h1', 'h2', 'h3']) type[k] = { ...type[k], color: ink };
      this.el.innerHTML = html;
      if (strip) this.plainly(this.el.querySelectorAll('h1,h2,h3,p,li,blockquote'));
      this.page = { ...this.page, type: DocHtml.typeDiff(type), font }; this.applyPage(); this.syncShapes(); this.syncEqs();
      for (const b of $$('[data-look]')) b.setAttribute('aria-checked', b.dataset.look === cur);
      for (const b of $$('#lk-ink [data-ink]')) { b.classList.toggle('on', b.dataset.ink === ink); b.setAttribute('aria-pressed', b.dataset.ink === ink); }
    };
    let done = false;
    const leave = keep => { if (done) return; done = true; if (!keep) { this.page = { ...this.page, ...start }; this.el.innerHTML = html; this.applyPage(); this.syncShapes(); this.syncEqs(); } this.pic = this.mark = this.toc = this.shp = null; this.range = null; if (Sheet.isOpen) Sheet.close(); if (keep) { this.syncContents(); this.commit(); } };
    $('.lk-grid').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) { cur = b.dataset.look; ink = null; put(); } });
    $('#lk-ink').addEventListener('click', e => { const b = e.target.closest('[data-ink]'); if (b) { ink = b.dataset.ink; put(); } });
    $('#lk-hand')?.addEventListener('click', e => { strip = !strip; e.currentTarget.setAttribute('aria-checked', strip); e.currentTarget.querySelector('.switch').classList.toggle('on', strip); put(); });
    $('#lk-ok').addEventListener('click', () => leave(true)); $('#lk-no').addEventListener('click', () => leave(false));
    // Swiped away or tapped outside: what is on the page is what was chosen.
    const watch = new MutationObserver(() => { if (!Sheet.isOpen) { watch.disconnect(); leave(true); } }); watch.observe($('#sheet'), { attributes: true, attributeFilter: ['class'] });
  },

  /* ================= finding ================= */
  finding: { case: false, word: false, wild: false },
  findRow() {
    const o = this.finding = { ...this.finding }, b = (k, l, say) => `<button type="button" class="dp-chip${o[k] ? ' on' : ''}" data-doc="w-find-opt" data-val="${k}" aria-pressed="${o[k]}" aria-label="${say}">${l}</button>`;
    return `<div class="dp-row is-scroll dp-opts">${b('case', 'Match case', 'Match capitals and small letters')}${b('word', 'Whole words', 'Whole words only')}${b('wild', '* and ?', 'Star stands for any letters, question mark for one')}${this.chip('find-list', 'List all', 'i-list')}</div>`;
  },
  /** What to look for, as a pattern. A star is any letters of a word, a question mark is one. */
  seek(q) {
    const o = this.finding, one = '[\\p{L}\\p{N}](?:\\p{M}|\\u200C|\\u200D)*';
    let s = q.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&').replace(/[ \u00A0]/g, '[ \\u00A0]').replace(/['\u2018\u2019]/g, "['\u2018\u2019]").replace(/["\u201C\u201D]/g, '["\u201C\u201D]');
    if (o.wild) s = s.replace(/\\\*/g, `(?:${one}|['’-])*`).replace(/\\\?/g, one);
    if (o.word) s = `(?<![\\p{L}\\p{N}\\p{M}_])(?:${s})(?![\\p{L}\\p{N}\\p{M}_])`;
    return new RegExp(s, o.case ? 'gu' : 'giu');
  },
  findList() {
    const q = $('#df-find').value; this.find(q, this.hit || 0);
    if (!this.hits.length) return toast(q ? `"${q}" is not in this document` : 'Type what to find first');
    const hits = this.hits, rows = hits.slice(0, 300).map((r, i) => {
      const b = this.up(r.startContainer, this.LEAF), f = DocTrack.flat(b), a = DocTrack.offset(b, r.startContainer, r.startOffset, f), z = DocTrack.offset(b, r.endContainer, r.endOffset, f), s = Math.max(0, a - 34);
      return `<button type="button" data-n="${i}">${s ? '…' : ''}${esc(f.text.slice(s, a))}<mark>${esc(f.text.slice(a, z))}</mark>${esc(f.text.slice(z, z + 60))}</button>`;
    });
    Sheet.open(`<h2 id="sheet-title">${hits.length} found</h2><p class="sheet-sub">Tap one to go to it.</p><div class="ds-outline ds-hits">${rows.join('')}</div>${hits.length > 300 ? `<p class="tiny">and ${hits.length - 300} more</p>` : ''}
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s4)" data-act="close-sheet">Close</button>`);
    $('.ds-hits').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) { Sheet.close(); this.find(q, +b.dataset.n); } });
  },

  /* ================= reading aloud ================= */
  async readAloud() {
    if (!Speech.canRead) return toast('This device cannot read aloud');
    this.closePanel();
    const at = this.range && this.el.contains(this.range.startContainer) ? this.range : null, parts = [];
    let from = 0;
    for (const b of this.el.querySelectorAll(this.LEAF)) {
      if (b.closest('.toc,pre') || b.querySelector('p,h1,h2,h3,blockquote')) continue;
      const c = b.cloneNode(true); if (c.querySelector('.td')) c.querySelectorAll('.td').forEach(x => x.remove());
      const f = DocTrack.flat(b), here = at && b.contains(at.startContainer), o = here ? DocTrack.offset(b, at.startContainer, at.startOffset, f) : 0;
      for (const [s, e] of this.sentences(f.text)) {
        const t = f.text.slice(s, e).replace(/\uFFFC/g, ' ').trim();
        if (!/[\p{L}\p{N}]/u.test(t)) continue;
        if (here && o >= s) from = parts.length;
        parts.push({ b, s, e, t });
      }
    }
    if (!parts.length) return toast('There are no words to read yet');
    this.readStop();
    const voices = await SpeechFlow.voicesFor(parts.map(p => p.t));
    if (!voices || Editor.active !== this) return;
    this.reader = { parts, i: from, rate: 1, voices, run: 0, paused: false };
    $('#editor-body .doc-status').insertAdjacentHTML('beforebegin', `<div class="doc-reader" id="doc-reader" role="toolbar" aria-label="Read aloud">
      <button type="button" data-doc="w-rd-prev" aria-label="Sentence before">${icon('i-up')}</button><button type="button" class="is-main" data-doc="w-rd-play" id="rd-play">Pause</button><button type="button" data-doc="w-rd-next" aria-label="Next sentence">${icon('i-down')}</button>
      <button type="button" data-doc="w-rd-speed" id="rd-speed" aria-label="Speed">1×</button><output id="rd-at"></output><button type="button" data-doc="w-rd-stop" aria-label="Stop reading">${icon('i-close')}</button></div>`);
    this.readFrom(from);
  },
  async readFrom(i) {
    const r = this.reader; if (!r || !Number.isFinite(i)) return;
    const run = ++r.run, from = r.i = Math.max(0, Math.min(r.parts.length - 1, i));
    r.paused = false; this.readSay();
    const got = await Speech.read(r.parts.slice(from).map(p => p.t), { rate: r.rate, have: r.voices.have, main: r.voices.main, onProgress: p => { if (this.reader === r && r.run === run) { r.i = from + p.index; this.readShow(); } } }).catch(() => ({ error: 'none' }));
    if (this.reader !== r || r.run !== run || r.paused) return;
    if (got.paused) { r.paused = true; return this.readSay(); }          // a call came, or the app was left
    this.readStop(); if (got.error) toast('The voice on this device stopped'); else if (got.done) toast('That is the end');
  },
  readShow() {
    const r = this.reader, p = r?.parts[r.i]; if (!p) return;
    const o = $('#rd-at'); if (o) o.textContent = `${r.i + 1} of ${r.parts.length}`;
    if (!this.el.contains(p.b)) return;
    const f = DocTrack.flat(p.b), q = document.createRange(); q.setStart(...DocTrack.place(p.b, p.s, f)); q.setEnd(...DocTrack.place(p.b, p.e, f));
    if (window.Highlight && CSS.highlights) CSS.highlights.set('doc-read', new Highlight(q));
    const box = q.getBoundingClientRect(), view = $('#editor-body').getBoundingClientRect();
    if (box.top < view.top + 20 || box.bottom > view.bottom - 90) p.b.scrollIntoView({ block: box.height > view.height * .6 ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },
  readSay() { const b = $('#rd-play'), r = this.reader; if (b) b.textContent = r?.paused ? 'Play' : 'Pause'; const s = $('#rd-speed'); if (s && r) s.textContent = `${r.rate}×`; },
  // Pausing a sentence halfway is not something every phone can do, so it goes on from its start.
  readPause() { const r = this.reader; if (!r) return; if (r.paused) return this.readFrom(r.i); r.paused = true; Speech.stop(); this.readSay(); },
  readSpeed() { const r = this.reader; if (!r) return; const list = [.75, 1, 1.25, 1.5, 2]; r.rate = list[(list.indexOf(r.rate) + 1) % list.length]; if (r.paused) this.readSay(); else this.readFrom(r.i); },
  readStop() { if (!this.reader) return; const p = this.reader.parts[this.reader.i]; this.reader = null; Speech.stop(); $('#doc-reader')?.remove(); CSS.highlights?.delete('doc-read'); if (p && this.el?.contains(p.b)) { const r = document.createRange(); r.setStart(...DocTrack.place(p.b, p.s)); r.collapse(true); this.range = r; } },

  /* ================= earlier versions ================= */
  async history() {
    this.closePanel();
    if (Editor.rec?.vault) return toast('Vault files keep no earlier versions');
    await Editor.save();
    const list = Editor.rec?.id ? await Versions.list(Editor.rec.id) : [];
    Sheet.open(`
      <h2 id="sheet-title">Earlier versions</h2>
      <p class="sheet-sub">${list.length ? 'See what has changed since, or bring one back.' : 'A copy is kept each time this document is saved over. There is none yet.'}</p>
      <div class="hs-list">${list.map((v, i) => `<div class="rec" style="cursor:default"><span class="glyph">${icon(v.pinned ? 'i-star-on' : 'i-clock')}</span><span class="rec-body"><span class="t">${esc(v.label || relativeTime(v.createdAt))}</span><span class="d">${esc(new Date(v.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))} · ${humanSize(v.size)}</span>
        <span class="hs-go"><button type="button" class="dp-chip" data-see="${i}">What changed</button><button type="button" class="dp-chip" data-back="${i}">Bring back</button></span></span></div>`).join('')}</div>
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s4)" data-act="close-sheet">Close</button>`);
    const words = async i => { const c = await Versions.content(list[i].id); return typeof c === 'string' ? c : c ? c.text() : null; };
    $('.hs-list').addEventListener('click', async e => {
      const see = e.target.closest('[data-see]'), back = e.target.closest('[data-back]');
      if (!see && !back) return;
      const i = +(see || back).dataset[see ? 'see' : 'back'], old = await words(i).catch(() => null);
      if (old === null) return toast('That version could not be opened');
      if (see) return this.showChanges(old, this.serialize(), `${Editor.rec.name} (changes)`);
      Sheet.close(); this.el.innerHTML = DocHtml.clean(old) || '<p><br></p>'; this.range = null; this.old = null;
      this.syncRefs(); this.syncContents(); this.syncNotes(); this.commit(); this.caretIn(this.el.firstElementChild);
      toast('Brought back. Undo returns to what you had');
    });
  },

  /** Two versions as one new document with the changes marked. */
  async showChanges(old, now, name) {
    const html = DocCompare.merge(old, now), d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html;
    const n = DocTrack.groups(d.body).length;
    if (!n) return toast('The words are the same in both');
    Sheet.close(); await Editor.save();
    const page = { ...this.page, final: false, track: false };
    await Editor.open('doc', null, { name, content: html, page });
    DocEdit.tell(`${n} ${n === 1 ? 'change' : 'changes'} marked in this copy: new words underlined, old words crossed out. Tap one to accept or reject it. Colours and sizes are not compared.`);
    $('#editor-body .doc-told p').textContent = $('#editor-body .doc-told p').textContent.replace(' Your original is kept.', '');
  },

  others(title, sub, extra = '') {
    const list = DocEdit.docs().filter(f => f.id !== Editor.rec?.id).slice(0, 40);
    return Dialog.choose({ title, message: sub, options: [{ value: 'phone', label: 'A file from this device', detail: 'Word, PDF, OpenDocument, RTF, text or web page', icon: 'i-import' }, ...list.map(f => ({ value: f.id, label: f.name, detail: f.edited, icon: 'i-doc' }))] });
  },
  /** The words of another document: { name, html, page }. */
  async otherDoc(id) {
    if (id !== 'phone') { const rec = await Storage.get(id), c = await Storage.content(id); return { name: rec.name, html: DocHtml.clean(typeof c === 'string' ? c : await c.text()), page: rec.props?.page }; }
    const f = await pickFile('*/*'); if (!f) return null;
    const ext = Formats.ext(f.name);
    try {
      if (ext === 'pdf') { const got = await DocFromPdf.read(new Uint8Array(await f.arrayBuffer())); if (got.scanned) { toast('That PDF is made of pictures. Read it with Extract text first'); return null; } return { name: f.name, html: got.content, page: got.page }; }
      if (Formats.READABLE[ext] !== 'doc') { toast('Choose a Word, PDF, OpenDocument, RTF or text file'); return null; }
      const got = await Formats.read(f); return { name: f.name, html: got.content, page: got.page };
    } catch (err) { toast(/password/i.test(err?.name || '') ? 'That PDF is locked' : err.message || 'That file could not be read'); return null; }
  },

  async compare() {
    this.closePanel();
    const id = await this.others('Compare with which document?', 'You get a new copy with every change marked. Both documents stay as they are.');
    const o = id && await this.otherDoc(id); if (!o) return;
    const way = await Dialog.choose({ title: 'Which one is newer?', options: [{ value: 'this', label: $('#editor-title').value.trim() || 'This document', detail: 'The one that is open', icon: 'i-doc' }, { value: 'that', label: o.name, detail: 'The other one', icon: 'i-doc' }] });
    if (!way) return;
    const mine = this.serialize();
    return way === 'this' ? this.showChanges(o.html, mine, `${Editor.rec.name} (compared)`) : this.showChanges(mine, o.html, `${o.name.replace(/\.[^.]+$/, '')} (compared)`);
  },

  async joinDoc() {
    this.closePanel(); if (this.inside()) this.keep();
    const id = await this.others('Put in which document?', 'All of it goes in where you were writing. That document stays as it is.');
    const o = id && await this.otherDoc(id); if (!o) return;
    const d = document.createElement('div'); d.innerHTML = DocTrack.clear(o.html);
    for (const n of d.querySelectorAll('.toc:not(.refs)')) n.remove();
    const kids = this.copyOf([...d.children].filter(n => n.textContent.trim() || n.querySelector('img,.shp,.eq,.tb') || n.matches('hr,table')));
    if (!kids.length) return toast('That document is empty');
    this.putBlocks(kids); this.commit(); toast(`Added ${o.name}`);
  },

  /* ================= finished ================= */
  /** Marked as final, nothing on the page can be changed by a stray tap. */
  finish(on) {
    this.closePanel(); this.readStop();
    if (this.quietOn) this.quiet(false);
    this.page = { ...this.page, final: on || undefined }; this.showFinal(); Editor.markDirty();
    this.hist[this.at].page = this.page;
    toast(on ? 'Marked as final' : 'You can write again');
  },
  showFinal() {
    const on = Boolean(this.page.final);
    this.el.contentEditable = on ? 'false' : 'true'; $('#screen-editor').classList.toggle('is-final', on);
    if (on) { this.pic = this.mark = this.toc = this.shp = null; this.el.blur(); getSelection().removeAllRanges(); this.context(); }
    let bar = $('#doc-final');
    if (!on) return bar?.remove();
    if (!bar) $('#editor-body .doc-page').insertAdjacentHTML('afterbegin', `<div class="doc-final" id="doc-final">${icon('i-lock')}<span>Marked as final</span><button type="button" class="dp-chip" data-doc="w-again">Edit again</button></div>`);
  }
};
