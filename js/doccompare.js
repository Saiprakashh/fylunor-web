/* Fylunor — two documents made into one that shows what changed.
 *
 * The answer is a document with tracked changes: accept them all and it is the
 * newer one, reject them all and it is the older one. So a contract that came
 * back changed can be gone through change by change, whoever changed it and
 * whether or not they said so.
 *
 * Words, paragraphs, list points, table rows and pictures are compared.
 * Colours, sizes and page setup are not; the newer document's are used.
 */
const DocCompare = {
  WORD: /[\p{L}\p{N}\p{M}\u200C\u200D]+(?:(?<=\p{N})[.,:/](?=\p{N})\p{N}+)*|\s+|[^]/gu,

  merge(older, newer) {
    const d = document.implementation.createHTMLDocument(''), a = d.createElement('div'), b = d.createElement('div');
    a.innerHTML = DocTrack.clear(DocHtml.clean(older)); b.innerHTML = DocTrack.clear(DocHtml.clean(newer));
    for (const r of [a, b]) for (const c of r.querySelectorAll('span.cm')) c.replaceWith(...c.childNodes);
    a.normalize(); b.normalize();
    this.blocks(a, b);
    return b.innerHTML;
  },

  /** What a block says, letters and pictures, for telling whether two are the same. */
  key(n) { return `${n.tagName}.${n.className}|${this.say(n)}`; },
  say(n) {
    const c = n.cloneNode(true);
    for (const x of c.querySelectorAll('img')) x.replaceWith(`\uFFFC${(x.getAttribute('src') || '').length}`);
    for (const x of c.querySelectorAll('.shp,.eq,.fn')) x.replaceWith(`\uFFFC${x.getAttribute('data-m') || x.getAttribute('data-note') || x.getAttribute('data-t') || ''}${(x.getAttribute('data-d') || '').length}`);
    for (const x of c.querySelectorAll('br')) x.replaceWith('\n');
    for (const x of c.querySelectorAll('li,td,th,p,h1,h2,h3')) x.append('\u0001');
    return c.textContent.replace(/\u00A0/g, ' ').trim();
  },
  bag(n) { const m = new Map(); let c = 0; for (const w of this.say(n).toLowerCase().match(/[\p{L}\p{N}\p{M}]+|\uFFFC\S*/gu) || []) { m.set(w, (m.get(w) || 0) + 1); c++; } return { m, c }; },
  like(a, b) { if (!a.c || !b.c) return a.c === b.c ? .5 : 0; let n = 0; for (const [w, k] of a.m) n += Math.min(k, b.m.get(w) || 0); return 2 * n / (a.c + b.c); },

  /** The longest run of equals, in order: [[i, j]]. Ends that match are taken first. */
  same(a, b) {
    const out = [], tail = [];
    let s = 0, x = a.length, y = b.length;
    while (s < x && s < y && a[s] === b[s]) { out.push([s, s]); s++; }
    while (x > s && y > s && a[x - 1] === b[y - 1]) tail.unshift([--x, --y]);
    const n = x - s, m = y - s;
    if (n && m && n * m <= 6e6) {
      const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[s + i] === b[s + j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
      for (let i = 0, j = 0; i < n && j < m;) { if (a[s + i] === b[s + j]) { out.push([s + i, s + j]); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++; }
    } else if (n && m) {
      // Too long to weigh every pair: anything said once in each is a safe place to hold on to.
      const once = l => { const c = new Map(); l.forEach((k, i) => c.set(k, c.has(k) ? -1 : i)); return c; }, A = once(a.slice(s, x)), B = once(b.slice(s, y));
      let last = -1; for (const [k, i] of A) { const j = B.get(k); if (i >= 0 && j > last) { out.push([s + i, s + j]); last = j; } }
    }
    return out.concat(tail);
  },

  /** Blocks that were changed rather than replaced, matched up in order. */
  pair(a, b) {
    if (!a.length || !b.length || a.length * b.length > 40000) return [];
    const A = a.map(n => this.bag(n)), B = b.map(n => this.bag(n)), kind = n => /^(P|H[1-3]|BLOCKQUOTE)$/.test(n.tagName) ? 'text' : /^(UL|OL)$/.test(n.tagName) ? 'list' : `${n.tagName}${n.classList.contains('bx') ? '.bx' : ''}`;
    const w = (i, j) => { if (kind(a[i]) !== kind(b[j])) return 0; const s = this.like(A[i], B[j]); return s >= (kind(a[i]) === 'text' ? .42 : .25) ? s : 0; };
    const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), g = Array.from({ length: n }, (_, i) => Float32Array.from({ length: m }, (_, j) => w(i, j)));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = Math.max(t[i + 1][j], t[i][j + 1], g[i][j] ? g[i][j] + t[i + 1][j + 1] : 0);
    const out = [];
    for (let i = 0, j = 0; i < n && j < m;) { if (g[i][j] && Math.abs(t[i][j] - g[i][j] - t[i + 1][j + 1]) < 1e-4) { out.push([i, j]); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++; }
    return out;
  },

  SKIP: '.toc,p.free,table.free',
  blocks(oldBox, newBox) {
    const skip = n => n.matches(this.SKIP) || n.matches(DocHtml.MARKS), a = [...oldBox.children].filter(n => !skip(n) && /^(P|H[1-3]|BLOCKQUOTE|PRE|UL|OL|LI|TABLE|HR)$/.test(n.tagName)), b = [...newBox.children].filter(n => !skip(n) && /^(P|H[1-3]|BLOCKQUOTE|PRE|UL|OL|LI|TABLE|HR)$/.test(n.tagName));
    this.walk(a, b, n => this.key(n), (x, y) => this.pair(x, y), (o, n) => this.both(o, n), (gone, at) => {
      const list = DocTrack.stale(gone.map(n => this.shown(n)));
      if (at) at.before(...list); else newBox.append(...list);
    }, n => DocTrack.fresh([n]));
  },
  /** Code cannot carry marks, so deleted code is shown as ordinary lines. */
  shown(n) { if (n.tagName !== 'PRE') return n; const p = n.ownerDocument.createElement('p'); p.textContent = n.textContent; return p; },

  walk(a, b, key, pair, both, gone, fresh) {
    const meet = this.same(a.map(key), b.map(key)), ends = [...meet, [a.length, b.length]];
    let i = 0, j = 0;
    for (const [x, y] of ends) {
      const A = a.slice(i, x), B = b.slice(j, y);
      let p = 0, q = 0;
      for (const [u, v] of [...pair(A, B), [A.length, B.length]]) {
        if (u > p) gone(A.slice(p, u), B[q] || b[y] || null);
        for (const n of B.slice(q, v)) fresh(n);
        if (u < A.length) both(A[u], B[v]);
        p = u + 1; q = v + 1;
      }
      i = x + 1; j = y + 1;
    }
  },

  both(o, n) {
    if (/^(UL|OL)$/.test(n.tagName)) return this.blocks(o, n);
    if (n.tagName === 'TABLE') return this.table(o, n);
    if (/^(PRE|HR)$/.test(n.tagName)) return;
    this.words(o, n);
    if (n.tagName !== 'LI') return;
    const sub = x => [...x.children].find(c => /^(UL|OL)$/.test(c.tagName)), a = sub(o), b = sub(n);
    if (a && b) this.blocks(a, b); else if (b) DocTrack.fresh([b]); else if (a) n.append(...DocTrack.stale([a]));
  },

  table(o, n) {
    const rows = t => [...t.querySelectorAll('tr')].filter(r => r.closest('table') === t), cells = r => [...r.children];
    if (n.matches('.bx')) { const x = rows(o)[0]?.children[0], y = rows(n)[0]?.children[0]; if (x && y) this.blocks(x, y); return; }
    const A = rows(o), B = rows(n), wide = t => DocHtml.grid(t).cols;
    // With columns added or cells joined the rows no longer line up, so the whole table is shown twice.
    if (wide(o) !== wide(n) || [o, n].some(t => t.querySelector('[rowspan]'))) { n.before(...DocTrack.stale([o])); DocTrack.fresh([n]); return; }
    this.walk(A, B, r => cells(r).map(c => `${c.colSpan}${this.say(c)}`).join('\u0002'), (x, y) => {
      if (x.length * y.length > 40000) return [];
      const fit = this.pair(x, y); return fit.filter(([i, j]) => cells(x[i]).length === cells(y[j]).length);
    }, (x, y) => cells(y).forEach((c, k) => { const was = cells(x)[k]; if (c.querySelector('p,ul,ol,h1,h2,h3')) this.blocks(was, c); else this.words(was, c); }),
    (gone, at) => { const list = DocTrack.stale(gone.map(r => r.cloneNode(true))); if (at) at.before(...list); else (B[B.length - 1]?.parentElement || n).append(...list); }, r => DocTrack.fresh([r]));
  },

  /** One paragraph, word by word. The newer one is marked, with the deleted words put back in it. */
  words(o, n) {
    const read = b => {
      const f = DocTrack.flat(b), at = new Map(f.at.filter(p => p.n.nodeType === 1).map(p => [p.s, p.n.outerHTML])), out = [];
      let s = 0; for (const [w] of f.text.matchAll(this.WORD)) { out.push({ s, e: s + w.length, k: at.has(s) ? at.get(s) : w }); s += w.length; }
      return out;
    };
    const A = read(o), B = read(n), meet = this.same(A.map(w => w.k), B.map(w => w.k)), hunks = [];
    let i = 0, j = 0;
    for (const [x, y] of [...meet, [A.length, B.length]]) {
      if (x > i || y > j) {
        const at = l => (k, end) => end ? l[k - 1].e : l[k] ? l[k].s : l.length ? l[l.length - 1].e : 0, p = at(A), q = at(B);
        const h = [x > i ? p(i) : 0, x > i ? p(x, true) : 0, q(j), y > j ? q(y, true) : q(j)], last = hunks[hunks.length - 1];
        // One space the same between two changed words is not worth showing as unchanged.
        if (last && last[4] && x > i && y > j && last[1] > last[0] && last[3] > last[2]) { last[1] = h[1]; last[3] = h[3]; } else hunks.push(h);
      }
      const h = hunks[hunks.length - 1]; if (h) h[4] = x < A.length && A[x].k === ' ' && (x > i || y > j);
      i = x + 1; j = y + 1;
    }
    for (const [a0, a1, b0, b1] of hunks.reverse()) {
      if (b1 > b0) DocTrack.added(DocTrack.pieces(n, b0, b1));
      if (a1 <= a0) continue;
      const old = DocTrack.pieces(o, a0, a1); DocTrack.gone(old);
      const end = DocTrack.edge(o, old[old.length - 1], 1), hold = [];
      for (let c = DocTrack.edge(o, old[0], 0); c && c !== end; c = c.nextSibling) hold.push(c);
      const empty = !DocTrack.flat(n).text, to = DocTrack.cut(n, ...DocTrack.place(n, b0));
      for (const c of hold) n.insertBefore(c, to);
      if (empty) for (const x of [...n.children]) if (x.tagName === 'BR' && !hold.includes(x)) x.remove();
    }
    DocTrack.tidy(n);
  }
};
