/* Fylunor — sideways pages, numbered captions and mentions in the editor.
 *
 * Part of js/editors/doc.js, which takes DocNumberTools in as its own. What the
 * numbers say is worked out in js/docrefs.js; this puts them in and keeps the
 * ones on the screen right.
 */
const DocNumberTools = {
  /* ================= sideways pages =================
     Marked where they start and end, like two columns. A phone cannot show a
     page wider than itself, so the page says where they are and the preview
     shows them. */
  inTurn() {
    const s = getSelection(), node = this.pic || this.shp || (this.inside() ? s.focusNode : this.range?.startContainer);
    for (let n = node && [...this.el.children].find(c => c.contains(node)); n; n = n.previousElementSibling) if (n.matches('hr.turn,hr.back')) return n.classList.contains('turn') ? n : null;
    return null;
  },

  turnPage() {
    const start = this.inTurn(), land = this.page.orient === 'landscape', mark = c => { const h = document.createElement('hr'); h.className = c; return h; };
    if (start) {
      for (let n = start.nextElementSibling; n; n = n.nextElementSibling) if (n.matches('hr.turn,hr.back')) { if (n.classList.contains('back')) n.remove(); break; }
      start.remove();
      return toast(land ? 'Back to sideways, like the rest' : 'Back to upright, like the rest');
    }
    const thing = this.pic || this.shp, r = this.range, holds = c => c.matches('table') || c.querySelector('img,.shp'), line = () => { const p = document.createElement('p'); p.innerHTML = '<br>'; return p; };
    let picked = [...this.el.children].filter(c => thing ? c.contains(thing) : r.intersectsNode(c)), fresh = null;
    if (!picked.length) return;
    if (!thing && r.collapsed && !holds(picked[0])) {      // among words: a new page of its own, after them
      const c = picked[0];
      if (c.tagName === 'P' && !c.textContent.trim()) fresh = c;
      else { fresh = line(); c.after(fresh); if (this.page.track) DocTrack.fresh([fresh]); }
      picked = [fresh];
    }
    // A caption goes with what it is about, and a loose shape with the line it hangs on.
    let a = picked[0], z = picked[picked.length - 1];
    if (z.matches('p.free') && z.nextElementSibling) z = z.nextElementSibling;
    if (z.nextElementSibling?.matches('p.caption')) z = z.nextElementSibling;
    if (a.tagName === 'TABLE' && a.previousElementSibling?.matches('p.caption')) a = a.previousElementSibling;
    while (a.previousElementSibling?.matches('.free')) a = a.previousElementSibling;
    const end = mark('back');
    a.before(mark('turn')); z.after(end);
    if (!end.nextElementSibling) end.after(line());
    if (fresh) this.caretIn(fresh);
    toast(fresh ? `This part is on ${land ? 'an upright' : 'a sideways'} page. Write here, or put a table in` : `That is on ${land ? 'an upright' : 'a sideways'} page of its own now. Preview shows it`);
  },

  /* ================= numbered captions ================= */
  /** What a caption would be about here: { at, over } — `over` puts it above, as is usual for a table. */
  captionHost() {
    const thing = this.pic || this.shp;
    if (thing) return thing.closest('.free') ? { free: true } : { at: thing };
    const own = this.here('p.caption'); if (own) return { own };
    const table = this.here('table'); if (table) return table.matches('.free') ? { free: true } : { at: table, over: !table.matches('.bx') };
    const top = this.inside() && [...this.el.children].find(c => c.contains(getSelection().focusNode));
    for (const c of [top, top?.previousElementSibling]) {
      if (!c || c.matches('.free')) continue;
      if (c.tagName === 'TABLE') return { at: c, over: !c.matches('.bx') };
      const x = c.tagName === 'P' && c.querySelector('img,.shp'); if (x) return { at: x };
    }
    return null;
  },

  /** The caption of a picture, a chart, a box or a table, made if there is none. */
  captionOf({ at, over = false }) {
    const make = () => { const c = document.createElement('p'); c.className = 'caption'; c.innerHTML = '<br>'; if (this.page.track) DocTrack.fresh([c]); return c; };
    if (at.tagName === 'TABLE') {
      const near = over ? at.previousElementSibling : at.nextElementSibling;
      if (near?.matches('p.caption')) return near;
      const c = make(); if (over) { c.style.marginBottom = '4pt'; at.before(c); } else at.after(c);
      return c;
    }
    if (this.up(at, 'li')) return void toast('Something in a list cannot have a caption');
    let p = this.up(at, 'p'); const cell = this.up(at, 'td,th');
    if (!p && cell) { p = document.createElement('p'); p.append(...cell.childNodes); cell.append(p); }
    if (!p) return null;
    if (p.nextElementSibling?.matches('p.caption')) return p.nextElementSibling;
    const c = make(); c.style.textAlign = p.style.textAlign; p.style.marginBottom = '4pt'; p.after(c);
    return c;
  },

  numberCaption() {
    const h = this.captionHost();
    if (!h) return toast('Tap a picture, a chart or a table first. The caption goes with it');
    if (h.free) return toast('This one is laid over the page. Put it in line first, under Place');
    const c = h.own || this.captionOf(h); if (!c) return;
    const have = c.querySelector('.xr[data-k="n"]');
    this.pic = null; this.shp = null; this.write();
    if (have && !have.closest('.td')) { this.caretIn(c, true); return toast('This caption already has its number'); }
    const kind = h.at?.matches('table:not(.bx)') || (h.own && c.nextElementSibling?.matches('table:not(.bx)')) ? 'tab' : 'fig';
    const x = DocRefs.number(this.labelFor(kind)), dot = document.createTextNode('.\u00A0');       // a plain space at the end is dropped when typing goes on
    if (c.childNodes.length === 1 && c.firstChild.nodeName === 'BR') c.innerHTML = '';
    c.prepend(x, dot);
    if (this.page.track) DocTrack.added([x, dot]);
    this.syncRefs(); this.caretIn(c, true);
    c.scrollIntoView({ block: 'nearest' });
    this.commit();
  },

  /** The word this document already uses, or the one in its language. */
  labelFor(kind) {
    const isTab = l => Object.values(DocRefs.WORDS.tab).includes(l);
    const used = [...this.el.querySelectorAll('.xr[data-k="n"]')].map(n => n.dataset.l).filter(l => isTab(l) === (kind === 'tab'));
    return used.pop() || DocRefs.word(kind, this.el.textContent);
  },

  /* ================= mentions ================= */
  async mention(old = null) {
    this.focus(); this.closePanel();
    if (this.here('pre')) return toast('A mention cannot go inside code');
    const range = this.range.cloneRange(), got = await MentionSheet.open(this.el, old);
    if (!got || !this.el?.contains(got.el)) return;
    const id = got.el.dataset.id ||= DocRefs.newId();
    if (old && this.el.contains(old)) { old.dataset.to = id; old.dataset.as = got.as; this.syncRefs(); this.mark = old; return this.commit(); }
    this.putMark(range, said => {
      const word = DocRefs.word('page', this.el.textContent), x = DocRefs.link(id, got.as, DocRefs.says(got.el));
      if (got.as === 'page') x.textContent = String(this.pagesAt?.get(id) || 1);
      return { x, lead: got.as === 'page' && !new RegExp(`${word}\\s*$`, 'i').test(said) ? `${word} ` : '' };
    });
    this.commit();
  },

  /** A mark put where the cursor was, with a space before it if it needs one, and the cursor after it. */
  putMark(range, make) {
    range.collapse(false); this.write(range);
    const at = getSelection().getRangeAt(0), out = this.up(at.startContainer, '.eq,.fn,.shp,.xr,.tb');
    if (out) { at.setStartAfter(out); at.collapse(true); }
    const box = this.up(at.startContainer, this.LEAF), before = document.createRange();
    let said = '';
    if (box) { before.selectNodeContents(box); before.setEnd(at.startContainer, at.startOffset); said = before.toString(); }
    const { x, lead: word = '' } = make(said), lead = document.createTextNode((said && !/[\s(\[“"'‘\u00A0]$/.test(said) ? ' ' : '') + word);
    at.insertNode(x); if (lead.length) x.before(lead);
    if (this.page.track) DocTrack.added(lead.length ? [lead, x] : [x]);
    const past = this.past(x);
    for (const n of [past.nextSibling]) { if (n?.nodeType === 3 && !n.length) n.remove(); }
    if (past.nextSibling?.nodeName === 'BR' && past.nextSibling === past.parentElement.lastChild) past.nextSibling.remove();
    const s = getSelection(), after = document.createRange(); after.setStartAfter(past); after.collapse(true);
    s.removeAllRanges(); s.addRange(after); this.keep();
    this.syncRefs();
    return x;
  },

  /** Numbers and mentions on the screen. Pages come a moment later, from the PDF's own layout. */
  syncRefs() {
    DocRefs.sync(this.el, this.pagesAt); DocCite.sync(this.el, this.page);
    for (const o of this.el.querySelectorAll('ol.refs')) if (o.contentEditable !== 'false') o.contentEditable = 'false';
    for (const n of this.el.querySelectorAll('.xr')) if (n.contentEditable !== 'false') n.contentEditable = 'false';
  },

  refTarget(m) { return this.el.querySelector(`[data-id="${CSS.escape(m.dataset.to)}"]`); },

  refBar(b) {
    const m = this.mark, say = t => `<span class="doc-say">${esc(t)}</span>`;
    if (m.dataset.k === 's') return this.sourceBar(b);
    if (m.dataset.k === 'n') {
      const l = DocRefs.lang(this.el.textContent);
      return `${say(m.textContent)}${['fig', 'tab'].map(k => DocRefs.WORDS[k][l]).filter(w => w !== m.dataset.l).map(w => b('xr-label', w, '', w)).join('')}${b('mark-del', 'Remove number', 'i-erase')}`;
    }
    if (m.hasAttribute('data-lost')) return `${say('What this pointed at is gone')}${b('xr-pick', 'Choose again', 'i-write')}${b('mark-del', 'Remove', 'i-erase')}`;
    const t = this.refTarget(m);
    return `${say(DocRefs.says(t))}${b('xr-go', 'Go there', 'i-chev')}${m.dataset.as === 'page' ? b('xr-as', 'Show its name', '', 'name') : b('xr-as', 'Show its page', '', 'page')}${b('xr-pick', 'Change', 'i-write')}${b('mark-del', 'Remove', 'i-erase')}`;
  },

  refAct(what, val) {
    const m = this.mark; if (!m) return;
    if (what === 'xr-pick') return this.mention(m);
    if (what === 'xr-go') { const t = this.refTarget(m); if (t) { this.mark = null; const p = this.up(t, this.LEAF) || t; this.caretIn(p, true); p.scrollIntoView({ block: 'center' }); } return this.refresh(); }
    if (what === 'xr-label') m.dataset.l = val;
    if (what === 'xr-as') { m.dataset.as = val; if (val === 'page') m.textContent = String(this.pagesAt?.get(m.dataset.to) || 1); }
    this.syncRefs(); this.mark = m; this.commit();
  }
};

/* ================= what to point at ================= */
const MentionSheet = {
  as: 'name',
  open(root, old = null) {
    return new Promise(done => {
      const all = DocRefs.targets(root), here = old?.dataset.to;
      let as = old ? old.dataset.as : this.as;
      const nums = all.filter(t => t.kind === 'num'), heads = all.filter(t => t.kind === 'head');
      const row = t => `<div><button type="button" data-t="${all.indexOf(t)}"${here && t.el.dataset.id === here ? ' aria-current="true"' : ''}${t.level > 1 ? ` style="padding-left:${14 + 14 * (t.level - 1)}px"` : ''}><b>${esc(t.name)}</b>${t.more ? `<span>${esc(t.more.slice(0, 120))}</span>` : ''}</button></div>`;
      Sheet.open(`
        <h2 id="sheet-title">Point to something</h2>
        <p class="sheet-sub">${all.length ? 'It corrects itself when things move, and a tap on it in the PDF goes there.' : 'There is nothing to point at yet.'}</p>
        ${all.length ? `<div class="dp-seg" role="group" aria-label="What to write" style="margin-top:var(--s3)">${[['name', 'Its name'], ['page', 'Its page']].map(([v, l]) => `<button type="button" data-as="${v}" class="${as === v ? 'on' : ''}" aria-pressed="${as === v}">${l}</button>`).join('')}</div>
        ${nums.length ? `<p class="dp-label">Figures and tables</p><div class="qt-list mt-list">${nums.map(row).join('')}</div>` : ''}
        ${heads.length ? `<p class="dp-label">Headings</p><div class="qt-list mt-list">${heads.map(row).join('')}</div>` : ''}`
        : `<p style="margin-top:var(--s3)">Give a picture, a chart or a table a numbered caption, or make a line a heading. Then it is listed here.</p><button type="button" class="btn btn-primary" id="mt-ok" style="width:100%;margin-top:var(--s4)">OK</button>`}`);
      $('#mt-ok')?.addEventListener('click', () => { Sheet.close(); done(null); });
      for (const b of $$('.sheet [data-as]')) b.addEventListener('click', () => { as = b.dataset.as; for (const o of $$('.sheet [data-as]')) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); } });
      for (const b of $$('.mt-list [data-t]')) b.addEventListener('click', () => { this.as = as; Sheet.close(); done({ el: all[b.dataset.t].el, as }); });
    });
  }
};
