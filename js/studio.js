/* Fylunor — the workbench that resumes and bills are made on.
 *
 * Two views of one thing: Write, a set of short forms, and Page, the finished
 * sheet, which follows every letter typed. On a phone they take turns; where
 * there is room they stand side by side. A tap on the page opens the place in
 * the form where those words come from.
 *
 * An editor brings: data, spec() for its Leaf, sections() for its forms, and
 * what is special to it. Everything they share is here.
 */
const Studio = {
  get(o, path) { return path.split('.').reduce((a, k) => a?.[k], o); },
  set(o, path, v) { const ks = path.split('.'), last = ks.pop(); let a = o; for (const k of ks) a = a[k] ??= {}; a[last] = v; },
  /** One thing to fill in. o: { area, type, ph, list, mode, wide, note } */
  f(label, path, value, o = {}) {
    const v = esc(value ?? ''), at = `data-f="${path}" autocomplete="off"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.list ? ` list="${o.list}"` : ''}${o.mode ? ` inputmode="${o.mode}"` : ''}${o.lang ? ` lang="${o.lang}"` : ''}`;
    const box = o.area ? `<textarea ${at} rows="${o.area === true ? 3 : o.area}">${v}</textarea>` : o.pick ? `<select data-f="${path}">${o.pick.map(p => { const [k, l] = Array.isArray(p) ? p : [p, p]; return `<option value="${esc(k)}"${String(k) === String(value) ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>` : `<input type="${o.type || 'text'}"${o.type === 'number' ? ' step="any" inputmode="decimal"' : ''} value="${v}" ${at}>`;
    return `<label class="fld${o.wide || o.area ? ' is-wide' : ''}"><span>${esc(label)}</span>${box}</label>`;
  },
  tick(label, path, on, note = '') { return `<label class="sd-tick"><input type="checkbox" data-f="${path}"${on ? ' checked' : ''}><span><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span></label>`; },
  btn(act, ic, label, v = '', cls = 'btn btn-ghost btn-sm') { return `<button type="button" class="${cls}" data-sd="${act}"${v !== '' ? ` data-v="${esc(v)}"` : ''}>${ic ? icon(ic) : ''}${esc(label)}</button>`; },
  /** [blank]s in something, wherever they are. */
  blanks(o, path = '') { const out = []; const go = (v, p) => { if (typeof v === 'string') { if (!/^data:/.test(v) && /\[[^\]\n]{1,60}\]/.test(v)) out.push(p); } else if (v && typeof v === 'object') for (const k of Object.keys(v)) if (!['look', 'design', 'titles', 'order'].includes(k)) go(v[k], p ? `${p}.${k}` : k); }; go(o, path); return out; },
  /** The same without anything that was never filled in: whole points go, not half ones. */
  without(o) {
    const B = /\[[^\]\n]{1,60}\]/, go = v => {
      if (typeof v === 'string') return /^data:/.test(v) || !B.test(v) ? v : v.split('\n').map(l => !B.test(l) ? l : l.split(/(?<=[.।!?])\s+/).filter(s => !B.test(s)).join(' ')).map(l => l || null).filter(l => l !== null).join('\n') || (v.includes(',') && !/[.।]/.test(v) ? v.split(',').filter(s => !B.test(s)).map(s => s.trim()).filter(Boolean).join(', ') : '');
      if (Array.isArray(v)) return v.map(go); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ['look', 'design', 'order'].includes(k) ? x : go(x)])); return v;
    };
    return go(o);
  },
  /** A picture from the phone, made small enough to live inside the file. */
  picture(max = 700, png = false) {
    return new Promise(ok => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
      i.addEventListener('cancel', () => ok('')); i.addEventListener('change', async () => {
        try { const bm = await createImageBitmap(i.files[0], { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); const x = c.getContext('2d'); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(bm, 0, 0, c.width, c.height); ok(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .88)); }
        catch { toast('That picture could not be opened'); ok(''); }
      }); i.click();
    });
  },

  kit: {
    view: 'write',
    begin(host, data) {
      this.data = data; this.host = host; this.openSec = new Set([this.firstSec]); this.rowOpen = {}; this.past = []; this.next = []; this.was = JSON.stringify(data);
      host.innerHTML = `<div class="sd" data-view="write"><div class="sd-form" tabindex="-1"><div class="sd-strip" id="sd-strip"></div><div id="sd-secs"></div></div><div class="sd-page" tabindex="0" aria-label="The finished page"><div id="sd-sheets"></div></div></div>`;
      this.el = $('.sd', host); this.off = [];
      const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); this.off.push(() => el.removeEventListener(ev, fn, o)); }, tools = $('#editor-tools');
      const run = e => { const b = e.target.closest('[data-sd]'); if (!b || b.disabled) return; e.preventDefault(); this.do(b.dataset.sd, b.dataset.v ?? '', b); };
      on(tools, 'click', run); on(this.el, 'click', run);
      on(this.el, 'input', e => this.typed(e)); on(this.el, 'change', e => { if (/^(checkbox|date)$/.test(e.target.type) || e.target.tagName === 'SELECT') this.typed(e, true); });
      on(tools, 'input', e => { if (e.target.dataset.own !== undefined) this.do('own', e.target.value); });
      // A field that still holds only a [blank] is picked whole, so that typing replaces it.
      on(this.el, 'focusin', e => { const a = e.target; if (!a.dataset?.f || !('selectionStart' in a) || a.type === 'number' || a.type === 'date') return; const m = /\[[^\]\n]{1,60}\]/.exec(a.value); if (m) setTimeout(() => { if (document.activeElement === a && /\[[^\]\n]{1,60}\]/.exec(a.value)?.index === m.index) try { a.setSelectionRange(m.index, m.index + m[0].length); } catch { /* an email field has no selection */ } }, 0); });
      on($('#sd-sheets'), 'click', e => { if (e.target.closest('a')) e.preventDefault(); const p = e.target.closest('[data-part]'); if (p) this.goTo(p.dataset.part, p.dataset.i, e.target.closest('[data-blank]')?.dataset.blank); });
      on(document, 'keydown', e => { if (App.screen !== 'editor' || Sheet.isOpen || !(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); this.do(k === 'y' || e.shiftKey ? 'redo' : 'undo'); } if (k === 's') { e.preventDefault(); Editor.save({ quiet: false }); } if (k === 'p') { e.preventDefault(); this.do('print'); } });
      this.wide = 0; this.ro = new ResizeObserver(() => { const w = this.el?.clientWidth; if (w && w !== this.wide) { this.wide = w; this.paint(0); } }); this.ro.observe(this.el); this.off.push(() => this.ro.disconnect());
      this.forms(); this.marks();
    },
    end() { this.off?.forEach(f => f()); clearTimeout(this.t1); clearTimeout(this.t2); this.gone = true; },

    /* ---------- the form ---------- */
    forms() {
      const box = $('#sd-secs'); if (!box) return; const at = $('.sd-form').scrollTop, f = document.activeElement?.dataset?.f, sel = f && 'selectionStart' in document.activeElement ? document.activeElement.selectionStart : null;
      box.innerHTML = this.sections().map(s => { const open = this.openSec.has(s.k); return `<section class="sd-sec${open ? ' is-open' : ''}" data-sec="${s.k}"><button type="button" class="sd-h" data-sd="sec" data-v="${s.k}" aria-expanded="${open}"><i>${icon(s.icon)}</i><b>${esc(s.title)}</b><small>${esc(s.note || '')}</small>${icon('i-chev')}</button>${open ? `<div class="sd-b">${s.html()}</div>` : ''}</section>`; }).join('') + (this.under?.() || '');
      $('.sd-form').scrollTop = at; if (f) { const a = $(`[data-f="${CSS.escape(f)}"]`, box); if (a) { a.focus({ preventScroll: true }); try { a.setSelectionRange(sel, sel); } catch { /* numbers have none */ } } }
      this.strip();
    },
    /** One of a list, folded or open. */
    row(list, i, title, sub, html, n) {
      const open = (this.rowOpen[list] ?? 0) === i, b = (a, ic, l, off) => `<button type="button" class="icon-btn" data-sd="${a}" data-v="${list}.${i}" aria-label="${l}"${off ? ' disabled' : ''}>${icon(ic)}</button>`;
      return `<div class="sd-row${open ? ' is-open' : ''}"><button type="button" class="sd-rh" data-sd="row" data-v="${list}.${i}" aria-expanded="${open}"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${open ? `<div class="inv-grid">${html}</div><div class="sd-acts">${b('up', 'i-up', 'Move up', !i)}${b('down', 'i-down', 'Move down', i === n - 1)}${b('twin', 'i-copy', 'Copy')}${b('cut', 'i-trash', 'Remove')}</div>` : ''}</div>`;
    },
    typed(e, full) {
      const a = e.target, f = a.dataset.f; if (!f) return;
      Studio.set(this.data, f, a.type === 'checkbox' ? a.checked : a.value); this.took?.(f, a);
      this.touch(); if (full && (a.type === 'checkbox' || a.tagName === 'SELECT')) this.forms();
      const r = a.closest('.sd-row')?.querySelector('.sd-rh b'); if (r && a.closest('.inv-grid')?.querySelector('[data-f]') === a) r.textContent = a.value || 'New';
      const sec = a.closest('[data-sec]'), note = sec && $('.sd-h small', sec); if (note) note.textContent = this.sections().find(s => s.k === sec.dataset.sec)?.note || '';
    },
    strip() {
      const s = $('#sd-strip'); if (!s) return; const n = Studio.blanks(this.data).length;
      s.innerHTML = `<span>${n ? `${n} to fill in` : esc(this.stripWords?.() || 'All filled in')}</span>${n ? Studio.btn('blank', 'i-down', 'Next one') : ''}`; s.classList.toggle('is-done', !n);
    },
    /** Opens the place a path belongs to and puts the cursor there. */
    reach(path) {
      const [k, i] = path.split('.'), sec = this.secOf(k); this.openSec.add(sec); if (/^\d+$/.test(i || '')) this.rowOpen[k] = +i;
      this.look2('write'); this.forms(); const a = $(`[data-f="${CSS.escape(path)}"]`, this.el); if (a) { a.scrollIntoView({ block: 'center' }); a.focus({ preventScroll: true }); } return a;
    },
    goTo(part, i, blank) {
      this.panel(); if (part === 'about') { const hit = blank && ['name', 'headline', 'phone', 'email', 'location'].find(k => String(this.data[k]).includes(blank)); return this.reach(hit || 'name'); }
      const list = Array.isArray(this.data[part]), first = list ? Object.keys(this.data[part][i || 0] || {}).find(k => blank && String(this.data[part][i || 0][k]).includes(blank)) || this.firstOf?.(part) : ''; this.reach(list ? `${part}.${i || 0}.${first}` : part);
    },

    /* ---------- changes ---------- */
    touch() { this.edits = (this.edits || 0) + 1; Editor.markDirty(); clearTimeout(this.t2); this.t2 = setTimeout(() => { this.keep(); this.strip(); }, 500); this.paint(this.el.dataset.view === 'write' && this.wide < 900 ? 700 : 160); },
    keep() { const now = JSON.stringify(this.data); if (now === this.was) return; this.past.push(this.was); if (this.past.length > 80) this.past.shift(); this.next = []; this.was = now; this.marks(); },
    /** A change that is not typing: done, remembered and shown at once. */
    change(fn) { clearTimeout(this.t2); this.keep(); fn(); this.keep(); Editor.markDirty(); this.forms(); this.paint(0); this.marks(); },
    step(on) { clearTimeout(this.t2); this.keep(); const a = on ? this.next : this.past, b = on ? this.past : this.next; if (!a.length) return; b.push(this.was); this.was = a.pop(); this.data = JSON.parse(this.was); Editor.markDirty(); this.forms(); this.paint(0); this.marks(); if (this.open2) this.panel(this.open2, true); },
    marks() { const t = $('#editor-tools'); for (const [k, a] of [['undo', this.past], ['redo', this.next]]) { const b = $(`[data-sd="${k}"]`, t); if (b) b.disabled = !a.length; } for (const b of $$('.sd-views button', t)) { const on = b.dataset.v === this.el.dataset.view; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); } },

    /* ---------- the page ---------- */
    paint(ms) {
      clearTimeout(this.t1); this.t1 = setTimeout(async () => {
        if (this.gone || !this.el || this.wide < 900 && this.el.dataset.view === 'write') return;
        const turn = this.turn = (this.turn || 0) + 1, spec = this.spec('mark'); await Leaf.ready(spec); if (this.gone || turn !== this.turn) return;
        const room = $('.sd-page'), host = $('#sd-sheets'), at = room.scrollTop, w = Math.min(room.clientWidth - 24, 760) * (this.near || 1); if (w < 60) return;
        this.pages = Leaf.show(host, spec, w).length; room.scrollTop = at; host.style.setProperty('--w', `${w}px`); Editor.renderSide?.();
      }, ms);
    },
    look2(v) { if (this.el.dataset.view === v) return; this.el.dataset.view = v; this.marks(); if (v === 'page') { document.activeElement?.blur?.(); this.paint(0); } },

    /* ---------- the panel over the tools ---------- */
    panel(name = '', again = false) {
      const p = $('#sd-panel'); if (!p) return; const html = name && (again || name !== this.open2) ? this.panels[name]?.call(this) : '';
      this.open2 = html ? name : ''; const at = again ? p.scrollTop : 0; p.innerHTML = html || ''; p.hidden = !html; p.scrollTop = at; $('#screen-editor').classList.toggle('is-panel', Boolean(html));
      for (const b of $$('.pe-bar [data-sd="panel"]')) { const on = b.dataset.v === this.open2; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on); }
      if (html && name === 'design' && this.wide < 900) this.look2('page');
    },
    back() { if (this.open2) { this.panel(); return true; } return false; },

    /* ---------- what every one of them can do ---------- */
    async do(a, v, b) {
      try {
        const [list, i] = v.split('.'), n = +i, L = this.data[list];
        switch (a) {
          case 'view': return this.look2(v);
          case 'undo': return this.step(false);
          case 'redo': return this.step(true);
          case 'panel': return this.panel(v);
          case 'sec': this.openSec.has(v) ? this.openSec.delete(v) : this.openSec.add(v); this.forms(); if (this.openSec.has(v)) requestAnimationFrame(() => $(`[data-sec="${v}"]`)?.scrollIntoView({ block: 'nearest' })); return;
          case 'row': this.rowOpen[list] = this.rowOpen[list] === n || (this.rowOpen[list] === undefined && !n) ? -1 : n; return this.forms();
          case 'up': return this.change(() => { [L[n - 1], L[n]] = [L[n], L[n - 1]]; this.rowOpen[list] = n - 1; });
          case 'down': return this.change(() => { [L[n + 1], L[n]] = [L[n], L[n + 1]]; this.rowOpen[list] = n + 1; });
          case 'twin': return this.change(() => { L.splice(n + 1, 0, structuredClone(L[n])); this.rowOpen[list] = n + 1; });
          case 'cut': this.change(() => { L.splice(n, 1); this.rowOpen[list] = -1; }); return toast('Removed. Undo brings it back.');
          case 'add': this.change(() => { this.data[v].push(this.blank(v)); this.rowOpen[v] = this.data[v].length - 1; }); return $(`[data-f^="${v}.${this.data[v].length - 1}."]`)?.focus();
          case 'blank': { const all = Studio.blanks(this.data), at = document.activeElement?.dataset?.f, k = all.indexOf(this.lastBlank ?? at); const p = all[k + 1] || all[0]; this.lastBlank = p; if (p) this.reach(p); return; }
          case 'look': { const [k, x] = v.split('='); this.change(() => { const l = { ...this.data.look }; if (k === 'col') delete l.own; if (x === '' || l[k] === x) delete l[k]; else l[k] = x === 'true' ? true : x === 'false' ? false : x; this.data.look = l; }); return this.panel(this.open2, true); }
          case 'own': { clearTimeout(this.t3); this.t3 = setTimeout(() => this.change(() => { this.data.look = { ...this.data.look, own: v }; }), 120); return; }
          case 'plainlook': this.change(() => { this.data.look = {}; }); return this.panel(this.open2, true);
          case 'near': this.near = Math.min(2.4, Math.max(1, (this.near || 1) * (v === '+' ? 1.35 : 1 / 1.35))); return this.paint(0);
          case 'out': return this.out();
          case 'print': return Studio.blanks(this.data).length ? this.out() : this.give('print', false, this.fileName());
          case 'gallery': return Gallery.open(this.kind, this);
          default: return await this.act(a, v, b);
        }
      } catch (err) { console.error(err); toast(err.message || 'That did not work'); }
    },
    /** Rows of choices for the look of the page. */
    choose(label, k, set, now) { return `<p class="dp-label">${label}</p><div class="dp-row is-scroll" role="group" aria-label="${label}">${Object.entries(set).map(([v, l]) => `<button type="button" class="dp-chip${v === now ? ' on' : ''}" data-sd="look" data-v="${k}=${v}" aria-pressed="${v === now}">${esc(Array.isArray(l) ? l[0] : l)}</button>`).join('')}</div>`; },
    colours(now) { const own = DocHtml.hex(this.data.look?.own); return `<p class="dp-label">Colour</p><div class="lb-cols sd-cols">${Object.entries(Leaf.COLOURS).map(([k, c]) => `<button type="button" data-sd="look" data-v="col=${k}" style="--c:${c[1]}" class="${!own && now === k ? 'on' : ''}" aria-pressed="${!own && now === k}" aria-label="${c[0]}"></button>`).join('')}<label class="sd-own${own ? ' on' : ''}" title="Your own colour"><input type="color" data-own value="${own || '#336699'}" aria-label="Your own colour"></label></div>`; },
    letters(label, k, now) { return `<p class="dp-label">${label}</p><div class="dp-row is-scroll dp-fonts">${Leaf.FONTS_USED.map(f => `<button type="button" class="dp-chip${f === now ? ' on' : ''}" data-sd="look" data-v="${k}=${f}" aria-pressed="${f === now}" style="font-family:${esc(DocHtml.FONTS[f].css)}">${esc(DocHtml.FONTS[f].label)}</button>`).join('')}</div>`; },

    /* ---------- out of the app ---------- */
    fileName() { return ($('#editor-title').value.trim() || this.title).replace(/\.(pdf|json)$/i, ''); },
    async bytes(skip) { const was = this.data; try { if (skip) this.data = this.read(Studio.without(was)); return await Leaf.pdf(this.spec(''), { title: this.fileName(), author: this.author?.() || '' }); } finally { this.data = was; } },
    out() {
      const n = Studio.blanks(this.data).length, t = (a, ic, l) => `<button type="button" class="dp-tile" data-out="${a}">${icon(ic)}${l}</button>`;
      Sheet.open(`<h2 id="sheet-title">Save or send</h2><p class="sheet-sub">${n ? `${n} ${n === 1 ? 'place is' : 'places are'} not filled in yet.` : `${this.title}, ready to go.`}</p>
        ${n ? `<label class="sd-tick"><input type="checkbox" id="sd-skip" checked><span><b>Leave them out</b><small>A point with a blank in it is left out whole. Nothing in your file changes.</small></span></label>` : ''}
        <div class="dp-tiles sd-out">${t('send', 'i-share', 'Send PDF')}${t('save', 'i-pdf', 'Save PDF in Files')}${t('print', 'i-print', 'Print')}${t('jpg', 'i-image', 'As pictures')}${t('down', 'i-import', 'PDF to this device')}${this.outs?.(t) || ''}${t('back', 'i-cloud', 'Back up now')}</div>
        <div id="sd-busy" class="tiny" role="status"></div><button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
      $('#sheet-content').addEventListener('click', async e => {
        const b = e.target.closest('[data-out]'); if (!b || this.busy) return; const skip = Boolean($('#sd-skip')?.checked), name = this.fileName(); this.busy = true; $('#sd-busy').textContent = 'Making it…';
        try { await this.give(b.dataset.out, skip, name); } catch (err) { console.error(err); toast(err.message || 'Could not make it'); } finally { this.busy = false; const s = $('#sd-busy'); if (s) s.textContent = ''; }
      });
    },
    async give(a, skip, name) {
      if (a === 'back') { Sheet.close(); await Editor.save(); return ACTIONS['backup-now'](); }
      if (a === 'word' || a === 'doc' || a === 'text') return this.giveMore(a, skip, name);
      const bytes = await this.bytes(skip), blob = new Blob([bytes], { type: 'application/pdf' });
      if (a === 'send') return Share.send(blob, `${name}.pdf`);
      if (a === 'down') { Sheet.close(); return downloadBlob(blob, `${name}.pdf`); }
      if (a === 'print') { Sheet.close(); return Studio.print(blob, name); }
      if (a === 'save') { const rec = await Storage.save({ name: `${name}.pdf`, kind: 'pdf', bucket: 'recent' }, blob); await Workspace.reload(); Sheet.close(); return toast(`Saved "${rec.name}" in Files`); }
      if (a === 'jpg') { const pics = await Leaf.pictures(bytes); for (const [i, c] of pics.entries()) await Storage.save({ name: `${name}${pics.length > 1 ? ` ${i + 1}` : ''}.jpg`, kind: 'image', bucket: 'recent' }, await canvasBlob(c, 'image/jpeg', .92)); await Workspace.reload(); Sheet.close(); return toast(pics.length > 1 ? `${pics.length} pictures saved in Files` : 'Picture saved in Files'); }
    },
    /** Asked of the page: how many sheets it takes. */
    count(data = this.data) { const was = this.data, host = document.createElement('div'); host.className = 'lf-hidden'; document.body.append(host); try { this.data = data; return Leaf.build(host, this.spec('')).length; } finally { this.data = was; host.remove(); } }
  }
};

/* Choosing a resume or a bill to start from. Every card is the real page, made
 * small; only those near the screen are drawn. */
const Gallery = {
  KEY: 'fylunor.gallery.v1',
  SETS: {},                      // kind -> { title, one, all(), shelves(), sample(t), make(t), wear(t, data), first: [names], empty }
  mem() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch { return {}; } },
  keep(kind, x) { const m = this.mem(); m[kind] = { star: [], late: [], ...m[kind], ...x }; try { localStorage.setItem(this.KEY, JSON.stringify(m)); } catch { /* private mode */ } },
  of(kind) { return { star: [], late: [], col: '', ...this.mem()[kind] }; },

  async open(kind, ed = null) { if (!this.now || this.now.kind !== kind) this.now = { kind, shelf: '', typed: '' }; this.now.ed = ed; await this.words(this.lang()); this.paint(); },

  /* A kind with `langs` can be had in Hindi and Telugu. The choice is the one made for letters. */
  lang() { return this.SETS[this.now.kind].langs ? Library.lang() : 'en'; },
  async words(lang) { const set = this.SETS[this.now.kind]; if (set.langs && lang !== 'en') try { await Words.load(set.langs, lang); } catch (err) { console.warn(err); toast('That language could not be opened'); } },
  list() { return this.SETS[this.now.kind].all(this.now.lang || this.lang()); },
  paint() {
    const s = this.now, set = this.SETS[s.kind], lang = this.lang(); s.lang = lang; const all = this.list(); this.eye?.disconnect(); this.queue = [];
    Face.now = `tools/${s.kind}`;
    Sheet.open(`<h2 id="sheet-title">${s.ed ? 'Change the design' : set.title}</h2><p class="sheet-sub">${all.length} designs, no two the same. ${s.ed ? 'Your words stay.' : 'Tap one to see it large.'}</p>
      <div class="search tp-find"><svg><use href="#i-search"/></svg><input id="lb-q" type="search" placeholder="${esc(set.hint)}" aria-label="Search" autocomplete="off" value="${esc(s.typed)}"></div>
      <div class="tp-kinds" id="lb-shelves"></div>${set.langs ? `<div class="lb-langs" id="lb-langs" role="radiogroup" aria-label="Language of the page">${Object.entries(DOC_LANGS).map(([k, l]) => `<button type="button" role="radio" data-lang="${k}" lang="${k}" aria-checked="${k === lang}" class="${k === lang ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}<div id="lb-list"></div>`);
    $('#lb-langs')?.addEventListener('click', async e => { const l = e.target.closest('[data-lang]')?.dataset.lang; if (!l) return; try { localStorage.setItem('fylunor.tpl.lang', l); } catch { /* private mode */ } await this.words(l); s.shelf = ''; const at = $('#sheet').scrollTop; this.paint(); $('#sheet').scrollTop = at; });
    this.eye = new IntersectionObserver(seen => { for (const e of seen) { const el = e.target; if (e.isIntersecting) { if (!el.firstChild) this.want(el); } else { this.queue = this.queue.filter(x => x !== el); el.replaceChildren(); } } }, { root: $('#sheet'), rootMargin: '400px 0px' });
    $('#lb-shelves').addEventListener('click', e => { const b = e.target.closest('[data-shelf]'); if (b) { s.shelf = b.dataset.shelf; this.fill(); $('#lb-shelves .on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); } });
    let wait = 0; $('#lb-q').addEventListener('input', e => { clearTimeout(wait); wait = setTimeout(() => { s.typed = e.target.value; this.fill(); }, 140); });
    $('#lb-list').addEventListener('click', e => this.tap(e)); this.fill();
  },
  card(t) {
    const on = this.of(this.now.kind).star.includes(t.id), lang = t.lang && t.lang !== 'en' ? ` lang="${t.lang}"` : '';
    return `<div class="lb-card"><button type="button" class="lb-pick" data-id="${t.id}" aria-label="${esc(t.name)}"${lang}><span class="lb-pic is-leaf" aria-hidden="true"></span><b${lang}>${esc(t.name)}</b></button><button type="button" class="lb-star${on ? ' on' : ''}" data-star="${t.id}" aria-pressed="${on}" aria-label="Star ${esc(t.name)}">${icon(on ? 'i-star-on' : 'i-star')}</button></div>`;
  },
  fill() {
    const s = this.now, set = this.SETS[s.kind], list = $('#lb-list'), m = this.of(s.kind); if (!list) return;
    // Someone typing in Hindi or Telugu has already said which language they want.
    const typed = !set.langs ? '' : /[\u0900-\u097F]/.test(s.typed) ? 'hi' : /[\u0C00-\u0C7F]/.test(s.typed) ? 'te' : ''; s.lang = typed || this.lang();
    if (typed && !Words.has(set.langs, typed)) this.words(typed).then(() => { if (this.now === s && s.lang === typed && Words.has(set.langs, typed)) this.fill(); });
    const all = this.list(); this.eye.disconnect(); this.queue = [];
    const shelves = [...new Set(all.map(t => t.shelf))], by = ids => ids.map(i => all.find(t => t.id === i)).filter(Boolean), stars = by(m.star), late = by(m.late), want = Library.words(s.typed).split(' ').filter(Boolean);
    if (s.shelf && !shelves.includes(s.shelf) && !(s.shelf === '*' && stars.length)) s.shelf = '';
    const chip = (v, l, i = '') => `<button type="button" class="dp-chip${s.shelf === v ? ' on' : ''}" data-shelf="${esc(v)}" aria-pressed="${s.shelf === v}">${i}${esc(l)}</button>`, at = $('#lb-shelves').scrollLeft;
    $('#lb-shelves').innerHTML = chip('', 'All') + (stars.length ? chip('*', 'Starred', icon('i-star-on')) : '') + shelves.map(x => chip(x, x)).join(''); $('#lb-shelves').scrollLeft = at;
    const head = (t, n) => `<div class="lb-head"><h3>${esc(t)}</h3>${n ? `<span>${n}</span>` : ''}</div>`, grid = h => `<div class="lb-grid">${h}</div>`, cards = l => l.map(t => this.card(t)).join('');
    const empty = s.ed ? '' : `<div class="lb-card"><button type="button" class="lb-pick" data-id="empty"><span class="lb-pic is-new is-leaf" aria-hidden="true">${icon('i-plus')}</span><b>Start empty</b><small>${esc(set.empty)}</small></button></div>`;
    let html = '';
    if (want.length) {
      const pool = s.shelf === '*' ? stars : s.shelf ? all.filter(t => t.shelf === s.shelf) : all, got = pool.map(t => { const w = ` ${t.find ||= Library.words(`${t.name} ~ ${t.words}`)}`, name = ` ${Library.words(`${t.name} ${t.en || ''}`)}`; let n = 0; for (const x of want) { if (name.includes(` ${x}`)) n += 10; else if (w.includes(` ${x}`)) n += 3; else return [0, t]; } return [n, t]; }).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
      html = got.length ? head('Found', got.length) + grid(cards(got)) : '<p class="tiny lb-none" role="status">Nothing answers to that. Try another word.</p>';
    } else if (s.shelf) { const got = s.shelf === '*' ? stars : all.filter(t => t.shelf === s.shelf); html = head(s.shelf === '*' ? 'Starred' : s.shelf, got.length) + grid(cards(got)); }
    else { const first = late.length ? late.slice(0, 5) : set.first.map(n => all.find(t => (t.en || t.name) === n)).filter(Boolean); html = head(late.length ? 'Used lately' : 'Good to start with') + grid(empty + cards(first)); for (const f of shelves) { const got = all.filter(t => t.shelf === f); html += head(f, got.length) + grid(cards(got)); } }
    list.innerHTML = html; for (const el of $$('#lb-list .lb-pic:not(.is-new)')) this.eye.observe(el);
  },
  /* Fonts are fetched side by side; a page waits in line only once its own are here. */
  async want(el) {
    const id = el.closest('.lb-pick')?.dataset.id; if (!id || el.waits) return; el.waits = true;
    await new Promise(r => setTimeout(r, 60)); // passed by in a fast scroll: not worth starting
    try { if (!el.isConnected || !this.near(el)) return; const spec = this.spec(id, 'clean', true); await Leaf.ready(spec); if (!el.isConnected || !this.near(el) || el.firstChild) return; el.spec = spec; this.queue.push(el); this.draw(); } catch (err) { console.warn(err); } finally { el.waits = false; }
  },
  near(el) { const r = el.getBoundingClientRect(); return r.bottom > -400 && r.top < innerHeight + 400; },
  /* One page in each frame, so that the list still moves under the finger. What is on the screen comes first. */
  async draw() {
    if (this.drawing) return; this.drawing = true;
    try {
      while (this.queue.length) {
        await new Promise(r => requestAnimationFrame(r));
        const mid = innerHeight * .6, far = e => { const r = e.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - mid); }; let at = 0, best = 1 / 0; this.queue.forEach((e, i) => { const d = far(e); if (d < best) { best = d; at = i; } });
        const [el] = this.queue.splice(at, 1), spec = el?.spec; if (!spec) continue; el.spec = null; if (!el.isConnected || el.firstChild || !this.near(el)) continue;
        Leaf.show(el, spec, el.clientWidth);
      }
    } catch (err) { console.warn(err); } finally { this.drawing = false; }
  },
  spec(id, seen, one, col = '') { const s = this.now, set = this.SETS[s.kind], t = this.list().find(x => x.id === id), d = s.ed ? set.wear(t, s.ed.data) : set.make(t); if (col) d.look = { ...d.look, col }; return set.page(d, { seen, one }); },

  tap(e) {
    const star = e.target.closest('[data-star]'), b = e.target.closest('.lb-pick'), s = this.now;
    if (star) { const id = star.dataset.star, l = this.of(s.kind).star, on = !l.includes(id); this.keep(s.kind, { star: on ? [id, ...l] : l.filter(x => x !== id) }); for (const x of $$(`#lb-list [data-star="${id}"]`)) { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.innerHTML = icon(on ? 'i-star-on' : 'i-star'); } return toast(on ? 'Starred' : 'Star taken off'); }
    if (!b) return; if (b.dataset.id === 'empty') { Sheet.close(); return Editor.open(s.kind); } this.see(b.dataset.id);
  },
  see(id) {
    const s = this.now, set = this.SETS[s.kind], t = this.list().find(x => x.id === id), at = $('#sheet').scrollTop, lang = t.lang && t.lang !== 'en' ? ` lang="${t.lang}"` : ''; let col = this.of(s.kind).col; this.eye?.disconnect(); this.queue = [];
    Sheet.open(`<h2 id="sheet-title"${lang}>${esc(t.name)}</h2><p class="sheet-sub">${esc(t.shelf)}</p><div class="lb-big is-leaf" id="lb-big" tabindex="0" role="img" aria-label="The page, as it will open"></div>
      <p class="dp-label">Colour</p><div class="lb-cols" id="lb-cols">${Object.entries(Leaf.COLOURS).map(([k, c]) => `<button type="button" data-col="${k}" style="--c:${c[1]}" aria-label="${c[0]}"></button>`).join('')}</div>
      <div class="fl-go lb-go"><button type="button" class="btn btn-primary" id="lb-use">${s.ed ? 'Use this design' : 'Use this'}</button>${s.ed ? '<button type="button" class="btn btn-ghost" id="lb-all">Take its words too</button>' : ''}<button type="button" class="btn btn-quiet" id="lb-back">Back</button></div>`);
    const big = $('#lb-big'), own = () => Cv.design && s.kind === 'resume' ? Cv.design(id).col : Bill.design(id).col;
    const show = async () => { const spec = this.spec(id, 'clean', false, col); await Leaf.ready(spec); if (!big.isConnected) return; Leaf.show(big, spec, Math.min(big.clientWidth - 2, 620)); for (const b of $$('#lb-cols button')) { const on = b.dataset.col === (col || own()); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
    show();
    $('#lb-cols').addEventListener('click', e => { const b = e.target.closest('[data-col]'); if (!b) return; col = b.dataset.col === own() || b.dataset.col === col ? '' : b.dataset.col; this.keep(s.kind, { col }); show(); });
    const use = words => { this.keep(s.kind, { late: [id, ...this.of(s.kind).late.filter(x => x !== id)].slice(0, 12) }); Sheet.close(); if (s.ed) { s.ed.change(() => { const d = words ? set.make(t) : set.wear(t, s.ed.data); if (col) d.look = { ...d.look, col }; s.ed.data = d; }); return toast('Changed. Undo brings the old one back.'); } const d = set.make(t); if (col) d.look = { ...d.look, col }; set.start?.(d); Editor.open(s.kind, null, { name: set.name(t, d), content: JSON.stringify(d) }); };
    $('#lb-use').addEventListener('click', () => use(!s.ed)); $('#lb-all')?.addEventListener('click', () => use(true));
    $('#lb-back').addEventListener('click', () => { this.paint(); requestAnimationFrame(() => { $('#sheet').scrollTop = at; }); }); $('#sheet').scrollTop = 0;
  }
};
