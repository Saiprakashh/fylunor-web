/* Fylunor — blanks in a document, and one document for many people.
 *
 * A blank is a name in square brackets: [Full name]. That is the way letters
 * on paper and templates from elsewhere already mark them, so any document can
 * have them and nothing special is stored.
 *
 *   Fill in the blanks     asks each one once and puts the answers in
 *   One for each person    takes the answers from a list, a row to a person
 *                          (the screen for it is js/letters.js)
 *
 * Everything happens on this device. The list is read, never changed.
 */
const DocFill = {
  RE: /\[(\p{L}[^\[\]\n]{1,58})\]/gu,
  /* The marks around words only some people get. They are not blanks. */
  RULES: /\[(if [^\[\]\n]{3,110}|else|otherwise|end ?if)\]/giu,
  RULE: /^\[(if .+ (is|has|contains|more than|less than)\b.*|else|otherwise|end ?if)\]$/iu,
  LEAF: 'p,h1,h2,h3,blockquote,li,td,th',
  MOST: 500,                                    // people in one go
  KEPT: 'fylunor.fill.v1',

  key(s) { return String(s).toLowerCase().replace(/[’']s\b/g, 's').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(); },

  /* A blank in Hindi or Telugu behaves as its English one does. */
  en(key) {
    this.EN ||= new Map(Object.entries(DOC_BLANKS).flatMap(([k, names]) => names.filter(Boolean).map(n => [this.key(n), k])));
    return this.EN.get(key) || key;
  },
  /** Blanks of the ready-made pages have their names in a file of their own. */
  async learn(asks) {
    for (const [lang, re] of [['hi', /[\u0900-\u097F]/], ['te', /[\u0C00-\u0C7F]/]]) {
      if (!Starts.named.has(lang) && asks.some(a => re.test(a.key) && this.en(a.key) === a.key)) await Starts.names(lang).catch(err => console.warn(err));
    }
  },
  /** The language to write a date in, from the script the blank is named in. */
  locale(key) { return /[\u0900-\u097F]/.test(key) ? 'hi-IN' : /[\u0C00-\u0C7F]/.test(key) ? 'te-IN' : undefined; },

  /** The same, for a place in a document: from the words nearest it that say. */
  localeAt(...places) {
    for (const p of places) {
      const t = p?.textContent || '', n = re => (t.match(re) || []).length;
      const hi = n(/[\u0904-\u0939]/g), te = n(/[\u0C05-\u0C39]/g), en = n(/[A-Za-z]/g);
      if (hi || te || en) return en > hi + te ? undefined : hi > te ? 'hi-IN' : 'te-IN';
    }
    return undefined;
  },

  /** Every blank in reading order: [{ label, key, range }]. */
  spots(root, re = this.RE) {
    const out = [];
    for (const b of root.querySelectorAll(this.LEAF)) {
      if (b.querySelector('p,h1,h2,h3,blockquote,pre') || b.closest('.toc')) continue;
      const nodes = [];
      const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) nodes.push(c); else if (c.nodeType === 1 && !/^(UL|OL|TABLE)$/.test(c.tagName) && !c.matches('.fn,.shp,.eq,.xr,.td')) walk(c); } };
      walk(b);
      const text = nodes.map(n => n.nodeValue).join('');
      if (!text.includes('[')) continue;
      const spot = (at, end) => { for (const n of nodes) { if (at < n.length || (end && at === n.length)) return [n, at]; at -= n.length; } };
      for (const m of text.matchAll(re)) {
        if (this.RULE.test(m[0]) === (re === this.RE)) continue;
        const range = root.ownerDocument.createRange();
        range.setStart(...spot(m.index)); range.setEnd(...spot(m.index + m[0].length, true));
        out.push({ label: m[1].trim(), key: this.key(m[1]), range });
      }
    }
    if (re !== this.RE) return out;
    // The words of a shape are a setting on it, not text on the page.
    for (const el of root.querySelectorAll('.shp[data-t*="["]')) {
      const range = root.ownerDocument.createRange(); range.selectNode(el);
      for (const m of el.getAttribute('data-t').matchAll(this.RE)) out.push({ label: m[1].trim(), key: this.key(m[1]), range, shape: el, all: m[0] });
    }
    return out;
  },

  /** Each different blank once. An amount in words is worked out, not asked. */
  asks(root, spots = this.spots(root)) {
    const seen = new Map();
    for (const s of spots) if (!seen.has(s.key)) seen.set(s.key, { label: s.label, key: s.key, kind: this.kind(s.label) });
    // What decides between two wordings has to be known too.
    for (const s of this.spots(root, this.RULES)) { const r = this.rule(s.label), k = r && this.key(r[0]); if (k && !seen.has(k)) seen.set(k, { label: r[0], key: k, kind: 'text', rule: true }); }
    return [...seen.values()].filter(a => !(/ in words$/.test(a.key) && seen.has(a.key.slice(0, -9))));
  },

  kind(label) {
    const s = this.en(this.key(label));
    if (!/^(who|how|what) /.test(s) && /\bdate\b|^(from|until|valid until|due|last day|last working day)$/.test(s)) return 'date';
    if (/address|reason|details|message|what happened|responsibilities|the work|terms|a few lines|memory|can say|meant to you|what is wrong|did and achieved|skills|customer needs|you will do|how to pay|when it is paid|information wanted|statement$|what went wrong|they replied|papers|paid back$|^goal$/.test(s)) return 'long';
    if (/phone|mobile/.test(s)) return 'tel';
    if (/\bemail$/.test(s) && !/ or /.test(s)) return 'email';
    if (!/^(how|who|when|what|time|account) /.test(s) && /amount|salary|\bpay\b|\bfee\b|price|\brent\b|deposit|allowance|deduction|total|value|\bbasic\b|\bhra\b|provident|penalty|share of money|family income|\brate\b|\btax\b|gst$/.test(s)) return 'money';
    return 'text';
  },

  /** Puts values in, last blank first so the earlier ones stay where they are. */
  fill(root, values, ed = null) {
    const get = k => values.get(k) || (/ in words$/.test(k) && values.get(k.slice(0, -9)) ? this.words(values.get(k.slice(0, -9))) : '');
    let left = 0;
    for (const { key, range, shape, all } of this.spots(root).reverse()) {
      const v = String(get(key) || '').trim();
      if (!v) { left++; continue; }
      if (shape) { DocShape.set(shape, { text: DocShape.read(shape).text.replace(all, () => v) }); continue; }
      const n = range.startContainer, at = range.startOffset;
      if (ed?.page.track && ed.swap(range, v)) continue;
      range.deleteContents();
      // Several lines stay several lines, unless the sentence goes on after them.
      const [one, ...rest] = this.goesOn(n, at) ? [v.replace(/[,\s]*\n\s*/g, ', ')] : v.split(/\s*\n\s*/);
      n.insertData(at, one);
      if (!rest.length) continue;
      const tail = n.splitText(at + one.length), d = root.ownerDocument;
      for (const t of rest) tail.before(d.createElement('br'), d.createTextNode(t));
    }
    return left;
  },

  goesOn(n, at) {
    if (/[\p{L}\p{N}]/u.test(n.nodeValue.slice(at))) return true;
    for (let e = n; e && !e.matches?.(this.LEAF); e = e.parentNode) {
      for (let s = e.nextSibling; s; s = s.nextSibling) {
        if (s.nodeName === 'BR' || /^(UL|OL|TABLE)$/.test(s.nodeName) || s.querySelector?.('br')) return false;
        if (/[\p{L}\p{N}]/u.test(s.textContent)) return true;
      }
    }
    return false;
  },

  /** What is typed for money, with the commas of the person's own country. */
  dress(kind, v, key = '') {
    v = String(v).trim();
    if (kind === 'date' && /^\d{4}-\d\d-\d\d$/.test(v)) return new Date(`${v}T12:00`).toLocaleDateString(this.locale(key), { day: 'numeric', month: 'long', year: 'numeric' });
    if (kind === 'money' && /^\d{4,12}(\.\d{1,2})?$/.test(v)) return Number(v).toLocaleString(undefined, { minimumFractionDigits: v.includes('.') ? 2 : 0 });
    return v;
  },

  /** 125000 -> "One lakh twenty five thousand". Lakh and crore, as in India. */
  words(v) {
    const m = String(v).replace(/[^\d.]/g, '').match(/^(\d{1,12})(?:\.(\d{1,2}))?$/);
    if (!m) return '';
    const one = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const ten = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    const two = n => n < 20 ? one[n] : `${ten[Math.floor(n / 10)]} ${one[n % 10]}`;
    const say = n => {
      const out = [];
      for (const [size, name] of [[1e7, 'crore'], [1e5, 'lakh'], [1e3, 'thousand'], [100, 'hundred']]) {
        const k = Math.floor(n / size);
        if (k) { out.push(k > 99 ? say(k) : two(k), name); n %= size; }
      }
      if (n) out.push(two(n));
      return out.join(' ').replace(/\s+/g, ' ').trim();
    };
    const paise = Number((m[2] || '').padEnd(2, '0'));
    const all = (say(Number(m[1])) || 'zero') + (paise ? ` and ${two(paise).trim()} paise` : '');
    return all[0].toUpperCase() + all.slice(1);
  },

  /* ---------- answers worth keeping ----------
     A person's own name and address, so they are typed once. Kept on this
     device only: not in the backup, and never a number that identifies them.
     Only what is the same next time: "Your advice" and "Your marks" are not.
     They are seen and changed in js/mydetails.js. */
  KEEP: /^((your|my|company|school|shop|institute|business)( \p{L}+){0,3} (name|address|phone|phone number|email|city|town|area|website|gstin)|(your|my) (position|job))$/u,
  NEVER: /complained|applied|account|number|\bno\b|aadhaar|\bpan\b|card|password|class|roll|date|reason|salary|amount/,
  kept() { try { return JSON.parse(localStorage.getItem(this.KEPT)) || {}; } catch { return {}; } },
  /** One name for one thing: a phone number and an email are the same in any script. */
  own(k) { const e = this.en(k); return /phone|email/.test(e) ? e.replace(/ (number|no|id|address)$/, '') : k; },
  /** Remembers what is not known yet. What is there stays: a form is often filled in for someone else.
      @returns how many answers were different from what is saved */
  keep(values, sure = State.data.prefs.keepDetails) {
    const all = this.kept(); let other = 0;
    if (sure) for (const [k0, v] of values) { const e = this.en(k0), k = this.own(k0); if (!v || !this.KEEP.test(e) || (this.NEVER.test(e) && !/phone/.test(e))) continue; if (!all[k]) all[k] = v; else if (all[k] !== v) other++; }
    this.store(all); return other;
  },
  set(k, v) { const all = this.kept(); if (String(v).trim()) all[k] = String(v).trim(); else delete all[k]; this.store(all); },
  store(all) { try { if (Object.keys(all).length) localStorage.setItem(this.KEPT, JSON.stringify(all)); else this.forget(); } catch { /* private mode */ } },
  forget() { try { localStorage.removeItem(this.KEPT); } catch { /* nothing kept */ } },

  /** What can be answered already: from last time, or from the Brand Kit. */
  async known() {
    const b = await Brand.defaultProfile().catch(() => null), biz = b?.business || {}, name = State.data?.session?.name || '';
    const out = {
      'your name': name, 'company name': biz.name, 'business name': biz.name, 'company address': biz.address, 'business address': biz.address,
      'company phone': biz.phone, 'company email': biz.email, 'company gstin': biz.taxId, ...this.kept()
    };
    // A phone number is the same in any script. A name is not.
    return k => out[k] || out[this.own(k)] || '';
  },

  today() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); },

  input(a, id, value) {
    const cap = /name|city|town|company|school|subject|place/i.test(a.label) ? 'words' : 'sentences';
    if (a.kind === 'long') return `<textarea class="ds-input" id="${id}" data-k="${esc(a.key)}" rows="2" maxlength="1500">${esc(value)}</textarea>`;
    const type = { date: 'date', tel: 'tel', email: 'email' }[a.kind] || 'text';
    return `<input class="ds-input" id="${id}" data-k="${esc(a.key)}" type="${type}" maxlength="200" autocomplete="off" autocapitalize="${cap}"${a.kind === 'money' ? ' inputmode="decimal"' : ''} value="${esc(value)}">`;
  },

  /* ================= fill in the blanks ================= */
  /** @param typed answers already given, when this comes back from My details */
  async ask(ed, { fresh = false, typed = new Map() } = {}) {
    if (this.asks(ed.el).length) await this.learn(this.asks(ed.el));
    const asks = this.asks(ed.el);
    if (!asks.length) return fresh ? null : this.none(ed);
    const known = await this.known();
    if (Editor.active !== ed) return null;
    const start = a => typed.has(a.key) ? typed.get(a.key) : a.kind === 'date' ? (this.en(a.key) === 'date' ? this.today() : '') : known(a.key);
    const any = Object.keys(this.kept()).length > 0;
    Sheet.open(`
      <h2 id="sheet-title">Fill in the blanks</h2>
      <p class="sheet-sub">Answer what you know. Anything you leave empty stays marked in the document.</p>
      <div class="ds-form" id="fl-form">${asks.map((a, i) => `<label class="dp-label" for="fl-${i}">${esc(a.label)}</label>${this.input(a, `fl-${i}`, start(a))}`).join('')}
        <p class="tiny">${any ? 'Your own details are filled in from last time.' : 'Your name and address are remembered on this device.'} <button type="button" class="fl-link" id="fl-mine">See or change them</button></p>
      </div>
      <div class="fl-go"><button type="button" class="btn btn-primary" id="fl-ok">Put them in</button>
        <button type="button" class="btn btn-ghost" id="fl-no">${fresh ? 'I will type it myself' : 'Not now'}</button></div>`);
    const form = $('#fl-form'), all = [...form.querySelectorAll('[data-k]')];
    form.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault(); const next = all[all.indexOf(e.target) + 1]; if (next) next.focus(); else $('#fl-ok').click();
    });
    $('#fl-mine').addEventListener('click', () => {
      const own = new Map(asks.flatMap((a, i) => all[i].value !== start(a) || typed.has(a.key) ? [[a.key, all[i].value]] : []));
      MyDetails.open(() => this.ask(ed, { fresh, typed: own }));
    });
    $('#fl-no').addEventListener('click', () => Sheet.close());
    $('#fl-ok').addEventListener('click', () => {
      const kinds = new Map(asks.map(a => [a.key, a.kind]));
      const values = new Map(all.map(n => [n.dataset.k, this.dress(kinds.get(n.dataset.k), n.value, n.dataset.k)]).filter(x => x[1]));
      if (!values.size) return toast('Type at least one answer first');
      const other = this.keep(values);
      if (this.spots(ed.el, this.RULES).every(s => { const r = this.rule(s.label); return !r || values.has(this.key(r[0])); })) this.rules(ed.el, k => values.get(this.key(k)) || '');
      this.fill(ed.el, values, ed);
      const left = this.asks(ed.el).length;
      Sheet.close(); ed.commit();
      toast((left ? `${left} still to fill in` : 'All filled in') + (other ? '. My details were not changed' : ''));
    });
    return true;
  },

  /** Nothing to fill: say what a blank is, and offer to make one. */
  none(ed) {
    Sheet.open(`
      <h2 id="sheet-title">There are no blanks yet</h2>
      <p class="sheet-sub">A blank is a name in square brackets, such as [Full name]. Put one wherever the words change, then fill them all in at once, or from a list with a row for each person.</p>
      <div class="fl-go"><button type="button" class="btn btn-primary" id="fl-add">Add a blank</button>
        <button type="button" class="btn btn-ghost" data-act="close-sheet">Close</button></div>`);
    $('#fl-add').addEventListener('click', () => { Sheet.close(); this.add(ed); });
  },

  async add(ed) {
    const name = await Dialog.ask({ title: 'Add a blank', message: 'Say what goes there, such as Full name, Date or Amount.', placeholder: 'Full name', ok: 'Add' });
    const t = String(name || '').replace(/[\[\]\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 58);
    if (!t) return;
    if (!/^\p{L}.+/u.test(t)) return toast('Start the name with a letter');
    ed.focus(); ed.say(`[${t}]`); ed.commit();
  },

  /* ================= one for each person ================= */
  async many(ed) {
    if (!this.asks(ed.el).length) return this.none(ed);
    await this.learn(this.asks(ed.el));
    const list = await this.list();
    if (list && Editor.active === ed) this.match(ed, list);
  },

  /** Where the people come from. */
  async list() {
    const own = State.files.filter(f => f.kind === 'sheet' && !f.vault && !f.kept && !f.deletedAt && !f.props?.preservedOriginal).slice(0, 30);
    const pick = await Dialog.choose({
      title: 'Who is it for?', message: 'Choose a list with a row for each person. The first row names the columns.',
      options: [{ value: 'type', label: 'Type the names', detail: 'One on each line', icon: 'i-write' }, { value: 'file', label: 'Open an Excel or CSV file', detail: 'From this device', icon: 'i-import' },
        ...own.map(f => ({ value: f.id, label: f.name, icon: 'i-sheet' }))]
    });
    if (!pick) return null;
    try {
      if (pick === 'type') return await this.typed();
      if (pick === 'file') {
        const f = await pickFile('.xlsx,.xlsm,.csv,.ods,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet');
        if (!f) return null;
        const ext = Formats.ext(f.name);
        if (Formats.READABLE[ext] !== 'sheet' && ext !== 'csv') throw new Error('Choose an Excel, OpenDocument or CSV file');
        return this.rows(ext === 'csv' ? (await f.text()).replace(/^\uFEFF/, '') : (await Formats.read(f)).content, null, f.name.replace(/\.[^.]+$/, ''));
      }
      const rec = await Storage.get(pick);
      return this.rows(await Storage.text(pick), rec.props?.formulas, rec.name);
    } catch (err) { console.warn(err); toast(err.message || 'That list could not be read'); return null; }
  },

  typed() {
    return new Promise((done, stop) => {
      Sheet.open(`
        <h2 id="sheet-title">Type the names</h2>
        <p class="sheet-sub">One person on each line.</p>
        <div class="ds-form"><textarea class="ds-input" id="fl-names" rows="8" aria-label="Names, one on each line" autocapitalize="words"></textarea></div>
        <div class="fl-go"><button type="button" class="btn btn-primary" id="fl-next">Next</button></div>`);
      const box = $('#fl-names'); setTimeout(() => box.focus(), 80);
      $('#fl-next').addEventListener('click', () => {
        const rows = box.value.split('\n').map(s => s.trim()).filter(Boolean).map(s => [s]);
        if (!rows.length) return toast('Type at least one name');
        if (rows.length > this.MOST) return toast(`That is ${rows.length} people. ${this.MOST} is the most in one go`);
        done({ name: 'the names you typed', cols: ['Name'], rows });
      });
    });
  },

  /** A sheet as columns and people, reading each cell as it is shown. */
  rows(raw, formulas, name) {
    const was = SheetCalc.book, book = SheetBook.open(String(raw), formulas);
    SheetCalc.use(book);
    try {
      const s = book.at, [w, h] = SheetCalc.size(book.sheets[s]);
      const all = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => String(SheetCalc.show(refOf(c, r), s) ?? '').trim()));
      const top = all.findIndex(r => r.some(Boolean));
      if (top < 0) throw new Error('That sheet is empty');
      const cols = all[top].map((c, i) => c || `Column ${colName(i)}`);
      const rows = all.slice(top + 1).filter(r => r.some(Boolean) && !/^(grand )?totals?$/i.test(r.find(Boolean)));
      if (!rows.length) throw new Error('That list has headings but no people under them');
      if (rows.length > this.MOST) throw new Error(`That list has ${rows.length} people. ${this.MOST} is the most in one go`);
      return { name, cols, rows };
    } finally { if (was) SheetCalc.use(was); }
  },

  /** The column that means the same as a blank, or -1. Never a guess. */
  column(key, cols) {
    const plain = s => this.key(s).replace(/\bmobile\b/g, 'phone').replace(/\bno\b/g, 'number').replace(/\b(phone|roll|register|registration) number\b/g, '$1')
      .split(' ').filter(w => !/^(full|the|of|to|employees?|students?|candidates?|persons?|recipients?|customers?|clients?|members?|guests?|participants?|winners?)$/.test(w)).join(' ');
    const names = cols.map(c => this.key(c)), at = names.indexOf(key);
    if (at >= 0) return at;
    if (this.en(key) !== key) return this.column(this.en(key), cols.map(c => this.en(this.key(c))));
    const p = plain(key);
    return p ? cols.findIndex(c => plain(c) === p) : -1;
  }
};
