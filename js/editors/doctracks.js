/* Fylunor — tracking changes while someone writes.
 *
 * What the marks are, and how one is accepted, is js/doctrack.js. This part
 * notices the edits.
 *
 * TYPING IS WATCHED, NOT TAKEN OVER. A phone keyboard rewrites the word it is
 * working on and says so only afterwards, and stopping it loses letters. So the
 * paragraph is copied before the edit, the browser does what it always does,
 * and the two are compared. The marks go in once the keyboard has let go of the
 * word. Only an edit that crosses paragraphs is done here instead, because by
 * then there is nothing left to compare.
 *
 * Words, pictures, equations, paragraphs and table rows are tracked. Colours,
 * sizes, columns and page setup change straight away, and the panel says so.
 */
const DocTrackTools = {
  old: null, composing: false,

  /** The paragraph a place is in, when it is one that can be tracked. */
  line(node) {
    const b = this.up(node, this.LEAF);
    return b && !b.closest('.toc,pre,.free > .shp') && !b.querySelector(':scope > :is(p,h1,h2,h3,blockquote,ul,ol):first-child') ? b : null;
  },

  /** Remembers a paragraph as it is, before something changes it. */
  note(node = this.inside() ? getSelection().focusNode : this.range?.startContainer) {
    if (!this.page.track) return;
    const b = this.line(node);
    if (this.old && this.old.b !== b) this.reckon();
    if (b && !this.old) this.old = { b, was: b.cloneNode(true) };
  },

  /** Marks what changed since then. `after`: the caret goes past what was deleted. */
  reckon(after = false) {
    const o = this.old; this.old = null;
    if (!o || !this.el.contains(o.b)) return;
    const s = getSelection(), mine = this.inside() && o.b.contains(s.focusNode);
    const to = DocTrack.redline(o.b, o.was, mine ? DocTrack.offset(o.b, s.focusNode, s.focusOffset) : null, after);
    // Always put, even when it looks right: between two marks, the next letter could go in either.
    if (to !== null && mine) this.caretAt(o.b, to);
  },

  caretAt(block, o) {
    const [n, i] = DocTrack.place(block, o), s = getSelection();
    s.collapse(n, i); this.keep();
  },

  /** The page as it will be once a word still being typed is marked. */
  settled() {
    if (!this.old || !this.el.contains(this.old.b)) return this.el;
    const way = []; for (let n = this.old.b; n !== this.el; n = n.parentNode) way.unshift([...n.parentNode.childNodes].indexOf(n));
    const el = this.el.cloneNode(true), b = way.reduce((n, i) => n.childNodes[i], el);
    DocTrack.redline(b, this.old.was.cloneNode(true));
    return el;
  },

  /** Called before the browser makes an edit. */
  before(e) {
    const t = e.inputType, sel = getSelection();
    if (!this.page.track || /^(format|history)/.test(t) || !this.inside()) return;
    const s = sel.getRangeAt(0), aim = s.collapsed && e.getTargetRanges?.()[0], r = document.createRange();
    if (aim) { r.setStart(aim.startContainer, aim.startOffset); r.setEnd(aim.endContainer, aim.endOffset); } else { r.setStart(s.startContainer, s.startOffset); r.setEnd(s.endContainer, s.endOffset); }
    const a = this.line(r.startContainer), one = a && a === this.line(r.endContainer), take = () => { if (e.cancelable) e.preventDefault(); return e.cancelable; };
    if (this.up(r.startContainer, 'pre') || this.up(r.startContainer, '.toc')) return;

    if (t === 'insertFromDrop') {
      if (!take()) return;
      sel.collapse(r.startContainer, r.startOffset); this.keep();
      return this.pasteFrom(e.dataTransfer);
    }
    if (/^delete/.test(t)) {
      this.ahead = /Forward/.test(t);
      // A picture, a shape or a chart alone on its line takes the line with it when a browser deletes it.
      const thing = !r.collapsed && e.cancelable && !this.composing && r.cloneContents().querySelector('img,.shp,.fn,.eq,.xr,.tb');
      if (r.collapsed || (one && !thing && (s.collapsed || !e.cancelable || this.composing))) return this.note(r.startContainer);
      if (!take()) return;
      this.reckon(); this.strike(r, this.ahead); return this.commit();
    }
    if (t === 'insertParagraph') {
      this.reckon();
      if (!s.collapsed) { if (!take()) return; this.strike(r, true); this.para(); return void (this.halve() || document.execCommand('insertParagraph')); }
      this.para();
      if (e.cancelable && this.halve()) e.preventDefault();
      return;
    }
    this.ahead = false;
    if (s.collapsed || (one && (!e.cancelable || this.composing))) return this.note(r.startContainer);
    const words = e.data ?? e.dataTransfer?.getData('text/plain') ?? '', mine = take();
    this.reckon(); this.strike(r, true); this.note();
    if (mine) document.execCommand('insertText', false, words);
  },

  /** Before and after Enter. The end it makes belongs to the first of the two. */
  para() {
    const b = this.here(this.LEAF);
    this.split = b && { b, n: this.el.querySelectorAll(this.LEAF).length, ends: ['data-pi', 'data-pd'].map(k => [k, b.getAttribute(k)]) };
  },
  /** Enter, done here: beside a mark, a browser loses the space next to it. */
  halve() {
    const b = this.here(this.LEAF), s = getSelection();
    if (!b || !DocTrack.ends(b) || (b.tagName === 'LI' && DocTrack.bare(b)) || b.tagName === 'BLOCKQUOTE') return false;
    const r = s.getRangeAt(0).cloneRange(), odd = this.up(r.startContainer, '.eq,.shp,.fn,.xr,.tb');
    if (odd) r.setStartAfter(odd);
    r.setEnd(b, b.childNodes.length);
    const rest = b.cloneNode(false); rest.append(r.extractContents()); b.after(rest);
    for (const x of [b, rest]) {
      DocTrack.tidy(x);
      // A space at the very edge of a line is not shown, and the browser would drop it.
      const at = DocTrack.flat(x).at.filter(p => p.n.nodeType === 3), f = at[0]?.n, l = at[at.length - 1]?.n;
      if (f?.data[0] === ' ') f.replaceData(0, 1, '\u00A0');
      if (l?.data.endsWith(' ')) l.replaceData(l.length - 1, 1, '\u00A0');
      const sub = x.querySelector(':scope > ul,:scope > ol');
      if (DocTrack.flat(x).at.length || [...x.querySelectorAll('br')].some(n => !sub?.contains(n))) continue;
      let to = x; while (to.firstElementChild && !to.firstElementChild.matches('ul,ol,a,.cm,.ti,.td')) to = to.firstElementChild;
      if (to === x) x.prepend(document.createElement('br')); else to.append(document.createElement('br'));
    }
    this.caretAt(rest, 0);
    this.onInput({ inputType: 'insertParagraph' });
    return true;
  },

  parted() {
    const p = this.split, b = this.here(this.LEAF); this.split = null;
    if (!p || !b) return;
    const all = [...this.el.querySelectorAll(this.LEAF)], prev = all[all.indexOf(b) - 1];
    // Enter on an empty point left the list. It is the same line, in new clothes.
    if (all.length === p.n && !p.b.isConnected && DocTrack.ends(b)) for (const [k, v] of p.ends) if (v !== null) b.setAttribute(k, v);
    if (all.length <= p.n || !prev || !DocTrack.ends(prev) || !DocTrack.ends(b)) return;
    for (const [k, v] of p.ends) { prev.removeAttribute(k); if (v === null) b.removeAttribute(k); else b.setAttribute(k, v); }
    prev.setAttribute('data-pi', DocTrack.when());
  },

  /** Crosses out everything between two places, paragraphs' ends and all. */
  strike(r, after = false) {
    const mk = () => document.createElement('span'), s = mk(), z = mk(), F = Node.DOCUMENT_POSITION_FOLLOWING, P = Node.DOCUMENT_POSITION_PRECEDING;
    const outside = n => (n.nodeType === 1 ? n : n.parentElement)?.closest('.eq,.shp,.fn,.xr,.tb');
    const from = r.cloneRange(), to = r.cloneRange();
    if (outside(r.startContainer)) from.setStartBefore(outside(r.startContainer));
    if (outside(r.endContainer)) to.setEndAfter(outside(r.endContainer));
    to.collapse(false); to.insertNode(z); from.collapse(true); from.insertNode(s);
    const past = n => (s.compareDocumentPosition(n) & F) && (z.compareDocumentPosition(n) & P), full = n => past(n) && !n.contains(z) && !n.contains(s);

    const rows = [...this.el.querySelectorAll('tr')].filter(t => full(t) && !t.closest('.bx')), rules = [...this.el.querySelectorAll('hr')].filter(h => !h.matches(DocHtml.MARKS)).filter(full);
    const ends = [...this.el.querySelectorAll(DocTrack.LEAF)].filter(b => DocTrack.ends(b) && !b.contains(z) && (b.compareDocumentPosition(z) & F) && (b.contains(s) || (s.compareDocumentPosition(b) & F)));
    // The break that only holds an empty end open is not something to delete.
    const filler = n => { for (let x = n; !x.matches(this.LEAF); x = x.parentElement) for (let y = x.nextSibling; y; y = y.nextSibling) if (y !== s && y !== z && !(y.nodeType === 3 && !y.length)) return /^(UL|OL)$/.test(y.nodeName); return true; };
    const words = [], w = document.createTreeWalker(this.el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const atom = n.nodeType === 1 && n.matches(DocTrack.ATOM), up = n.parentElement;
      if ((n.nodeType === 3 ? !n.length : !atom) || !past(n) || up.closest('.toc,p.free,pre,.eq,.shp,.fn,.xr,.tb') || n === up.closest('p.free')) continue;
      if (n.nodeType === 3 && !up.closest(this.LEAF)) continue;
      if (n.nodeName === 'BR' && filler(n)) continue;
      if (rows.some(t => t.contains(n))) continue;
      words.push(n);
    }
    DocTrack.gone(words);
    const at = DocTrack.when(), whole = (el, away) => { if (DocTrack.ownBlock(el, 'data-pi')) away(); else if (!el.hasAttribute('data-pd')) el.setAttribute('data-pd', at); };
    for (const t of rows) whole(t, () => DocTrack.dropRow(t));
    for (const h of rules) whole(h, () => h.remove());
    for (const b of ends.reverse()) {
      if (!DocTrack.ownBlock(b, 'data-pi')) { if (!b.hasAttribute('data-pd')) b.setAttribute('data-pd', at); continue; }
      // The writer made this paragraph, so it simply joins the next one again.
      if (DocTrack.bare(b)) { const n = DocTrack.next(b); if (n?.matches(this.LEAF)) for (const m of [z, s]) if (b.contains(m)) n.prepend(m); }
      DocTrack.join(b);
    }
    this.rest(after ? z : s, [s, z]);
  },

  /** The caret where a marker stands, and the markers gone. */
  rest(m, all) {
    if (!m.isConnected) m = all.find(x => x.isConnected);
    const b = m && this.up(m, this.LEAF);
    let o = null;
    if (b) o = DocTrack.offset(b, m.parentNode, [...m.parentNode.childNodes].indexOf(m));
    else if (m) { const r = document.createRange(); r.setStartBefore(m); r.collapse(true); const q = getSelection(); q.removeAllRanges(); q.addRange(r); }
    const near = new Set(all.map(x => x.isConnected && this.up(x, this.LEAF)).filter(Boolean));
    for (const x of all) x.remove();
    for (const x of near) { DocTrack.tidy(x); if (!x.childNodes.length || (DocTrack.bare(x) && !x.querySelector('br'))) x.append(document.createElement('br')); }
    if (b) this.caretAt(b, o); else this.keep();
  },

  /** Types some words, as if from the keyboard. */
  say(text) {
    if (this.page.track && !getSelection().isCollapsed) this.strike(getSelection().getRangeAt(0), true);
    this.note(); document.execCommand('insertText', false, text); this.reckon();
  },

  /** New words in place of some, for Replace and for blanks. False when it cannot. */
  swap(r, text) {
    const b = this.line(r.startContainer);
    if (!b || b !== this.line(r.endContainer)) return false;
    const nodes = DocTrack.pieces(b, DocTrack.offset(b, r.startContainer, r.startOffset), DocTrack.offset(b, r.endContainer, r.endOffset)), last = nodes[nodes.length - 1];
    if (!last) return false;
    const host = last.parentElement.closest('.ti'), mine = host && DocTrack.own(host), put = mine ? document.createDocumentFragment() : DocTrack.mark('ti', document);
    text.split('\n').forEach((t, i) => { if (i) put.append(document.createElement('br')); put.append(t); });
    last.after(put); DocTrack.gone(nodes); DocTrack.tidy(b);
    return true;
  },

  /** What the caret goes after: the thing itself, or its mark when it is the last thing in it. */
  past(node) { const t = node.closest('.ti'); return t && t.lastChild === node ? t : node; },

  /** Something just put in the page, as an addition. */
  mine(node) { if (this.page.track && !node.closest('.free')) DocTrack.added([node]); return node; },

  pasteFrom(d) {
    const html = d.getData('text/html'), text = d.getData('text/plain'), doc = document.implementation.createHTMLDocument('');
    if (!getSelection().isCollapsed) { this.reckon(); this.strike(getSelection().getRangeAt(0), true); }
    if (html && !this.here('pre')) doc.body.innerHTML = DocTrack.clear(DocHtml.clean(html));
    else if (/\n./.test(text.trim()) && !this.here('pre,td,th')) for (const t of text.replace(/\r/g, '').trim().split('\n')) { const p = doc.createElement('p'); p.textContent = t; if (!t) p.innerHTML = '<br>'; doc.body.append(p); }
    else { this.say(text); return this.commit(); }
    const one = doc.body.children.length === 1 && doc.body.firstElementChild;
    if (one && /^(P|H[1-3])$/.test(one.tagName)) { this.note(); document.execCommand('insertHTML', false, one.innerHTML); this.reckon(); } else this.putPaste([...doc.body.children]);
    this.commit();
  },

  /* ================= looking through them ================= */
  changes() { this.reckon(); return DocTrack.groups(this.el); },
  changeOf(m, all = this.changes()) { return all.findIndex(g => g.els.some(x => x.el === m)); },

  showChange(g) {
    const m = g.els[0].el;
    this.show(m);
    const r = document.createRange(); r.selectNodeContents(m.matches('hr') ? m.parentElement : m); if (m.matches('hr')) r.setStartBefore(m); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep();
    m.scrollIntoView({ block: 'center' });
  },

  stepChange(by) {
    const all = this.changes();
    if (!all.length) return toast('There are no changes to look at');
    const i = this.mark ? this.changeOf(this.mark, all) : -1;
    if (i >= 0) return this.showChange(all[(i + by + all.length) % all.length]);
    // From where the caret is, not always from the top.
    const at = this.range?.startContainer, F = Node.DOCUMENT_POSITION_FOLLOWING;
    const n = at ? all.findIndex(g => at.compareDocumentPosition(g.els[0].el) & F || g.els[0].el.contains(at)) : 0;
    this.showChange(all[by > 0 ? Math.max(0, n) : (Math.max(0, n) - 1 + all.length) % all.length]);
  },

  /** Accepts or rejects the one being looked at, and goes on to the next. */
  decide(yes) {
    const all = this.changes(), i = this.mark ? this.changeOf(this.mark, all) : -1;
    if (i < 0) return this.stepChange(1);
    this.decided(all[i].els, yes);
    const left = DocTrack.groups(this.el), next = left[i] || left[0];
    if (next) this.showChange(next); else toast('That was the last change');
    if (this.panel === 'track') this.openPanel('track');
  },

  async decideAll(yes) {
    const all = this.changes(), n = all.length;
    if (!n) return toast('There are no changes');
    this.decided(DocTrack.every(this.el), yes);
    if (this.panel === 'track') this.openPanel('track');
    toast(`${n} ${n === 1 ? 'change' : 'changes'} ${yes ? 'accepted' : 'rejected'}. Undo brings ${n === 1 ? 'it' : 'them'} back`);
  },

  decided(list, yes) {
    const box = this.up(list[0].el, this.LEAF), before = [...this.el.children].indexOf([...this.el.children].find(c => c.contains(list[0].el)));
    this.mark = null;
    DocTrack.settle(list, yes, this.el);
    if (!this.inside() || !this.here(this.LEAF)) {
      const to = box?.isConnected ? box : this.el.children[Math.min(Math.max(0, before), this.el.children.length - 1)];
      this.caretIn(to?.matches('table') ? to.querySelector('td,th') : to?.matches('hr,p.free') ? to.nextElementSibling || to.previousElementSibling || this.el : to || this.el);
    }
    this.commit();
  },

  setTrack(on) {
    this.reckon();
    this.page = { ...this.page, track: on || undefined };
    Editor.markDirty(); this.trackChip();
    if (this.panel === 'track') this.openPanel('track');
  },

  /** Under the page: that changes are being kept, and how many there are. */
  trackChip() {
    const o = $('#doc-track');
    if (!o) return;
    const n = DocTrack.has(this.el) ? DocTrack.groups(this.el).length : 0;
    o.hidden = !n && !this.page.track;
    o.classList.toggle('on', Boolean(this.page.track));
    o.textContent = n ? `${n} ${n === 1 ? 'change' : 'changes'}` : 'Tracking';
    o.setAttribute('aria-label', `${this.page.track ? 'Tracking changes' : 'Not tracking'}${n ? `, ${o.textContent} to look at` : ''}`);
    const c = $('#dt-count'); if (c) c.textContent = n ? `${n} to look at` : 'Nothing to look at yet';
  },

  trackPanel() {
    const n = DocTrack.groups(this.el).length, on = Boolean(this.page.track), off = n ? '' : ' disabled';
    const chip = (act, id, l, x = off) => `<button type="button" class="dp-chip" data-doc="${act}"${x}>${icon(id)}${l}</button>`;
    return `
      <div class="dp-two dt-top">
        <div><p class="dp-label">Track changes</p><div class="dp-seg">${[['', 'Off'], ['1', 'On']].map(([v, l]) => `<button type="button" class="${on === Boolean(v) ? 'on' : ''}" data-doc="tc-on" data-val="${v}" aria-pressed="${on === Boolean(v)}">${l}</button>`).join('')}</div></div>
        <div><p class="dp-label" id="dt-count">${n ? `${n} to look at` : 'Nothing to look at yet'}</p><div class="dp-seg"><button type="button" data-doc="tc-step" data-val="-1"${off}>Previous</button><button type="button" data-doc="tc-step" data-val="1"${off}>Next</button></div></div>
      </div>
      <div class="dp-row">${chip('tc-all', 'i-check', 'Accept all')}${chip('tc-none', 'i-close', 'Reject all')}</div>
      <p class="tiny dt-why">Words you add are underlined and words you delete stay, crossed out, until you decide. Colours, sizes, shapes, columns and page setup change straight away. The PDF always shows the finished words.</p>`;
  },

  /** What the bar says about the change being looked at. */
  changeBar(b) {
    const all = DocTrack.groups(this.el), g = all[all.findIndex(x => x.els.some(y => y.el === this.mark))];
    if (!g) return '';
    const text = g.text.replace(/\s+/g, ' ').trim(), what = text ? `\u201C${esc(text.slice(0, 80))}${text.length > 80 ? '\u2026' : ''}\u201D` : g.els[0].el.matches('hr') ? 'a line or page break' : g.els[0].el.matches('tr') ? 'a table row' : /^data/.test(g.els[0].k) ? 'a new paragraph' : 'a picture';
    const when = g.at && !Number.isNaN(Date.parse(g.at)) ? relativeTime(Date.parse(g.at)) : '';
    return `<span class="doc-say"><b class="is-${g.kind}">${esc(g.by || 'You')} ${g.kind === 'add' ? 'added' : 'deleted'}</b> ${what}${when ? ` <small>${esc(when)}</small>` : ''}</span>${b('tc-yes', 'Accept', 'i-check')}${b('tc-no', 'Reject', 'i-close')}<button type="button" class="etool" data-doc="tc-step" data-val="1" aria-label="Next change">${icon('i-down')}</button>`;
  },

  lightChange() {
    if (!window.Highlight || !CSS.highlights) return;
    const g = this.mark?.matches('.ti,.td,[data-pi],[data-pd]') && !this.mark.matches('.fn,.cm,.eq,.xr,.tb') && DocTrack.groups(this.el).find(x => x.els.some(y => y.el === this.mark));
    if (!g) return void CSS.highlights.delete('doc-change');
    CSS.highlights.set('doc-change', new Highlight(...g.els.filter(x => !/^data/.test(x.k) || x.el.matches('tr')).map(x => { const r = document.createRange(); r.selectNodeContents(x.el); return r; })));
  }
};
