/* Fylunor — a form being answered.
 *
 * One sheet of paper, drawn the same in the editor and when the phone is handed
 * to someone else. It is drawn once. Answering shows and hides questions and
 * keeps the totals right without drawing it again, so the keyboard never drops.
 */
const FormFill = {
  /**
   * @param d      the form
   * @param o      { answers, change(), hand: true when someone else holds the phone }
   */
  into(host, d, o) {
    const me = Object.create(this); me.d = d; me.o = o; me.host = host; me.at = 0; me.other = new Set();
    host.innerHTML = me.html();
    host.oninput = e => me.typed(e); host.onchange = e => me.typed(e, true); host.onclick = e => me.tap(e);
    $$('.ff-pad canvas', host).forEach(c => me.pad(c));
    me.fresh(); return me;
  },
  get a() { return this.o.answers; },
  f(id) { return this.d.fields.find(q => q.id === id); },
  T(s, more) { return esc(FormKit.tr(this.d, s, more)); },

  html() {
    const { look } = this.d; let n = 0;
    const parts = [{ head: null, fields: [] }]; for (const f of this.d.fields) f.type === 'section' ? parts.push({ head: f, fields: [] }) : parts[parts.length - 1].fields.push(f);
    return `<div class="ff${this.o.hand ? ' is-hand' : ''}" style="--c:${look.colour}"${look.lang ? ` lang="${look.lang}"` : ''}>
      <header class="ff-head">${look.logo ? `<img src="${look.logo}" alt="">` : ''}<div><h1>${esc(this.o.name || FormKit.tr(this.d, 'Form'))}</h1>${look.about ? `<p>${esc(look.about).replace(/\n/g, '<br>')}</p>` : ''}</div></header>
      ${look.steps ? '<div class="ff-way" role="progressbar" aria-label="' + this.T('How far') + '"><i></i></div>' : ''}
      ${parts.map((p, i) => `<section class="ff-part" data-part="${i}"${p.head ? ` data-f="${p.head.id}"` : ''}>${p.head ? `<h2>${esc(p.head.label || FormKit.tr(this.d, 'Next part'))}</h2>${p.head.hint ? `<p class="ff-hint">${esc(p.head.hint)}</p>` : ''}` : ''}
        ${p.fields.map(f => this.ask(f, FormKit.asks(f) && look.no !== false ? ++n : 0)).join('')}</section>`).join('')}
      <div class="ff-foot"></div></div>`;
  },

  ask(f, n) {
    if (f.type === 'note') return `<div class="ff-q ff-note" data-f="${f.id}">${esc(f.label).split(/\n+/).map(l => `<p>${l}</p>`).join('')}</div>`;
    const one = /^(short|long|email|phone|number|money|date|time|drop)$/.test(f.type), title = `${n ? `<b>${n}.</b> ` : ''}${esc(f.label || FormKit.tr(this.d, 'Question'))}${f.required ? ` <i class="ff-must" aria-label="${this.T('needed')}">*</i>` : ''}`;
    return `<div class="ff-q" data-f="${f.id}" data-t="${f.type}">${one ? `<label class="ff-ask" for="ff-${f.id}">${title}</label>` : `<p class="ff-ask" id="ffl-${f.id}">${title}</p>`}
      ${f.hint ? `<p class="ff-hint">${esc(f.hint)}</p>` : ''}${this.box(f)}<p class="ff-wrong" role="alert" hidden></p></div>`;
  },

  box(f) {
    const v = this.a[f.id], id = `ff-${f.id}`, at = `data-id="${f.id}"`, of = `role="group" aria-labelledby="ffl-${f.id}"`, S = x => esc(String(x ?? ''));
    const input = (type, more = '') => `<input class="ff-in" id="${id}" ${at} type="${type}" value="${S(v)}" ${more}>`;
    const pick = (o, on, kind, shown = o) => `<label class="ff-pick"><input type="${kind}" name="${id}" value="${S(o)}" ${at}${on ? ' checked' : ''}><span>${S(shown)}</span></label>`;
    switch (f.type) {
      case 'long': return `<textarea class="ff-in" id="${id}" ${at} rows="3">${S(v)}</textarea>`;
      case 'email': return input('email', 'inputmode="email" autocomplete="off" autocapitalize="off"');
      case 'phone': return input('tel', 'inputmode="tel" autocomplete="off"');
      case 'number': return input('text', 'inputmode="decimal" autocomplete="off"');
      case 'money': return `<div class="ff-money"><span>${S(f.unit)}</span>${input('text', 'inputmode="decimal" autocomplete="off"')}</div>`;
      case 'date': return input('date'); case 'time': return input('time');
      case 'drop': return `<select class="ff-in" id="${id}" ${at}><option value="">${this.T('Choose…')}</option>${f.options.map(o => `<option${o === v ? ' selected' : ''}>${S(o)}</option>`).join('')}</select>`;
      case 'yesno': return `<div class="ff-row" ${of}>${['Yes', 'No'].map(o => pick(o, v === o, 'radio', FormKit.tr(this.d, o))).join('')}</div>`;
      case 'checkbox': return `<label class="ff-pick"><input type="checkbox" ${at} data-tick${v === true ? ' checked' : ''}><span>${this.T('Yes')}</span></label>`;
      case 'choice': case 'multi': {
        const kind = f.type === 'multi' ? 'checkbox' : 'radio', has = f.type === 'multi' ? (Array.isArray(v) ? v : []) : v ? [v] : [], own = has.find(x => !f.options.includes(x));
        return `<div class="ff-list" ${of}>${f.options.map(o => pick(o, has.includes(o), kind)).join('')}${f.other ? `<label class="ff-pick"><input type="${kind}" name="${id}" value="" ${at} data-other${own !== undefined ? ' checked' : ''}><span>${this.T('Other')}</span></label><input class="ff-in" ${at} data-own type="text" value="${S(own)}" aria-label="${this.T('Other')}" placeholder="${this.T('Say what')}"${own === undefined ? ' hidden' : ''}>` : ''}</div>`;
      }
      case 'stars': return `<div class="ff-stars" ${of}>${Array.from({ length: f.top }, (_, i) => `<button type="button" data-star="${i + 1}" ${at} aria-label="${this.T('{n} of {m}', { n: i + 1, m: f.top })}">${icon('i-star')}</button>`).join('')}</div>`;
      case 'scale': return `<div class="ff-scale" ${of} style="--n:${f.max - f.min + 1}">${Array.from({ length: f.max - f.min + 1 }, (_, i) => `<button type="button" data-scale="${i + f.min}" ${at}>${i + f.min}</button>`).join('')}</div>${f.low || f.high ? `<p class="ff-ends"><span>${S(f.low)}</span><span>${S(f.high)}</span></p>` : ''}`;
      case 'grid': return `<div class="ff-grid">${f.rows.map((r, i) => `<div role="group" aria-label="${S(r)}"><p>${S(r)}</p><div class="ff-seg">${f.options.map(o => `<label><input type="radio" name="${id}-${i}" value="${S(o)}" ${at} data-row="${i}"${v?.[i] === o ? ' checked' : ''}><span>${S(o)}</span></label>`).join('')}</div></div>`).join('')}</div>`;
      case 'table': return `<div class="ff-table" data-table="${f.id}">${this.table(f)}</div>`;
      case 'total': return `<output class="ff-total" data-total="${f.id}"></output>`;
      case 'photo': return `<div class="ff-photos" data-photos="${f.id}">${this.photos(f)}</div>`;
      case 'sign': return v ? this.signed(f) : this.empty(f);
      default: return input('text', 'autocomplete="off"');
    }
  },
  table(f) {
    const v = Array.isArray(this.a[f.id]) ? this.a[f.id] : [], rows = Math.min(FormKit.ROWS, Math.max(f.start, v.length)), kind = { number: 'type="text" inputmode="decimal"', money: 'type="text" inputmode="decimal"', date: 'type="date"', short: 'type="text"' };
    return `<div class="ff-scroll"><table><thead><tr>${f.cols.map(c => `<th>${esc(c.label) || this.T('Column')}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: rows }, (_, r) => `<tr>${f.cols.map((c, i) => c.type === 'amount' ? `<td class="ff-sum" data-amount="${r}"></td>` : `<td><input ${kind[c.type]} autocomplete="off" data-id="${f.id}" data-cell="${r},${i}" value="${esc(String(v[r]?.[i] ?? ''))}" aria-label="${this.T('{c}, row {n}', { c: c.label || FormKit.tr(this.d, 'Column'), n: r + 1 })}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="ff-under">${rows < FormKit.ROWS ? `<button type="button" class="ff-more" data-addrow="${f.id}">${icon('i-plus')}${this.T('Add a row')}</button>` : ''}${f.sum && FormKit.sumCol(f) >= 0 ? `<output data-sum="${f.id}"></output>` : ''}</div>`;
  },
  photos(f) {
    const v = [].concat(this.a[f.id] || []).filter(Boolean);
    return `${v.map((s, i) => `<figure><img src="${esc(s)}" alt="${this.T('Photo {n}', { n: i + 1 })}"><button type="button" data-nophoto="${f.id},${i}" aria-label="${this.T('Take photo {n} away', { n: i + 1 })}">${icon('i-close')}</button></figure>`).join('')}${v.length < f.top ? `<button type="button" class="ff-more" data-snap="${f.id}">${icon('i-camera')}${this.T('Take a photo')}</button><button type="button" class="ff-more" data-photo="${f.id}">${icon('i-image')}${this.T('Choose one')}</button>` : ''}`;
  },
  empty(f) { return `<div class="ff-pad" data-pad="${f.id}"><canvas aria-label="${this.T('Sign here with a finger')}"></canvas><span>${this.T('Sign here')}</span><button type="button" class="ff-more" data-unsign="${f.id}" hidden>${this.T('Clear')}</button></div>`; },
  signed(f) { return `<div class="ff-pad is-done" data-pad="${f.id}"><img src="${esc(this.a[f.id])}" alt="${this.T('Signature')}"><button type="button" class="ff-more" data-unsign="${f.id}">${this.T('Sign again')}</button></div>`; },

  /* ================= answering ================= */
  set(f, v) { if (v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length)) delete this.a[f.id]; else this.a[f.id] = v; this.warn(f, ''); this.fresh(); this.o.change?.(f); },
  typed(e, end) {
    const el = e.target, f = this.f(el.dataset.id); if (!f) return;
    if (end && /^(text|email|tel|number|textarea)$/.test(el.type)) { const w = FormKit.wrong(this.d, f, this.a); if (w && FormKit.given(f, this.a[f.id]) && f.type !== 'grid') this.warn(f, w); return; }
    if (!end && /^(checkbox|radio|select-one)$/.test(el.type)) return;       // heard once, when it changes
    if (el.dataset.cell) { const [r, c] = el.dataset.cell.split(',').map(Number), v = Array.isArray(this.a[f.id]) ? this.a[f.id] : []; while (v.length <= r) v.push([]); while (v[r].length <= c) v[r].push(''); v[r][c] = el.value; while (v.length && !v[v.length - 1].some(x => String(x).trim())) v.pop(); return this.set(f, v); }
    if (el.dataset.row !== undefined) return this.set(f, { ...(this.a[f.id] || {}), [el.dataset.row]: el.value });
    if (el.dataset.tick !== undefined) return this.set(f, el.checked || '');
    if (/^(choice|multi)$/.test(f.type)) {
      const q = el.closest('.ff-list'), own = $('[data-own]', q), oth = $('[data-other]', q);
      if (own) { own.hidden = !oth.checked; if (el === oth && oth.checked) own.focus(); }
      const v = $$('input:checked:not([data-other])', q).map(i => i.value), mine = oth?.checked ? own.value.trim() : '';
      return this.set(f, f.type === 'multi' ? [...v, ...(mine ? [mine] : [])] : v[0] || mine);
    }
    this.set(f, el.value);
  },
  tap(e) {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
    if (x.star) { const f = this.f(x.id); return this.set(f, +x.star === this.a[f.id] ? '' : +x.star); }
    if (x.scale) { const f = this.f(x.id); return this.set(f, this.a[f.id] === +x.scale ? '' : +x.scale); }
    if (x.addrow) { const f = this.f(x.addrow), box = b.closest('.ff-table'), v = Array.isArray(this.a[f.id]) ? this.a[f.id] : [], now = $$('tbody tr', box).length; const was = f.start; f.start = Math.min(FormKit.ROWS, now + 1); void v; box.innerHTML = this.table(f); f.start = was; $(`[data-cell="${now},0"]`, box)?.focus({ preventScroll: true }); return this.fresh(); }
    if (x.snap || x.photo) return this.snap(this.f(x.snap || x.photo), Boolean(x.snap));
    if (x.nophoto) { const [id, i] = x.nophoto.split(','), f = this.f(id), v = [].concat(this.a[id] || []); v.splice(+i, 1); this.set(f, v); $(`[data-photos="${id}"]`, this.host).innerHTML = this.photos(f); return; }
    if (x.unsign) { const f = this.f(x.unsign), box = b.closest('.ff-pad'); this.set(f, ''); box.outerHTML = this.empty(f); return this.pad($(`[data-pad="${f.id}"] canvas`, this.host)); }
  },

  /** A photo, small enough that a form with many of them stays quick. */
  async snap(f, camera) {
    const file = camera ? await ScanIn.photo({ title: FormKit.tr(this.d, 'Take a photo'), place: 'form' }) : await new Promise(done => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => done(i.files[0] || null); i.addEventListener('cancel', () => done(null)); i.click(); });
    if (!file) return;
    try { const v = [].concat(this.a[f.id] || []); v.push(await FormFill.shrink(file)); this.set(f, v.slice(0, f.top)); const box = $(`[data-photos="${f.id}"]`, this.host); if (box) box.innerHTML = this.photos(f); }
    catch (err) { console.warn(err); toast(FormKit.tr(this.d, 'That picture could not be read')); }
  },
  async shrink(file, most = 1100) {
    const im = await createImageBitmap(file), k = Math.min(1, most / Math.max(im.width, im.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(im.width * k)), height: Math.max(1, Math.round(im.height * k)) }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); im.close?.();
    return c.toDataURL('image/jpeg', .74);
  },

  pad(c) {
    if (!c) return; const box = c.closest('.ff-pad'), f = this.f(box.dataset.pad); let last = null, ink = false, wait;
    const ready = () => { const r = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 3); if (!r.width) return null; if (!ink && c.width !== Math.round(r.width * k)) { c.width = Math.round(r.width * k); c.height = Math.round(r.height * k); } const g = c.getContext('2d'); g.setTransform(c.width / r.width, 0, 0, c.height / r.height, 0, 0); g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0B1430'; return { r, g }; };
    const at = (e, r) => ({ x: e.clientX - r.left, y: e.clientY - r.top });
    c.onpointerdown = e => { const s = ready(); if (!s) return; clearTimeout(wait); capture(c, e); last = at(e, s.r); ink = true; s.g.beginPath(); s.g.moveTo(last.x, last.y); s.g.lineTo(last.x + .01, last.y); s.g.stroke(); box.classList.add('has-ink'); $('[data-unsign]', box).hidden = false; };
    c.onpointermove = e => { if (!last) return; const s = ready(); for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(q, s.r); s.g.beginPath(); s.g.moveTo(last.x, last.y); s.g.lineTo(p.x, p.y); s.g.stroke(); last = p; } };
    const up = () => { if (!last) return; last = null; clearTimeout(wait); wait = setTimeout(() => { if (!c.isConnected) return; const s = this.trim(c); if (s) this.set(f, s); }, 250); };
    c.onpointerup = up; c.onpointercancel = up;
  },

  /** Only the ink, cut close. toDataURL and not toBlob, which waits for seconds on a phone. */
  trim(c) {
    const { width: w, height: h } = c, px = c.getContext('2d').getImageData(0, 0, w, h).data; let l = w, t = h, r = -1, b = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 12) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    if (r < 0) return ''; const m = 8, o = Object.assign(document.createElement('canvas'), { width: r - l + 1 + 2 * m, height: b - t + 1 + 2 * m }); o.getContext('2d').drawImage(c, m - l, m - t); return o.toDataURL('image/png');
  },

  /* ================= what shows ================= */
  /** Hidden and shown questions, stars, totals. Nothing is drawn again. */
  fresh() {
    const { d, a, host } = this, K = FormKit, parts = K.parts(d, a), on = new Set(parts.flatMap(p => [p.head?.id, ...p.fields.map(f => f.id)]).filter(Boolean));
    let n = 0;
    for (const f of d.fields) {
      const el = $(`[data-f="${f.id}"]`, host); if (!el) continue; el.classList.toggle('is-off', !on.has(f.id));
      if (K.asks(f) && on.has(f.id)) { n++; const b = d.look.no !== false && $('.ff-ask > b', el); if (b) b.textContent = `${n}.`; }
      const v = a[f.id];
      if (f.type === 'stars') $$('[data-star]', el).forEach(b => { const y = +b.dataset.star <= (v || 0); b.classList.toggle('on', y); $('use', b).setAttribute('href', y ? '#i-star-on' : '#i-star'); b.setAttribute('aria-pressed', +b.dataset.star === v); });
      if (f.type === 'scale') $$('[data-scale]', el).forEach(b => { const y = +b.dataset.scale === v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
      if (f.type === 'total') { const t = K.total(d, f, a); $('[data-total]', el).textContent = t === null ? '—' : K.money(t, f.unit); }
      if (f.type === 'table') { $$('[data-amount]', el).forEach(td => { const t = K.rowAmount(f, v?.[+td.dataset.amount]); td.textContent = t === null ? '' : K.money(t, f.unit); }); const s = $('[data-sum]', el), t = s && K.tableSum(f, v); if (s) s.textContent = t === null ? '' : `${FormKit.tr(d, 'Total')} ${/^(money|amount)$/.test(f.cols[K.sumCol(f)].type) ? K.money(t, f.unit) : K.money(t, '')}`; }
    }
    const secs = $$('.ff-part', host), seen = secs.filter(s => (s.dataset.f && on.has(s.dataset.f)) || (!s.dataset.f && $('.ff-q:not(.is-off)', s)));
    this.pages = seen; this.at = Math.min(this.at, Math.max(0, seen.length - 1));
    secs.forEach(s => s.classList.toggle('is-off', !seen.includes(s) || Boolean(d.look.steps && seen[this.at] !== s)));
    const way = $('.ff-way', host); if (way) { way.hidden = seen.length < 2; $('i', way).style.width = `${(this.at + 1) / Math.max(1, seen.length) * 100}%`; way.setAttribute('aria-valuenow', this.at + 1); way.setAttribute('aria-valuemax', seen.length); }
    this.o.fresh?.(this);
  },
  warn(f, text) { const el = $(`[data-f="${f.id}"]`, this.host); if (!el) return; const p = $('.ff-wrong', el); if (!p) return; p.textContent = text; p.hidden = !text; el.classList.toggle('is-wrong', Boolean(text)); },
  /** Every answer looked at; goes to the first that is wrong. `part` looks at one part only. */
  check(part = null) {
    let first = null;
    for (const f of FormKit.live(this.d, this.a)) {
      const el = $(`[data-f="${f.id}"]`, this.host); if (part && !part.contains(el)) continue;
      const w = FormKit.wrong(this.d, f, this.a); this.warn(f, w); if (w && !first) first = el;
    }
    if (!first) return true;
    if (this.d.look.steps) { const i = this.pages.indexOf(first.closest('.ff-part')); if (i >= 0 && i !== this.at) { this.at = i; this.fresh(); } }
    first.scrollIntoView({ block: 'center', behavior: Gesture.reduced() ? 'auto' : 'smooth' }); return false;
  },
  get steps() { return Boolean(this.d.look.steps && this.pages?.length > 1); },
  get last() { return !this.steps || this.at === this.pages.length - 1; },
  turn(by) { if (by > 0 && !this.check(this.pages[this.at])) return; this.at += by; this.fresh(); (this.host.closest('.fh-body') || this.host.closest('.ebody') || this.host).scrollTo?.({ top: 0 }); },
  /** Only what was asked: a hidden question's answer is left behind. */
  result() { const live = new Set(FormKit.live(this.d, this.a).map(f => f.id)); return structuredClone(Object.fromEntries(Object.entries(this.a).filter(([k]) => live.has(k)))); }
};

/* =========================================================
   The phone in someone else's hands: only the form, one person after another
   ========================================================= */
const FormHand = {
  el: null,
  T(s, more) { return esc(FormKit.tr(this.d, s, more)); },
  async open(d, name, keep) {
    const how = await this.ask(); if (!how) return;
    this.d = d; this.name = name; this.keep = keep; this.code = how.code; this.n = 0;
    const el = this.el = Object.assign(document.createElement('div'), { className: 'fh', id: 'form-hand' }); el.style.setProperty('--c', d.look.colour); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); if (d.look.lang) el.lang = d.look.lang;
    el.innerHTML = `<div class="fh-top"><span id="fh-n"></span><button type="button" data-fh="leave">${icon('i-lock')}<span>${this.T('Close')}</span></button></div><div class="fh-body" id="fh-body"></div>`;
    document.body.append(el); document.body.style.overflow = 'hidden'; statusIcons(true); Ads.sync?.();
    el.addEventListener('click', e => { const b = e.target.closest('[data-fh]'); if (b) this.act(b.dataset.fh); });
    this.onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.leave(); } }; addEventListener('keydown', this.onKey, true);
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may sleep */ }
    this.next();
  },
  ask() {
    return new Promise(done => {
      Sheet.open(`<div id="fh-ask"><h2 id="sheet-title">Hand over the phone</h2><p class="sheet-sub">Only this form shows. Each person fills it in, and the next one starts with a clean form.</p>
        <label class="form-field"><span>A code to close it (if you want one)</span><input class="ds-input" id="fh-code" type="text" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="4 numbers or more"></label>
        <p class="tiny" style="margin-top:var(--s3)">The code guards this form. The phone's own Home button still works.</p>
        <button type="button" class="btn btn-primary" data-go style="width:100%;margin-top:var(--s5)">Start</button><button type="button" class="btn btn-quiet" data-no style="width:100%;margin-top:var(--s2)">Cancel</button></div>`);
      const box = $('#fh-ask'), out = v => { Sheet.close(); done(v); };
      box.onclick = e => { if (e.target.closest('[data-no]')) return out(null); if (!e.target.closest('[data-go]')) return; const code = $('#fh-code').value.trim(); if (code && !/^\d{4,8}$/.test(code)) return toast('Use 4 to 8 numbers'); out({ code }); };
    });
  },
  next() {
    const body = $('#fh-body'); this.done = false; body.scrollTop = 0;
    this.fill = FormFill.into(body, this.d, { answers: {}, name: this.name, hand: true, fresh: f => this.foot(f) }); $('#fh-n').textContent = this.n ? FormKit.tr(this.d, '{n} done', { n: this.n }) : '';
  },
  foot(f) {
    const el = $('.ff-foot', f.host); if (!el) return; const html = `${f.steps && f.at ? `<button type="button" class="ff-btn is-quiet" data-fh="back">${this.T('Back')}</button>` : ''}<button type="button" class="ff-btn" data-fh="${f.last ? 'send' : 'on'}">${this.T(f.last ? 'Finish' : 'Next')}</button>`;
    if (el.dataset.was !== html) { el.innerHTML = html; el.dataset.was = html; }
  },
  async act(a) {
    if (a === 'leave') return this.leave(); if (a === 'on') return this.fill.turn(1); if (a === 'back') return this.fill.turn(-1);
    if (a === 'next') return this.next(); if (a !== 'send' || this.done || !this.fill.check()) return;
    this.done = true; const answers = this.fill.result();
    if (await this.keep(answers) === false) { this.done = false; return; }
    this.n++; const s = this.d.look.score && FormKit.scored(this.d) ? FormKit.score(this.d, answers) : null;
    $('#fh-body').innerHTML = `<div class="ff is-hand fh-thanks" style="--c:${this.d.look.colour}"><span class="fh-tick">${icon('i-check')}</span><h1>${this.T('Thank you')}</h1><p>${esc(this.d.look.thanks) || this.T('Your answers are kept.')}</p>${s ? `<p class="fh-score">${this.marks(s)}</p>` : ''}<button type="button" class="ff-btn" data-fh="next">${this.T('Next person')}</button></div>`;
    $('#fh-n').textContent = FormKit.tr(this.d, '{n} done', { n: this.n }); $('#fh-body').scrollTop = 0;
  },
  /** Hindi says the total first: 10 में से 7. */
  marks(s) { const of = `<small>${this.T('out of {n}', { n: s.of })}</small>`; return this.d.look.lang === 'hi' ? `${of} ${s.got}` : `${s.got} ${of}`; },
  async leave() {
    if (!this.el || this.asking) return; this.asking = true;
    try {
      const half = !this.done && Object.keys(this.fill.a).length > 0;
      if (this.code) { const v = await this.over(() => Dialog.ask({ title: 'Close the form', message: half ? 'The answers now on the screen are not kept.' : 'Type the code you chose.', type: 'password', placeholder: 'Code', ok: 'Close' })); if (v === null) return; if (v !== this.code) return toast('That is not the code'); }
      else if (half && !await this.over(() => Dialog.confirm({ title: 'Close the form?', message: 'The answers now on the screen are not kept.', ok: 'Close it', cancel: 'Go on' }))) return;
      this.close();
    } finally { this.asking = false; }
  },
  /** A pop-up has to come above the form it belongs to. */
  async over(ask) { document.body.classList.add('fh-ask'); const shut = new Promise(done => { const t = setInterval(() => { if (!Sheet.isOpen) { clearInterval(t); setTimeout(() => done(null), 60); } }, 120); }); try { return await Promise.race([ask(), shut]); } finally { document.body.classList.remove('fh-ask'); } },
  close() { if (!this.el) return; removeEventListener('keydown', this.onKey, true); this.el.remove(); this.el = null; document.body.style.overflow = ''; this.lock?.release?.().catch(() => {}); this.lock = null; statusIcons(State.data.prefs.theme === 'light'); Ads.sync?.(); Editor.active?.handed?.(this.n); }
};
