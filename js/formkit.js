/* Fylunor — what a form is made of.
 *
 * One file holds the questions, how the form looks, what is being filled in now
 * (`answers`) and everybody's finished answers (`entries`). Nothing is sent
 * anywhere: other people answer on this phone, or in a PDF that is read back in
 * (js/formback.js).
 *
 * This file knows the kinds of question and what an answer means. Drawing them
 * is js/formfill.js, printing them js/formpdf.js.
 */
const FormKit = {
  MOST: 1000,                      // people in one form
  ROWS: 40, COLS: 6,

  /* set: where it stands in the list of kinds. opts: has a list to choose from. */
  TYPES: {
    short:    { label: 'Short answer', icon: 'i-write',     set: 'Words' },
    long:     { label: 'Paragraph',    icon: 'i-summarise', set: 'Words' },
    email:    { label: 'Email',        icon: 'i-mention',   set: 'Words' },
    phone:    { label: 'Phone number', icon: 'i-hash',      set: 'Words' },
    number:   { label: 'Number',       icon: 'i-numbers',   set: 'Words' },
    money:    { label: 'Money',        icon: 'i-budget',    set: 'Words' },
    choice:   { label: 'Choose one',   icon: 'i-dot',       set: 'Choosing', opts: true },
    multi:    { label: 'Choose any',   icon: 'i-todo',      set: 'Choosing', opts: true },
    drop:     { label: 'Drop-down',    icon: 'i-down',      set: 'Choosing', opts: true },
    yesno:    { label: 'Yes or no',    icon: 'i-convert',   set: 'Choosing' },
    checkbox: { label: 'Tick box',     icon: 'i-check',     set: 'Choosing' },
    stars:    { label: 'Stars',        icon: 'i-star',      set: 'Choosing' },
    scale:    { label: 'Scale',        icon: 'i-adjust',    set: 'Choosing' },
    grid:     { label: 'Rate several', icon: 'i-organise',  set: 'Choosing' },
    date:     { label: 'Date',         icon: 'i-clock',     set: 'More' },
    time:     { label: 'Time',         icon: 'i-clock',     set: 'More' },
    table:    { label: 'Table',        icon: 'i-rows',      set: 'More' },
    total:    { label: 'Total',        icon: 'i-sum',       set: 'More' },
    photo:    { label: 'Photo',        icon: 'i-camera',    set: 'More' },
    sign:     { label: 'Signature',    icon: 'i-sign',      set: 'More' },
    section:  { label: 'New part',     icon: 'i-pagebreak', set: 'Not a question', still: true },
    note:     { label: 'Words to read', icon: 'i-doc',      set: 'Not a question', still: true }
  },
  SETS: ['Words', 'Choosing', 'More', 'Not a question'],
  COLKINDS: { short: 'Words', number: 'Number', money: 'Money', date: 'Date', amount: 'Multiplied' },
  SUMS: { add: 'Add up', less: 'First, less the rest', times: 'Multiply', mean: 'Average' },
  COLOURS: ['#0b6157', '#1864ab', '#5f3dc4', '#a61e4d', '#c2410c', '#2b8a3e', '#334155', '#111111'],

  newId(p = 'q') { return `${p}_${Math.random().toString(36).slice(2, 8)}`; },
  make(type = 'short', more = {}) { return this.field({ id: this.newId(), type, ...more }); },

  /* ================= made safe ================= */
  say(v, n = 400) { return (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, n); },
  num(v, or = null) { return v === '' || v === null || v === undefined || !Number.isFinite(+v) ? or : +v; },
  field(f) {
    const type = Object.hasOwn(this.TYPES, f?.type) ? f.type : 'short', t = this.TYPES[type], list = v => Array.isArray(v) ? v : [];
    const out = { id: this.say(f?.id, 40).replace(/[^\w-]/g, '') || this.newId(), type, label: this.say(f?.label, type === 'note' ? 4000 : 600), required: f?.required === true && !t.still && type !== 'total' };
    const hint = this.say(f?.hint, 600); if (hint) out.hint = hint;
    if (t.opts) {
      out.options = list(f?.options).slice(0, 80).map(o => this.say(o, 300));
      while (out.options.length < 2) out.options.push(`Option ${out.options.length + 1}`);
      if (f?.other === true && type !== 'drop') out.other = true;
    } else out.options = [];                                       // older versions expect the list
    if (/^(number|money)$/.test(type)) { for (const k of ['min', 'max']) { const v = this.num(f?.[k]); if (v !== null) out[k] = v; } }
    if (type === 'stars') out.top = Math.min(10, Math.max(3, Math.round(this.num(f?.top, 5))));
    if (type === 'scale') { out.min = f?.min === 0 || f?.min === '0' ? 0 : 1; out.max = Math.min(10, Math.max(3, Math.round(this.num(f?.max, 10)))); for (const k of ['low', 'high']) if (f?.[k]) out[k] = this.say(f[k], 60); }
    if (type === 'grid') { out.rows = list(f?.rows).slice(0, 30).map(r => this.say(r, 200)); if (!out.rows.length) out.rows = ['Row 1', 'Row 2']; out.options = list(f?.options).slice(0, 7).map(o => this.say(o, 60)); if (out.options.length < 2) out.options = ['Poor', 'Fair', 'Good']; }
    if (type === 'table') {
      out.cols = list(f?.cols).slice(0, this.COLS).map(c => ({ label: this.say(c?.label, 80), type: Object.hasOwn(this.COLKINDS, c?.type) ? c.type : 'short' }));
      if (!out.cols.length) out.cols = [{ label: 'Item', type: 'short' }, { label: 'How many', type: 'number' }];
      out.start = Math.min(this.ROWS, Math.max(1, Math.round(this.num(f?.start, 3)))); if (f?.sum === true) out.sum = true;
    }
    if (type === 'photo') out.top = Math.min(6, Math.max(1, Math.round(this.num(f?.top, 1))));
    if (type === 'total') { out.of = list(f?.of).map(x => this.say(x, 40)); out.how = Object.hasOwn(this.SUMS, f?.how) ? f.how : 'add'; }
    if (/^(money|total)$/.test(type) || out.cols?.some(c => /^(money|amount)$/.test(c.type))) out.unit = this.say(f?.unit ?? '₹', 4);
    if (f?.when?.id) out.when = { id: this.say(f.when.id, 40), op: Object.hasOwn(this.OPS, f.when.op) ? f.when.op : 'is', v: this.say(f.when.v, 300) };
    const right = type === 'multi' ? list(f?.right).map(x => this.say(x, 300)).filter(x => out.options.includes(x)) : this.say(f?.right, 300);
    if (right?.length && this.canScore(type)) { out.right = right; out.marks = Math.min(100, Math.max(0, this.num(f?.marks, 1))); }
    return out;
  },
  canScore(type) { return /^(short|number|choice|multi|drop|yesno)$/.test(type); },
  look(h) {
    const o = h && typeof h === 'object' ? h : {}, out = { about: this.say(o.about, 2000), colour: /^#[0-9a-f]{6}$/i.test(o.colour || '') ? o.colour : this.COLOURS[0], thanks: this.say(o.thanks, 600), logo: /^data:image\/(png|jpe?g|webp);base64,/i.test(o.logo || '') ? o.logo : '' };
    if (o.steps === true) out.steps = true; if (o.score === true) out.score = true; if (o.no === false) out.no = false; if (/^(hi|te)$/.test(o.lang)) out.lang = o.lang;
    return out;
  },

  /** Read a form file of any version. One that cannot be read is an empty form. */
  read(raw) {
    let d = {};
    try { d = (typeof raw === 'string' ? JSON.parse(raw || '{}') : raw) || {}; } catch { d = {}; }
    const seen = new Set(), fields = (Array.isArray(d.fields) ? d.fields : []).slice(0, 300).map(f => { const q = this.field(f); if (seen.has(q.id)) q.id = this.newId(); seen.add(q.id); return q; });
    const obj = a => a && typeof a === 'object' && !Array.isArray(a) ? a : {};
    return {
      v: 2, id: this.say(d.id, 40) || this.newId('f'), look: this.look(d.look), fields, answers: obj(d.answers),
      entries: (Array.isArray(d.entries) ? d.entries : []).slice(0, this.MOST).map(e => ({ id: this.say(e?.id, 40) || this.newId('e'), at: this.num(e?.at, 0), from: e?.from === 'pdf' ? 'pdf' : '', answers: obj(e?.answers) }))
    };
  },
  write(d) { return JSON.stringify({ v: 2, id: d.id, look: d.look, fields: d.fields, answers: d.answers, entries: d.entries }); },

  /* ================= what an answer is ================= */
  OPS: { is: 'is', not: 'is not', has: 'is answered', none: 'is empty', more: 'is more than', less: 'is less than' },
  asks(f) { return !this.TYPES[f.type].still; },
  given(f, v) {
    if (f.type === 'checkbox') return v === true;
    if (f.type === 'table') return Array.isArray(v) && v.some(r => Array.isArray(r) && r.some(c => String(c ?? '').trim()));
    if (f.type === 'grid') return Boolean(v) && Object.values(v).some(Boolean);
    if (Array.isArray(v)) return v.some(x => String(x ?? '').trim());
    return String(v ?? '').trim() !== '';
  },
  /** The number inside "₹1,20,000" or "3.5 kg". */
  amount(v) { const m = /-?\d[\d,]*\.?\d*|-?\.\d+/.exec(String(v ?? '').replace(/\s/g, '')); return m ? +m[0].replace(/,/g, '') : null; },
  round(n) { return Math.round((n + Number.EPSILON) * 100) / 100; },
  money(n, unit = '₹') { return `${unit}${Math.abs(n) === n ? '' : '-'}${Math.abs(this.round(n)).toLocaleString(unit === '₹' ? 'en-IN' : undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`; },

  /** The multiplied column of one row in a table. */
  rowAmount(f, row) { const n = f.cols.map((c, i) => /^(number|money)$/.test(c.type) ? this.amount(row?.[i]) : undefined).filter(x => x !== undefined); return n.length && n.every(x => x !== null) ? this.round(n.reduce((a, b) => a * b, 1)) : null; },
  /** Which column a table adds up: the multiplied one, else the last with money, else the last with numbers. */
  sumCol(f) { const at = k => f.cols.map(c => c.type).lastIndexOf(k); return [at('amount'), at('money'), at('number')].find(i => i >= 0) ?? -1; },
  tableSum(f, v) { const c = this.sumCol(f); if (c < 0) return null; let any = false, n = 0; for (const r of Array.isArray(v) ? v : []) { const x = f.cols[c].type === 'amount' ? this.rowAmount(f, r) : this.amount(r?.[c]); if (x !== null) { any = true; n += x; } } return any ? this.round(n) : null; },

  /** What a question is worth as a number, for a total or a comparison. */
  value(d, f, answers, seen = new Set()) {
    if (!f || seen.has(f.id) || !this.shown(d, f, answers)) return null;
    const v = answers[f.id];
    if (f.type === 'table') return this.tableSum(f, v);
    if (f.type === 'total') return this.total(d, f, answers, new Set([...seen, f.id]));
    if (f.type === 'multi') { const n = (Array.isArray(v) ? v : []).map(x => this.amount(x)).filter(x => x !== null); return n.length ? n.reduce((a, b) => a + b, 0) : null; }
    return this.amount(v);
  },
  total(d, f, answers, seen = new Set([f.id])) {
    const n = f.of.map(id => this.value(d, d.fields.find(q => q.id === id), answers, seen)).filter(x => x !== null);
    if (!n.length) return null;
    const add = n.reduce((a, b) => a + b, 0);
    return this.round({ add, less: 2 * n[0] - add, times: n.reduce((a, b) => a * b, 1), mean: add / n.length }[f.how]);
  },
  canCount(f) { return /^(number|money|stars|scale|table|total|choice|multi|drop)$/.test(f.type); },

  /** A question that only comes up after a certain answer. One that waits for a hidden question is hidden too. */
  shown(d, f, answers, seen = new Set()) {
    if (!f.when) return true;
    const q = d.fields.find(x => x.id === f.when.id);
    if (!q || q === f || seen.has(f.id)) return true;             // what it waited for was deleted
    if (!this.shown(d, q, answers, new Set([...seen, f.id]))) return false;
    const v = q.type === 'total' ? this.total(d, q, answers) : answers[q.id], has = q.type === 'total' ? v !== null : this.given(q, v), want = f.when.v;
    const same = () => q.type === 'checkbox' ? (v === true) === (want !== 'No') : Array.isArray(v) ? v.includes(want) : String(v ?? '').trim().toLowerCase() === want.trim().toLowerCase();
    switch (f.when.op) {
      case 'has': return has; case 'none': return !has;
      case 'not': return !same();
      case 'more': case 'less': { const a = this.amount(v), b = this.amount(want); return a !== null && b !== null && (f.when.op === 'more' ? a > b : a < b); }
      default: return same();
    }
  },
  /** The questions to show, in parts. A part that is hidden takes its questions with it. */
  parts(d, answers) {
    const out = [{ head: null, fields: [] }]; let gone = false;
    for (const f of d.fields) {
      const on = this.shown(d, f, answers);
      if (f.type === 'section') { gone = !on; if (on) out.push({ head: f, fields: [] }); continue; }
      if (on && !gone) out[out.length - 1].fields.push(f);
    }
    return out.filter(p => p.head || p.fields.length);
  },
  live(d, answers) { return this.parts(d, answers).flatMap(p => p.fields); },

  /** What is wrong with an answer, in words, or nothing. */
  wrong(d, f, answers) {
    const v = answers[f.id], T = (s, n) => this.tr(d, s, { n });
    if (!this.asks(f) || f.type === 'total') return '';
    if (!this.given(f, v)) return f.required ? T({ checkbox: 'This has to be ticked', sign: 'A signature is needed', photo: 'A photo is needed' }[f.type] || 'This needs an answer') : '';
    if (f.type === 'grid' && f.required && f.rows.some((_, i) => !v[i])) return T('Every row needs an answer');
    if (f.type === 'email' && !/^[^\s@,]+@[^\s@,]+\.[^\s@,.]{2,}$/.test(String(v).trim())) return T('That does not look like an email address');
    if (f.type === 'phone') { const n = String(v).replace(/\D/g, '').length; if (n < 7 || n > 15 || /[^\d\s()+.\-]/.test(v)) return T('That does not look like a phone number'); }
    if (/^(number|money)$/.test(f.type)) {
      const n = this.amount(v); if (n === null) return T('This has to be a number');
      if (f.min !== undefined && n < f.min) return T('No less than {n}', f.min);
      if (f.max !== undefined && n > f.max) return T('No more than {n}', f.max);
    }
    return '';
  },

  day(v) { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v ?? ''); },
  clock(v) { const m = /^(\d\d):(\d\d)/.exec(v || ''); return m ? `${(+m[1] % 12) || 12}:${m[2]} ${+m[1] < 12 ? 'am' : 'pm'}` : String(v ?? ''); },
  /** An answer in plain words, for a list, a spreadsheet, a search or reading aloud. */
  words(d, f, answers) {
    const v = answers?.[f.id];
    if (f.type === 'total') { const n = this.total(d, f, answers || {}); return n === null ? '' : this.money(n, f.unit); }
    if (!this.given(f, v)) return '';
    switch (f.type) {
      case 'checkbox': return this.tr(d, 'Yes'); case 'yesno': return this.tr(d, String(v).trim());
      case 'date': return this.day(v);
      case 'time': return this.clock(v);
      case 'multi': return v.join(', ');
      case 'stars': return this.tr(d, '{n} of {m}', { n: v, m: f.top });
      case 'scale': return this.tr(d, '{n} of {m}', { n: v, m: f.max });
      case 'money': { const n = this.amount(v); return n === null ? String(v) : this.money(n, f.unit); }
      case 'grid': return f.rows.map((r, i) => v[i] ? `${r}: ${v[i]}` : '').filter(Boolean).join('; ');
      case 'photo': { const n = [].concat(v).filter(Boolean).length; return this.tr(d, n === 1 ? '{n} photo' : '{n} photos', { n }); }
      case 'sign': return this.tr(d, 'Signed');
      case 'table': return this.rowsOf(f, v).map(r => r.filter(Boolean).join(', ')).join('; ');
      default: return String(v).trim();
    }
  },
  /** The rows of a table that have something in them, as words. */
  rowsOf(f, v) {
    return (Array.isArray(v) ? v : []).filter(r => Array.isArray(r) && r.some(c => String(c ?? '').trim())).map(r => f.cols.map((c, i) => {
      if (c.type === 'amount') { const n = this.rowAmount(f, r); return n === null ? '' : this.money(n, f.unit); }
      const x = String(r[i] ?? '').trim(); if (!x) return '';
      if (c.type === 'date') return this.day(x);
      if (c.type === 'money') { const n = this.amount(x); return n === null ? x : this.money(n, f.unit); }
      return x;
    }));
  },

  /* ================= a quiz ================= */
  scored(d) { return d.fields.some(f => f.right !== undefined); },
  mark(f, v) {
    const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
    if (f.type === 'multi') { const a = Array.isArray(v) ? v : []; return a.length === f.right.length && f.right.every(x => a.includes(x)) ? f.marks : 0; }
    if (f.type === 'number') { const a = this.amount(v), b = this.amount(f.right); return a !== null && a === b ? f.marks : 0; }
    return same(v, f.right) ? f.marks : 0;
  },
  score(d, answers) { const q = this.live(d, answers).filter(f => f.right !== undefined); return { got: this.round(q.reduce((a, f) => a + this.mark(f, answers[f.id]), 0)), of: this.round(q.reduce((a, f) => a + f.marks, 0)) }; },

  /** A name for one person's answers: the first words they wrote. */
  who(d, e, n = 0) {
    const q = d.fields.filter(f => f.type === 'short' && this.given(f, e.answers[f.id])), f = q.find(x => /name|नाम|పేరు/i.test(x.label)) || q[0] || d.fields.find(x => /^(email|phone)$/.test(x.type) && this.given(x, e.answers[x.id]));
    return f ? this.words(d, f, e.answers).slice(0, 60) : `Answer ${n}`;
  },
  when(at, lang) { return at ? new Date(at).toLocaleString(lang ? `${lang}-IN` : undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; },

  /* ================= questions from plain words ================= */
  /**
   * A line is a question, lines with a dash under it are its choices, a line that
   * starts with # opens a new part. The kind is guessed from the words and can be
   * said outright: "Your age {number}". A star at the end means it must be answered.
   */
  fromText(text) {
    const out = [], lines = String(text || '').replace(/\r/g, '').split('\n').slice(0, 1200); let last = null;
    const bullet = /^\s*(?:[-–•*▪◦●○□☐❑]|\(?[a-hA-H][.)]|\[\s?\]|\(\s?\))\s+(.+)$/;
    for (const raw of lines) {
      const l = raw.replace(/\u00a0/g, ' ').trimEnd(); if (!l.trim()) continue;
      const b = bullet.exec(l);
      if (b && last && !this.TYPES[last.type].still && !last.fixed) { (last.opts ||= []).push(b[1].trim()); continue; }
      const h = /^\s*#+\s*(.+)$/.exec(l); if (h) { out.push(last = { type: 'section', label: h[1].trim() }); continue; }
      const n = /^\s*>\s*(.+)$/.exec(l); if (n) { if (last && last.type === 'section' && !last.hint) last.hint = n[1].trim(); else out.push(last = { type: 'note', label: n[1].trim() }); continue; }
      let s = l.trim().replace(/^(?:Q\s*)?\d{1,3}\s*[.):]\s+/i, ''), type = '', more = {};
      const k = /\s*\{([^{}]*)\}\s*$/.exec(s); if (k) { s = s.slice(0, k.index); [type, more] = this.said(k[1]); }
      const must = /\*\s*$/.test(s); s = s.replace(/\s*\*\s*$/, '');
      const blank = /[_.…]{3,}\s*$/.test(s); s = s.replace(/\s*[_.…]{3,}\s*$/, '');
      if (/\((?:yes\s*(?:\/|or)\s*no|y\/n)\)\s*\??$/i.test(s)) { s = s.replace(/\s*\((?:yes\s*(?:\/|or)\s*no|y\/n)\)/i, ''); type ||= 'yesno'; }
      s = s.replace(/\s*:\s*$/, '').trim(); if (!s) continue;
      last = { label: s, required: must, blank, ...more }; if (type) { last.type = type; last.fixed = !this.TYPES[type].opts; } else { last.type = this.guess(s); last.fixed = false; } out.push(last);
    }
    return out.map(({ opts, fixed, blank, ...f }) => {
      void fixed; void blank;
      if (opts) { if (opts.length === 1) return this.make(f.type, f); const any = /(?:tick|check|choose|select|mark) (?:all|any)|all that apply|more than one/i.test(f.label); f.type = f.type === 'multi' || f.type === 'drop' ? f.type : any ? 'multi' : 'choice'; f.options = opts; const o = opts.findIndex(x => /^others?\b/i.test(x)); if (o >= 0 && opts.length > 2 && f.type !== 'drop') { f.options = opts.filter((_, i) => i !== o); f.other = true; } }
      return this.make(f.type, f);
    });
  },
  /** What is written between { and }: "choice: Red, Blue" or "table: Item, How many=number, Price=money". */
  said(s) {
    const [a, ...rest] = s.split(':'), type = a.trim().toLowerCase(), more = {}, v = rest.join(':').trim(), list = v ? v.split(',').map(x => x.trim()).filter(Boolean) : [];
    if (!Object.hasOwn(this.TYPES, type)) return ['', {}];
    if (this.TYPES[type].opts && list.length) { more.options = list.filter(x => x !== 'Other…'); if (more.options.length < list.length) more.other = true; }
    if (type === 'table' && list.length) { more.cols = list.map(c => { const [label, t] = c.split('='); return { label, type: t || 'short' }; }); more.sum = more.cols.some(c => c.type === 'amount' || c.type === 'money'); }
    if (type === 'grid' && v) { const [r, c] = v.split('|').map(x => x.split(',').map(y => y.trim()).filter(Boolean)); more.rows = r; if (c) more.options = c; }
    if (type === 'scale' && list.length) { [more.low, more.high] = list; }
    if (/^(photo|stars)$/.test(type) && +v) more.top = +v;
    return [type, more];
  },
  GUESS: [
    ['email', /\be-?mail\b|ईमेल|ఈమెయిల్/i], ['phone', /\b(phone|mobile|whats ?app|telephone|contact (no|number))\b|फ़ोन|मोबाइल|ఫోన్|మొబైల్/i],
    ['sign', /\bsignature\b|\bsign here\b|हस्ताक्षर|సంతకం/i], ['photo', /\b(photo|photograph|picture)\b|फ़ोटो|ఫోటో/i],
    ['date', /\b(date|dob|birthday)\b|\bborn\b|तारीख|जन्म तिथि|తేదీ/i], ['time', /^(time|what time)\b|\b(start|end|arrival|visit|preferred) time\b|^समय|^సమయం/i],
    ['yesno', /^(do|did|does|are|is|was|were|have|has|had|can|could|will|would|should) (you|your|the|this|there|we|it|they|any)\b/i],
    ['money', /\b(amount|price|cost|fees?|salary|income|budget|rent)\b|राशि|ధర/i], ['number', /\b(age|how many|quantity|number of|pin ?code|weight|height|years of)\b|आयु|उम्र|వయస్సు/i],
    ['stars', /\b(rate|rating)\b/i], ['long', /\b(address|comments?|describe|details|suggestions?|feedback|remarks?|reason|message|explain|notes?|why|experience|anything else)\b|पता|టిప్పణి|చిరునామా|సూచనలు|सुझाव/i]
  ],
  guess(s) { return this.GUESS.find(([, re]) => re.test(s))?.[0] || 'short'; }
};

/* The names the rest of the app already uses. */
const parseForm = raw => FormKit.read(raw);

/* =========================================================
   Ready-made forms, written the way fromText reads them
   ========================================================= */
const FORM_STARTS = {
  register: ['Event registration', 'i-people', 'Tell us who is coming. It takes about a minute.', `
Full name *
Email address *
Phone number
How many people are coming? {number}
Which day will you come? {choice: First day, Second day, Both days}
What would you like to join? {multi: Talks, Workshop, Lunch, Evening programme}
Food {choice: Vegetarian, Non-vegetarian, Vegan, Jain}
Anything we should know?`],
  feedback: ['Customer feedback', 'i-smile', 'Your answers help us do better.', `
How was it, all in all? * {stars}
How do you rate these? {grid: Service, Quality, Price, Cleanliness | Poor, Fair, Good, Excellent}
How likely are you to tell a friend about us? {scale: Not likely, Very likely}
What did you like most? {long}
What should we do better? {long}
May we contact you about this? {yesno}
Phone number`],
  order: ['Order form', 'i-receipt', 'We will call to confirm your order.', `
Your name *
Phone number *
Your order * {table: Item, How many=number, Price=money, Amount=amount}
Delivery {choice: Collect it myself, Deliver to my address}
Delivery address
Date needed
How will you pay? {choice: Cash, UPI, Card, Bank transfer}`],
  job: ['Job application', 'i-resume', '', `
# About you
Full name *
Phone number *
Email address *
Address
Photo {photo}
# Your work
Post you are applying for *
Years of experience
Last place of work
Expected salary
When can you join? {date}
Work before this {table: Company, Post, From=date, To=date}
# Your studies
Highest qualification *
College or university
# To finish
I confirm that everything here is true * {checkbox}
Signature * {sign}
Date`],
  admission: ['School admission', 'i-id', 'Please write names as they are on the birth certificate.', `
# The student
Name of the student *
Date of birth *
Class applied for *
Gender {choice: Girl, Boy, Other}
Blood group {drop: A+, A-, B+, B-, AB+, AB-, O+, O-, Not known}
Photo of the student {photo}
# Parents
Mother's name
Father's name
Phone number *
Email address
Address *
# Previous school
Name of the last school
Reason for leaving
# To finish
Any allergy or medicine? {long}
Signature of parent * {sign}
Date`],
  contact: ['Contact details', 'i-user', '', `
Full name *
Phone number *
Another phone number {phone}
Email address
Address
Best time to call {choice: Morning, Afternoon, Evening}`],
  quiz: ['Quiz', 'i-star', 'Choose the right answer. Your marks show at the end.', ''],
  survey: ['Survey', 'i-chart', 'There are no wrong answers.', `
Your age {choice: Under 18, 18 to 24, 25 to 34, 35 to 49, 50 or more}
How did you hear about us? {choice: Friend, Social media, Search, Poster, Other…}
How often do you use it? {choice: Every day, Every week, Every month, Rarely, Never}
How much do you agree? {grid: It is easy to use, It is good value, I would use it again | No, Not sure, Yes}
How happy are you with it? {scale: Not happy, Very happy}
What is the one thing you would change? {long}`],
  visitor: ['Visitor book', 'i-board', 'Please sign in.', `
Name *
Phone number *
Who are you here to see? *
Reason for the visit {choice: Meeting, Delivery, Interview, Service, Other…}
Coming from
Vehicle number
Time in {time}
Photo {photo}
Signature {sign}`],
  inspect: ['Inspection checklist', 'i-check', '', `
Place *
Date *
Checked by *
What was checked {grid: Clean and tidy, Fire extinguisher, Electric wiring, First-aid box, Exits are clear, Lights | Good, Needs work, Not here}
Photos {photo: 4}
What has to be put right? {table: What, Who, By when=date}
Is it safe to use? * {yesno}
Signature {sign}`],
  daily: ['Daily work report', 'i-write', '', `
Name *
Date *
Place of work
What was done today {table: Work, Hours=number}
Any problem? {yesno}
What was the problem? {long}
What is needed for tomorrow? {long}
Photos {photo: 4}`],
  consent: ['Consent form', 'i-shield', 'Read this first. Ask if anything is not clear.', `
> Write here what the person is agreeing to, in simple words.
I have read and understood this * {checkbox}
I agree to take part * {checkbox}
Photos of me may be used {yesno}
Full name *
Name of parent, if under 18
Signature * {sign}
Date *`],
  complaint: ['Complaint', 'i-warn', 'We will look into it and call you back.', `
Your name *
Phone number *
Email address
What is it about? * {choice: Product, Service, Staff, Bill, Delivery, Other…}
Bill or order number
When did it happen? {date}
Tell us what happened * {long}
Photos {photo: 4}
What would put it right? {choice: Repair, Replacement, Someone to call me, Other…}`],
  leave: ['Leave request', 'i-clock', '', `
Name *
Department
Kind of leave * {choice: Casual, Sick, Earned, Without pay, Other…}
From * {date}
To * {date}
How many days? * {number}
Reason
Phone number while away
Signature {sign}`],
  patient: ['Patient details', 'i-smile', 'Your answers stay with the clinic.', `
# About you
Full name *
Date of birth *
Gender {choice: Female, Male, Other}
Phone number *
Address
Person to call in an emergency *
Their phone number * {phone}
# Your health
What brings you here today? * {long}
Do you have any of these? {multi: Diabetes, High blood pressure, Asthma, Heart trouble, Thyroid trouble, None of these}
Allergies to medicine
Medicines you take now {table: Medicine, How much, How often}
Are you pregnant? {choice: Yes, No, Does not apply}
Signature {sign}
Date`],
  expense: ['Expense claim', 'i-budget', 'Add a photo of every bill.', `
Name *
Department
For the month of
Expenses * {table: Date=date, What for, Amount=money}
Advance already taken {money}
Photos of bills {photo: 6}
Bank or UPI details
Signature {sign}`],
  rent: ['Rent application', 'i-home', '', `
# About you
Full name *
Phone number *
Email address
Where do you live now? *  {long}
# Your work
Where do you work?
Monthly income {money}
# The home
When do you want to move in? {date}
How many people will live there? {number}
Any pets? {yesno}
What pets?
People who know you {table: Name, How they know you, Phone}
Signature {sign}`],
  delivery: ['Delivery note', 'i-extract', '', `
Order number *
Date *
Delivered to *
Address
Goods * {table: Item, How many=number, Condition}
Was everything received in good order? * {yesno}
What was wrong? {long}
Photo {photo: 2}
Received by *
Signature * {sign}`],
  member: ['Membership', 'i-id', '', `
Full name *
Date of birth
Phone number *
Email address
Address
Membership * {choice: One month, Three months, One year}
Fee {money}
How will you pay? {choice: Cash, UPI, Card}
Photo {photo}
I agree to the rules * {checkbox}
Signature {sign}`],
  rsvp: ['Invitation reply', 'i-star', 'We hope to see you there.', `
Your name *
Will you come? * {yesno}
How many of you? {number}
Food {choice: Vegetarian, Non-vegetarian}
A message for us {long}`]
};

/** The questions of a ready-made form, with the ones that wait for another tied to it. */
FormKit.start = function (id) {
  const [name, , about, said] = FORM_STARTS[id], [text, ties, sums, right] = this.reading(said), fields = this.fromText(text);
  if (id === 'quiz') fields.push(this.make('short', { label: 'Your name', required: true }), this.make('choice', { label: 'Which planet is closest to the Sun?', options: ['Venus', 'Mercury', 'Mars', 'Earth'], right: 'Mercury' }), this.make('yesno', { label: 'Water boils at 100 °C at sea level.', right: 'Yes' }), this.make('number', { label: 'What is 12 × 8?', right: '96' }), this.make('multi', { label: 'Tick all the even numbers', options: ['3', '4', '7', '10'], right: ['4', '10'], marks: 2 }));
  const by = re => fields.find(f => re.test(f.label)), tie = (re, on, v, op = 'is') => { const f = by(re), q = by(on); if (f && q) f.when = { id: q.id, op, v }; };
  tie(/^Delivery address/, /^Delivery$/, 'Deliver to my address'); tie(/^What was the problem/, /^Any problem/, 'Yes'); tie(/^What pets/, /^Any pets/, 'Yes'); tie(/^What was wrong/, /^Was everything/, 'No');
  if (id === 'feedback') tie(/^Phone number/, /^May we contact/, 'Yes');
  if (id === 'rsvp') { tie(/^How many of you/, /^Will you come/, 'Yes'); tie(/^Food/, /^Will you come/, 'Yes'); }
  if (id === 'inspect') tie(/^What has to be put/, /^What was checked/, '', 'has');
  if (id === 'expense') { const i = fields.findIndex(f => /^Advance/.test(f.label)); fields.splice(i + 1, 0, this.make('total', { label: 'To be paid', how: 'less', of: [by(/^Expenses/).id, fields[i].id] })); }
  const named = (s, near = fields.length) => fields.slice(0, near).findLast(f => f.label === s) || fields.slice(0, near).findLast(f => f.label.startsWith(s)), at = s => fields.findIndex(f => f.label === s);
  for (const [who, on, v] of ties) { const f = fields.findLast(x => x.label === who && !x.when), q = f && named(on, fields.indexOf(f)); if (q) f.when = { id: q.id, op: 'is', v }; }
  for (const [who, first, rest] of sums) {
    const t = fields[at(who)], unit = [first, ...rest.map(r => r[1])].some(s => /^(money|table)$/.test(named(s)?.type)) ? '₹' : '', ids = sign => rest.filter(r => r[0] === sign).map(r => named(r[1])?.id).filter(Boolean); let a = named(first)?.id; const more = ids('+'), less = ids('-');
    if (more.length && less.length) { const all = this.make('total', { label: 'Altogether', how: 'add', of: [a, ...more], unit }); fields.splice(at(who), 0, all); a = all.id; }
    Object.assign(t, { how: less.length ? 'less' : 'add', of: [a, ...(less.length ? less : more)], unit });
  }
  for (const [who, v] of right) { const f = fields[at(who)]; if (f) Object.assign(f, { right: f.type === 'multi' ? v.split('|') : v, marks: 1 }); }
  return { name, look: this.look({ about, score: this.scored({ fields }) }), fields: fields.map(f => this.field(f)) };
};
