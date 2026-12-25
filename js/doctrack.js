/* Fylunor — tracked changes in a document.
 *
 * Marks that live in the document itself, the way Word keeps them:
 *
 *   span.ti              words someone added
 *   span.td              words someone deleted, still there and crossed out
 *   p, h1…, li           data-pi / data-pd: the END of this paragraph was added
 *                        or deleted. Deleting it is what joins two paragraphs.
 *   tr, hr               data-pi / data-pd: all of it was added or deleted
 *
 * Each says when, and whose it was when it was not the writer's own.
 *
 * NOTHING BUT THE EDITOR AND WORD EVER SEES A MARK. Everything else (the PDF,
 * the text, word counts, contents, letters to many people) works on final(),
 * the document as it reads with every change accepted. A crossed-out price must
 * never reach a customer.
 *
 * No editor in here: js/editors/doctracks.js does the typing.
 */
const DocTrack = {
  IN: /class="t[id]"|\sdata-p[id]="/,
  LEAF: 'h1,h2,h3,p,blockquote,li',
  ATOM: 'img,.shp,.fn,.eq,.xr,.tb,br',

  has(root) { return Boolean(root.querySelector('.ti,.td,[data-pi],[data-pd]')); },
  when() { return `${new Date().toISOString().slice(0, 19)}Z`; },
  /** Who and when, from either way of writing it down. */
  said(el, k) { if (k === 'ti' || k === 'td') return { by: el.getAttribute('data-by') || '', at: el.getAttribute('data-at') || '' }; const [at = '', ...by] = (el.getAttribute(k) || '').split('|'); return { by: by.join('|'), at }; },
  mark(kind, doc, { by = '', at = this.when() } = {}) { const s = doc.createElement('span'); s.className = kind; if (by) s.setAttribute('data-by', by); s.setAttribute('data-at', at); return s; },
  own(el) { return !el.getAttribute('data-by'); },
  ownBlock(b, k) { return b.hasAttribute(k) && !this.said(b, k).by; },
  carry(from, to) { for (const k of ['data-pi', 'data-pd', 'data-bk']) if (from.hasAttribute(k)) to.setAttribute(k, from.getAttribute(k)); },
  /** A paragraph whose end can be tracked. One line of a table cell is part of the cell. */
  ends(b) { return b.matches(this.LEAF) && !b.closest('.toc,p.free') && (!b.closest('td,th') || Boolean(b.closest('.bx'))); },
  /** Nothing in it at all. A space counts: rejecting has to give that back too. */
  bare(n) { return !n.textContent.replace(/[\u200B\t\r\n]/g, '') && !n.querySelector('img,.shp,.fn,.eq,.xr,.tb,ul,ol,table'); },

  /* ================= the words of one paragraph ================= */
  /** Its letters in a row, with where each came from. A picture or an equation is one letter. */
  flat(block) {
    const at = [];
    let text = '';
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { if (c.length) { at.push({ n: c, s: text.length, len: c.length }); text += c.nodeValue; } }
        else if (c.nodeType !== 1 || /^(UL|OL|TABLE|P|H1|H2|H3|BLOCKQUOTE|PRE)$/.test(c.tagName)) continue;
        else if (c.matches(this.ATOM)) { at.push({ n: c, s: text.length, len: 1 }); text += c.tagName === 'BR' ? '\n' : '\uFFFC'; }
        else walk(c);
      }
    };
    walk(block);
    // The break a browser keeps so an empty end has a height is not a letter.
    if (at.length && at[at.length - 1].n.tagName === 'BR') { at.pop(); text = text.slice(0, -1); }
    return { text: text.replace(/\u00A0/g, ' '), at };
  },

  /** How far along the letters a place in the page is. */
  offset(block, node, off, flat = this.flat(block)) {
    const r = block.ownerDocument.createRange();
    try { r.setStart(node, off); } catch { return flat.text.length; }
    for (const p of flat.at) {
      if (p.n === node) return p.s + Math.min(off, p.len);
      const q = block.ownerDocument.createRange(); q.selectNode(p.n);
      if (q.compareBoundaryPoints(Range.START_TO_START, r) >= 0) return p.s;
    }
    return flat.text.length;
  },

  /** The place that many letters along: in the words before it, rather than after. */
  place(block, o, flat = this.flat(block)) {
    let last = null;
    for (const p of flat.at) { if (o <= p.s + p.len && (o > p.s || !last)) return this.spot(p, o - p.s); last = p; }
    return last ? this.spot(last, last.len) : [block, 0];
  },
  spot(p, o) { if (p.n.nodeType === 3) return [p.n, o]; const i = [...p.n.parentNode.childNodes].indexOf(p.n); return [p.n.parentNode, i + (o ? 1 : 0)]; },

  /** Opens `top` right down to a place, and gives what comes after the cut. */
  cut(top, node, off) {
    let after;
    if (node.nodeType === 3) after = off <= 0 ? node : off >= node.length ? node.nextSibling : node.splitText(off);
    else after = node.childNodes[off] || null;
    let host = node.nodeType === 3 ? node.parentNode : node;
    while (host !== top) {
      const up = host.parentNode;
      if (!after) after = host.nextSibling;
      else if (!after.previousSibling) after = host;
      else {
        const twin = host.cloneNode(false);
        while (after) { const n = after.nextSibling; twin.append(after); after = n; }
        host.after(twin); after = twin;
      }
      host = up;
    }
    return after;
  },

  /** The letters from a to b as whole pieces of their own. */
  pieces(block, a, b) {
    const out = [];
    for (const p of this.flat(block).at) {
      const s = Math.max(a, p.s), e = Math.min(b, p.s + p.len);
      if (e <= s) continue;
      let n = p.n;
      if (n.nodeType === 3) { if (e < p.s + p.len) n.splitText(e - p.s); if (s > p.s) n = n.splitText(s - p.s); }
      out.push(n);
    }
    return out;
  },

  /** Words marked as added. Typed inside a deletion or someone else's, they come out of it. */
  added(nodes, who) {
    for (const n of nodes) {
      const host = n.parentElement?.closest('.ti,.td');
      if (host && host.matches('.ti') && this.own(host) && !who?.by) continue;
      const m = this.mark('ti', n.ownerDocument, who);
      if (!host) { n.before(m); m.append(n); continue; }
      const outer = host.parentElement.closest('.ti') || host, up = outer.parentNode, i = [...n.parentNode.childNodes].indexOf(n);
      const end = this.cut(up, n.parentNode, i + 1), start = this.cut(up, n.parentNode, i);
      // Only this piece stands between the two cuts, still in copies of the marks.
      for (let c = start; c && c !== end;) { const next = c.nextSibling; m.append(c); c = next; }
      up.insertBefore(m, end);
      for (const x of m.querySelectorAll('.ti,.td')) x.replaceWith(...x.childNodes);
    }
  },

  /** Words marked as deleted. The writer's own additions simply go. */
  gone(nodes, who) {
    for (const n of nodes) {
      const host = n.parentElement?.closest('.ti,.td');
      if (host?.matches('.td')) continue;
      if (host && this.own(host) && !who?.by) { this.drop(n); continue; }
      const m = this.mark('td', n.ownerDocument, who);
      n.before(m); m.append(n);
    }
  },

  /** Takes a piece away with whatever it leaves empty. */
  drop(n) {
    let p = n.parentElement;
    n.remove();
    while (p && /^(SPAN|B|I|U|S|SUB|SUP|A)$/.test(p.tagName) && !p.matches('.eq,.shp,.fn,.xr,.tb') && !p.childNodes.length) { const up = p.parentElement; p.remove(); p = up; }
  },

  MARK: /[\p{M}\u200C\u200D]/u, JOIN: /[\u094D\u0C4D\u200D]/,
  /**
   * What someone just did to a paragraph, worked out from how it was before.
   * `c` is where the caret is now, which says WHICH of two equal letters went.
   * Gives where the caret belongs after, or null when nothing changed.
   */
  redline(block, was, c = null, after = false) {
    const A = this.flat(was), B = this.flat(block), a = A.text, b = B.text;
    if (a === b) return null;
    let q = c === null ? -1 : b.length - c;
    if (q < 0 || q > a.length || a.slice(a.length - q) !== b.slice(b.length - q)) {
      q = 0; const most = Math.min(a.length, b.length);
      let p0 = 0; while (p0 < most && a[p0] === b[p0]) p0++;
      while (q < most - p0 && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
    }
    let p = 0; const most = Math.min(a.length, b.length) - q;
    while (p < most && a[p] === b[p]) p++;
    // A letter of Hindi or Telugu is never cut from the signs written on it.
    const split = (s, i) => i > 0 && i < s.length && (this.MARK.test(s[i]) || this.JOIN.test(s[i - 1]) || /[\uDC00-\uDFFF]/.test(s[i]));
    while (p > 0 && (split(a, p) || split(b, p))) p--;
    while (q > 0 && (split(a, a.length - q) || split(b, b.length - q))) q--;

    this.added(this.pieces(block, p, b.length - q));
    const old = this.pieces(was, p, a.length - q);
    this.gone(old);
    const kept = old.filter(n => was.contains(n));
    let long = 0;
    if (kept.length) {
      // The deleted words, with the bold and colours they had.
      const end = this.edge(was, kept[kept.length - 1], 1), start = this.edge(was, kept[0], 0), hold = [];
      for (let n = start; n && n !== end; n = n.nextSibling) hold.push(n);
      const to = this.cut(block, ...this.place(block, p));
      for (const n of hold) block.insertBefore(n, to);
      long = kept.reduce((s, n) => s + (n.nodeType === 3 ? n.length : 1), 0);
      const tail = block.lastChild; if (tail?.nodeName === 'BR' && b === '' && tail !== hold[hold.length - 1]) tail.remove();
    }
    this.tidy(block);
    if (c === null) return 0;
    return c <= p ? (after ? c + long : c) : c + long;
  },
  edge(top, n, end) { return this.cut(top, n.parentNode, [...n.parentNode.childNodes].indexOf(n) + end); },

  /** Marks side by side that say the same thing become one. */
  tidy(block) {
    for (const m of [...block.querySelectorAll('.ti,.td')]) {
      if (![...m.childNodes].some(n => n.nodeType !== 3 || n.length)) { m.remove(); continue; }
      const p = m.previousSibling;
      if (p?.nodeType === 1 && p.className === m.className && this.own(p) === this.own(m) && p.getAttribute('data-by') === m.getAttribute('data-by') && /^t[id]$/.test(m.className)) { p.append(...m.childNodes); m.remove(); }
    }
    for (const t of [...block.childNodes]) if (t.nodeType === 3 && !t.length) t.remove();
    for (const m of block.querySelectorAll('.ti,.td')) m.normalize();
  },

  /** Everything in some blocks marked as added, for what is pasted or put in. */
  fresh(nodes) {
    const at = this.when();
    for (const n of nodes) {
      for (const x of [n, ...n.querySelectorAll('*')]) {
        if (x.closest('.toc,pre')) continue;
        if ((x.tagName === 'HR' && !x.matches(DocHtml.MARKS)) || (x.tagName === 'TR' && !x.closest('.bx'))) x.setAttribute('data-pi', at);
        else if (x.matches(this.LEAF) && !x.closest('p.free,td,th')) x.setAttribute('data-pi', at);
      }
      const words = [], w = n.ownerDocument.createTreeWalker(n, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) if (t.nodeValue.trim() && !t.parentElement.closest('.toc,pre,.eq,.shp,.fn,.xr,.tb,tr')) words.push(t);
      for (const x of n.querySelectorAll('img,.shp,.fn,.eq,.xr,.tb')) if (!x.closest('.free,.toc,pre,tr') && !x.parentElement.closest('.shp,.eq')) words.push(x);
      this.added(words, { at });
    }
    return nodes;
  },

  /** The same the other way: everything in some blocks marked as deleted. */
  stale(nodes) {
    const at = this.when();
    for (const n of nodes) {
      const doc = n.ownerDocument, words = [], w = doc.createTreeWalker(n, NodeFilter.SHOW_TEXT);
      for (const x of [n, ...n.querySelectorAll('*')]) {
        if (x.closest('.toc,pre')) continue;
        if (x.tagName === 'HR' || (x.tagName === 'TR' && !x.closest('.bx'))) x.setAttribute('data-pd', at);
        else if (x.matches(this.LEAF) && !x.closest('p.free,td,th')) x.setAttribute('data-pd', at);
        x.removeAttribute('data-id');
      }
      for (let t = w.nextNode(); t; t = w.nextNode()) if (t.length && t.parentElement.closest(this.LEAF) && !t.parentElement.closest('.toc,pre,.eq,.shp,.fn,.xr,.tb,tr')) words.push(t);
      for (const x of n.querySelectorAll('img,.shp,.fn,.eq,.xr,.tb')) if (!x.closest('.free,.toc,pre,tr') && !x.parentElement.closest('.shp,.eq')) words.push(x);
      this.gone(words, { at });
    }
    return nodes;
  },

  /* ================= accepting and rejecting ================= */
  /** The paragraph that would follow on if this one's end went. */
  next(b) {
    const first = n => { while (n && /^(UL|OL)$/.test(n.tagName) && !n.matches('.toc')) n = n.firstElementChild; return n; };
    if (b.tagName === 'LI') { const sub = [...b.children].find(c => /^(UL|OL)$/.test(c.tagName)); if (sub) return first(sub); }
    for (let n = b; n; n = n.parentElement) {
      let s = n.nextElementSibling;
      while (s?.matches('p.free,table.free')) s = s.nextElementSibling;
      if (s) return first(s);
      if (!n.parentElement?.matches('li,ul,ol')) return null;
    }
    return null;
  },

  /** Two paragraphs become one. What is left keeps the end of the second. */
  join(a) {
    const b = this.next(a), text = b?.matches(this.LEAF) && !b.closest('.toc') ? b : null;
    for (const k of ['data-pi', 'data-pd']) a.removeAttribute(k);
    // What is pointed at stays pointed at, whichever half it was.
    const id = x => /^H[1-3]$/.test(x?.tagName) && x.getAttribute('data-id'), give = (x, y) => { if (id(x) && /^H[1-3]$/.test(y?.tagName) && !id(y)) y.setAttribute('data-id', id(x)); };
    if (this.bare(a)) {
      give(a, b);
      if (a.nextElementSibling || a.previousElementSibling || a.tagName === 'LI') this.away(a);
      return b;
    }
    if (!text) return a;
    if (a.lastChild?.nodeName === 'BR') a.lastChild.remove();
    this.carry(b, a); give(b, a);
    const subs = [...b.children].filter(c => /^(UL|OL)$/.test(c.tagName)), sub = [...a.children].find(c => /^(UL|OL)$/.test(c.tagName));
    const words = [...b.childNodes].filter(n => !subs.includes(n));
    if (words[words.length - 1]?.nodeName === 'BR') words.pop();
    if (sub) sub.before(...words); else a.append(...words);
    if (subs.length && b.tagName === 'LI') { if (a.tagName === 'LI' && !sub) a.append(...subs); else b.replaceWith(...subs.flatMap(s => [...s.children])); }
    if (b.isConnected || b.parentNode) this.away(b);
    if (!a.childNodes.length) a.append(a.ownerDocument.createElement('br'));
    a.normalize();
    return a;
  },

  /** Takes a block out, and a list that has nothing left in it. */
  away(b) { const p = b.parentElement; b.remove(); if (p && /^(UL|OL)$/.test(p.tagName) && !p.children.length) this.away(p); },

  dropRow(tr) {
    const table = tr.closest('table'), g = DocHtml.grid(table), r = g.trs.indexOf(tr);
    if (g.rows < 2) return void table.remove();
    DocHtml.dropRows(g, r, 1);
  },

  /**
   * Settles some changes. `list` is [{ el, k }], k being ti, td, data-pi or data-pd.
   * Words first, then rows and lines, then the ends of paragraphs from the last
   * one back, so that joining one never pulls the next from under it.
   */
  settle(list, yes, root = null) {
    const boxes = new Set(), box = n => n.closest('h1,h2,h3,p,blockquote,li,td,th');
    for (const { el, k } of list) if (k === 'ti' || k === 'td') {
      const b = box(el); if (b) boxes.add(b);
      if (!el.parentNode) continue;
      if ((k === 'ti') === yes) el.replaceWith(...el.childNodes); else this.drop(el);
    }
    for (const b of boxes) { b.normalize(); if (!b.childNodes.length || (b.tagName !== 'LI' && this.bare(b) && !b.querySelector('br'))) b.append(b.ownerDocument.createElement('br')); else if (b.tagName === 'LI' && /^(UL|OL)$/.test(b.firstChild?.nodeName || '')) b.prepend(b.ownerDocument.createElement('br')); }
    const ends = [];
    for (const { el, k } of list) if (/^data/.test(k)) {
      if (!el.parentNode) continue;
      const stays = (k === 'data-pi') === yes;
      if (stays) el.removeAttribute(k);
      else if (el.tagName === 'TR') this.dropRow(el);
      else if (el.tagName === 'HR') el.remove();
      else ends.push(el);
    }
    for (const el of ends.reverse()) if (el.parentNode) this.join(el);
    if (root && !root.firstElementChild) root.innerHTML = '<p><br></p>';
  },

  every(root) {
    return [...root.querySelectorAll('.ti,.td,[data-pi],[data-pd]')].flatMap(el => ['ti', 'td'].filter(k => el.classList.contains(k)).concat(['data-pi', 'data-pd'].filter(k => el.hasAttribute(k))).map(k => ({ el, k })));
  },

  /** The document as it reads with every change accepted. */
  final(root) { if (this.has(root)) this.settle(this.every(root), true, root); return root; },
  clear(html) {
    if (!this.IN.test(html)) return html;
    const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html;
    return this.final(d.body).innerHTML;
  },

  /**
   * The changes as a person counts them: words added across two paragraphs are
   * one change, not four. [{ kind, by, at, els: [{ el, k }], text }]
   */
  groups(root) {
    const out = [];
    let cur = null;
    const add = (el, k, text = '') => {
      const kind = /i$/.test(k) ? 'add' : 'del', { by, at } = this.said(el, k);
      if (!cur || cur.kind !== kind || cur.by !== by) out.push(cur = { kind, by, at, els: [], text: '' });
      if (!cur.els.some(x => x.el === el && x.k === k)) cur.els.push({ el, k });
      cur.text += text;
    };
    const end = b => { const k = b.hasAttribute('data-pd') ? 'data-pd' : b.hasAttribute('data-pi') ? 'data-pi' : ''; if (k) add(b, k, ' '); else cur = null; };
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3 || (c.nodeType === 1 && c.matches(this.ATOM))) {
          if (c.nodeType === 3 && (!c.length || (!c.nodeValue.trim() && !c.parentElement.closest('p,h1,h2,h3,blockquote,li,td,th')))) continue;
          if (c.nodeName === 'BR' && !c.parentElement.closest('.ti,.td')) continue;
          const m = c.parentElement.closest('.ti,.td');
          if (m) add(m, m.classList.contains('td') ? 'td' : 'ti', c.nodeType === 3 ? c.nodeValue : c.matches('.eq') ? c.getAttribute('data-m') : ' '); else cur = null;
          continue;
        }
        if (c.nodeType !== 1 || c.matches('.toc,p.free')) continue;
        if (c.matches('tr,hr')) {
          const k = c.hasAttribute('data-pd') ? 'data-pd' : c.hasAttribute('data-pi') ? 'data-pi' : '';
          if (k) { add(c, k, c.tagName === 'TR' ? `${c.innerText || c.textContent} ` : ' '); continue; }
          cur = null; if (c.tagName === 'HR') continue;
        }
        if (c.matches('td,th')) cur = null;
        const li = c.tagName === 'LI' && [...c.children].filter(x => /^(UL|OL)$/.test(x.tagName));
        if (li && li.length) { const own = { childNodes: [...c.childNodes].filter(x => !li.includes(x)) }; walk(own); end(c); walk({ childNodes: li }); }
        else { walk(c); if (this.ends(c)) end(c); else if (c.matches('td,th,pre')) cur = null; }
      }
    };
    walk(root);
    return out;
  },

  /* ================= Word ================= */
  /** The opening of a w:ins or w:del. Every one needs a number of its own. */
  open(tag, ctx, { by, at }) {
    ctx.marks = (ctx.marks || 9000) + 1;
    return `<w:${tag} w:id="${ctx.marks}" w:author="${Office.x(by || 'Author')}"${/^\d{4}-\d\d-\d\dT[\d:]{8}Z?$/.test(at) ? ` w:date="${at}"` : ''}`;
  },
  wrapRuns(node, ctx, xml) {
    if (!xml) return '';
    const del = node.classList.contains('td'), tag = del ? 'del' : 'ins';
    if (del) xml = xml.replace(/<(\/?)w:t(?=[ >])/g, '<$1w:delText').replace(/<(\/?)w:instrText(?=[ >])/g, '<$1w:delInstrText');
    // Word wants the mark inside a link, not round it.
    const go = () => `${this.open(tag, ctx, this.said(node, del ? 'td' : 'ti'))}>`, shut = `</w:${tag}>`;
    return (go() + xml.replace(/<w:hyperlink[^>]*>/g, m => shut + m + go()).replace(/<\/w:hyperlink>/g, m => shut + m + go()) + shut).replace(new RegExp(`<w:${tag} [^>]*>${shut}`, 'g'), '');
  },
  /** For a paragraph's end or a table's row. */
  wordMark(node, ctx) {
    return [['data-pi', 'ins'], ['data-pd', 'del']].filter(([k]) => node.hasAttribute?.(k)).map(([k, t]) => `${this.open(t, ctx, this.said(node, k))}/>`).join('');
  }
};
