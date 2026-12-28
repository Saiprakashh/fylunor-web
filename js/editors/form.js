/* Fylunor — the form editor.
 *
 * Three views of one file. Build makes the questions, one open at a time. Fill
 * answers them. Answers shows what everybody said. What it does not do is put a
 * form on the internet: there is no server here to receive anything, so other
 * people answer on this phone or in a PDF that is read back in.
 */
EDITORS.form = () => ({
  title: 'Form', ext: 'json', mime: 'application/json', mode: 'build', open: null, editing: null, past: [], ahead: [],

  toolbar() {
    const t = (act, ic, label) => `<button class="etool pe-tool" type="button" data-fm="${act}">${icon(ic)}<span>${label}</span></button>`;
    return `<div class="doc-bar pe-bar fq-bar" role="toolbar" aria-label="Form tools">
      <div class="dp-seg fq-modes" role="tablist">${[['build', 'Build'], ['fill', 'Fill'], ['answers', 'Answers']].map(([v, l]) => `<button type="button" role="tab" data-fm="mode" data-v="${v}">${l}</button>`).join('')}</div>
      ${t('add', 'i-plus', 'Question')}${t('look', 'i-sparkle', 'Look')}${t('give', 'i-share', 'Send')}</div>`;
  },

  async mount(host, rec, content) {
    this.d = FormKit.read(typeof content === 'string' ? content : content ? await content.text() : '');
    this.mode = this.d.entries.length ? 'answers' : this.d.fields.length && Object.keys(this.d.answers).length ? 'fill' : 'build';
    host.innerHTML = '<div class="fm" id="fm"></div>'; this.host = host; this.el = $('#fm', host); this.now = this.snap();
    const tools = $('#editor-tools'), on = (el, ev, fn) => { el.addEventListener(ev, fn); (this.off ||= []).push(() => el.removeEventListener(ev, fn)); };
    const run = e => { const b = e.target.closest('[data-fm]'); if (!b || b.disabled || /^(INPUT|SELECT|TEXTAREA)$/.test(b.tagName)) return; e.preventDefault(); Promise.resolve(this.act(b.dataset.fm, b.dataset.v || '', b)).catch(err => { console.error(err); toast('That did not work'); }); };
    on(tools, 'click', run); on(this.el, 'click', run);
    on(this.el, 'input', e => this.typed(e)); on(this.el, 'change', e => this.typed(e, true));
    on(this.el, 'pointerdown', e => { const g = e.target.closest('.fq-grip'); if (g) this.drag(e, g); });
    on(document, 'keydown', e => { if (App.screen !== 'editor' || Sheet.isOpen || FormHand.el || this.mode !== 'build' || !(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea')) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); this.step(k === 'y' || e.shiftKey ? 1 : -1); } });
    this.draw();
  },
  q(id) { return this.d.fields.find(f => f.id === id); },
  get name() { return ($('#editor-title').value.trim() || 'Form').replace(/\.(json|form)$/i, ''); },

  /* ================= changes, and taking them back ================= */
  snap() { return JSON.stringify({ look: this.d.look, fields: this.d.fields }); },
  commit(redraw = true, names = null) {
    const n = this.snap(); if (n !== this.now || names) { this.past.push({ was: this.now, names }); if (this.past.length > 80) this.past.shift(); this.ahead = []; this.now = n; Editor.markDirty(); }
    if (redraw) this.draw(); else this.buttons();
  },
  step(by) {
    const from = by < 0 ? this.past : this.ahead, to = by < 0 ? this.ahead : this.past, s = from.pop(); if (!s) return;
    to.push({ was: this.now, names: s.names }); if (s.names) this.rename(s.names.id, ...(by < 0 ? [s.names.to, s.names.from] : [s.names.from, s.names.to]), false);
    Object.assign(this.d, JSON.parse(s.was)); this.now = s.was; if (this.open && !this.q(this.open)) this.open = null; Editor.markDirty(); this.draw();
  },
  buttons() { for (const [a, l] of [['undo', this.past], ['redo', this.ahead]]) { const b = $(`[data-fm="${a}"]`, this.el); if (b) b.disabled = !l.length; } const c = $('#fq-count'); if (c) c.textContent = this.sayCount(); },
  sayCount() { const n = this.d.fields.filter(f => FormKit.asks(f)).length; return `${n} question${n === 1 ? '' : 's'}`; },
  /** A choice given another name keeps the answers that were already given for it. */
  rename(id, from, to, rules = true) {
    const f = this.q(id), swap = v => Array.isArray(v) ? v.map(x => x === from ? to : x) : v === from ? to : v;
    for (const a of [this.d.answers, ...this.d.entries.map(e => e.answers)]) { if (a[id] === undefined) continue; if (f?.type === 'grid') { for (const k in a[id]) a[id][k] = swap(a[id][k]); } else a[id] = swap(a[id]); }
    if (!rules) return; if (f?.right) f.right = swap(f.right); for (const q of this.d.fields) if (q.when?.id === id) q.when.v = swap(q.when.v);
  },
  /* Kinds that keep an answer the same way can be changed into each other. */
  SAME: [/^(short|long|email|phone|number|money|date|time|choice|drop|yesno)$/, /^(stars|scale)$/],
  fits(a, b) { return a === b || this.SAME.some(re => re.test(a) && re.test(b)); },

  /* ================= drawing ================= */
  draw() {
    $$('#editor-tools [data-fm="mode"]').forEach(b => { const on = b.dataset.v === this.mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $$('#editor-tools :is([data-fm="add"], [data-fm="look"])').forEach(b => { b.hidden = this.mode !== 'build'; });
    this.fill = null; this.el.oninput = this.el.onchange = this.el.onclick = null; this.el.dataset.mode = this.mode; $('#screen-editor').dataset.formMode = this.mode;
    if (this.mode === 'fill') return this.drawFill(); if (this.mode === 'answers') return this.drawAnswers();
    const { d } = this;
    if (!d.fields.length) { this.el.innerHTML = this.first(); this.finding(); return; }
    let n = 0;
    this.el.innerHTML = `<div class="fq-top"><span id="fq-count">${this.sayCount()}</span><span class="doc-history"><button type="button" data-fm="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-fm="redo" aria-label="Redo">${icon('i-redo')}</button></span></div>
      <button type="button" class="fq-head" data-fm="look" style="--c:${d.look.colour}">${d.look.logo ? `<img src="${d.look.logo}" alt="">` : ''}<span><b>${esc(this.name)}</b><small>${esc(d.look.about || 'Tap to add a few words, a colour and a logo')}</small></span></button>
      <div class="fq-list" id="fq-list">${d.fields.map(f => { const no = FormKit.asks(f) ? ++n : 0; return f.id === this.open ? this.card(f, no) : this.row(f, no); }).join('')}</div>
      <button type="button" class="fq-add" data-fm="add">${icon('i-plus')}Add a question</button>`;
    $$('textarea[data-k]', this.el).forEach(t => this.grow(t)); this.buttons();
  },
  first() {
    return `<div class="fq-first"><img src="assets/kinds/form.webp" alt="" width="84" height="84" draggable="false"><h2>Make a form</h2>
      <p>Start with one that is ready, or add your own questions.</p>
      <div class="fq-go"><button type="button" class="btn btn-primary" data-fm="add">${icon('i-plus')}Add a question</button><button type="button" class="btn btn-ghost" data-fm="text">${icon('i-write')}From a list</button><button type="button" class="btn btn-ghost" data-fm="paper">${icon('i-scan')}From a paper form</button></div>
      <p class="dp-label">Ready-made · ${Object.keys(FORM_STARTS).length}</p>
      <label class="fq-find">${icon('i-search')}<input type="search" id="fq-find" placeholder="Find a form: rent, school, order" aria-label="Find a ready-made form" autocomplete="off"></label>
      <div class="lb-langs fq-langs" id="fq-langs" role="radiogroup" aria-label="Language of the form">${this.langs(Library.lang(), 'tongue')}</div>
      <div class="dp-row is-scroll fq-shelves" id="fq-shelves">${FORM_GROUPS.map(([l], i) => `<button type="button" class="dp-chip${i === this.shelf ? ' on' : ''}" data-fm="shelf" data-v="${i}">${l}</button>`).join('')}</div>
      <div class="fq-starts" id="fq-starts">${this.starts()}</div></div>`;
  },
  shelf: 0,
  /** The forms on one shelf, or on all of them when a word is being looked for. */
  langs(on, act) { return Object.entries(DOC_LANGS).map(([k, l]) => `<button type="button" role="radio" data-fm="${act}" data-v="${k}" lang="${k}" aria-checked="${k === on}" class="${k === on ? 'on' : ''}">${l}</button>`).join(''); },
  /** The words of a language, or false when they cannot be read. */
  async tongue(lang) { if (lang === 'en') return true; try { await Words.load('forms', lang); return true; } catch (err) { console.warn(err); return false; } },
  /** Someone typing in Hindi or Telugu has already said which language they want. */
  inLang(q = '') { const l = /[\u0900-\u097F]/.test(q) ? 'hi' : /[\u0C00-\u0C7F]/.test(q) ? 'te' : Library.lang(); return Words.has('forms', l) ? l : 'en'; },
  starts(q = '') {
    const lang = this.inLang(q), named = k => FormKit.nameIn(lang, k);
    const flat = s => Library.words(s).replace(/\u093C/g, ''), words = flat(q).split(' ').filter(Boolean).map(w => w.length > 4 ? w.replace(/(?<=[\u0900-\u0C7F])\p{M}+$/u, '') : w), has = (s, w) => ` ${s}`.includes(` ${w}`), ids = words.length ? Object.keys(FORM_STARTS).map(k => { const [n, , about, text] = FORM_STARTS[k], name = flat(`${n} ${lang === 'en' ? '' : named(k)}`), also = flat(`${FORM_WORDS[k] || ''} ${FORM_GROUPS.find(g => g[1].includes(k))[0]}`), all = `${name} ${also} ${flat(`${about} ${text}`)} ${lang === 'en' ? '' : this.said(k, lang, flat)}`; return [k, words.every(w => has(all, w)) ? words.reduce((a, w) => a + (name.startsWith(w) ? 4 : has(name, w) ? 3 : has(also, w) ? 2 : 0), 0) : -1]; }).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).map(x => x[0]) : FORM_GROUPS[this.shelf][1];
    return ids.map(k => `<button type="button" data-fm="start" data-v="${k}">${icon(FORM_STARTS[k][1])}<span${lang === 'en' ? '' : ` lang="${lang}"`}>${esc(named(k))}</span></button>`).join('') || '<p class="fq-none">No form like that. Try another word, or add your own questions.</p>';
  },
  /** Every word of a ready-made form in another language, put together once for the search. */
  said(k, lang, flat) { const key = `${lang}:${k}`, m = this.heard ||= new Map(); if (!m.has(key)) { const s = FormKit.startIn(k, lang); m.set(key, flat([s.look.about, ...s.fields.flatMap(f => [f.label, ...(f.options || []), ...(f.rows || []), ...(f.cols || []).map(c => c.label)])].join(' '))); } return m.get(key); },
  finding() {
    const lang = Library.lang(); if (lang !== 'en' && !Words.has('forms', lang)) this.tongue(lang).then(ok => { const el = $('#fq-starts'); if (ok && el) el.innerHTML = this.starts($('#fq-find').value.trim()); });
    const i = $('#fq-find'); if (!i) return;
    i.oninput = e => { e.stopPropagation(); const q = i.value.trim(); $('#fq-shelves').hidden = Boolean(q); $('#fq-starts').innerHTML = this.starts(q); const l = /[\u0900-\u097F]/.test(q) ? 'hi' : /[\u0C00-\u0C7F]/.test(q) ? 'te' : ''; if (l && !Words.has('forms', l)) this.tongue(l).then(ok => { const now = $('#fq-find')?.value.trim(); if (ok && now) $('#fq-starts').innerHTML = this.starts(now); }); };
  },
  row(f, n) {
    const t = FormKit.TYPES[f.type], tags = [f.required && 'Needed', f.when && 'Sometimes', f.right !== undefined && `${f.marks} mark${f.marks === 1 ? '' : 's'}`].filter(Boolean);
    return `<article class="fq-q${f.type === 'section' ? ' is-part' : ''}" data-q="${f.id}"><button type="button" class="fq-grip" aria-label="Move it up or down">${icon('i-grip')}</button>
      <button type="button" class="fq-open" data-fm="open" data-v="${f.id}"><span class="fq-what">${n ? `<b>${n}.</b> ` : ''}${esc(f.label || t.label)}</span><span class="fq-kind">${icon(t.icon)}${t.label}${tags.length ? ` · ${tags.join(' · ')}` : ''}</span></button></article>`;
  },
  card(f, n) {
    const K = FormKit, t = K.TYPES[f.type], S = v => esc(String(v ?? '')), chip = (act, v, label, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-fm="${act}" data-v="${v}" aria-pressed="${Boolean(on)}">${label}</button>`;
    const inp = (k, v, label, more = '') => `<label class="fq-in"><span>${label}</span><input class="ds-input" data-k="${k}" value="${S(v)}" ${more}></label>`, sel = (k, list, cur, label) => `<label class="fq-in"><span>${label}</span><select class="ds-input" data-k="${k}">${list.map(([v, l]) => `<option value="${S(v)}"${String(v) === String(cur) ? ' selected' : ''}>${S(l)}</option>`).join('')}</select></label>`, num = 'type="text" inputmode="decimal"';
    const list = (k, items, add, most, right) => `<div class="fq-opts">${items.map((o, i) => `<div class="fq-opt">${right ? `<button type="button" class="fq-right${[].concat(f.right).includes(o) ? ' on' : ''}" data-fm="right" data-v="${i}" aria-label="${S(o)} is right" aria-pressed="${[].concat(f.right).includes(o)}">${icon('i-check')}</button>` : ''}<input class="ds-input" data-k="${k}" data-i="${i}" value="${S(o)}" aria-label="${add} ${i + 1}"><button type="button" class="icon-btn" data-fm="drop" data-v="${k},${i}" aria-label="Take ${S(o) || 'it'} away">${icon('i-close')}</button></div>`).join('')}${items.length < most ? `<button type="button" class="dp-chip" data-fm="more" data-v="${k}">${icon('i-plus')}${add}</button>` : ''}</div>`;
    let own = '';
    if (t.opts) own = list('options', f.options, 'Add a choice', 80, f.right !== undefined);
    if (f.type === 'grid') own = `<p class="dp-label">Rows</p>${list('rows', f.rows, 'Add a row', 30)}<p class="dp-label">What they choose from</p>${list('options', f.options, 'Add a choice', 7)}`;
    if (f.type === 'table') own = `<p class="dp-label">Columns</p><div class="fq-opts">${f.cols.map((c, i) => `<div class="fq-opt"><input class="ds-input" data-k="col" data-i="${i}" value="${S(c.label)}" aria-label="Column ${i + 1}"><select class="ds-input" data-k="coltype" data-i="${i}" aria-label="What goes in column ${i + 1}">${Object.entries(K.COLKINDS).map(([v, l]) => `<option value="${v}"${v === c.type ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="icon-btn" data-fm="drop" data-v="cols,${i}" aria-label="Take the column away">${icon('i-close')}</button></div>`).join('')}${f.cols.length < K.COLS ? `<button type="button" class="dp-chip" data-fm="more" data-v="cols">${icon('i-plus')}Add a column</button>` : ''}</div>${f.cols.some(c => c.type === 'amount') ? '<p class="tiny">“Multiplied” works itself out: the numbers in its row, times each other.</p>' : ''}<div class="dp-two">${inp('start', f.start, 'Rows to begin with', num)}${K.sumCol(f) >= 0 ? `<div class="fq-in"><span>Add it up</span><div class="dp-row">${chip('flip', 'sum', 'Show the total', f.sum)}</div></div>` : ''}</div>`;
    if (/^(number|money)$/.test(f.type)) own = `<div class="dp-two">${inp('min', f.min, 'No less than', num)}${inp('max', f.max, 'No more than', num)}</div>`;
    if (f.type === 'stars') own = sel('top', [3, 4, 5, 6, 7, 10].map(v => [v, v]), f.top, 'How many stars');
    if (f.type === 'scale') own = `<div class="dp-two">${sel('min', [[0, '0'], [1, '1']], f.min, 'From')}${sel('max', [3, 4, 5, 6, 7, 8, 9, 10].map(v => [v, v]), f.max, 'To')}</div><div class="dp-two">${inp('low', f.low, 'Words at the start', 'placeholder="Not happy"')}${inp('high', f.high, 'Words at the end', 'placeholder="Very happy"')}</div>`;
    if (f.type === 'photo') own = sel('top', [1, 2, 3, 4, 5, 6].map(v => [v, v]), f.top, 'How many photos');
    if (f.type === 'total') { const can = this.d.fields.filter(q => q !== f && K.canCount(q)); own = can.length ? `${sel('how', Object.entries(K.SUMS), f.how, 'What to do')}<p class="dp-label">With these</p><div class="fq-ticks">${can.map(q => `<button type="button" class="dp-chip${f.of.includes(q.id) ? ' on' : ''}" data-fm="of" data-v="${q.id}" aria-pressed="${f.of.includes(q.id)}">${S(q.label || K.TYPES[q.type].label)}</button>`).join('')}</div>` : '<p class="tiny">Add a number, money or table question first. This adds them up.</p>'; }
    if (f.unit !== undefined) own += sel('unit', [['₹', '₹ rupee'], ['$', '$ dollar'], ['€', '€ euro'], ['£', '£ pound'], ['', 'None']], f.unit, 'Money sign');
    const others = this.d.fields.filter(q => q !== f && (K.asks(q)) && !/^(photo|sign|grid|table)$/.test(q.type)), w = f.when, wq = w && this.q(w.id), picks = wq && (wq.type === 'yesno' ? ['Yes', 'No'] : wq.type === 'checkbox' ? [['Yes', 'Ticked'], ['No', 'Not ticked']] : K.TYPES[wq.type].opts ? wq.options : null);
    const ops = wq ? Object.entries(K.OPS).filter(([k]) => /^(more|less)$/.test(k) ? K.canCount(wq) || wq.type === 'number' : true) : [];
    return `<article class="fq-q is-open" data-q="${f.id}">
      <div class="fq-line"><button type="button" class="fq-grip" aria-label="Move it up or down">${icon('i-grip')}</button><button type="button" class="dp-chip" data-fm="kind">${icon(t.icon)}${t.label}${icon('i-down')}</button><span></span><button type="button" class="dp-chip fq-done" data-fm="shut">Done</button></div>
      <textarea class="ds-input fq-ask" data-k="label" rows="1" placeholder="${{ section: 'Name of this part', note: 'What people should read' }[f.type] || `Question ${n}`}" aria-label="${t.still ? 'Words' : 'The question'}">${S(f.label)}</textarea>
      ${f.hint !== undefined || this.hinting === f.id ? inp('hint', f.hint, f.type === 'section' ? 'A line under it' : 'Help under the question') : ''}
      ${own}
      ${f.right !== undefined ? `<div class="dp-two">${t.opts ? '' : f.type === 'yesno' ? sel('right', [['Yes', 'Yes'], ['No', 'No']], f.right, 'Right answer') : inp('right', f.right, 'Right answer')}${inp('marks', f.marks, 'Marks', num)}</div>${t.opts ? '<p class="tiny">Tap the tick beside the right answer.</p>' : ''}` : ''}
      ${wq ? `<div class="fq-when"><p class="dp-label">Only ask when</p>${sel('when-id', others.map(q => [q.id, q.label || K.TYPES[q.type].label]), w.id, 'This question')}<div class="dp-two">${sel('when-op', ops, w.op, 'The answer')}${/^(has|none)$/.test(w.op) ? '' : picks && !/^(more|less)$/.test(w.op) ? sel('when-v', picks.map(o => Array.isArray(o) ? o : [o, o]), w.v, 'This') : inp('when-v', w.v, 'This')}</div></div>` : ''}
      <div class="dp-row fq-set">${t.still || f.type === 'total' ? '' : chip('flip', 'required', 'Needed', f.required)}${f.type === 'note' ? '' : chip('flip', 'hint', 'Help words', f.hint !== undefined || this.hinting === f.id)}${t.opts && f.type !== 'drop' ? chip('flip', 'other', '“Other”', f.other) : ''}${others.length ? chip('flip', 'when', 'Only sometimes', w) : ''}${K.canScore(f.type) ? chip('flip', 'right', 'Right answer', f.right !== undefined) : ''}</div>
      <div class="fq-end">${[['up', 'i-up', 'Move up'], ['down', 'i-down', 'Move down'], ['twin', 'i-copy', 'Copy it'], ['delete', 'i-trash', 'Delete']].map(([a, i, l]) => `<button type="button" class="icon-btn" data-fm="${a}" aria-label="${l}" title="${l}">${icon(i)}</button>`).join('')}</div></article>`;
  },
  grow(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; },
  show(id) { requestAnimationFrame(() => $(`[data-q="${id}"]`, this.el)?.scrollIntoView({ block: 'nearest', behavior: Gesture.reduced() ? 'auto' : 'smooth' })); },

  /* ================= changing a question ================= */
  typed(e, end) {
    const el = e.target, k = el.dataset?.k, f = k && this.q(this.open); if (!f || this.mode !== 'build') return; const i = +el.dataset.i, v = el.value;
    if (el.tagName === 'SELECT' && !end) return;
    if (k === 'options' || k === 'rows') {
      const was = f[k][i]; if (!end) { this.held ??= { k, i, was }; f[k][i] = v; Editor.markDirty(); return; }
      const from = this.held?.k === k && this.held.i === i ? this.held.was : was, to = v.trim() || from; this.held = null; f[k][i] = to;
      if (k === 'options' && f.options.some((o, j) => j !== i && o === to)) { f.options[i] = el.value = from; toast('That choice is already there'); return; }
      el.value = to; if (from === to) return; if (k === 'options') this.rename(f.id, from, to); return this.commit(false, k === 'options' ? { id: f.id, from, to } : null);
    }
    switch (k) {
      case 'label': f.label = v; this.grow(el); break;
      case 'hint': f.hint = v; break;
      case 'col': f.cols[i].label = v; break;
      case 'coltype': f.cols[i].type = v; if (/^(money|amount)$/.test(v)) f.unit ??= '₹'; return this.commit();
      case 'when-id': { const q = this.q(v); f.when = { id: v, op: 'is', v: q.type === 'yesno' || q.type === 'checkbox' ? 'Yes' : q.options[0] || '' }; return this.commit(); }
      case 'when-op': f.when.op = v; return this.commit();
      case 'when-v': f.when.v = v; break;
      case 'min': case 'max': case 'top': case 'start': case 'marks': {
        if (!end) break; const n = FormKit.amount(v); if (n === null) { if (/^(number|money)$/.test(f.type)) delete f[k]; el.value = f[k] ?? ''; } else f[k] = n;
        Object.assign(f, FormKit.field(f)); if (/^(number|money)$/.test(f.type) && f.min !== undefined && f.max !== undefined && f.min > f.max) { [f.min, f.max] = [f.max, f.min]; } return this.commit(el.tagName !== 'SELECT' ? false : true);
      }
      default: f[k] = v;
    }
    if (end) this.commit(el.tagName === 'SELECT'); else Editor.markDirty();
  },

  async act(a, v, b) {
    const { d } = this, f = this.q(b?.closest?.('[data-q]')?.dataset.q || this.open), i = d.fields.indexOf(f);
    if (this.mode === 'build' && document.activeElement?.dataset?.k) document.activeElement.blur();       // what is half typed counts
    switch (a) {
      case 'mode': if (v === this.mode) return; if (this.mode === 'fill') this.editing = null; this.mode = v; this.open = null; this.draw(); return this.host.scrollTo?.({ top: 0 });
      case 'undo': return this.step(-1); case 'redo': return this.step(1);
      case 'open': this.open = v; this.hinting = null; this.draw(); return this.show(v);
      case 'shut': this.open = null; return this.draw();
      case 'add': return this.addSheet();
      case 'start': return this.useStart(v);
      case 'tongue': { try { localStorage.setItem('fylunor.tpl.lang', v); } catch { /* private mode */ } $('#fq-langs').innerHTML = this.langs(v, 'tongue'); $(`#fq-langs [data-v="${v}"]`).focus({ preventScroll: true }); if (!await this.tongue(v)) toast('That language could not be opened'); const el = $('#fq-starts'); if (el) el.innerHTML = this.starts($('#fq-find').value.trim()); return; }
      case 'shelf': { this.shelf = +v; const row = $('#fq-shelves'); $$('button', row).forEach(b => b.classList.toggle('on', b.dataset.v === v)); $('#fq-starts').innerHTML = this.starts(); return; }
      case 'text': return this.fromText();
      case 'paper': Sheet.close(); return ScanIn.into.form(this);
      case 'look': return this.lookSheet();
      case 'give': return this.giveSheet();
      case 'kind': return this.changeKind(f);
      case 'up': case 'down': { const to = i + (a === 'up' ? -1 : 1); if (to < 0 || to >= d.fields.length) return; d.fields.splice(i, 1); d.fields.splice(to, 0, f); this.commit(); return this.show(f.id); }
      case 'twin': { const c = FormKit.field({ ...structuredClone(f), id: FormKit.newId() }); d.fields.splice(i + 1, 0, c); this.open = c.id; this.commit(); return this.show(c.id); }
      case 'delete': d.fields.splice(i, 1); this.open = null; this.commit(); return toast('Deleted. Undo brings it back');
      case 'more': if (v === 'cols') f.cols.push({ label: '', type: 'short' }); else { const l = f[v]; let n = l.length + 1; const say = v === 'rows' ? 'Row' : 'Option'; while (l.includes(`${say} ${n}`)) n++; l.push(`${say} ${n}`); } this.commit(); { const all = $$(`[data-k="${v === 'cols' ? 'col' : v}"]`, this.el), x = all[all.length - 1]; x?.focus(); x?.select?.(); } return;
      case 'drop': { const [k, n] = v.split(','), least = { options: 2, rows: 1, cols: 1 }[k]; if (f[k].length <= least) return toast(k === 'options' ? 'It needs at least two choices' : 'It needs at least one'); const [gone] = f[k].splice(+n, 1); if (k === 'options' && f.right !== undefined) f.right = Array.isArray(f.right) ? f.right.filter(x => x !== gone) : f.right === gone ? f.options[0] : f.right; return this.commit(); }
      case 'right': { const o = f.options[+v]; if (f.type === 'multi') { const r = [].concat(f.right || []); f.right = r.includes(o) ? r.filter(x => x !== o) : [...r, o]; if (!f.right.length) f.right = [o]; } else f.right = o; return this.commit(); }
      case 'of': f.of = f.of.includes(v) ? f.of.filter(x => x !== v) : [...d.fields.map(q => q.id).filter(x => f.of.includes(x) || x === v)]; return this.commit();
      case 'flip': return this.flip(f, v);
      /* filling in */
      case 'keep': return this.keepNow(); case 'clear': if (Object.keys(d.answers).length > 2 && !await Dialog.confirm({ title: 'Clear these answers?', message: 'The form becomes empty again. Kept answers are not touched.', ok: 'Clear' })) return; d.answers = {}; Editor.markDirty(); return this.draw();
      case 'back': this.fill.turn(-1); return this.host.scrollTo?.({ top: 0 }); case 'on': this.fill.turn(1); return;
      case 'stop': this.editing = null; this.mode = 'answers'; return this.draw();
      /* answers */
      case 'tab': this.tab = v; return this.draw(); case 'entry': return this.entry(v);
      case 'hand': case 'readback': case 'sheet': case 'report': case 'pdf': case 'blank': case 'send': case 'doc': return this.out(a);
    }
  },
  flip(f, k) {
    if (k === 'hint') { if (f.hint !== undefined || this.hinting === f.id) { delete f.hint; this.hinting = null; } else this.hinting = f.id; this.commit(); return $('[data-k="hint"]', this.el)?.focus(); }
    if (k === 'when') { if (f.when) delete f.when; else { const i = this.d.fields.indexOf(f), can = q => FormKit.asks(q) && !/^(photo|sign|grid|table)$/.test(q.type) && q !== f, near = this.d.fields.slice(0, i).reverse().filter(can), q = near.find(x => /^(choice|drop|yesno|multi|checkbox)$/.test(x.type)) || near[0] || this.d.fields.find(can); f.when = { id: q.id, op: 'is', v: /^(yesno|checkbox)$/.test(q.type) ? 'Yes' : q.options[0] || '' }; } return this.commit(); }
    if (k === 'right') { if (f.right !== undefined) { delete f.right; delete f.marks; } else { f.right = f.type === 'multi' ? [f.options[0]] : f.type === 'yesno' ? 'Yes' : f.options[0] || ''; f.marks = 1; if (!FormKit.scored({ fields: this.d.fields.filter(q => q !== f) })) this.d.look.score = true; } return this.commit(); }
    f[k] = !f[k]; if (!f[k] && k !== 'required') delete f[k]; this.commit();
  },
  used(id) { return this.d.entries.filter(e => e.answers[id] !== undefined).length; },

  kinds(title, now) {
    return new Promise(done => {
      Sheet.open(`<div id="fq-kinds"><h2 id="sheet-title">${title}</h2>${FormKit.SETS.map(s => `<p class="dp-label">${s}</p><div class="dp-tiles">${Object.entries(FormKit.TYPES).filter(([, t]) => t.set === s).map(([k, t]) => `<button type="button" class="dp-tile${k === now ? ' on' : ''}" data-v="${k}">${icon(t.icon)}${t.label}</button>`).join('')}</div>`).join('')}</div>`);
      $('#fq-kinds').onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) { Sheet.close(); done(v); } };
    });
  },
  async addSheet() {
    const type = await this.kinds('Add a question'), f = FormKit.make(type), at = this.open ? this.d.fields.findIndex(q => q.id === this.open) + 1 : this.d.fields.length;
    this.mode = 'build'; this.d.fields.splice(at, 0, f); this.open = f.id; this.commit(); this.show(f.id); $('[data-k="label"]', this.el)?.focus({ preventScroll: true });
  },
  async changeKind(f) {
    const type = await this.kinds('What kind of answer?', f.type); if (type === f.type) return;
    const n = this.used(f.id), fits = this.fits(f.type, type), { d } = this;
    if (n && !fits && !await Dialog.confirm({ title: 'Change this question?', message: `${n} ${n === 1 ? 'person has' : 'people have'} already answered it. Their answers do not fit the new kind and will no longer show.`, ok: 'Change it' })) return;
    const next = FormKit.field({ ...f, type, right: undefined, options: f.options?.length ? f.options : undefined });
    if (!fits) { const old = f.id; next.id = FormKit.newId(); for (const q of d.fields) { if (q.when?.id === old) delete q.when; if (q.of) q.of = q.of.filter(x => x !== old); } delete d.answers[old]; }
    if (next.when && !this.q(next.when.id)) delete next.when;
    d.fields[d.fields.indexOf(f)] = next; this.open = next.id; this.commit();
  },
  async useStart(id) {
    const s = FormKit.startIn(id, this.inLang($('#fq-find')?.value)); this.d.fields = s.fields; this.d.look = { ...this.d.look, lang: undefined, ...s.look, colour: this.d.look.colour, logo: this.d.look.logo };
    const t = $('#editor-title'); if (/^Untitled form/.test(t.value)) t.value = s.name; this.open = null; this.commit(); this.host.scrollTo?.({ top: 0 });
  },
  /** Questions typed or pasted as plain lines, or taken from a file. */
  fromText(given = '', left = 0) {
    Sheet.open(`<div id="fq-text"><h2 id="sheet-title">${given ? 'Found on the paper' : 'Questions from a list'}</h2><p class="sheet-sub">${given ? `Take out what is not a question, and put right what was read wrong.${ScanKit.left(left)} ` : ''}One question on each line. Put choices under it, each starting with a dash. The kind of answer is chosen for you, and you can change it.</p>
      <textarea class="ds-input" id="fq-lines" rows="9" style="margin-top:var(--s4)" placeholder="Full name *&#10;Phone number&#10;How did you hear about us?&#10;- Friend&#10;- Poster&#10;- Internet" aria-label="Your questions">${esc(given)}</textarea>
      <p class="tiny" id="fq-found" style="margin-top:var(--s2)">A star at the end means it has to be answered.</p>
      <button type="button" class="btn btn-primary" data-go style="width:100%;margin-top:var(--s4)" disabled>Add them</button><button type="button" class="btn btn-ghost" data-file style="width:100%;margin-top:var(--s2)">${icon('i-files')}Take them from a file</button></div>`);
    const box = $('#fq-text'), t = $('#fq-lines'), see = () => { const l = FormKit.fromText(t.value), n = l.filter(f => FormKit.asks(f)).length; $('[data-go]', box).disabled = !l.length; $('#fq-found').textContent = l.length ? `${n} question${n === 1 ? '' : 's'}: ${l.slice(0, 4).map(f => FormKit.TYPES[f.type].label).join(', ')}${l.length > 4 ? '…' : ''}` : 'A star at the end means it has to be answered.'; };
    t.oninput = see; if (given) see();
    box.onclick = async e => {
      if (e.target.closest('[data-go]')) { const l = FormKit.fromText(t.value).slice(0, 300 - this.d.fields.length); Sheet.close(); this.d.fields.push(...l); this.open = null; this.commit(); return toast(`Added ${l.length}`); }
      if (e.target.closest('[data-file]')) { const f = await pickFile('.txt,.docx,.doc,.odt,.rtf,.pdf,.xlsx,.csv,.md,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); if (!f) return; $('#fq-found').textContent = 'Reading…'; try { t.value = await this.linesOf(f); see(); if (!t.value.trim()) $('#fq-found').textContent = 'No words were found in that file.'; } catch (err) { console.warn(err); $('#fq-found').textContent = 'That file could not be read.'; } }
    };
  },
  async linesOf(f) {
    const ext = Formats.ext(f.name), sheet = raw => (parseCsv(SheetBook.plain(raw))[0] || []).map(c => String(c ?? '').trim()).filter(Boolean).join('\n');
    if (/^(csv|tsv)$/.test(ext)) return sheet(await f.text());
    let html; if (ext === 'pdf') { const got = await DocFromPdf.read(new Uint8Array(await f.arrayBuffer())); if (got.scanned) return ''; html = got.content; } else { const out = await Formats.read(f); if (out.kind === 'sheet') return sheet(out.content); html = out.content; }
    const doc = new DOMParser().parseFromString(html, 'text/html'); for (const el of doc.querySelectorAll('br')) el.replaceWith('\n'); for (const li of doc.querySelectorAll('li')) li.prepend('- '); for (const h of doc.querySelectorAll('h1,h2,h3')) h.prepend('# ');
    return [...doc.body.querySelectorAll('p,li,h1,h2,h3,td,th,pre')].filter(el => !el.querySelector('p,li,td')).map(el => el.textContent.trim()).filter(Boolean).join('\n');
  },

  lookSheet() {
    const l = this.d.look, was = this.snap(), sw = (k, label, sub, on) => `<button type="button" class="fq-sw" role="switch" aria-checked="${on}" data-sw="${k}"><span>${label}<small>${sub}</small></span><i></i></button>`;
    Sheet.open(`<div id="fq-look"><h2 id="sheet-title">How it looks</h2>
      <p class="dp-label">Colour</p><div class="dp-row">${FormKit.COLOURS.map(c => `<button type="button" class="dp-dot${c === l.colour ? ' on' : ''}" style="--c:${c}" data-c="${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="dp-dot dp-any" aria-label="Any colour"><input type="color" value="${l.colour}"></label></div>
      <div class="ds-logo" id="fq-logo"></div>
      <label class="form-field"><span>A few words at the top</span><textarea class="ds-input" data-w="about" rows="2" placeholder="What this form is for">${esc(l.about)}</textarea></label>
      <label class="form-field"><span>Words when it is finished</span><textarea class="ds-input" data-w="thanks" rows="2" placeholder="Your answers are kept.">${esc(l.thanks)}</textarea></label>
      <div class="fq-sws">${sw('no', 'Number the questions', '1, 2, 3', l.no !== false)}${sw('steps', 'One part at a time', 'With Next and Back between the parts', l.steps === true)}${sw('score', 'Show the marks at the end', 'For questions with a right answer', l.score === true)}</div>
      <p class="dp-label">Buttons and messages on the form</p><div class="lb-langs" id="fq-tongue" role="radiogroup" aria-label="Language of the buttons and messages">${this.langs(l.lang || 'en', '')}</div><p class="tiny" style="margin-top:var(--s2)">Yes, No, Next, Sign here and the like. Your own questions stay as you wrote them.</p>
      <button type="button" class="btn btn-primary" data-act="close-sheet" style="width:100%;margin-top:var(--s5)">Done</button></div>`);
    const box = $('#fq-look'), logo = () => { $('#fq-logo').innerHTML = `${l.logo ? `<img src="${l.logo}" alt="Logo">` : ''}<button type="button" class="dp-chip" data-logo>${icon('i-image')}${l.logo ? 'Another logo' : 'Add a logo'}</button>${l.logo ? '<button type="button" class="dp-chip" data-nologo>Take it away</button>' : ''}`; }, done = () => { this.commit(this.mode === 'build'); };
    logo(); void was;
    box.onclick = async e => {
      const c = e.target.closest('[data-c]')?.dataset.c, s = e.target.closest('[data-sw]'), g = e.target.closest('#fq-tongue [data-v]')?.dataset.v;
      if (g) { if (g === 'en') delete l.lang; else l.lang = g; $$('#fq-tongue button').forEach(b => { const on = b.dataset.v === g; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); return done(); }
      if (c) { l.colour = c; $$('.dp-dot', box).forEach(x => x.classList.toggle('on', x.dataset.c === c)); return done(); }
      if (s) { const k = s.dataset.sw, on = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', on); if (k === 'no') { if (on) delete l.no; else l.no = false; } else if (on) l[k] = true; else delete l[k]; if (k === 'steps' && on && !this.d.fields.some(f => f.type === 'section')) toast('Add “New part” between your questions'); return done(); }
      if (e.target.closest('[data-nologo]')) { l.logo = ''; logo(); return done(); }
      if (e.target.closest('[data-logo]')) { const f = await pickFile('image/*'); if (!f) return; try { l.logo = await this.logo(f); logo(); done(); } catch { toast('That picture could not be read'); } }
    };
    box.oninput = e => { const k = e.target.dataset.w; if (k) { l[k] = e.target.value; Editor.markDirty(); } }; box.onchange = e => { if (e.target.type === 'color') { l.colour = e.target.value; $$('.dp-dot', box).forEach(x => x.classList.remove('on')); } done(); };
  },
  async logo(f) { const im = await createImageBitmap(f), k = Math.min(1, 360 / Math.max(im.width, im.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(im.width * k)), height: Math.max(1, Math.round(im.height * k)) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/png'); },

  /** A question carried by its handle. */
  drag(e, grip) {
    const card = grip.closest('.fq-q'), list = $('#fq-list', this.el); if (!card || e.button) return; e.preventDefault(); capture(grip, e);
    let y0 = e.clientY, moved = false, tick; const box = this.host.closest('.ebody') || this.host, last = { y: e.clientY };
    const place = () => {
      const y = last.y; if (!moved && Math.abs(y - y0) < 5) return; if (!moved) { moved = true; card.classList.add('is-held'); }
      for (const [near, fwd] of [[card.previousElementSibling, false], [card.nextElementSibling, true]]) { if (!near) continue; const r = near.getBoundingClientRect(), mid = r.top + r.height / 2; if (fwd ? y > mid : y < mid) { const was = card.offsetTop; fwd ? near.after(card) : near.before(card); y0 += card.offsetTop - was; break; } }
      card.style.transform = `translateY(${y - y0}px)`;
    };
    const auto = () => { const r = box.getBoundingClientRect(), by = last.y < r.top + 60 ? -9 : last.y > r.bottom - 60 ? 9 : 0; if (by && moved) { const was = box.scrollTop; box.scrollTop += by; y0 -= box.scrollTop - was; place(); } tick = requestAnimationFrame(auto); };
    const move = q => { last.y = q.clientY; place(); }, up = () => {
      cancelAnimationFrame(tick); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); card.style.transform = ''; card.classList.remove('is-held'); if (!moved) return;
      const ids = [...list.children].map(x => x.dataset.q); this.d.fields.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); this.commit();
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); tick = requestAnimationFrame(auto);
  },

  /* ================= filling in ================= */
  drawFill() {
    const { d } = this;
    if (!d.fields.length) { this.el.innerHTML = `<div class="fq-first"><h2>Nothing to fill in yet</h2><p>Add a question first.</p><div class="fq-go"><button type="button" class="btn btn-primary" data-fm="mode" data-v="build">Build the form</button></div></div>`; return; }
    const was = this.editing && d.entries.find(e => e.id === this.editing), answers = was ? this.draft ||= structuredClone(was.answers) : d.answers;
    this.el.innerHTML = '<div id="fq-paper"></div>';
    this.fill = FormFill.into($('#fq-paper'), d, { answers, name: this.name, change: () => { if (!was) Editor.markDirty(); }, fresh: f => this.foot(f, was) });
  },
  foot(f, was) {
    const el = $('.ff-foot', f.host); if (!el) return; const b = (act, label, quiet) => `<button type="button" class="ff-btn${quiet ? ' is-quiet' : ''}" data-fm="${act}">${label}</button>`;
    const html = `${f.steps && f.at ? b('back', 'Back', true) : ''}${f.last ? b('keep', was ? 'Save the changes' : 'Keep these answers') : b('on', 'Next')}${was ? b('stop', 'Leave them as they were', true) : f.last ? b('clear', 'Clear', true) : ''}`;
    if (el.dataset.was !== html) { el.innerHTML = html; el.dataset.was = html; }
  },
  async keepNow() {
    if (!this.fill.check()) return; const { d } = this, answers = this.fill.result();
    if (!Object.keys(answers).length) return toast('Nothing is filled in yet');
    if (this.editing) { const e = d.entries.find(x => x.id === this.editing); if (e) e.answers = answers; this.editing = this.draft = null; this.mode = 'answers'; this.tab = 'each'; Editor.markDirty(); this.draw(); return toast('Changed'); }
    if (!this.take(answers)) return; d.answers = {}; this.draw(); this.host.scrollTo?.({ top: 0 });
    const s = d.look.score && FormKit.scored(d) ? FormKit.score(d, answers) : null; toast(s ? `Kept. ${s.got} out of ${s.of}` : 'Kept. The form is ready for the next one');
  },
  take(answers, more = {}) {
    if (this.d.entries.length >= FormKit.MOST) { toast(`This form is full: ${FormKit.MOST} answers. Start a copy for more`); return false; }
    this.d.entries.push({ id: FormKit.newId('e'), at: Date.now(), from: '', answers, ...more }); Editor.markDirty(); return true;
  },
  handed(n) { if (n) { this.mode = 'answers'; this.draw(); toast(`${n} ${n === 1 ? 'person' : 'people'} answered`); } },

  /* ================= what everybody said ================= */
  drawAnswers() {
    const { d } = this, K = FormKit, L = d.entries, n = L.length, b = (act, ic, label) => `<button type="button" class="dp-tile" data-fm="${act}">${icon(ic)}${label}</button>`;
    if (!n) { this.el.innerHTML = `<div class="fq-first"><h2>No answers yet</h2><p>Hand over the phone, or send a PDF that people fill in and send back to you.</p><div class="dp-tiles fq-acts">${b('hand', 'i-people', 'Hand over the phone')}${b('send', 'i-pdf', 'PDF to send')}${b('readback', 'i-import', 'Read PDFs sent back')}</div></div>`; return; }
    this.tab ||= 'all';
    const bars = (list, all) => { const most = Math.max(1, ...list.map(x => x.n)); all ||= Math.max(1, list.reduce((x, y) => x + y.n, 0)); return `<div class="fq-bars">${list.map(x => `<div><span>${esc(x.label)}</span><i><s style="width:${x.n / most * 100}%"></s></i><b>${x.n}<small>${Math.round(x.n / all * 100)}%</small></b></div>`).join('')}</div>`; };
    const one = (f, i) => { const c = FormBack.count(d, f, L); return `<article class="fq-said"><h3><b>${i + 1}.</b> ${esc(f.label || 'Question')}</h3><p class="tiny">${c.n} of ${n} answered</p>${c.mean !== undefined && c.mean !== null ? `<p class="fq-mean"><b>${c.mean}</b> out of ${c.top}, on average</p>` : ''}${c.bars ? bars(c.bars, c.n) : ''}${c.grid ? c.grid.map(r => `<p class="fq-r">${esc(r.label)}</p>${bars(r.bars)}`).join('') : ''}${c.facts ? `<div class="fq-facts">${c.facts.map(([k, v]) => `<div><b>${esc(v)}</b><span>${k}</span></div>`).join('')}</div>` : ''}${c.said?.length ? `<ul>${c.said.slice(-6).reverse().map(t => `<li>${esc(t)}</li>`).join('')}</ul>${c.said.length > 6 ? `<p class="tiny">And ${c.said.length - 6} more, in “One by one”.</p>` : ''}` : ''}</article>`; };
    const marks = d.look.score && K.scored(d) ? L.map(e => K.score(d, e.answers)) : null;
    this.el.innerHTML = `<div class="fq-sum"><b>${n}</b><span>${n === 1 ? 'person has answered' : 'people have answered'}${marks ? `<br>${K.round(marks.reduce((a, s) => a + s.got, 0) / n)} out of ${marks[0].of} marks, on average` : ''}</span></div>
      <div class="dp-tiles fq-acts">${b('hand', 'i-people', 'Hand over the phone')}${b('readback', 'i-import', 'Read PDFs sent back')}${b('sheet', 'i-sheet', 'As a spreadsheet')}${b('report', 'i-chart', 'Report')}${b('pdf', 'i-pdf', 'Answers as PDF')}</div>
      <div class="dp-seg fq-tabs">${[['all', 'Together'], ['each', 'One by one']].map(([v, l]) => `<button type="button" class="${this.tab === v ? 'on' : ''}" data-fm="tab" data-v="${v}">${l}</button>`).join('')}</div>
      ${this.tab === 'all' ? d.fields.filter(f => K.asks(f) && !/^(photo|sign)$/.test(f.type)).map(one).join('') : `<div class="fq-each">${L.map((e, i) => ({ e, i })).reverse().map(({ e, i }) => `<button type="button" class="rec" data-fm="entry" data-v="${e.id}"><span class="glyph">${icon(e.from === 'pdf' ? 'i-pdf' : 'i-user')}</span><span class="rec-body"><span class="t">${esc(K.who(d, e, i + 1))}</span><span class="d">${esc(K.when(e.at))}${marks ? ` · ${marks[i].got} of ${marks[i].of}` : ''}</span></span><span class="go">${icon('i-chev')}</span></button>`).join('')}</div>`}`;
  },
  entry(id) {
    const { d } = this, K = FormKit, i = d.entries.findIndex(e => e.id === id), e = d.entries[i]; if (!e) return; const a = e.answers, s = d.look.score && K.scored(d) ? K.score(d, a) : null;
    const say = f => /^(photo|sign)$/.test(f.type) && K.given(f, a[f.id]) ? [].concat(a[f.id]).map(p => `<img src="${esc(p)}" alt="${esc(K.TYPES[f.type].label)}">`).join('') : f.type === 'table' && K.given(f, a[f.id]) ? `<div class="ff-scroll"><table><tr>${f.cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr>${K.rowsOf(f, a[f.id]).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>` : f.type === 'grid' && K.given(f, a[f.id]) ? f.rows.map((r, j) => `${esc(r)}: <b>${esc(a[f.id][j] || '—')}</b>`).join('<br>') : esc(K.words(d, f, a) || K.tr(d, 'Not answered')).replace(/\n/g, '<br>') + (f.right !== undefined ? ` <i class="${K.mark(f, a[f.id]) ? 'is-right' : 'is-not'}">${K.mark(f, a[f.id]) ? 'Right' : `Right answer: ${esc([].concat(f.right).map(x => f.type === 'yesno' ? K.tr(d, x) : x).join(', '))}`}</i>` : '');
    Sheet.open(`<div id="fq-entry"><h2 id="sheet-title">${esc(K.who(d, e, i + 1))}</h2><p class="sheet-sub">${esc(K.when(e.at))}${e.from === 'pdf' ? ' · from a PDF' : ''}${s ? ` · ${s.got} out of ${s.of} marks` : ''}</p>
      <dl class="fq-dl">${K.live(d, a).filter(f => K.asks(f)).map(f => `<dt>${esc(f.label || 'Question')}</dt><dd>${say(f)}</dd>`).join('')}</dl>
      <div class="ds-go"><button type="button" class="btn btn-primary" data-e="pdf">${icon('i-pdf')}As a PDF</button><button type="button" class="btn btn-ghost" data-e="edit">${icon('i-write')}Change</button></div><button type="button" class="btn btn-quiet" data-e="drop" style="width:100%;margin-top:var(--s2)">${icon('i-trash')}Delete these answers</button></div>`);
    $('#fq-entry').onclick = async ev => {
      const x = ev.target.closest('[data-e]')?.dataset.e; if (!x) return;
      if (x === 'edit') { Sheet.close(); this.editing = id; this.draft = null; this.mode = 'fill'; this.draw(); return this.host.scrollTo?.({ top: 0 }); }
      if (x === 'pdf') return this.made('Making the PDF', async () => ({ name: `${this.name} — ${K.who(d, e, i + 1)}.pdf`, kind: 'pdf', blob: new Blob([await FormPdf.make(d, this.name, { sets: [e] })], { type: 'application/pdf' }) }));
      if (await Dialog.confirm({ title: 'Delete these answers?', message: `${K.who(d, e, i + 1)}. This cannot be taken back.`, ok: 'Delete', danger: true })) { d.entries.splice(d.entries.findIndex(q => q.id === id), 1); Editor.markDirty(); this.draw(); }
    };
  },

  /* ================= out of the app ================= */
  giveSheet() {
    const d = this.d; if (!d.fields.length) return toast('Add a question first');
    const t = (act, ic, label) => `<button type="button" class="dp-tile" data-v="${act}">${icon(ic)}${label}</button>`, n = d.entries.length;
    Sheet.open(`<div id="fq-give"><h2 id="sheet-title">Send or save</h2>
      <p class="dp-label">Let people fill it in</p><div class="dp-tiles">${t('hand', 'i-people', 'Hand over the phone')}${t('send', 'i-pdf', 'PDF to send')}${t('blank', 'i-print', 'Print it empty')}</div>
      <p class="tiny" style="margin-top:var(--s2)">“PDF to send” has boxes people type in on their own phone. They send the file back to you, and “Read PDFs sent back” puts the answers here.</p>
      <p class="dp-label">The answers</p><div class="dp-tiles">${t('readback', 'i-import', 'Read PDFs sent back')}${n ? t('sheet', 'i-sheet', 'As a spreadsheet') + t('report', 'i-chart', 'Report') : ''}${n || Object.keys(d.answers).length ? t('pdf', 'i-pdf', 'Answers as PDF') : ''}</div>
      <p class="dp-label">The form</p><div class="dp-tiles">${t('doc', 'i-doc', 'As a document')}${t('text', 'i-write', 'Questions from a list')}${t('paper', 'i-scan', 'Questions from a paper form')}</div></div>`);
    $('#fq-give').onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (!v) return; Sheet.close(); if (v === 'text') { if (this.mode !== 'build') { this.mode = 'build'; this.draw(); } return this.fromText(); } this.out(v); };
  },
  /** Make a file, then ask where it should go, as every other tool does. */
  async made(say, make) {
    DocEdit.busy(say, this.name);
    try { const f = await make(); if (f.content !== undefined) f.blob = new Blob([f.content]); ToolKit.job = { def: { title: say }, files: [], v: {}, out: { files: [f] } }; ToolKit.done(); }
    catch (err) { console.error(err); Sheet.close(); toast('That could not be made'); }
  },
  async out(what) {
    const { d } = this, name = this.name, L = d.entries, pdf = async (file, o) => ({ name: `${file}.pdf`, kind: 'pdf', blob: new Blob([await FormPdf.make(d, name, o)], { type: 'application/pdf' }) });
    if (!d.fields.length) return toast('Add a question first');
    const mine = Object.keys(d.answers).length ? [{ answers: d.answers }] : [];
    switch (what) {
      case 'hand': return FormHand.open(d, name, a => this.take(a));
      case 'blank': return this.made('Making the PDF', () => pdf(`${name} (empty)`, {}));
      case 'send': if (d.fields.some(f => /^(photo|sign)$/.test(f.type) && f.required)) toast('Photos and signatures cannot be put in a PDF by typing'); return this.made('Making the PDF', () => pdf(`${name} (to fill in)`, { send: true }));
      case 'pdf': return this.made('Making the PDF', () => pdf(`${name} answers`, { sets: L.length ? L : mine }));
      case 'sheet': return this.made('Making the spreadsheet', async () => ({ name: `${name} answers`, kind: 'sheet', content: FormBack.csv(d, L) }));
      case 'report': return this.made('Making the report', async () => ({ name: `${name} report`, kind: 'doc', content: DocHtml.clean(FormBack.report(d, name, L)) }));
      case 'doc': return this.made('Making the document', async () => ({ name, kind: 'doc', content: DocHtml.clean(FormBack.doc(d, name)) }));
      case 'readback': {
        const got = await pickFile('application/pdf,.pdf', true); if (!got?.length) return; DocEdit.busy('Reading the answers', `${got.length} file${got.length === 1 ? '' : 's'}`); let n = 0, same = 0; const bad = [];
        for (const f of got) { let r; try { r = await FormBack.read(d, f); } catch (err) { console.warn(err); r = { why: 'It could not be read' }; } if (!r.answers) { bad.push(`${f.name}: ${r.why}`); continue; } const k = JSON.stringify(r.answers); if (L.some(e => e.from === 'pdf' && JSON.stringify(e.answers) === k)) { same++; continue; } if (!this.take(r.answers, { from: 'pdf', at: f.lastModified || Date.now() })) break; n++; }
        Sheet.close(); this.mode = 'answers'; this.draw();
        if (!bad.length) return toast(n ? `Added ${n}${same ? `. ${same} ${same === 1 ? 'was' : 'were'} already here` : ''}` : same ? 'Those answers are already here' : 'Nothing was added');
        return Sheet.open(`<h2 id="sheet-title">${n ? `Added ${n}` : 'Nothing was added'}</h2><p class="sheet-sub">${bad.length === 1 ? 'One file' : `${bad.length} files`} could not be used.</p><ul class="fq-bad">${bad.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('')}</ul><button type="button" class="btn btn-primary" data-act="close-sheet" style="width:100%;margin-top:var(--s5)">Done</button>`);
      }
    }
  },

  /* ================= keeping ================= */
  back() { if (FormHand.el) { FormHand.leave(); return true; } if (this.editing) { this.act('stop'); return true; } if (this.mode === 'build' && this.open) { document.activeElement?.blur(); this.open = null; this.draw(); return true; } return false; },
  serialize() { return !this.d.fields.length && !this.d.look.about && !Editor.rec?.id ? '' : FormKit.write(this.d); },
  props() { return { ...(Editor.rec?.props || {}), questions: this.d.fields.filter(f => FormKit.asks(f)).length, answered: this.d.entries.length }; },
  async download() {
    const how = await Dialog.choose({ title: 'Download', options: [{ value: 'pdf', label: 'PDF', detail: this.d.entries.length ? 'Everybody’s answers' : 'The form', icon: 'i-pdf' }, { value: 'docx', label: 'Word document', detail: 'The empty form', icon: 'i-doc' }, ...(this.d.entries.length ? [{ value: 'xlsx', label: 'Excel', detail: 'Everybody’s answers', icon: 'i-sheet' }] : [])] }); if (!how) return;
    try { if (how === 'pdf') downloadBlob(new Blob([await formToPdf(this.name, this.d)], { type: 'application/pdf' }), `${this.name}.pdf`); else { const f = how === 'docx' ? await DocOut.file('docx', { name: this.name, html: DocHtml.clean(FormBack.doc(this.d, this.name)) }) : await SheetOut.make('xlsx', `${this.name} answers`, FormBack.csv(this.d, this.d.entries)); downloadBlob(f.blob, f.name); } toast('Downloaded'); } catch (err) { console.error(err); toast('That did not work'); }
  },
  sidePanel() { const row = (k, v) => `<div class="eside-row"><span class="k">${k}</span><span class="v">${v}</span></div>`; return `<h3>Form</h3>${row('Questions', this.d.fields.filter(f => FormKit.asks(f)).length)}${row('Answers', this.d.entries.length || 'none')}`; },
  destroy() { this.off?.forEach(f => f()); FormHand.close(); delete $('#screen-editor').dataset.formMode; }
});
