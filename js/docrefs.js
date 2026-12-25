/* Fylunor — numbers that correct themselves.
 *
 * Two small things live in the text, each a span.xr that is picked and deleted
 * whole, like a footnote's number:
 *
 *   data-k="n" data-l="Figure" [data-id]   the number of a figure or a table.
 *        Counted from the top for each label, so moving a picture renumbers it.
 *   data-k="r" data-to="…" data-as="name|page"   a mention of one of those, or
 *        of a heading: "Figure 2", the heading's words, or the page it is on.
 *
 * What a mention says is always worked out from what it points at. When that
 * has gone, the last words stay and are marked, because blanking them would
 * quietly damage a sentence.
 *
 * A heading only carries data-id while something points at it. The ids are
 * shaped like Word's own bookmarks, so they go there and come back unchanged.
 */
const DocRefs = {
  WORDS: {
    fig: { en: 'Figure', hi: 'चित्र', te: 'చిత్రం' },
    tab: { en: 'Table', hi: 'तालिका', te: 'పట్టిక' },
    page: { en: 'page', hi: 'पृष्ठ', te: 'పేజీ' }
  },
  ID: /^[A-Za-z_]\w{0,39}$/,
  LABEL: /^[\p{L}\p{M}][\p{L}\p{M}. \u200C\u200D-]{0,29}$/u,
  AT: 'h1[data-id],h2[data-id],h3[data-id],.xr[data-k="n"]',

  /** The language most of the words are in. */
  lang(text) {
    const n = re => (String(text).match(re) || []).length, hi = n(/[\u0900-\u097F]/g), te = n(/[\u0C00-\u0C7F]/g), en = n(/[A-Za-z]/g);
    return Math.max(hi, te) > en ? (te > hi ? 'te' : 'hi') : 'en';
  },
  word(k, text) { return this.WORDS[k][this.lang(text)]; },
  newId() { return `_Ref${String(Math.floor(Math.random() * 9e8) + 1e8)}`; },

  number(label, doc = document) { const x = doc.createElement('span'); x.className = 'xr'; x.setAttribute('data-k', 'n'); x.setAttribute('data-l', label); x.textContent = `${label} 1`; return x; },
  link(to, as, text, doc = document) { const x = doc.createElement('span'); x.className = 'xr'; x.setAttribute('data-k', 'r'); x.setAttribute('data-to', to); x.setAttribute('data-as', as); x.textContent = text; return x; },

  /** One read from anywhere, or null when it does not say enough. */
  from(n, doc) {
    const g = k => (n.getAttribute(`data-${k}`) || '').trim(), text = n.textContent.replace(/\s+/g, ' ').trim().slice(0, 400);
    if (g('k') === 'n' && this.LABEL.test(g('l'))) { const x = this.number(g('l'), doc); if (this.ID.test(g('id'))) x.setAttribute('data-id', g('id')); return x; }
    if (g('k') === 's') return DocCite.from(n, doc);
    return g('k') === 'r' && this.ID.test(g('to')) && text ? this.link(g('to'), g('as') === 'page' ? 'page' : 'name', text, doc) : null;
  },

  /**
   * Every number and mention made right. `where` is id -> page, when known.
   * Returns how many mentions point at something that is no longer there.
   */
  sync(root, where = null) {
    const count = new Map(), at = new Map(), put = (n, t) => { if (n.textContent !== t) n.textContent = t; };
    for (const n of root.querySelectorAll(this.AT)) {
      const id = n.getAttribute('data-id'), gone = n.closest('.td'), have = at.get(id);
      // Copied, or a heading split in two: mentions stay with the first that says something.
      const empty = have && ((have.closest('.td') && !gone) || (have.tagName !== 'SPAN' && !DocHtml.headText(have) && (n.tagName === 'SPAN' || DocHtml.headText(n))));
      if (empty) { have.removeAttribute('data-id'); at.set(id, n); }
      else if (id && have) n.removeAttribute('data-id');
      else if (id) at.set(id, n);
      if (n.tagName !== 'SPAN' || gone) continue;
      const l = n.getAttribute('data-l'), i = (count.get(l) || 0) + 1;
      count.set(l, i); put(n, `${l} ${i}`);
    }
    let lost = 0; const heads = [];
    for (const n of root.querySelectorAll('.xr[data-k="r"]')) {
      const id = n.getAttribute('data-to'), t = at.get(id), ok = t && (!t.closest('.td') || n.closest('.td'));
      if (!ok) { if (!n.closest('.td')) lost++; if (!n.hasAttribute('data-lost')) n.setAttribute('data-lost', ''); continue; }
      n.removeAttribute('data-lost');
      if (n.getAttribute('data-as') === 'page') { if (where?.get(id)) put(n, String(where.get(id))); }
      else if (t.tagName === 'SPAN') put(n, t.textContent);
      else heads.push([n, t]);                             // once the numbers in them are right
    }
    for (const [n, t] of heads) { const w = this.says(t); if (w) put(n, w); }
    return lost;
  },
  /** A heading that mentions another heading leaves that out, or two that mention each other would never stop growing. */
  says(t) {
    if (t.tagName === 'SPAN') return t.textContent;
    const inner = [...t.querySelectorAll('.xr[data-as="name"]')], top = t.getRootNode();
    if (!inner.length) return DocHtml.headText(t);
    const c = t.cloneNode(true); [...c.querySelectorAll('.xr[data-as="name"]')].forEach((n, i) => { if (!top.querySelector(`.xr[data-k="n"][data-id="${CSS.escape(inner[i].getAttribute('data-to'))}"]`)) n.remove(); });
    return DocHtml.headText(c);
  },

  /** What can be pointed at, in the order it comes: [{ el, kind, name, more }]. */
  targets(root) {
    const out = [];
    for (const n of root.querySelectorAll('h1,h2,h3,.xr[data-k="n"]')) {
      if (n.closest('.td,.toc')) continue;
      if (n.tagName !== 'SPAN') { if (n.parentElement === root && !n.matches('.title') && DocHtml.headText(n)) out.push({ el: n, kind: 'head', level: +n.tagName[1], name: DocHtml.headText(n), more: '' }); continue; }
      const p = n.closest('p,h1,h2,h3,li,td,th'), c = p?.cloneNode(true); c?.querySelectorAll('.xr[data-k="n"],.fn,.td').forEach(x => x.remove());
      out.push({ el: n, kind: 'num', level: 0, name: n.textContent, more: (c?.textContent || '').replace(/^[\s.:–—-]+/, '').replace(/\s+/g, ' ').trim() });
    }
    return out;
  }
};
