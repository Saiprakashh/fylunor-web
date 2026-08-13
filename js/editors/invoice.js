/* Fylunor — invoice studio.
 *
 * Produces an invoice document and a PDF of it. It does NOT send the invoice,
 * take payment, or chase it: all three need somebody else's server, and a
 * button that pretended otherwise would be worse than no button.
 *
 * The tax field is a rate you type. Fylunor applies the arithmetic you asked
 * for — it does not know your jurisdiction's rules and does not claim to.
 */

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED', 'JPY'];

const emptyInvoice = () => {
  const today = new Date();
  const due = new Date(today); due.setDate(due.getDate() + 30);
  const iso = d => d.toISOString().slice(0, 10);
  return {
    v: 1,
    number: 'INV-001',
    issued: iso(today),
    due: iso(due),
    currency: 'INR',
    from: { name: '', email: '', phone: '', address: '', taxId: '' },
    to: { name: '', email: '', phone: '', address: '' },
    items: [{ description: '', qty: 1, rate: 0 }],
    taxRate: 0,
    discount: 0,
    notes: '',
    payment: ''
  };
};

/* Money is held as a number and only formatted for display, so rounding never
   creeps into the stored figures. */
function money(amount, currency) {
  const n = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

function invoiceTotals(inv) {
  const subtotal = inv.items.reduce((n, i) => n + (Number(i.qty) || 0) * (Number(i.rate) || 0), 0);
  const discount = Math.min(Number(inv.discount) || 0, subtotal);
  const taxable = subtotal - discount;
  const tax = taxable * ((Number(inv.taxRate) || 0) / 100);
  return { subtotal, discount, tax, total: taxable + tax };
}

EDITORS.invoice = () => ({
  title: 'Invoice',
  ext: 'json',
  mime: 'application/json',
  inv: emptyInvoice(),

  toolbar() {
    return `
      <div class="etool-group">
        <select class="etool-select" id="inv-currency" aria-label="Currency">
          ${CURRENCIES.map(c => `<option value="${c}">${c}</option>`).join('')}
        </select>
      </div>
      <div class="etool-group">
        <button class="etool" data-inv="add" title="Add line" aria-label="Add line">${icon('i-plus')}</button>
        <button class="etool" data-inv="save-business" title="Remember my details" aria-label="Remember my details">${icon('i-id')}</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-inv="pdf" title="Export as PDF" aria-label="Export as PDF">${icon('i-pdf')}</button>
      </div>
      <span class="etool-note" id="inv-total"></span>`;
  },

  async mount(host, rec, content) {
    const raw = typeof content === 'string' ? content : (content ? await content.text() : '');
    this.inv = parseInvoice(raw);

    // A new invoice starts from the details you saved last time — retyping your
    // own address on every invoice is the tedious part.
    if (!rec.id && !this.inv.from.name && State.data.business?.name) {
      this.inv.from = { ...this.inv.from, ...State.data.business };
    }

    host.innerHTML = `<div class="sheetdoc"><div id="inv-body"></div></div>`;
    this.body = $('#inv-body', host);

    this.onTool = e => {
      const t = e.target.closest('[data-inv]');
      if (t && $('#editor-tools').contains(t)) { e.preventDefault(); return this.command(t.dataset.inv); }
      const cur = e.target.closest('#inv-currency');
      if (cur) { this.inv.currency = cur.value; Editor.markDirty(); this.render(); }
    };
    $('#editor-tools').addEventListener('click', this.onTool);
    $('#editor-tools').addEventListener('change', this.onTool);

    this.onBody = e => {
      const b = e.target.closest('[data-row]');
      if (!b) return;
      const i = Number(b.dataset.i);
      if (b.dataset.row === 'delete') {
        if (this.inv.items.length === 1) this.inv.items[0] = { description: '', qty: 1, rate: 0 };
        else this.inv.items.splice(i, 1);
      } else if (b.dataset.row === 'up' && i > 0) {
        [this.inv.items[i - 1], this.inv.items[i]] = [this.inv.items[i], this.inv.items[i - 1]];
      } else if (b.dataset.row === 'down' && i < this.inv.items.length - 1) {
        [this.inv.items[i + 1], this.inv.items[i]] = [this.inv.items[i], this.inv.items[i + 1]];
      } else return;
      Editor.markDirty();
      this.render();
    };
    this.body.addEventListener('click', this.onBody);

    this.onEdit = e => {
      const el = e.target;
      const { field, party, i, part } = el.dataset;
      if (party) this.inv[party][field] = el.value;
      else if (i !== undefined) this.inv.items[Number(i)][part] = part === 'description' ? el.value : el.value;
      else if (field) this.inv[field] = el.value;
      else return;
      Editor.markDirty();
      this.updateTotals();
    };
    this.body.addEventListener('input', this.onEdit);

    this.render();
  },

  command(cmd) {
    if (cmd === 'add') {
      this.inv.items.push({ description: '', qty: 1, rate: 0 });
      Editor.markDirty();
      return this.render();
    }
    if (cmd === 'save-business') {
      const from = this.inv.from;
      if (!from.name.trim()) return toast('Fill in your name or business first');
      State.set({ business: { ...from } });
      return toast('Saved — new invoices will start with these details');
    }
    if (cmd === 'pdf') return this.exportPdf();
  },

  render() {
    const inv = this.inv;
    const field = (label, value, attrs = '') =>
      `<label class="fld"><span>${esc(label)}</span><input value="${esc(value ?? '')}" ${attrs}></label>`;

    this.body.innerHTML = `
      <section class="inv-block">
        <div class="inv-grid">
          ${field('Invoice number', inv.number, 'data-field="number"')}
          ${field('Issued', inv.issued, 'type="date" data-field="issued"')}
          ${field('Due', inv.due, 'type="date" data-field="due"')}
        </div>
      </section>

      <section class="inv-block">
        <h3>From</h3>
        <div class="inv-grid">
          ${field('Your name or business', inv.from.name, 'data-party="from" data-field="name"')}
          ${field('Email', inv.from.email, 'type="email" data-party="from" data-field="email"')}
          ${field('Phone', inv.from.phone, 'data-party="from" data-field="phone"')}
          ${field('Tax / registration number', inv.from.taxId, 'data-party="from" data-field="taxId"')}
        </div>
        <label class="fld"><span>Address</span>
          <textarea data-party="from" data-field="address" rows="2">${esc(inv.from.address)}</textarea></label>
      </section>

      <section class="inv-block">
        <h3>Bill to</h3>
        <div class="inv-grid">
          ${field('Client name', inv.to.name, 'data-party="to" data-field="name"')}
          ${field('Email', inv.to.email, 'type="email" data-party="to" data-field="email"')}
        </div>
        <label class="fld"><span>Address</span>
          <textarea data-party="to" data-field="address" rows="2">${esc(inv.to.address)}</textarea></label>
      </section>

      <section class="inv-block">
        <h3>Items</h3>
        <div class="inv-items">
          ${inv.items.map((it, i) => `
            <div class="inv-item">
              <label class="fld inv-desc"><span>Description</span>
                <input value="${esc(it.description)}" data-i="${i}" data-part="description"></label>
              <label class="fld inv-num"><span>Qty</span>
                <input type="number" inputmode="decimal" step="any" value="${esc(it.qty)}" data-i="${i}" data-part="qty"></label>
              <label class="fld inv-num"><span>Rate</span>
                <input type="number" inputmode="decimal" step="any" value="${esc(it.rate)}" data-i="${i}" data-part="rate"></label>
              <div class="inv-line-total" data-line="${i}">${esc(money((Number(it.qty)||0) * (Number(it.rate)||0), inv.currency))}</div>
              <div class="inv-row-acts">
                <button class="icon-btn" data-row="up" data-i="${i}" aria-label="Move line ${i + 1} up">↑</button>
                <button class="icon-btn" data-row="down" data-i="${i}" aria-label="Move line ${i + 1} down">↓</button>
                <button class="icon-btn" data-row="delete" data-i="${i}" aria-label="Remove line ${i + 1}">${icon('i-erase')}</button>
              </div>
            </div>`).join('')}
        </div>
      </section>

      <section class="inv-block">
        <div class="inv-grid">
          ${field('Discount', inv.discount, 'type="number" inputmode="decimal" step="any" data-field="discount"')}
          ${field('Tax rate %', inv.taxRate, 'type="number" inputmode="decimal" step="any" data-field="taxRate"')}
        </div>
        <div class="inv-totals" id="inv-totals"></div>
        <p class="tiny">Tax is the rate you enter. Fylunor does the arithmetic — it does not
          know your local tax rules and does not check them for you.</p>
      </section>

      <section class="inv-block">
        <label class="fld"><span>How to pay</span>
          <textarea data-field="payment" rows="3" placeholder="Bank details, UPI, payment link…">${esc(inv.payment)}</textarea></label>
        <label class="fld"><span>Notes</span>
          <textarea data-field="notes" rows="2">${esc(inv.notes)}</textarea></label>
      </section>`;

    const cur = $('#inv-currency');
    if (cur) cur.value = inv.currency;
    this.updateTotals();
  },

  /* Totals repaint in place, so typing a rate never rebuilds the field. */
  updateTotals() {
    const inv = this.inv;
    inv.items.forEach((it, i) => {
      const cell = this.body.querySelector(`[data-line="${i}"]`);
      if (cell) cell.textContent = money((Number(it.qty) || 0) * (Number(it.rate) || 0), inv.currency);
    });
    const t = invoiceTotals(inv);
    const box = $('#inv-totals');
    if (box) {
      box.innerHTML = `
        <div><span>Subtotal</span><b>${esc(money(t.subtotal, inv.currency))}</b></div>
        ${t.discount ? `<div><span>Discount</span><b>−${esc(money(t.discount, inv.currency))}</b></div>` : ''}
        ${t.tax ? `<div><span>Tax ${esc(inv.taxRate)}%</span><b>${esc(money(t.tax, inv.currency))}</b></div>` : ''}
        <div class="inv-grand"><span>Total</span><b>${esc(money(t.total, inv.currency))}</b></div>`;
    }
    const note = $('#inv-total');
    if (note) note.textContent = money(t.total, inv.currency);
  },

  async exportPdf() {
    try {
      toast('Building the PDF…');
      const name = ($('#editor-title').value || this.inv.number || 'Invoice').replace(/\.[^.]+$/, '');
      const bytes = await invoiceToPdf(this.inv);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const rec = await Storage.save({ name: `${name}.pdf`, kind: 'pdf', bucket: 'recent' }, blob);
      await Workspace.reload();
      App.refresh();
      toast(`Saved "${rec.name}"`);
    } catch (err) {
      console.error(err);
      toast('Could not build the PDF');
    }
  },

  serialize() { return JSON.stringify(this.inv); },

  props() {
    const t = invoiceTotals(this.inv);
    return { total: t.total, currency: this.inv.currency, lines: this.inv.items.length };
  },

  destroy() {
    $('#editor-tools')?.removeEventListener('click', this.onTool);
    $('#editor-tools')?.removeEventListener('change', this.onTool);
    this.body?.removeEventListener('click', this.onBody);
    this.body?.removeEventListener('input', this.onEdit);
  }
});

function parseInvoice(raw) {
  const base = emptyInvoice();
  if (!raw) return base;
  try {
    const d = JSON.parse(raw);
    return {
      ...base, ...d,
      from: { ...base.from, ...(d.from || {}) },
      to: { ...base.to, ...(d.to || {}) },
      items: Array.isArray(d.items) && d.items.length
        ? d.items.map(i => ({ description: String(i?.description ?? ''), qty: i?.qty ?? 1, rate: i?.rate ?? 0 }))
        : base.items,
      currency: CURRENCIES.includes(d.currency) ? d.currency : base.currency
    };
  } catch {
    return base;
  }
}

/* =========================================================
   Invoice → PDF, A4 portrait
   ========================================================= */
async function invoiceToPdf(inv) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const body = await pdf.embedFont(StandardFonts.Helvetica);

  const W = 595, H = 842, M = 48;
  const ink = rgb(0.14, 0.11, 0.08);
  const quiet = rgb(0.45, 0.38, 0.29);
  const rule = rgb(0.80, 0.75, 0.66);
  /* The brand was stamped onto the invoice when it was applied, so an invoice
     renders the same way forever even if the profile later changes or goes. */
  const accent = inv.brand?.colour ? rgb(...Brand.rgbOf(inv.brand.colour)) : ink;

  PdfText.reset();
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const room = need => { if (y - need <= M) { page = pdf.addPage([W, H]); y = H - M; } };
  // Every string is sanitised on the way to the page — see js/pdftext.js.
  const text = (s, x, size, font = body, color = ink) => page.drawText(PdfText.safe(s), { x, y: y - size, size, font, color });
  const wrap = (s, font, size, max) => {
    const out = [];
    for (const para of PdfText.safe(s).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(next, size) > max && line) { out.push(line); line = w; }
        else line = next;
      }
      out.push(line);
    }
    return out;
  };
  const right = (s, xRight, size, font = body, color = ink) => {
    const safe = PdfText.safe(s);
    const w = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: xRight - w, y: y - size, size, font, color });
  };

  // Logo, if the brand carries one. Failure to embed must not lose the invoice.
  if (inv.brand?.logo) {
    try {
      const url = String(inv.brand.logo);
      const bytes = Uint8Array.from(atob(url.split(',')[1] || ''), c => c.charCodeAt(0));
      const img = /^data:image\/png/i.test(url) ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const h = Math.min(44, img.height);
      const w = img.width * (h / img.height);
      page.drawImage(img, { x: M, y: y - h, width: w, height: h });
      y -= h + 14;
    } catch (err) {
      console.warn('Could not place the brand logo', err);
    }
  }

  // Header
  text('INVOICE', M, 24, bold, accent);
  right(inv.number || '', W - M, 12, bold, quiet);
  y -= 32;
  right(`Issued ${inv.issued || '—'}`, W - M, 9, body, quiet); y -= 12;
  right(`Due ${inv.due || '—'}`, W - M, 9, body, quiet); y -= 18;

  // Parties, side by side
  const colW = (W - M * 2 - 24) / 2;
  const startY = y;
  const party = (p, x, heading) => {
    y = startY;
    text(heading, x, 9, bold, quiet); y -= 14;
    text(p.name || '—', x, 12, bold); y -= 16;
    for (const line of [p.email, p.phone, p.taxId, ...(p.address || '').split('\n')].filter(Boolean)) {
      for (const l of wrap(line, body, 9, colW)) { text(l, x, 9, body, quiet); y -= 12; }
    }
    return y;
  };
  const yA = party(inv.from, M, 'FROM');
  const yB = party(inv.to, M + colW + 24, 'BILL TO');
  y = Math.min(yA, yB) - 16;

  // Items
  const cQty = W - M - 190, cRate = W - M - 110, cAmt = W - M;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: accent });
  y -= 14;
  text('DESCRIPTION', M, 8, bold, quiet);
  right('QTY', cQty, 8, bold, quiet);
  right('RATE', cRate, 8, bold, quiet);
  right('AMOUNT', cAmt, 8, bold, quiet);
  y -= 10;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: rule });
  y -= 16;

  for (const it of inv.items) {
    room(40);
    const amount = (Number(it.qty) || 0) * (Number(it.rate) || 0);
    const lines = wrap(it.description || '—', body, 10, cQty - M - 20);
    const top = y;
    for (const l of lines) { text(l, M, 10); y -= 13; }
    const back = y; y = top;
    right(String(it.qty ?? ''), cQty, 10);
    right(String(it.rate ?? ''), cRate, 10);
    right(moneyPlain(amount, inv.currency), cAmt, 10);
    y = back - 6;
  }

  y -= 6;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: rule });
  y -= 18;

  // Totals
  const t = invoiceTotals(inv);
  const totalRow = (label, value, big = false) => {
    room(24);
    right(label, cRate, big ? 12 : 10, big ? bold : body, big ? ink : quiet);
    right(value, cAmt, big ? 12 : 10, big ? bold : body);
    y -= big ? 20 : 15;
  };
  totalRow('Subtotal', moneyPlain(t.subtotal, inv.currency));
  if (t.discount) totalRow('Discount', `-${moneyPlain(t.discount, inv.currency)}`);
  if (t.tax) totalRow(`Tax ${inv.taxRate}%`, moneyPlain(t.tax, inv.currency));
  y -= 4;
  totalRow('Total', moneyPlain(t.total, inv.currency), true);

  // Footer blocks
  for (const [heading, value] of [['How to pay', inv.payment], ['Notes', inv.notes]]) {
    if (!String(value || '').trim()) continue;
    room(50);
    y -= 12;
    text(heading.toUpperCase(), M, 8, bold, quiet); y -= 13;
    for (const l of wrap(value, body, 9, W - M * 2)) { room(16); text(l, M, 9, body, quiet); y -= 12; }
  }

  PdfText.warnIfDropped();
  return pdf.save();
}
