/* Fylunor — bill studio: invoices, quotations, receipts and the papers around them.
 *
 * The sums live in Bill. What is here is the writing of one: who, what, how much,
 * and turning a quotation into a bill or a bill into its receipt without typing
 * it twice.
 *
 * Customers, items and the next number come from the bills already in Files. There
 * is no second list to keep, so nothing can disagree with the bills themselves,
 * and a bill in the vault is never read for it.
 */
const BillBook = {
  async read() {
    const out = { to: new Map(), items: new Map(), nums: [] };
    const files = State.files.filter(f => f.kind === 'invoice' && !f.kept).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 300);
    for (const f of files) {
      try {
        const b = Bill.read(await Storage.text(f.id)), real = s => s.trim() && !/\[/.test(s);
        if (real(b.to.name) && !out.to.has(b.to.name.toLowerCase())) out.to.set(b.to.name.toLowerCase(), b.to);
        for (const i of b.items) { const k = String(i.description || '').trim(); if (real(k) && Number(i.rate) && !out.items.has(k.toLowerCase())) out.items.set(k.toLowerCase(), i); }
        if (real(b.number)) out.nums.push({ no: Bill.kind(b).no, number: b.number.trim(), id: f.id });
      } catch { /* one unreadable bill does not stop the rest */ }
    }
    return out;
  },
  /** One after the highest of the series used last. */
  next(book, kind) {
    const no = Bill.KINDS[kind].no, mine = book.nums.filter(n => n.no === no), cut = s => /^(.*?)(\d+)(\D*)$/.exec(s), last = mine.map(n => cut(n.number)).find(Boolean); if (!last) return `${no}-001`;
    const top = mine.map(n => cut(n.number)).filter(m => m && m[1] === last[1] && m[3] === last[3]).reduce((a, m) => +m[2] > +a[2] ? m : a, last); return `${top[1]}${String(+top[2] + 1).padStart(top[2].length, '0')}${top[3]}`;
  },
  /** A bill that starts with what the seller asked to be remembered. */
  mine(d) {
    const b = State.data.business; if (!b?.name) return d;
    for (const k of ['name', 'email', 'phone', 'address', 'taxId', 'web']) d.from[k] = b[k] || '';
    for (const k of ['logo', 'sign', 'signer', 'upi']) if (b[k]) d[k] = b[k]; if (b.payment && (!d.payment || /\[/.test(d.payment))) d.payment = b.payment; if (b.terms && !d.terms) d.terms = b.terms; return d;
  },
  /** The last letter of a GSTIN is worked out from the other fourteen. */
  gstin(s) { s = s.trim().toUpperCase(); if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s)) return false; const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let n = 0; for (let i = 0; i < 14; i++) { const p = A.indexOf(s[i]) * (i % 2 ? 2 : 1); n += Math.floor(p / 36) + p % 36; } return A[(36 - n % 36) % 36] === s[14]; }
};

EDITORS.invoice = () => ({
  ...Studio.kit,
  title: 'Invoice', kind: 'invoice', ext: 'json', mime: 'application/json', firstSec: 'bill',

  toolbar() {
    const t = (act, ic, label, v = '') => `<button class="etool pe-tool" type="button" data-sd="${act}"${v ? ` data-v="${v}" aria-expanded="false"` : ''}>${icon(ic)}<span>${label}</span></button>`, b = (act, ic, label) => `<button class="etool" type="button" data-sd="${act}" title="${label}" aria-label="${label}" disabled>${icon(ic)}</button>`;
    return `<div class="doc-panel" id="sd-panel" hidden></div><div class="doc-bar pe-bar sd-bar" role="toolbar" aria-label="Invoice tools">
      <div class="dp-seg sd-views" role="tablist">${[['write', 'Write'], ['page', 'Page']].map(([v, l]) => `<button type="button" role="tab" data-sd="view" data-v="${v}">${l}</button>`).join('')}</div>
      ${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}${t('gallery', 'i-template', 'Designs')}${t('panel', 'i-sparkle', 'Look', 'design')}${t('panel', 'i-tools', 'More', 'help')}</div>`;
  },
  async mount(host, rec, content) {
    const raw = typeof content === 'string' ? content : content ? await content.text() : '', data = Bill.read(raw);
    this.fresh = !raw; if (!raw) BillBook.mine(data); if (raw) this.view = 'page';
    this.begin(host, data); if (this.view === 'page') this.look2('page');
    this.book = { to: new Map(), items: new Map(), nums: [] };
    BillBook.read().then(book => {
      if (this.gone) return; this.book = book;
      // Only a number nobody has touched is replaced.
      if (!rec.id && this.data.number === `${Bill.kind(this.data).no}-001`) { const n = BillBook.next(book, this.data.kind); if (n !== this.data.number) { this.data.number = n; if (!this.past.length) this.was = JSON.stringify(this.data); this.paint(0); } }
      if (!this.el.contains(document.activeElement)) this.forms();
    }).catch(err => console.warn(err));
  },
  read: d => Bill.read(d),
  spec(seen) { return Bill.page(this.data, { seen }); },
  author() { return this.data.from.name; },
  secOf(k) { return { from: 'from', logo: 'from', to: 'to', ship: 'to', items: 'items', taxMode: 'tax', taxRate: 'tax', taxName: 'tax', discount: 'tax', charges: 'tax', inclusive: 'tax', payment: 'pay', upi: 'pay', paid: 'pay', status: 'pay', notes: 'notes', terms: 'notes', signer: 'notes', sign: 'notes' }[k] || 'bill'; },
  blank(k) { const last = this.data.items.at(-1); return k === 'items' ? { ...Bill.line(), unit: last?.unit || '', tax: last?.tax || '' } : k === 'charges' ? { label: '', amount: '' } : { label: '', value: '' }; },
  goTo(part, i, blank) {
    this.panel(); const d = this.data; if (part === 'from' || part === 'to') { const k = blank && Object.keys(d[part]).find(x => d[part][x].includes(blank)); return this.reach(`${part}.${k || 'name'}`); }
    if (Array.isArray(d[part])) { const row = d[part][i] || {}, k = blank && Object.keys(row).find(x => String(row[x]).includes(blank)); return this.reach(`${part}.${i || 0}.${k || (part === 'items' ? 'description' : 'label')}`); }
    return this.reach({ logo: 'from.name', tax: 'taxMode', sign: 'signer' }[part] || part);
  },

  /* ---------- the form ---------- */
  strip() {
    const s = $('#sd-strip'); if (!s) return; const n = Studio.blanks(this.data).length, t = Bill.sums(this.data);
    s.innerHTML = `<span>${Bill.kind(this.data).off ? '' : `<b class="sd-total">${esc(money(t.total, this.data.currency))}</b>`}${n ? `${Bill.kind(this.data).off ? '' : ' · '}${n} to fill in` : ''}</span>${n ? Studio.btn('blank', 'i-down', 'Next one') : ''}`; s.classList.toggle('is-done', !n);
  },
  sumBox() {
    const b = this.data, s = Bill.sums(b), m = v => esc(money(v, b.currency)), r = (l, v, c = '') => `<div class="${c}"><span>${esc(l)}</span><b>${v}</b></div>`;
    return r('Subtotal', m(s.subtotal)) + (s.discount ? r('Discount', `− ${m(s.discount)}`) : '') + s.taxes.map(t => r(`${t.name} ${Math.round(t.rate * 1000) / 1000}%${b.inclusive ? ', inside the price' : ''}`, m(t.tax))).join('') + (s.charges ? r('Other charges', m(s.charges)) : '') + (s.round ? r('Rounded', m(s.round)) : '') + r('Total', m(s.total), 'is-big') + (s.paid ? r('Paid', m(s.paid)) + r('To pay', m(s.left)) : '');
  },
  took(f, el) {
    const d = this.data, [k, i, p] = f.split('.');
    if (k === 'kind') { const K = Bill.kind(d); if (/^[A-Z]{2,4}-?\d+$/.test(d.number)) d.number = BillBook.next(this.book, d.kind); d.due = K.due ? d.due || Bill.day(K.due === 'due' ? 15 : 30) : ''; }
    if (k === 'to' && i === 'name') { const was = this.book.to.get(el.value.trim().toLowerCase()); if (was) { let n = 0; for (const x of ['address', 'phone', 'email', 'taxId']) if ((!d.to[x].trim() || /\[/.test(d.to[x])) && was[x]) { d.to[x] = was[x]; n++; } if (n) this.forms(); } }
    if (k === 'items' && p === 'description') { const was = this.book.items.get(el.value.trim().toLowerCase()), it = d.items[i]; if (was && !Number(it.rate)) { for (const x of ['rate', 'unit', 'hsn', 'tax', 'note']) if (was[x]) it[x] = was[x]; this.forms(); } }
    const box = $('#bl-sum'); if (box) box.innerHTML = this.sumBox(); const line = k === 'items' && el.closest('.sd-row')?.querySelector('.sd-rh small'); if (line) line.textContent = this.lineNote(d.items[i], +i);
    const t = $('.sd-total'); if (t) t.textContent = money(Bill.sums(d).total, d.currency);
  },
  lineNote(it, i) { if (Bill.kind(this.data).off) return `${it.qty} ${it.unit}`.trim(); return `${it.qty || 0} ${it.unit || ''} × ${it.rate || 0} = ${money(Bill.sums(this.data).lines[i], this.data.currency)}`.replace(/ {2,}/g, ' '); },

  sections() {
    const d = this.data, f = Studio.f, K = Bill.kind(d), W = Bill.W, line = /^line/.test(d.taxMode), list = (id, a) => `<datalist id="${id}">${a.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
    const pair = (k, a, b, la, lb, num) => d[k].map((x, i) => `<div class="inv-grid sd-pair">${f(la, `${k}.${i}.${a}`, x[a])}${f(lb, `${k}.${i}.${b}`, x[b], num ? { type: 'number' } : {})}<button type="button" class="icon-btn" data-sd="cut" data-v="${k}.${i}" aria-label="Remove">${icon('i-trash')}</button></div>`).join('');
    return [
      { k: 'bill', icon: 'i-invoice', title: 'The paper', note: `${Bill.title(d)} ${d.number}`, html: () => `<div class="inv-grid">${f('Kind of paper', 'kind', d.kind, { wide: 1, pick: Object.entries(Bill.KINDS).map(([k, v]) => [k, v.t[0]]) })}${f('Number', 'number', d.number)}${f('Date', 'issued', d.issued, { type: 'date' })}${K.due ? f(W[K.due][0], 'due', d.due, { type: 'date' }) : ''}${K.ref ? f('Against bill', 'ref', d.ref) : ''}${f('Their order number', 'po', d.po)}${f('Place of supply', 'place', d.place)}${f('Another title', 'title', d.title, { ph: Bill.title({ ...d, title: '' }) })}${f('Words under the title', 'copy', d.copy, { list: 'bl-copy' })}</div>${pair('fields', 'label', 'value', 'Name', 'Value')}${Studio.btn('add', 'i-plus', 'Add a line of your own', 'fields')}${list('bl-copy', ['Original for recipient', 'Duplicate for transporter', 'Triplicate for supplier', 'Office copy'])}` },
      { k: 'from', icon: 'i-user', title: 'From you', note: d.from.name, html: () => `<div class="sd-photo">${d.logo ? `<img class="is-logo" src="${esc(d.logo)}" alt="Your logo">` : `<span>${icon('i-image')}</span>`}<div>${Studio.btn('logo', 'i-image', d.logo ? 'Another logo' : 'Add a logo')}${d.logo ? Studio.btn('nologo', '', 'Take it off') : ''}</div></div>
        <div class="inv-grid">${f('Your name or business', 'from.name', d.from.name, { wide: 1 })}${f('Phone', 'from.phone', d.from.phone, { mode: 'tel' })}${f('Email', 'from.email', d.from.email, { mode: 'email' })}${f('Address', 'from.address', d.from.address, { area: 2 })}${f('GSTIN or tax number', 'from.taxId', d.from.taxId)}${f('Website', 'from.web', d.from.web, { mode: 'url' })}</div>${Studio.btn('remember', 'i-id', 'Remember my details')}` },
      { k: 'to', icon: 'i-people', title: K.to ? 'Supplier' : 'Customer', note: d.to.name, html: () => `<div class="inv-grid">${f('Name', 'to.name', d.to.name, { wide: 1, list: 'bl-to' })}${f('Phone', 'to.phone', d.to.phone, { mode: 'tel' })}${f('Email', 'to.email', d.to.email, { mode: 'email' })}${f('Address', 'to.address', d.to.address, { area: 2 })}${f('GSTIN or tax number', 'to.taxId', d.to.taxId, { wide: 1 })}${f('Deliver to, if another place', 'ship', d.ship, { area: 2 })}</div>${list('bl-to', [...(this.book?.to.values() || [])].map(t => t.name))}` },
      { k: 'items', icon: 'i-list', title: 'Items', note: String(d.items.filter(i => i.description).length || ''), html: () => d.items.map((it, i) => this.row('items', i, it.description || 'New', this.lineNote(it, i), f('What', `items.${i}.description`, it.description, { wide: 1, list: 'bl-items' }) + f('Quantity', `items.${i}.qty`, it.qty, { type: 'number' }) + f('Unit', `items.${i}.unit`, it.unit, { list: 'bl-units' }) + (K.off ? '' : f('Rate', `items.${i}.rate`, it.rate, { type: 'number' }) + f('Discount %', `items.${i}.disc`, it.disc, { type: 'number' }) + (line ? f('Tax %', `items.${i}.tax`, it.tax, { type: 'number' }) : '')) + f('HSN or SAC', `items.${i}.hsn`, it.hsn) + f('More about it', `items.${i}.note`, it.note, { area: 1 }), d.items.length)).join('') + Studio.btn('add', 'i-plus', 'Add an item', 'items') + (K.off ? '' : `<div class="sd-sum" id="bl-sum">${this.sumBox()}</div>`) + list('bl-units', Bill.UNITS.filter(Boolean)) + list('bl-items', [...(this.book?.items.values() || [])].map(x => x.description)) },
      ...(K.off ? [] : [{ k: 'tax', icon: 'i-sum', title: 'Tax, discount, charges', note: Bill.MODES[d.taxMode], html: () => `<div class="inv-grid">${f('Tax', 'taxMode', d.taxMode, { wide: 1, pick: Object.entries(Bill.MODES) })}${line || d.taxMode === 'none' ? '' : f('Rate %', 'taxRate', d.taxRate, { type: 'number' })}${d.taxMode === 'one' ? f('Name of the tax', 'taxName', d.taxName, { list: 'bl-tax' }) : ''}${f(d.percent ? 'Discount %' : 'Discount', 'discount', d.discount, { type: 'number' })}${f('Money', 'currency', d.currency, { pick: CURRENCIES })}</div>${Studio.tick('Discount is a percentage', 'percent', d.percent)}${d.taxMode === 'none' ? '' : Studio.tick('Prices already have the tax inside', 'inclusive', d.inclusive)}${pair('charges', 'label', 'amount', 'Charge', 'Amount', true)}${Studio.btn('add', 'i-plus', 'Add a charge, such as delivery', 'charges')}${Studio.tick('Round to a whole amount', 'round', d.round)}${Studio.tick('Write the total in words', 'words', d.words)}<p class="tiny">You choose the tax and the rate. Fylunor adds up; it does not know which tax you owe.</p>${list('bl-tax', ['Tax', 'GST', 'VAT', 'Sales tax'])}` },
        { k: 'pay', icon: 'i-receipt', title: 'Payment', note: { paid: 'Paid', late: 'Overdue', draft: 'Draft', void: 'Cancelled' }[d.status] || '', html: () => `<div class="inv-grid">${f('Stamp', 'status', d.status, { pick: [['', 'None'], ['paid', 'Paid'], ['late', 'Overdue'], ['draft', 'Draft'], ['void', 'Cancelled']] })}${K.in ? '' : f('Already paid', 'paid', d.paid, { type: 'number' })}${f('UPI ID, for a code to scan', 'upi', d.upi, { wide: 1, ph: 'name@bank' })}${f('How to pay', 'payment', d.payment, { area: 3, ph: 'Bank name, account number, IFSC' })}</div>${d.upi && !Bill.upiLink(d) ? `<p class="tiny">${d.currency !== 'INR' ? 'The code is only for bills in rupees.' : 'That does not look like a UPI ID yet, so no code is shown.'}</p>` : ''}` }]),
      { k: 'notes', icon: 'i-pencil', title: 'Notes, terms, signature', note: '', html: () => `<div class="inv-grid">${f('Notes', 'notes', d.notes, { area: 2 })}${f('Terms', 'terms', d.terms, { area: 3 })}${f('Name under the signature', 'signer', d.signer, { wide: 1 })}</div><div class="sd-photo">${d.sign ? `<img class="is-logo" src="${esc(d.sign)}" alt="Your signature">` : ''}<div>${Studio.btn('sign', 'i-sign', d.sign ? 'Another signature' : 'Put a signature')}${d.sign ? Studio.btn('nosign', '', 'Take it off') : ''}</div></div>` }
    ];
  },

  panels: {
    design() {
      const d = Bill.dress(this.data), l = this.data.look, tab = this.tab || 'colour', chip = (a, k, n, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sd="${a}" data-v="${k}" aria-pressed="${on}">${n}</button>`;
      return `<div class="dp-seg">${[['colour', 'Colour'], ['page', 'Page'], ['letters', 'Letters'], ['space', 'Space']].map(([k, n]) => `<button type="button" data-sd="tab" data-v="${k}" class="${tab === k ? 'on' : ''}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>` + ({
        colour: () => this.colours(d.col) + this.choose('Items', 'tb', Bill.TABLES, d.tb) + this.choose('Total', 'sum', Bill.SUMS, d.sum),
        page: () => this.choose('Top of the page', 'top', Bill.TOPS, d.top) + this.choose('Number and dates', 'meta', Bill.METAS, d.meta) + this.choose('Customer', 'pt', Bill.PARTIES, d.pt),
        letters: () => this.letters('Words', 'font', d.font) + this.letters('Title and name', 'big', d.big) + this.choose('Size', 'size', Cv.SIZES, l.size || 'm'),
        space: () => this.choose('Between things', 'gap', { '': 'Fills the page', ...Cv.GAPS }, l.gap || '') + `<p class="dp-label">Paper, and headings in</p><div class="dp-row is-scroll">${Object.entries(Leaf.PAPERS).map(([k, p]) => chip('paper', k, p[0], this.data.paper === k)).join('')}${[['en', 'English'], ['hi', 'हिंदी'], ['te', 'తెలుగు']].map(([k, n]) => chip('lang', k, n, this.data.lang === k)).join('')}</div>`
      }[tab])() + `<div class="dp-row sd-plain">${Studio.btn('plainlook', 'i-undo', 'Back to the design as made', '', 'dp-chip')}</div>`;
    },
    help() {
      const t = (a, ic, l, v = '') => `<button type="button" class="dp-tile" data-sd="${a}"${v ? ` data-v="${v}"` : ''}>${icon(ic)}${l}</button>`, paid = this.data.status === 'paid';
      return `<div class="dp-tiles">${t('check', 'i-check', 'Check it')}${t('read-paper', 'i-scan', 'Read a bill on paper')}${t('make', 'i-copy', 'Make another from it')}${t('paid', 'i-receipt', paid ? 'Not paid yet' : 'Mark as paid')}${t('message', 'i-write', 'Message to send with it')}${t('remember', 'i-id', 'Remember my details')}${t('near', 'i-plus', 'Larger view', '+')}${t('near', 'i-minus', 'Smaller view', '-')}</div>`;
    }
  },

  async act(a, v) {
    const d = this.data;
    switch (a) {
      case 'tab': this.tab = v; return this.panel('design', true);
      case 'paper': case 'lang': this.change(() => { d[a] = v; }); return this.panel('design', true);
      case 'logo': { const p = await Studio.picture(420, true); if (p) this.change(() => { d.logo = p; }); return; }
      case 'nologo': return this.change(() => { d.logo = ''; });
      case 'nosign': return this.change(() => { d.sign = ''; });
      case 'sign': { const had = await Signatures.defaultProfile().catch(() => null), blob = had && !d.sign ? await Signatures.blob(had.id) : null; let p = ''; if (blob) p = await this.small(blob); else p = await Studio.picture(420, true); if (p) this.change(() => { d.sign = p; }); if (blob) toast(`"${had.name}" is on the paper`); return; }
      case 'remember': {
        if (!d.from.name.trim() || /\[/.test(d.from.name)) { this.reach('from.name'); return toast('Fill in your name or business first'); }
        const real = s => /\[/.test(s) ? '' : s, b = {}; for (const k of ['name', 'email', 'phone', 'address', 'taxId', 'web']) b[k] = real(d.from[k]); for (const k of ['logo', 'sign', 'signer', 'upi', 'payment', 'terms']) b[k] = real(d[k]);
        State.set({ business: b }); return toast('Kept on this phone. New bills start with these details.');
      }
      case 'paid': this.panel(); this.change(() => { if (d.status === 'paid') { d.status = ''; d.paid = 0; } else { d.status = 'paid'; d.paid = 0; } }); this.look2('page'); return;
      case 'check': return this.check();
      case 'read-paper': return ScanIn.into.invoice(this);
      case 'make': return this.another();
      case 'message': return this.message();
    }
  },
  async small(blob) { const bm = await createImageBitmap(blob), k = Math.min(1, 420 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k)); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); return c.toDataURL('image/png'); },

  /* ---------- a check ---------- */
  findings() {
    const d = this.data, K = Bill.kind(d), s = Bill.sums(d), out = [], say = (text, go = '', note = '') => out.push({ text, go, note }), gst = ['split', 'igst', 'line', 'lineigst'].includes(d.taxMode), real = x => x.trim() && !/\[/.test(x);
    const n = Studio.blanks(d); if (n.length) say(`${n.length} ${n.length === 1 ? 'place is' : 'places are'} not filled in`, n[0]);
    if (!d.from.name.trim()) say('Your name or business is missing', 'from.name'); if (!d.to.name.trim()) say('The customer has no name', 'to.name');
    if (!d.number.trim()) say('There is no number', 'number'); else { const twin = this.book.nums.find(x => x.number === d.number.trim() && x.no === K.no && x.id !== Editor.rec?.id); if (twin) say(`Number ${d.number} is on another bill too`, 'number', `The next free one is ${BillBook.next(this.book, d.kind)}.`); if (gst && d.number.trim().length > 16) say('The number is longer than 16 characters', 'number', 'GST invoices allow 16 at most.'); }
    if (K.due && d.due && d.issued && d.due < d.issued) say('The second date is before the first', 'due');
    d.items.forEach((i, k) => { if (!i.description.trim() && (Number(i.rate) || 0)) say(`Item ${k + 1} has a price but no name`, `items.${k}.description`); else if (i.description.trim() && !K.off && !Number(i.rate)) say(`"${i.description.slice(0, 40)}" has no price`, `items.${k}.rate`); if (i.description.trim() && !Number(i.qty)) say(`"${i.description.slice(0, 40)}" has no quantity`, `items.${k}.qty`); });
    if (!K.off && !s.total && d.items.some(i => i.description)) say('The total is zero', 'items.0.rate'); if (s.left < 0) say('More is paid than the total', 'paid');
    if (gst) {
      for (const [p, w] of [['from', 'Your'], ['to', 'The customer’s']]) if (real(d[p].taxId) && !BillBook.gstin(d[p].taxId)) say(`${w} GSTIN does not add up`, `${p}.taxId`, 'It has 15 characters and the last one checks the others. Compare it with the certificate.');
      if (!d.from.taxId.trim()) say('Your GSTIN is not on it', 'from.taxId'); if (!d.items.some(i => i.hsn)) say('No HSN or SAC on the items', 'items.0.hsn', 'Many GST bills need it. Your accountant can tell you which.');
      const a = d.from.taxId.slice(0, 2), b = d.to.taxId.slice(0, 2), one = /^\d\d$/; if (one.test(a) && one.test(b)) { const same = a === b, ig = /igst$/.test(d.taxMode); if (same === ig) say(same ? 'Both GSTINs are from one state, but the tax is IGST' : 'The GSTINs are from two states, but the tax is CGST and SGST', 'taxMode', 'Usually it is CGST and SGST inside a state and IGST between states, by the place of supply.'); }
      if (s.taxes.length === 0) say('The tax rate is zero', /^line/.test(d.taxMode) ? 'items.0.tax' : 'taxRate');
    }
    if (d.kind === 'supply' && s.tax) say('A bill of supply usually has no tax on it', 'taxMode'); if (K.ref && !d.ref.trim()) say('Say which bill it is against', 'ref');
    if (d.upi.trim() && !/\[/.test(d.upi) && d.currency === 'INR' && !Bill.upiLink(d)) say('The UPI ID does not look right', 'upi', 'It looks like name@bank.');
    return out;
  },
  check() {
    this.panel(); const got = this.findings();
    Sheet.open(`<h2 id="sheet-title">Check</h2><p class="sheet-sub">${got.length ? 'Things worth a look before you send it.' : 'Nothing missing that Fylunor can see.'}</p><div class="sd-finds">${got.map(g => `<button type="button" ${g.go ? `data-go="${g.go}"` : 'disabled'}><b>${esc(g.text)}</b>${g.note ? `<small>${esc(g.note)}</small>` : ''}${g.go ? icon('i-chev') : ''}</button>`).join('')}</div><p class="tiny">This looks for slips. It is not tax advice and does not say the bill meets the law.</p><button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
    $('.sd-finds').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { Sheet.close(); this.reach(b.dataset.go); } });
  },

  /* ---------- one paper from another ---------- */
  another() {
    this.panel(); const d = this.data, t = (k, ic, l, s) => `<button type="button" class="rec" data-k="${k}"><span class="glyph">${icon(ic)}</span><span class="rec-body"><span class="t">${l}</span><span class="d">${s}</span></span><span class="go">${icon('i-chev')}</span></button>`, before = ['quote', 'estimate', 'proforma', 'order', 'booking'].includes(d.kind);
    Sheet.open(`<h2 id="sheet-title">Make another from it</h2><p class="sheet-sub">A new file with the same people and items. This one stays as it is.</p><div class="section">${before ? t('invoice', 'i-invoice', 'Invoice', 'The same items, dated today') + t('tax', 'i-invoice', 'Tax invoice', 'The same items, dated today') : ''}${Bill.kind(d).in ? '' : t('receipt', 'i-receipt', 'Receipt', `For ${esc(money(Bill.sums(d).left || Bill.sums(d).total, d.currency))}`)}${t('challan', 'i-list', 'Delivery challan', 'The items without prices')}${before ? '' : t('credit', 'i-minus', 'Credit note', 'When goods come back or you charged too much')}${t('same', 'i-copy', 'The same again', 'Next number, dated today')}</div><button type="button" class="btn btn-quiet" data-act="close-sheet">Cancel</button>`);
    $('#sheet-content').addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; Sheet.close(); const n = this.turn2(b.dataset.k), to = n.to.name && !/\[/.test(n.to.name) ? `, ${n.to.name}` : ''; await Editor.open('invoice', null, { name: `${Bill.title(n)} ${n.number}${to}`, content: JSON.stringify(n) }); });
  },
  turn2(k) {
    const d = this.data, n = structuredClone(d), s = Bill.sums(d), kind = k === 'same' ? d.kind : k, K = Bill.KINDS[kind]; delete n.exact; delete n.brand;
    Object.assign(n, { kind, title: k === 'same' ? d.title : '', copy: '', number: BillBook.next({ nums: [...this.book.nums, { no: Bill.kind(d).no, number: d.number }] }, kind), issued: Bill.day(), due: K.due ? Bill.day(K.due === 'due' ? 15 : 30) : '', status: '', paid: 0, ref: K.ref ? d.number : '' });
    if (kind === 'receipt') Object.assign(n, { items: [{ ...Bill.line(), description: `Payment for ${Bill.title(d).toLowerCase()} ${d.number}`, rate: s.left > 0 ? s.left : s.total }], taxMode: 'none', discount: 0, charges: [], round: false, words: true, notes: '', terms: '', payment: '', ship: '' });
    return n;
  },

  /* ---------- a message to go with it ---------- */
  message() {
    this.panel(); const d = this.data, s = Bill.sums(d), K = Bill.kind(d), t = Bill.title(d), sum = money(K.in ? s.total : s.left, d.currency), who = d.to.name.replace(/\[.*?\]/g, '').trim() || 'there', me = d.from.name.replace(/\[.*?\]/g, '').trim(), day = Bill.date(d.due, 'en'), pay = d.upi && !/\[/.test(d.upi) ? `\nUPI: ${d.upi}` : '', end = `\n\nThank you${me ? `,\n${me}` : '.'}`;
    const set = K.in ? [['With the receipt', `Hello ${who},\n\nWe have received ${sum}. The receipt, number ${d.number}, is attached.${end}`]] : K.off ? [['With the paper', `Hello ${who},\n\nThe ${t.toLowerCase()} ${d.number} is attached. Please check the goods against it.${end}`]] : K.due === 'valid' ? [['With the paper', `Hello ${who},\n\nHere is our ${t.toLowerCase()} ${d.number} for ${sum}. It is valid until ${day}. Tell us if you would like anything changed.${end}`], ['Asking again', `Hello ${who},\n\nHave you had time to look at our ${t.toLowerCase()} ${d.number} for ${sum}? It is valid until ${day}.${end}`]]
      : [['With the bill', `Hello ${who},\n\n${t} ${d.number} for ${sum} is attached.${day ? ` Please pay by ${day}.` : ''}${pay}${end}`], ['A kind reminder', `Hello ${who},\n\nA reminder that ${sum} for bill ${d.number}${day ? ` was due on ${day}` : ' is still open'}. If you have paid already, please ignore this message.${pay}${end}`], ['A firm reminder', `Hello ${who},\n\nWe have written before about bill ${d.number}. ${sum} is still not paid${day ? `; it was due on ${day}` : ''}. Please pay it within seven days, or call us so that we can agree on a date.${pay}${end}`], ['Thanks for paying', `Hello ${who},\n\nWe have received your payment for bill ${d.number}.${end}`]];
    Sheet.open(`<h2 id="sheet-title">Message to send with it</h2><p class="sheet-sub">Change anything you like.</p><div class="dp-row">${set.map(([l], i) => `<button type="button" class="dp-chip${i ? '' : ' on'}" data-m="${i}">${l}</button>`).join('')}</div><label class="fld" style="margin-top:var(--s4)"><span>Message</span><textarea id="bl-msg" rows="10">${esc(set[0][1])}</textarea></label><button type="button" class="btn btn-primary" id="bl-copy-msg" style="margin-top:var(--s4)">Copy</button><button type="button" class="btn btn-quiet" data-act="close-sheet">Close</button>`);
    $('#sheet-content .dp-row').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; $('#bl-msg').value = set[b.dataset.m][1]; for (const x of $$('#sheet-content [data-m]')) x.classList.toggle('on', x === b); });
    $('#bl-copy-msg').addEventListener('click', async () => { await navigator.clipboard.writeText($('#bl-msg').value); toast('Copied. Paste it into your message.'); });
  },

  /* ---------- other ways out ---------- */
  outs(t) { return t('word', 'i-doc', 'Word file') + t('doc', 'i-pencil', 'Open as a document') + t('text', 'i-copy', 'Copy the words'); },
  async giveMore(a, skip, name) {
    const d = skip ? Bill.read(Studio.without(this.data)) : this.data; if (a === 'text') { await navigator.clipboard.writeText(Bill.text(d)); Sheet.close(); return toast('Copied'); }
    const h = Bill.html(d); if (a === 'word') { const b = await Office.docx(h.content, { title: name, page: h.page }); return Share.send(b instanceof Blob ? b : new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `${name}.docx`); }
    Sheet.close(); return Editor.open('doc', null, { name, content: h.content, page: h.page });
  },

  serialize() { return this.fresh && !Editor.rec?.id && !this.edits && !this.past.length ? '' : JSON.stringify(this.data); },
  props() { const d = this.data, s = Bill.sums(d); return { ...(Editor.rec?.props || {}), items: d.items.length, total: s.total, currency: d.currency }; },
  download() { return this.out(); },
  sidePanel() { const d = this.data; if (!d) return ''; const s = Bill.sums(d), r = (k, x) => `<div class="eside-row"><span class="k">${k}</span><span class="v">${esc(String(x))}</span></div>`; return `<h3>${esc(Bill.title(d))}</h3>${r('Number', d.number)}${Bill.kind(d).off ? '' : r('Total', money(s.total, d.currency))}${s.paid ? r('To pay', money(s.left, d.currency)) : ''}${r('Design', Bill.design(d.design).name)}${r('To fill in', Studio.blanks(d).length)}`; },
  destroy() { this.end(); }
});

Gallery.SETS.invoice = {
  title: 'Invoices and bills', hint: 'Search, such as rent or tailor', empty: 'A plain invoice', first: ['Tax invoice, same state', 'Simple invoice', 'Quotation', 'Payment receipt', 'Grocery shop'],
  langs: 'bills', all: lang => BillLib.in(lang), make: t => BillLib.make(t), wear: (t, b) => BillLib.wear(t, b), page: (b, o) => Bill.page(o.seen === 'clean' ? BillLib.shown(b) : b, o),
  name: (t, d) => t.lang !== 'en' && t.base ? (/^Any bill/.test(t.base) ? Bill.title(d) : t.name) : t.d.kind !== 'invoice' || t.lang !== 'en' || /^Any bill|^Everyday|^After/.test(t.shelf) ? (/^Any bill/.test(t.shelf) ? 'Invoice' : t.name) : `${Bill.title(d)}, ${/^[A-Z]{2}/.test(t.name) ? t.name : t.name.toLowerCase()}`,
  start: d => BillBook.mine(d)
};
