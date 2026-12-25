/* Fylunor — choosing a ready-made letter, report or template.
 *
 * Every one is shown as a picture of its own page, drawn from the page itself,
 * so what is seen is what opens. Only the ones near the screen are drawn, and
 * they are taken away again when they are far off, so eight hundred of them
 * cost no more than a dozen.
 *
 * A look (letters, table design, headings) and a colour can be put on any of
 * them before it is opened. Nothing here is stored but which ones were starred
 * or used, the look and the language, and only on this device.
 */
const Library = {
  KEY: 'fylunor.library.v1',
  mute: new Set(),                               // languages whose words did not come
  KINDS: { letter: 'Letters', report: 'Reports', paper: 'Templates', own: 'Yours' },
  ONE: { letter: 'letter', report: 'report', paper: 'template', own: 'template of yours' },

  /* A look: [name, font, styles, table design, top of a letter]. '' is as it was made. */
  LOOKS: {
    '': ['As made', '', {}, '', ''],
    plain: ['Plain', 'sans', { title: { size: 22 }, h2: { size: 13.5 } }, 'lines', 'left'],
    modern: ['Modern', 'calibri', { title: { size: 28 }, h2: { size: 15 }, p: { lh: 1.4 }, li: { lh: 1.4 } }, 'head', 'name'],
    classic: ['Classic', 'cambria', { title: { size: 24, align: 'center' }, subtitle: { align: 'center', italic: true }, h2: { size: 14 }, p: { size: 11.5 }, li: { size: 11.5 } }, 'frame', 'right'],
    soft: ['Soft', 'nunito', { title: { size: 26 }, h2: { size: 14.5 } }, 'soft', 'middle'],
    bold: ['Bold', 'opensans', { title: { size: 32, font: 'oswald' }, h2: { size: 16, font: 'oswald' }, p: { size: 10.5 }, li: { size: 10.5 } }, 'bands', 'band'],
    elegant: ['Elegant', 'garamond', { title: { size: 30, font: 'playfair', bold: false }, subtitle: { italic: true }, h2: { size: 16, font: 'playfair', bold: false }, p: { size: 12.5 }, li: { size: 12.5 } }, 'lines', 'middle']
  },

  /* Shown at the top until somebody has used one. */
  FIRST: { letter: ['leave-application', 'cover-letter', 'complaint', 'resignation'], report: ['r-weekly-work', 'r-monthly-sales', 'r-one-page', 'report', 'meeting-notes'], paper: ['t-week-plan', 't-cert-sports', 't-card-wedding', 'rent-agreement', 'wedding-invitation', 'salary-slip'] },

  /* ---------- what is remembered ---------- */
  mem() { try { return { star: [], late: [], ...JSON.parse(localStorage.getItem(this.KEY)) }; } catch { return { star: [], late: [] }; } },
  keep(change) { const m = { ...this.mem(), ...change }; try { localStorage.setItem(this.KEY, JSON.stringify(m)); } catch { /* private mode */ } return m; },
  used(id) { this.keep({ late: [id, ...this.mem().late.filter(x => x !== id)].slice(0, 12) }); },
  star(id) { const s = this.mem().star, on = !s.includes(id); this.keep({ star: on ? [id, ...s] : s.filter(x => x !== id) }); return on; },
  lang() { let l = 'en'; try { l = localStorage.getItem('fylunor.tpl.lang') || 'en'; } catch { /* private mode */ } return DOC_LANGS[l] ? l : 'en'; },

  /** Which of the three it is. The older ones do not say, so their page is asked. */
  kindOf(t) {
    if (t.of) return t.of;
    if (t.kind === 'sheet') return 'paper';
    if (/<b>(Subject|विषय|విషయం)\s*:/.test(t.content)) return 'letter';
    if (/^(letter|thank-you|condolence|congratulations)/.test(t.id)) return 'letter';
    return t.group === 'Reports and notes' || /report/.test(t.id) ? 'report' : 'paper';
  },
  all() { return this.list ||= TEMPLATE_LIBRARY.map(t => ({ t, kind: this.kindOf(t), lang: t.lang || 'en', shelf: t.shelf && t.lang ? t.shelf : Starts.shelfIn(t.lang, t.group === 'Letters' ? 'All kinds of letters' : t.group) })); },
  find(id) { return TEMPLATE_LIBRARY.find(t => t.id === id); },

  /* ---------- a look, put on ---------- */
  /** { content, page } of a page wearing a look and a colour. */
  dress(t, look = '', colour = '') {
    if (t.kind !== 'doc' || (!look && !colour)) return { content: t.content, page: t.page || null };
    const [, font, type, design, top] = this.LOOKS[look] || this.LOOKS[''], own = colour || t.colour || 'teal', [, ink, tint] = DocDesign.COLOURS[own];
    const page = structuredClone(t.page || {}), doc = document.implementation.createHTMLDocument(''), b = doc.body;
    b.innerHTML = t.content;
    if (font) page.font = font;
    const style = { ...(page.type || {}) };
    for (const [k, v] of Object.entries(type)) style[k] = { ...style[k], ...v };
    for (const k of ['title', 'h1', 'h2']) style[k] = { ...style[k], color: ink };
    page.type = style;
    if (page.border) page.border = { ...page.border, colour: ink };
    for (const x of b.querySelectorAll('table:not(.plain):not(.bx)')) {
      const was = x.getAttribute('data-ds');
      if (!was && !x.querySelector('th') && !design) continue;
      // Lines to write on and boxes for photos stay what they are.
      const fixed = x.getAttribute('data-dc') === 'grey' && t.colour !== 'grey' || /^(<br>)*$/.test(x.textContent.trim()) && was === 'frame';
      DocDesign.set(x, fixed ? was : design || was || 'soft', fixed ? 'grey' : own);
    }
    if (t.ink) for (const x of b.querySelectorAll('span[style*="color"]')) if (DocHtml.hex(x.style.color) === t.ink) x.style.color = ink;
    for (const x of b.querySelectorAll('table.plain td[style*="background"]')) x.style.backgroundColor = tint;
    if (top && this.kindOf(t) === 'letter') LetterTop.wear(b, top, ink);
    return { content: b.innerHTML, page };
  },

  /* ---------- a picture of a page ---------- */
  /** Draws a page into a box `wide` pixels across. `whole` for all of it. */
  draw(host, t, wide, whole = false) {
    if (t.kind === 'sheet') return this.drawSheet(host, t.content);
    const box = document.createElement('div'), p = DocHtml.paint(box.style, t.page), k = wide / (p.w * 96 / 72) * (whole || p.border || p.orient === 'landscape' ? 1 : 1.2);
    box.className = 'lb-paper';
    box.innerHTML = `<div class="doc-surface"></div>`;
    const words = box.firstChild;
    words.innerHTML = t.own ? DocHtml.clean(t.content) : t.content;
    for (const el of words.querySelectorAll('ol.toc')) if (!el.children.length) {
      el.innerHTML = [...words.querySelectorAll('h1:not(.title), h2')].slice(0, 14).map(h => `<li data-lv="1" data-pg="·">${esc(h.textContent)}</li>`).join('');
    }
    box.style.setProperty('--k', k); box.style.transform = `scale(${k})`;
    // A small picture leaves out most of the white edge, or the words would be dust.
    if (!whole && !p.border && p.orient !== 'landscape') { box.style.left = `${wide * -.1}px`; box.style.top = `${wide * -.06}px`; }
    host.replaceChildren(box);
    const tall = Math.max(p.h * 96 / 72, whole ? box.offsetHeight : 0);
    if (whole) { box.style.minHeight = `${tall}px`; host.style.height = `${tall * k}px`; }
    if (p.border) { const f = document.createElement('div'); f.className = 'doc-frame'; f.innerHTML = DocFrame.svg(p.border, p.w, tall * 72 / 96); f.style.height = `${tall}px`; box.append(f); }
    return p;
  },
  drawSheet(host, csv) {
    const rows = String(csv).split(/\r?\n/).slice(0, 12).map(r => r.split(',').slice(0, 5)), n = Math.max(...rows.map(r => r.length));
    host.innerHTML = `<div class="lb-sheet" style="--n:${n}">${Array.from({ length: 15 }, (_, i) => { const cells = Array.from({ length: n }, (_, k) => (rows[i]?.[k] || '').replace(/"/g, '')); let out = ''; for (let k = 0; k < n;) { const v = cells[k]; let wide = 1; while (i && v[0] !== '=' && wide * 44 / n < v.length && k + wide < n && !cells[k + wide]) wide++;   /* long words run on, as in the sheet */ out += `<i${i ? '' : ' class="h"'}${wide > 1 ? ` style="grid-column:span ${wide}"` : ''}>${esc(v[0] === '=' ? '0' : v)}</i>`; k += wide; } return out; }).join('')}</div>`;
  },
  shape(t) { return t.kind !== 'sheet' && t.page?.orient === 'landscape' ? 'land' : ''; },

  /* ---------- the shelves ---------- */
  async open(kind = this.now?.kind || 'letter') {
    const mine = await Storage.listTemplates().catch(() => []);
    this.now = { kind, shelf: '', typed: '', mine };
    this.paint();
  },

  paint() {
    const s = this.now, lang = this.lang();
    this.eye?.disconnect();
    Face.now = { letter: 'tools/letter', report: 'tools/report' }[s.kind] || 'tools/template';   // the picture beside the name
    Sheet.open(`
      <h2 id="sheet-title">${{ letter: 'Letters', report: 'Reports', paper: 'Templates', own: 'Your templates' }[s.kind]}</h2>
      <p class="sheet-sub" id="lb-sub"></p>
      <div class="dp-seg lb-kinds" role="radiogroup" aria-label="What to choose from">${Object.entries(this.KINDS).map(([k, l]) => `<button type="button" role="radio" data-kind="${k}" aria-checked="${k === s.kind}" class="${k === s.kind ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="search tp-find"><svg><use href="#i-search"/></svg>
        <input id="lb-q" type="search" placeholder="Search, such as leave or bank" aria-label="Search" autocomplete="off" value="${esc(s.typed)}"></div>
      <div class="tp-kinds" id="lb-shelves"></div>
      <div class="lb-langs" id="lb-langs" role="radiogroup" aria-label="Language of the document">${Object.entries(DOC_LANGS).map(([k, l]) => `<button type="button" role="radio" data-lang="${k}" lang="${k}" aria-checked="${k === lang}" class="${k === lang ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="lb-list"></div>`);
    const root = $('#sheet-content');
    this.eye = new IntersectionObserver(seen => { for (const e of seen) this.near(e.target, e.isIntersecting); }, { root: $('#sheet'), rootMargin: '500px 0px' });
    root.querySelector('.lb-kinds').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) { s.kind = b.dataset.kind; s.shelf = ''; this.paint(); } });
    $('#lb-langs').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b) return; try { localStorage.setItem('fylunor.tpl.lang', b.dataset.lang); } catch { /* private mode */ } s.shelf = ''; for (const x of $$('#lb-langs [data-lang]')) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); } this.fill(); });
    $('#lb-shelves').addEventListener('click', e => { const b = e.target.closest('[data-shelf]'); if (b) { s.shelf = b.dataset.shelf; this.fill(); $('#lb-shelves .on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); } });
    let wait = 0;
    $('#lb-q').addEventListener('input', e => { clearTimeout(wait); wait = setTimeout(() => { s.typed = e.target.value; this.fill(); }, 140); });
    $('#lb-list').addEventListener('click', e => this.tap(e));
    this.fill();
  },

  words(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(); },
  /** How well one answers what was typed: 0 for not at all. */
  score(x, want) {
    const name = x.name ||= ` ${this.words(x.t.label)}`, near = x.near ||= ` ${this.words(`${x.t.detail} ${x.t.also || ''} ${x.shelf} ${x.t.subject || ''} ${DOC_ALSO[x.t.id.replace(/-(hi|te)$/, '')] || ''}`)}`;
    let n = 0;
    for (const w of want) {
      if (name.includes(w)) n += 10; else if (near.includes(w)) n += 4;
      else { x.deep ||= ` ${this.words(x.t.text || String(x.t.content).replace(/<[^>]+>/g, ' '))}`; if (x.deep.includes(w)) n += 1; else return 0; }
    }
    return n;
  },

  card(t, own = false) {
    const id = own ? `own:${t.id}` : t.id, on = !own && this.mem().star.includes(t.id), name = own ? t.name : t.label, lang = t.lang ? ` lang="${t.lang}"` : '';
    return `<div class="lb-card"><button type="button" class="lb-pick" data-id="${esc(id)}" aria-label="${esc(name)}"${lang}>
        <span class="lb-pic ${this.shape(t)}" aria-hidden="true"></span><b${lang}>${esc(name)}</b><small${lang}>${esc(own ? t.detail || `Saved ${relativeTime(t.updatedAt || t.createdAt)}` : t.detail)}</small></button>
      ${own ? `<button type="button" class="lb-star" data-act="tpl-menu" data-id="${esc(t.id)}" aria-label="Options for ${esc(name)}">${icon('i-more')}</button>`
        : `<button type="button" class="lb-star${on ? ' on' : ''}" data-star="${esc(t.id)}" aria-pressed="${on}" aria-label="Star ${esc(name)}">${icon(on ? 'i-star-on' : 'i-star')}</button>`}</div>`;
  },
  empty() {
    const k = this.now.kind;
    return `<div class="lb-card"><button type="button" class="lb-pick" data-id="empty:${k}"><span class="lb-pic is-new" aria-hidden="true">${icon('i-plus')}</span><b>Start empty</b><small>${{ letter: 'A letter with an address', report: 'Headings only' }[k] || 'A white page'}</small></button></div>`;
  },

  fill() {
    const s = this.now, list = $('#lb-list'); if (!list) return;
    this.eye.disconnect();
    const own = s.kind === 'own', typed = this.words(s.typed), want = typed.split(' ').filter(Boolean).map(w => /^[a-z0-9]/.test(w) ? ` ${w}` : w);
    // Someone typing in Hindi or Telugu has already said which language they want.
    const lang = /[\u0900-\u097F]/.test(typed) ? 'hi' : /[\u0C00-\u0C7F]/.test(typed) ? 'te' : this.lang();
    // Its words are fetched the first time. If they cannot be, the ones that need none are still shown.
    if (!own && lang !== 'en' && !Starts.spoken.has(lang) && !this.mute.has(lang)) {
      return Starts.speak(lang).then(() => { this.list = null; }, err => { console.warn(err); this.mute.add(lang); toast('Some of these could not be opened'); }).then(() => { if (this.now === s) this.fill(); });
    }
    $('#lb-langs').hidden = own; $('#lb-shelves').hidden = own;
    const sub = $('#lb-sub'), head = (t, n) => `<div class="lb-head"><h3>${esc(t)}</h3>${n ? `<span>${n}</span>` : ''}</div>`, grid = html => `<div class="lb-grid">${html}</div>`;
    if (own) {
      const got = s.mine.filter(t => want.every(w => ` ${this.words(`${t.name} ${t.detail || ''}`)}`.includes(w)));
      sub.textContent = s.mine.length ? `${s.mine.length} saved` : 'Open a document or a spreadsheet, then its menu, and choose Save as template.';
      list.innerHTML = (got.length ? grid(got.map(t => this.card(t, true)).join('')) : s.mine.length ? '<p class="tiny lb-none" role="status">Nothing of yours has that name.</p>' : '') +
        `<div class="lb-foot">${s.mine.length ? '<button type="button" class="btn btn-ghost" data-act="tpl-list">Manage your templates</button>' : ''}<button type="button" class="btn btn-ghost" data-act="tpl-import">Import a template file</button></div>`;
      return this.watch();
    }
    const here = this.all().filter(x => x.lang === lang), all = here.filter(x => x.kind === s.kind), shelves = [...new Set(all.map(x => x.shelf))], m = this.mem();
    const byId = ids => ids.map(id => all.find(x => x.t.id === id)).filter(Boolean), stars = byId(m.star), late = byId(m.late);
    if (s.shelf && !shelves.includes(s.shelf) && !(s.shelf === '*' && stars.length)) s.shelf = '';
    sub.textContent = `${all.length} ready to use. Tap one to see it large.`;
    const chip = (v, l, i = '') => `<button type="button" class="dp-chip${s.shelf === v ? ' on' : ''}" data-shelf="${esc(v)}" aria-pressed="${s.shelf === v}">${i}${esc(l)}</button>`, at = $('#lb-shelves').scrollLeft;
    $('#lb-shelves').innerHTML = chip('', 'All') + (stars.length ? chip('*', 'Starred', icon('i-star-on')) : '') + shelves.map(x => chip(x, x)).join('');
    $('#lb-shelves').scrollLeft = at;
    let html = '';
    if (want.length) {
      const pick = set => set.map(x => [this.score(x, want), x]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
      const pool = s.shelf === '*' ? stars : s.shelf ? all.filter(x => x.shelf === s.shelf) : all, got = pick(pool);
      html = got.length ? head('Found', got.length) + grid(got.map(x => this.card(x.t)).join('')) : `<p class="tiny lb-none" role="status">No ${this.ONE[s.kind]} answers to that. Try another word.</p>`;
      const more = Object.keys(this.KINDS).filter(k => k !== s.kind && k !== 'own').map(k => [k, pick(here.filter(x => x.kind === k)).length]).filter(x => x[1]);
      if (more.length) html += `<div class="lb-foot">${more.map(([k, n]) => `<button type="button" class="btn btn-ghost" data-go="${k}">${n} in ${this.KINDS[k]}</button>`).join('')}</div>`;
    } else if (s.shelf) {
      const got = s.shelf === '*' ? stars : all.filter(x => x.shelf === s.shelf);
      html = head(s.shelf === '*' ? 'Starred' : s.shelf, got.length) + grid(got.map(x => this.card(x.t)).join(''));
    } else {
      const first = late.length ? late.slice(0, 5) : byId(this.FIRST[s.kind].map(id => lang === 'en' ? id : `${id}-${lang}`)).slice(0, 3);
      html = head(late.length ? 'Used lately' : 'Good to start with') + grid(this.empty() + first.map(x => this.card(x.t)).join(''));
      for (const f of shelves) { const got = all.filter(x => x.shelf === f); html += head(f, got.length) + grid(got.map(x => this.card(x.t)).join('')); }
    }
    list.innerHTML = html;
    this.watch();
  },

  /* ---------- drawing only what is near ---------- */
  watch() { for (const el of $$('#lb-list .lb-pic:not(.is-new)')) this.eye.observe(el); },
  near(el, on) {
    if (!on) { if (el.firstChild) el.replaceChildren(); return; }
    if (el.firstChild) return;
    const t = this.get(el.closest('.lb-pick').dataset.id);
    if (t) this.draw(el, t, el.clientWidth);
  },
  get(id) {
    if (!id.startsWith('own:')) return this.find(id);
    const t = this.now.mine.find(x => x.id === id.slice(4));
    return t && { ...t, own: true, label: t.name };
  },

  tap(e) {
    const star = e.target.closest('[data-star]'), go = e.target.closest('[data-go]'), b = e.target.closest('.lb-pick');
    if (star) {
      const on = this.star(star.dataset.star);
      for (const x of $$(`#lb-list [data-star="${CSS.escape(star.dataset.star)}"]`)) { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.innerHTML = icon(on ? 'i-star-on' : 'i-star'); }
      return toast(on ? 'Starred' : 'Star taken off');
    }
    if (go) { this.now.kind = go.dataset.go; this.now.shelf = ''; return this.paint(); }
    if (!b) return;
    const id = b.dataset.id;
    if (id.startsWith('empty:')) { Sheet.close(); return Editor.open('doc', null, { letter: TEMPLATES.letter, report: TEMPLATES.report }[id.slice(6)] || null); }
    this.see(id);
  },

  /* ---------- one of them, large ---------- */
  see(id) {
    const t = this.get(id); if (!t) return;
    const s = this.now, at = $('#sheet')?.scrollTop || 0, own = id.startsWith('own:'), doc = t.kind === 'doc', m = this.mem();
    let look = m.look && this.LOOKS[m.look] && !own ? m.look : '', colour = m.colour && DocDesign.COLOURS[m.colour] && !own ? m.colour : '';
    this.eye?.disconnect();
    Sheet.open(`
      <h2 id="sheet-title">${esc(t.label)}</h2>
      <p class="sheet-sub"${t.lang ? ` lang="${t.lang}"` : ''}>${esc(t.detail || '')}</p>
      <div class="lb-big ${this.shape(t)}" id="lb-big" tabindex="0" role="img" aria-label="The page, as it will open"></div>
      ${doc ? `<p class="dp-label">Look</p><div class="lb-looks" id="lb-looks">${Object.entries(this.LOOKS).map(([k, l]) => `<button type="button" data-look="${k}" style="font-family:${esc(l[1] ? DocHtml.FONTS[l[1]].css : 'inherit')}">${l[0]}</button>`).join('')}</div>
      <p class="dp-label">Colour</p><div class="lb-cols" id="lb-cols">${Object.entries(DocDesign.COLOURS).map(([k, c]) => `<button type="button" data-col="${k}" style="--c:${c[1]}" aria-label="${c[0]}"></button>`).join('')}</div>` : ''}
      <div class="fl-go lb-go"><button type="button" class="btn btn-primary" id="lb-use">Use this</button>
        ${own ? '' : `<button type="button" class="btn btn-ghost" id="lb-keep">Keep in Yours</button>`}
        <button type="button" class="btn btn-quiet" id="lb-back">Back</button></div>`);
    const big = $('#lb-big'), made = () => ({ ...t, ...this.dress(t, look, colour) });
    const show = () => {
      const wide = big.clientWidth - 2, pic = document.createElement('div');
      pic.className = 'lb-pic is-big'; big.replaceChildren(pic);
      this.draw(pic, made(), Math.min(wide, 620), true);
      for (const b of $$('#lb-looks button')) { const on = b.dataset.look === look; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      for (const b of $$('#lb-cols button')) { const on = b.dataset.col === (colour || t.colour || (look ? 'teal' : '')); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    };
    show();
    $('#lb-looks')?.addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (!b) return; look = b.dataset.look; if (!look) colour = ''; this.keep({ look, colour }); show(); });
    $('#lb-cols')?.addEventListener('click', e => { const b = e.target.closest('[data-col]'); if (!b) return; colour = b.dataset.col; this.keep({ look, colour }); show(); });
    $('#lb-use').addEventListener('click', () => { if (!own) this.used(t.id); Sheet.close(); openTemplate(made()); });
    $('#lb-keep')?.addEventListener('click', async () => {
      if (!State.can('templates-own')) return Sheets.upgrade('templates-own');
      const x = made();
      await Storage.saveTemplate({ name: t.label, kind: t.kind, detail: t.detail, content: x.content, page: x.page });
      toast('Kept in Yours');
    });
    $('#lb-back').addEventListener('click', async () => { this.now.mine = await Storage.listTemplates().catch(() => s.mine); this.paint(); requestAnimationFrame(() => { $('#sheet').scrollTop = at; }); });
    $('#sheet').scrollTop = 0;
  }
};

/* The top of a letter: how the person or company who sends it is shown. Also
 * used by the letter tools inside a document. The first paragraph is the
 * sender when it comes before the date and has no subject in it. */
const LetterTop = {
  STYLES: { left: 'On the left', right: 'On the right', name: 'Large name', middle: 'In the middle', band: 'Colour band' },
  /** The block that says who sends it, or null. */
  of(root) {
    const a = root.firstElementChild;
    if (!a) return null;
    if (!root.contains(a) || ![...root.children].slice(1, 4).some(n => Letter.DATE.test(n.textContent.trim()))) return null;
    if (a.matches('table.bx')) return a.querySelector('td')?.children.length <= 2 && a.querySelector('td').firstElementChild?.tagName === 'P' ? a : null;
    if (!a.matches('p') || !a.querySelector('br') || /^\s*(dear|to\b|subject)/i.test(a.textContent)) return null;
    return a;
  },
  wear(root, style, ink) {
    const a = this.of(root); if (!a) return false;
    const d = root.ownerDocument, src = a.matches('table') ? [...a.querySelectorAll('p')] : [a];
    // The lines as they are, without the clothes of the last style.
    const lines = [[]];
    const walk = n => { for (const c of [...n.childNodes]) { if (c.nodeName === 'BR') lines.push([]); else if (c.nodeType === 1 && /^(SPAN|B)$/.test(c.tagName) && !c.className) walk(c); else lines.at(-1).push(c); } };
    src.forEach((p, i) => { if (i) lines.push([]); walk(p); });
    const text = lines.filter(l => l.some(n => n.textContent.trim())); if (!text.length) return false;
    const el = (tag, css, ...kids) => { const e = d.createElement(tag); if (css) e.setAttribute('style', css); e.append(...kids); return e; };
    const rest = t => t.flatMap((l, i) => i ? [d.createElement('br'), ...l] : l);
    let out;
    if (style === 'left' || style === 'right') out = el('p', style === 'right' ? 'text-align:right' : '', ...rest(text));
    else {
      const white = style === 'band', name = el('b', '', el('span', `font-size:${style === 'middle' ? 18 : 20}pt;color:${white ? '#ffffff' : ink}`, ...text[0])), kids = [name];
      if (text.length > 1) kids.push(d.createElement('br'), ...(white ? [el('span', 'color:#ffffff', ...rest(text.slice(1)))] : rest(text.slice(1))));
      out = el('p', style === 'middle' ? 'text-align:center' : '', ...kids);
      if (white) { const t = DocShape.makeBox(d); DocShape.set(t, { w: 100, fill: ink, line: ink, lw: 1, round: false }); t.querySelector('td').replaceChildren(out); out = t; }
    }
    a.replaceWith(out);
    return true;
  }
};
