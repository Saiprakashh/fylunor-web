/* Fylunor — mentions of sources, and their list, in the editor.
 *
 * Part of js/editors/doc.js, which takes DocSourceTools in as its own. How a
 * source is written is worked out in js/doccite.js; this asks for what is known
 * about it, puts the mention in, and adds the list at the end the first time.
 */
const DocSourceTools = {
  citeStyle() { return DocCite.style(this.el, this.page); },
  sourceOf(id) { return DocCite.sources(this.el).get(id)?.s; },

  async addSource() {
    this.focus(); this.closePanel();
    if (this.here('pre')) return toast('A source cannot be mentioned inside code');
    const range = this.range.cloneRange(), got = await SourceSheet.open(this);
    if (!got || !this.el) return;
    const first = !this.el.querySelector(DocCite.HERE);
    this.changeSource(got.id, got.s);
    const x = this.putMark(range, () => ({ x: DocCite.make(got.id, got.s) }));
    if (first && !this.el.querySelector('ol.refs')) { this.addList(); toast('Added. The list of sources is at the end, and fills itself'); }
    this.mark = x; this.commit();
  },

  /** The same source everywhere it is mentioned. */
  changeSource(id, s) { const j = JSON.stringify(s); for (const n of this.el.querySelectorAll('[data-s]')) if (n.getAttribute('data-to') === id) n.setAttribute('data-s', j); },

  heading(st) { const l = DocRefs.lang(this.el.textContent); return l === 'en' && st === 'mla' ? 'Works Cited' : DocCite.HEAD[l]; },
  addList() {
    const level = ['h1', 'h2', 'h3'].find(t => this.el.querySelector(`${t}:not(.title)`)) || 'h1', h = document.createElement(level), o = document.createElement('ol'), end = document.createElement('p');
    h.textContent = this.heading(this.citeStyle()); o.className = 'toc refs'; end.innerHTML = '<br>';
    this.el.append(h, o, end);
    if (this.page.track) DocTrack.fresh([h]);
    return o;
  },

  /* ================= the bar over a mention ================= */
  sourceBar(b) {
    const m = this.mark, s = this.sourceOf(m.dataset.to), st = this.citeStyle(), now = m.dataset.w || '', p = m.dataset.p || ''; if (!s) return b('mark-del', 'Remove', 'i-erase');
    const x = DocCite.order(DocCite.sources(this.el), st).find(e => e.id === m.dataset.to)?.x, say = w => DocCite.said(s, st, { p, w }, x).join('');
    const seen = new Set([say(now)]), other = ['', 'in', 'y'].filter(w => w !== now).map(w => [w, say(w)]).filter(([, t]) => !seen.has(t) && seen.add(t));
    return `<span class="doc-say">${esc(s.t || DocCite.label(s, st))}</span>${b('sc-page', p ? 'Change page' : 'Add page', 'i-hash')}${other.map(([w, t]) => b('sc-form', esc(t.length > 34 ? `${t.slice(0, 32)}…` : t), '', w)).join('')}${b('sc-edit', 'Edit', 'i-write')}${b('mark-del', 'Remove', 'i-erase')}`;
  },

  /* ================= the bar over the list ================= */
  listed() { const li = this.toc?.children[this.tocAt]; return li?.dataset.to ? li : null; },
  listBar(b) {
    const li = this.listed(), used = li && this.el.querySelector(`${DocCite.HERE}[data-to="${CSS.escape(li.dataset.to)}"]`);
    return `${b('sc-style', `Style: ${DocCite.STYLES[this.citeStyle()].label}`, 'i-book')}${li ? `${b('sc-edit', 'Edit', 'i-write')}${used ? b('sc-go', 'Go to mention', 'i-chev') : b('sc-out', 'Take out', 'i-minus')}` : ''}${b('sc-add', 'Add', 'i-plus')}${b('sc-list-del', 'Remove list', 'i-erase')}`;
  },

  async sourceAct(what, val) {
    const m = this.mark, list = this.toc, at = this.tocAt, li = this.listed(), id = m?.dataset.to || li?.dataset.to;
    const back = () => { if (!this.el) return; this.syncRefs(); if (m) this.mark = m; else { this.toc = list; this.tocAt = at; } this.commit(); };
    if (what === 'sc-form' && m) { if (val) m.dataset.w = val; else delete m.dataset.w; return back(); }
    if (what === 'sc-page' && m) {
      const v = await Dialog.ask({ title: 'Which page?', message: 'One page, or a few like 45-48. Leave it empty for none.', value: m.dataset.p || '', ok: 'Save' });
      if (v === null || v === undefined || !this.el?.contains(m)) return;
      if (v.trim()) m.dataset.p = v.trim().slice(0, 40); else delete m.dataset.p; return back();
    }
    if (what === 'sc-edit' && id) {
      const s = await SourceSheet.edit(this, id, this.sourceOf(id)); if (!s || !this.el) return;
      this.changeSource(id, s); return back();
    }
    if (what === 'sc-go' && id) {
      const x = this.el.querySelector(`${DocCite.HERE}[data-to="${CSS.escape(id)}"]`); this.toc = null;
      if (x) { const r = document.createRange(), s = getSelection(); r.setStartAfter(x); r.collapse(true); s.removeAllRanges(); s.addRange(r); this.keep(); this.mark = x; x.scrollIntoView({ block: 'center' }); }
      return this.refresh();
    }
    if (what === 'sc-out' && li) { li.remove(); this.syncRefs(); this.tocAt = -1; return this.commit(); }
    if (what === 'sc-list-del' && list) {
      const h = list.previousElementSibling, known = [...Object.values(DocCite.HEAD), 'Works Cited'];
      if (/^H[1-3]$/.test(h?.tagName) && known.includes(h.textContent.trim())) { if (this.page.track && !DocTrack.ownBlock(h, 'data-pi')) { DocTrack.gone([...h.childNodes]); h.setAttribute('data-pd', DocTrack.when()); } else h.remove(); }
      list.remove(); this.toc = null; if (!this.el.firstElementChild) this.el.innerHTML = '<p><br></p>';
      toast('The list is gone. The mentions stay'); return this.commit();
    }
    if (what === 'sc-add') {
      const got = await SourceSheet.open(this, true); if (!got || !this.el) return;
      this.changeSource(got.id, got.s);
      const o = this.el.contains(list) ? list : this.el.querySelector('ol.refs') || this.addList(), old = [...o.children].find(c => c.dataset.to === got.id), n = old || document.createElement('li');
      n.dataset.to = got.id; n.dataset.s = JSON.stringify(got.s); n.dataset.keep = ''; if (!old) o.append(n);
      this.syncRefs(); this.toc = o; this.tocAt = [...o.children].findIndex(c => c.dataset.to === got.id); return this.commit();
    }
    if (what === 'sc-style') {
      const st = await SourceSheet.style(this); if (!st || !this.el) return;
      const h = list?.previousElementSibling, auto = ['References', 'Works Cited'];
      this.page = { ...this.page, cite: st };
      if (/^H[1-3]$/.test(h?.tagName) && auto.includes(h.textContent.trim()) && !h.querySelector('.ti,.td') && !this.page.track) h.textContent = st === 'mla' ? auto[1] : auto[0];
      return back();
    }
  }
};

/* ================= choosing and describing a source ================= */
const SourceSheet = {
  kind: 'book',
  WORDS: {
    t: { book: 'Title of the book', journal: 'Title of the article', web: 'Title of the page', news: 'Headline', chapter: 'Title of the chapter', report: 'Title of the report', thesis: 'Title of the thesis' },
    j: { journal: 'Journal', news: 'Newspaper or magazine' }, pb: { report: 'Published by', thesis: 'University' },
    y: 'Year', v: 'Volume', n: 'Issue', pp: 'Pages', ed: 'Edition', pl: 'Place', bt: 'Title of the book', no: 'Report number', site: 'Name of the website', url: 'Web address', doi: 'DOI', ac: 'Day you read it', th: 'Kind of thesis'
  },
  HINT: { y: '2024', v: '12', n: '3', pp: '45-67', ed: '2', url: 'www.example.org/page', doi: '10.1000/xyz123', pl: 'Hyderabad' },
  SHORT: ['y', 'v', 'n', 'pp', 'ed', 'no', 'pl'],
  word(f, k) { const w = this.WORDS[f] || ''; return typeof w === 'string' ? w : w[k] || 'Publisher'; },
  row(id, s, more) { return `<div><button type="button" data-use="${esc(id)}"><b>${esc(DocCite.label(s, 'apa'))}${s.y ? `, ${esc(s.y)}` : ''}</b><span>${esc(s.t && (s.a || s.o) ? s.t : DocCite.KINDS[s.k].label)}</span></button><button type="button" class="etool" data-more="${esc(id)}" data-from="${more}" aria-label="Change ${esc(s.t || DocCite.label(s, 'apa'))}">${icon('i-write')}</button></div>`; },

  /** { id, s } of the one picked, or nothing. */
  open(ed, listOnly = false) {
    return new Promise(done => {
      const show = async () => {
        const here = DocCite.sources(ed.el), kept = (await DocCite.kept().catch(() => [])).filter(k => !here.has(k.id)), of = id => here.get(id)?.s || kept.find(k => k.id === id)?.s;
        const all = kept.map(k => ({ ...k, find: [DocCite.label(k.s, 'apa'), ...(k.s.a || []).flat(), k.s.t, k.s.j, k.s.y].join(' ').toLowerCase() }));
        const use = (id, s) => { Sheet.close(); DocCite.keep(id, s).catch(() => {}); done({ id, s }); };
        Sheet.open(`
          <h2 id="sheet-title">${listOnly ? 'Add to the list' : 'Mention a source'}</h2>
          <p class="sheet-sub">${here.size || kept.length ? (listOnly ? 'Tap one to list it, even if nothing mentions it.' : 'Tap one to mention it where your cursor is.') : 'Say which book, website or article it is, once. The list at the end is written for you.'}</p>
          <button type="button" class="btn btn-primary" id="sc-new" style="width:100%;margin-top:var(--s3)">Add a new source</button>
          ${here.size ? `<p class="dp-label">In this document</p><div class="qt-list">${[...here].map(([id, v]) => this.row(id, v.s, 'here')).join('')}</div>` : ''}
          ${kept.length ? `<p class="dp-label">Used before</p>${kept.length > 6 ? '<input class="ds-input" id="sc-find" type="search" placeholder="Find by name or title" aria-label="Find a source" autocomplete="off">' : ''}<div class="qt-list" id="sc-kept"></div>` : ''}`);
        const wire = box => {
          for (const b of box.querySelectorAll('[data-use]')) b.addEventListener('click', () => use(b.dataset.use, of(b.dataset.use)));
          for (const b of box.querySelectorAll('[data-more]')) b.addEventListener('click', () => this.form(ed, { id: b.dataset.more, s: of(b.dataset.more), kept: b.dataset.from === 'kept' }, v => {
            if (v && b.dataset.from === 'here') { ed.changeSource(b.dataset.more, v); ed.syncRefs(); ed.commit(); } show();
          }));
        };
        const fill = q => { const w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = all.filter(k => w.every(x => k.find.includes(x))), host = $('#sc-kept'); host.innerHTML = hit.slice(0, 40).map(k => this.row(k.id, k.s, 'kept')).join('') || '<p class="tiny">Nothing matches that.</p>'; wire(host); };
        if (kept.length) fill('');
        $('#sc-find')?.addEventListener('input', e => fill(e.target.value));
        for (const l of $$('.sheet .qt-list:not(#sc-kept)')) wire(l);
        $('#sc-new').addEventListener('click', () => this.form(ed, { id: DocCite.newId(), s: { k: this.kind }, fresh: true }, (s, id) => s ? use(id, s) : show()));
      };
      show();
    });
  },

  /** The source changed, or nothing. */
  edit(ed, id, s) { return new Promise(done => this.form(ed, { id, s, only: true }, v => { Sheet.close(); done(v); })); },

  form(ed, { id, s, fresh = false, kept = false, only = false }, back) {
    const st = ed.citeStyle(), v = { a: [['', '']], ...structuredClone(s) }; if (!v.a.length) v.a = [['', '']];
    let org = !!v.o;
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    if (fresh && !v.ac) v.ac = today();
    const people = (key, list) => `<div class="sc-people" data-who="${key}">${list.map((p, i) => `<div><input class="ds-input" data-i="${i}" data-n="1" value="${esc(p[1])}" placeholder="First name" aria-label="First name" autocomplete="off" autocapitalize="words" maxlength="120"><input class="ds-input" data-i="${i}" data-n="0" value="${esc(p[0])}" placeholder="Last name" aria-label="Last name" autocomplete="off" autocapitalize="words" maxlength="120">${list.length > 1 ? `<button type="button" class="etool" data-cut="${i}" aria-label="Take this person out">${icon('i-close')}</button>` : ''}</div>`).join('')}</div><button type="button" class="fl-link" data-add="${key}">Add another person</button>`;
    const field = f => {
      const label = this.word(f, v.k), lab = `<label class="dp-label" for="sc-${f}">${label}</label>`;
      if (f === 'e') return `<div class="sc-wide"><p class="dp-label">Who edited the book</p>${people('e', v.e?.length ? v.e : [['', '']])}</div>`;
      if (f === 'date') return `<div class="sc-wide"><p class="dp-label">When it was published</p><div class="sc-date"><input class="ds-input" data-f="d" value="${esc(v.d || '')}" inputmode="numeric" maxlength="2" placeholder="Day" aria-label="Day"><select class="ds-input" data-f="m" aria-label="Month"><option value="">Month</option>${DocCite.MONTHS.map((m, i) => `<option value="${i + 1}"${+v.m === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select><input class="ds-input" data-f="y" value="${esc(v.y || '')}" inputmode="numeric" maxlength="12" placeholder="Year" aria-label="Year"></div></div>`;
      if (f === 'ac') return `<div class="sc-wide">${lab}<input class="ds-input" id="sc-ac" data-f="ac" type="date" value="${esc(v.ac || '')}"></div>`;
      if (f === 'th') return `<div class="sc-wide">${lab}<select class="ds-input" id="sc-th" data-f="th"><option value="PhD">PhD</option><option value="Master"${/^m/i.test(v.th || '') ? ' selected' : ''}>Master’s</option></select></div>`;
      return `<div${this.SHORT.includes(f) ? '' : ' class="sc-wide"'}>${lab}<input class="ds-input" id="sc-${f}" data-f="${f}" value="${esc(v[f] || '')}" placeholder="${esc(this.HINT[f] || '')}" ${/^(y|v|n)$/.test(f) ? 'inputmode="numeric"' : f === 'url' ? 'type="url" inputmode="url" autocapitalize="none"' : ''} maxlength="${DocCite.TEXT[f] || 2000}" autocomplete="off"></div>`;
    };
    const take = () => { const x = { ...v }; if (org) delete x.a; else delete x.o; const only = DocCite.KINDS[v.k].f, has = new Set([...only, 'k', 'a', 'o', ...(only.includes('date') ? ['y', 'm', 'd'] : [])]); for (const k of Object.keys(x)) if (!has.has(k)) delete x[k]; if (v.k === 'thesis' && !x.th) x.th = 'PhD'; if (v.k === 'web' && !x.url) delete x.ac; return DocCite.tidy(x); };
    const look = () => { const x = take(), h = $('#sc-look'); if (!h) return; h.innerHTML = x ? DocCite.entry(x, st, { n: 1 }).replace(/<\/?a\b[^>]*>/g, '') : ''; h.parentElement.hidden = !x; };
    const draw = (open = false) => {
      const K = DocCite.KINDS[v.k], main = K.f.slice(0, K.more), rest = K.f.slice(K.more), keep = $('.sheet')?.scrollTop || 0;
      Sheet.open(`
        <h2 id="sheet-title">${fresh ? 'New source' : 'Change source'}</h2>
        <div class="dp-row sc-kinds" role="group" aria-label="What it is" style="margin-top:var(--s3)">${Object.entries(DocCite.KINDS).map(([k, x]) => `<button type="button" class="dp-chip${k === v.k ? ' on' : ''}" data-kind="${k}" aria-pressed="${k === v.k}">${x.label}</button>`).join('')}</div>
        <p class="dp-label">Who wrote it</p>
        <div class="dp-seg" role="group" aria-label="Who wrote it">${[[0, 'People'], [1, 'An organisation']].map(([x, l]) => `<button type="button" data-org="${x}" class="${+org === x ? 'on' : ''}" aria-pressed="${+org === x}">${l}</button>`).join('')}</div>
        <div style="margin-top:8px">${org ? `<input class="ds-input" data-f="o" value="${esc(v.o || '')}" placeholder="World Health Organization" aria-label="Name of the organisation" maxlength="300" autocomplete="off">` : people('a', v.a)}</div>
        <div class="sc-grid">${main.map(field).join('')}</div>
        ${rest.length ? `<details class="sc-more"${open || rest.some(f => f !== 'ac' && (f === 'e' ? v.e?.some(p => p[0] || p[1]) : v[f])) ? ' open' : ''}><summary>More details</summary><div class="sc-grid">${rest.map(field).join('')}</div></details>` : ''}
        <div hidden><p class="dp-label">How the list will say it</p><p class="sc-look" id="sc-look"></p></div>
        <div class="ds-go"><button type="button" class="btn btn-primary" id="sc-ok">${fresh ? 'Add' : 'Save'}</button><button type="button" class="btn btn-ghost" id="sc-off">${kept ? 'Forget it' : only ? 'Cancel' : 'Back'}</button></div>
        ${kept ? '<button type="button" class="btn btn-ghost" id="sc-back" style="width:100%;margin-top:var(--s2)">Back</button>' : ''}`);
      const sheet = $('.sheet'); if (sheet) sheet.scrollTop = keep;
      for (const n of $$('.sheet [data-f]')) n.addEventListener('input', () => { v[n.dataset.f] = n.value; look(); });
      for (const n of $$('.sheet [data-who] input')) n.addEventListener('input', () => { const who = n.closest('[data-who]').dataset.who; v[who] = v[who]?.length ? v[who] : [['', '']]; v[who][n.dataset.i][n.dataset.n] = n.value; look(); });
      for (const b of $$('.sheet [data-kind]')) b.addEventListener('click', () => { v.k = b.dataset.kind; if (fresh) this.kind = v.k; draw(); });
      for (const b of $$('.sheet [data-org]')) b.addEventListener('click', () => { org = b.dataset.org === '1'; draw($('.sc-more')?.open); });
      for (const b of $$('.sheet [data-add]')) b.addEventListener('click', () => { const k = b.dataset.add; v[k] = [...(v[k]?.length ? v[k] : [['', '']]), ['', '']]; draw($('.sc-more')?.open); [...$$(`[data-who="${k}"] input`)].at(-2)?.focus(); });
      for (const b of $$('.sheet [data-cut]')) b.addEventListener('click', () => { const k = b.closest('[data-who]').dataset.who; v[k].splice(b.dataset.cut, 1); draw($('.sc-more')?.open); });
      $('#sc-back')?.addEventListener('click', () => back(null));
      $('#sc-off').addEventListener('click', async () => {
        if (!kept) return back(null);
        if (await Dialog.confirm({ title: 'Forget this source?', message: 'It is taken out of the ones you used before. Documents that mention it keep it.', ok: 'Forget', danger: true })) { await DocCite.forget(id); toast('Forgotten'); return back(null); }
        draw();
      });
      $('#sc-ok').addEventListener('click', async () => {
        const x = take(), bad = (f, t) => { const d = $('.sc-more'), n = $(`.sheet [data-f="${f}"]`); if (d?.contains(n)) d.open = true; n?.focus(); toast(t); };
        if (!x?.t) return bad('t', 'Give it a title first');
        const F = DocCite.KINDS[v.k].f;
        if (F.includes('url') && (v.url || '').trim() && !x.url) return bad('url', 'That web address does not look right');
        if (F.includes('doi') && (v.doi || '').trim() && !x.doi) return bad('doi', 'A DOI starts with 10. and has no spaces');
        if (!fresh) { await DocCite.keep(id, x).catch(() => {}); return back(x, id); }
        // Typed in again: the one that is here already, not a second one beside it.
        const like = s => JSON.stringify({ ...s, ac: 0 }).toLowerCase(), all = [...[...DocCite.sources(ed.el)].map(([i, e]) => ({ id: i, s: e.s })), ...await DocCite.kept().catch(() => [])], same = all.find(e => like(e.s) === like(x));
        back(same ? same.s : x, same ? same.id : id);
      });
      look();
    };
    draw();
  },

  style(ed) {
    return new Promise(done => {
      const now = ed.citeStyle(), all = DocCite.sources(ed.el), one = [...all.values()][0]?.s || { k: 'book', a: [['Rao', 'Kavita']], t: 'Water and cities', y: '2020', pb: 'Orient Press' };
      Sheet.open(`
        <h2 id="sheet-title">How sources are written</h2>
        <p class="sheet-sub">Your school, college or publisher usually says which. Everything changes together.</p>
        <div class="qt-list mt-list">${Object.entries(DocCite.STYLES).map(([k, x]) => `<div><button type="button" data-st="${k}"${k === now ? ' aria-current="true"' : ''}><b>${x.label}</b><span>${x.note}</span><span class="sc-eg">${esc(DocCite.said(one, k, {}, { n: 1 }).join(''))}</span><span class="sc-eg">${DocCite.entry(one, k, { n: 1 }).replace(/<\/?a\b[^>]*>/g, '')}</span></button></div>`).join('')}</div>`);
      for (const b of $$('.sheet [data-st]')) b.addEventListener('click', () => { Sheet.close(); done(b.dataset.st); });
    });
  }
};
