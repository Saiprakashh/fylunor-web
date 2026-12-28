/* Fylunor — PDF viewer and tools, on vendored pdf-lib.
 *
 * Pages are drawn here, by pdf.js. They used to be handed to the browser in a
 * frame, which an Android WebView cannot show: on a phone every PDF was blank.
 * Writing on them is pdfmark.js; joining and splitting is pdf-lib.
 */

const PdfOps = {
  get lib() {
    if (!window.PDFLib) throw new Error('PDF engine not loaded');
    return window.PDFLib;
  },

  async fromImages(blobs) {
    const { PDFDocument } = this.lib;
    const doc = await PDFDocument.create();
    for (const b of blobs) {
      const bytes = await b.arrayBuffer();
      const isPng = b.type === 'image/png' || new Uint8Array(bytes, 0, 4)[0] === 0x89;
      const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      // A4 at 72dpi, image fitted inside with a small margin
      const pw = 595.28, ph = 841.89, margin = 24;
      const page = doc.addPage([pw, ph]);
      const s = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
      const w = img.width * s, h = img.height * s;
      page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
    return new Blob([await doc.save()], { type: 'application/pdf' });
  },

  async merge(buffers) {
    const { PDFDocument } = this.lib;
    const out = await PDFDocument.create();
    for (const buf of buffers) {
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(p => out.addPage(p));
    }
    return new Blob([await out.save()], { type: 'application/pdf' });
  },

  /** ranges: array of [startIndex, endIndex] inclusive, 0-based */
  async split(buffer, ranges) {
    const { PDFDocument } = this.lib;
    const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const outs = [];
    for (const [a, b] of ranges) {
      const doc = await PDFDocument.create();
      const idx = [];
      for (let i = a; i <= b && i < src.getPageCount(); i++) idx.push(i);
      const pages = await doc.copyPages(src, idx);
      pages.forEach(p => doc.addPage(p));
      outs.push(new Blob([await doc.save()], { type: 'application/pdf' }));
    }
    return outs;
  },

  async transform(buffer, { rotate = 0, remove = [] } = {}) {
    const { PDFDocument, degrees } = this.lib;
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    [...remove].sort((a, b) => b - a).forEach(i => { if (i < doc.getPageCount()) doc.removePage(i); });
    if (rotate) doc.getPages().forEach(p => p.setRotation(degrees((p.getRotation().angle + rotate) % 360)));
    return new Blob([await doc.save()], { type: 'application/pdf' });
  },

  async pageCount(buffer) {
    const { PDFDocument } = this.lib;
    return (await PDFDocument.load(buffer, { ignoreEncryption: true })).getPageCount();
  }
};

/* ---------- viewer / editor ---------- */
const PDF_INKS = [['#FFE14D', 'Yellow'], ['#8EF0B0', 'Green'], ['#8FD3FF', 'Blue'], ['#FFB3C7', 'Pink'], ['#FFC27A', 'Orange']];
const PDF_PENS = [['#111111', 'Black'], ['#1D4ED8', 'Blue'], ['#C81E1E', 'Red'], ['#0B7A55', 'Green'], ['#B45309', 'Brown']];

EDITORS.pdf = () => ({
  title: 'PDF', ext: 'pdf', mime: 'application/pdf',
  bytes: null, marks: [], answers: {}, asked: {},
  pages: [], words: [], tool: 'read', picked: null, zoom: 1, now: 1,
  past: [], ahead: [], locked: false,
  look: {
    mark: { c: '#FFE14D', style: 'highlight' }, pen: { c: '#1D4ED8', w: 2 },
    text: { c: '#111111', size: 12 }, stamp: { c: '#111111', t: 'tick', s: 16 }, shape: { c: '#C81E1E', t: 'arrow', w: 2 }
  },

  toolbar() {
    const b = (act, id, label, extra = '') => `<button class="etool" type="button" data-pdf="${act}" title="${label}" aria-label="${label}" ${extra}>${icon(id)}</button>`;
    const t = (id, ic, label) => `<button class="etool pe-tool" type="button" data-pdf="tool" data-val="${id}" aria-pressed="false">${icon(ic)}<span>${label}</span></button>`;
    return `
      <div class="doc-panel" id="pe-panel" hidden></div>
      <div class="doc-ctx" id="pe-ctx" hidden></div>
      <div class="doc-bar pe-bar" role="toolbar" aria-label="PDF tools">
        <span class="doc-history">${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}<span class="doc-sep"></span></span>
        ${t('mark', 'i-marker', 'Highlight')}${t('pen', 'i-pencil', 'Draw')}${t('text', 'i-type', 'Text')}${t('stamp', 'i-check', 'Tick')}${t('shape', 'i-shapes', 'Shapes')}
        <span class="doc-sep"></span>
        <button class="etool pe-tool" type="button" data-pdf="pages">${icon('i-organise')}<span>Pages</span></button>
        <button class="etool pe-tool" type="button" data-pdf="panel" data-val="more" aria-expanded="false">${icon('i-more')}<span>More</span></button>
      </div>`;
  },

  async mount(host, rec, content) {
    this.host = host;
    const stored = State.files.some(f => (f.kind === 'pdf' || f.kind === 'scan') && !f.vault);
    host.innerHTML = `
      <div class="pe-stage no-swipe" id="pe-stage" hidden><div class="pe-pages" id="pe-pages"></div></div>
      <div class="pdf-empty" id="pdf-empty">
        <span class="glyph">${icon('i-pdf')}</span>
        <p class="t" id="pe-say">Open a PDF</p>
        <p class="tiny" id="pe-why">Read it, write on it, fill it in, or sort its pages.</p>
        <div class="pe-open">
          <button class="btn btn-primary" data-pdf="open">Choose a file</button>
          ${stored ? '<button class="btn btn-ghost" data-pdf="stored">From my files</button>' : ''}
          <button class="btn btn-ghost" data-pdf="scan">Scan paper</button>
          <button class="btn btn-ghost" data-pdf="images">Make from pictures</button>
        </div>
      </div>
      <div class="doc-status pe-status" id="pe-status" hidden>
        <span class="doc-history"><button type="button" data-pdf="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-pdf="redo" aria-label="Redo">${icon('i-redo')}</button></span>
        <button type="button" class="pe-zoom" data-pdf="zoom" data-val="-1" aria-label="Smaller">${icon('i-minus')}</button>
        <button type="button" data-pdf="goto" id="pe-count" aria-label="Go to a page">1 / 1</button>
        <button type="button" class="pe-zoom" data-pdf="zoom" data-val="1" aria-label="Larger">${icon('i-plus')}</button>
      </div>`;
    this.stage = $('#pe-stage', host); this.sheetEl = $('#pe-pages', host);

    this.off = [];
    const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); this.off.push(() => el.removeEventListener(ev, fn, opt)); };
    on($('#screen-editor'), 'click', e => {
      const t = e.target.closest('[data-pdf]');
      if (t) this.act(t.dataset.pdf, t.dataset.val, t);
    });
    on(this.stage, 'pointerdown', e => this.down(e));
    on(this.stage, 'pointermove', e => this.move(e));
    on(this.stage, 'pointerup', e => this.up(e));
    on(this.stage, 'pointercancel', () => this.drop());
    on(this.stage, 'touchstart', e => this.pinch(e), { passive: false });
    on(this.stage, 'touchmove', e => this.pinch(e), { passive: false });
    on(this.stage, 'touchend', e => this.pinch(e));
    on(this.stage, 'wheel', e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = this.stage.getBoundingClientRect();
      this.zoomTo(this.zoom * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    on(this.stage, 'scroll', () => this.scrolled(), { passive: true });
    on(this.stage, 'input', e => this.typed(e));
    on(this.stage, 'change', e => this.typed(e));
    on(document, 'keydown', e => this.key(e));
    const ro = new ResizeObserver(() => { if (this.wide !== this.stage.clientWidth) this.layout(); });
    ro.observe(this.stage); this.off.push(() => ro.disconnect());
    // Keeps the keyboard up while a colour or size is chosen for what is being typed.
    on($('#editor-tools'), 'pointerdown', e => { if (!e.target.closest('input')) e.preventDefault(); });
    on($('#editor-tools'), 'mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); });
    this.buttons();

    if (content) await this.load(content instanceof Blob ? content : new Blob([content], { type: 'application/pdf' }));
  },

  /* ================= opening ================= */
  async load(blob) {
    const bytes = await blob.arrayBuffer();
    if (!bytes.byteLength) return;
    if (await this.show(bytes)) { this.past = [this.snap()]; this.ahead = []; this.buttons(); }
  },

  /** Draw a file. Keeps the place on the page when the pages are the same. */
  async show(bytes, keep = null) {
    const stay = this.stage.scrollTop;
    let pdf, read;
    try {
      this.locked = PdfSec.isEncrypted(new Uint8Array(bytes));
      pdf = await PdfView.open(bytes);
      read = this.locked ? { bytes, marks: [], signed: false } : keep || await PdfMark.read(bytes);
      if (read.bytes !== bytes) { PdfView.close(pdf); pdf = await PdfView.open(read.bytes); }
    } catch (err) {
      if (pdf) PdfView.close(pdf);
      if (this.bytes) { toast('That PDF could not be opened'); return false; }
      this.held = bytes;
      this.empty(err.needsPassword ? 'This PDF has a password' : 'This PDF could not be opened',
        err.needsPassword ? 'Unlock it to read it and work on it.' : 'It may be damaged, or not really a PDF. The file itself has not been changed.', err.needsPassword);
      return false;
    }
    PdfView.close(this.pdf);
    this.pdf = pdf; this.bytes = read.bytes; this.signed = read.signed;
    this.marks = Array.from({ length: pdf.numPages }, (_, i) => read.marks[i] || []);
    this.answers = keep?.answers || {};
    this.words = []; this.picked = null; this.found = null; this.asked = {};

    const lib = await PdfView.load();
    this.pages = await Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => {
      const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 });
      return { page, w: vp.width, h: vp.height, vp, lib };
    }));
    $('#pdf-empty').hidden = true; this.stage.hidden = false; $('#pe-status').hidden = false;
    this.sheetEl.innerHTML = this.pages.map((p, i) => `
      <div class="pe-page" data-page="${i}" style="aspect-ratio:${p.w} / ${p.h}" aria-label="Page ${i + 1}">
        <div class="pe-paper"></div>
        <svg class="pe-under" viewBox="0 0 ${p.w} ${p.h}" aria-hidden="true"></svg>
        <div class="pe-form"></div>
        <svg class="pe-over" viewBox="0 0 ${p.w} ${p.h}"></svg>
      </div>`).join('');
    this.els = $$('.pe-page', this.sheetEl);
    this.pages.forEach((p, i) => { p.el = this.els[i]; p.done = 0; this.paint(i); });
    this.watch();
    this.layout();
    this.stage.scrollTop = keep ? stay : 0;
    this.scrolled(); this.setTool(this.locked ? 'read' : this.tool);
    this.info();
    return true;
  },

  empty(say, why, unlock) {
    $('#pdf-empty').hidden = false; this.stage.hidden = true; $('#pe-status').hidden = true;
    $('#pe-say').textContent = say; $('#pe-why').textContent = why;
    if (unlock && !$('#pe-unlock')) { $('.pe-open [data-pdf="open"]', this.host).classList.replace('btn-primary', 'btn-ghost'); $('.pe-open', this.host).insertAdjacentHTML('afterbegin', '<button class="btn btn-primary" id="pe-unlock" data-pdf="unlock">Unlock it</button>'); }
  },
  info() { if (Editor.active === this) $('#editor-kind').textContent = `PDF · ${this.pages.length} page${this.pages.length === 1 ? '' : 's'}`; },

  /* ================= size and drawing ================= */
  layout() {
    if (!this.pages.length || !this.stage.clientWidth) return;
    this.wide = this.stage.clientWidth;
    this.fit = Math.min(this.wide - (this.wide < 700 ? 16 : 64), 900);
    this.widest = Math.max(...this.pages.map(p => p.w));
    this.sheetEl.style.setProperty('--z', this.zoom);
    this.sheetEl.style.width = `${Math.max(this.wide, this.fit * this.zoom + 16)}px`;
    // On a phone each page fills the width; on a wide window they keep their sizes to each other.
    this.pages.forEach(p => { p.scale = this.fit * this.zoom / (this.wide < 700 ? p.w : this.widest); p.el.style.width = `${p.w * p.scale}px`; p.el.style.setProperty('--s', p.scale); });
    clearTimeout(this.soon); this.soon = setTimeout(() => this.draw(), 120);
  },
  zoomTo(z, mx = this.stage.clientWidth / 2, my = this.stage.clientHeight / 2) {
    z = Math.min(5, Math.max(1, z));
    const k = z / this.zoom, x = (this.stage.scrollLeft + mx) * k - mx, y = (this.stage.scrollTop + my) * k - my;
    this.zoom = z; this.layout();
    this.stage.scrollLeft = x; this.stage.scrollTop = y;
  },
  watch() {
    this.eyes?.disconnect();
    this.near = new Set();
    this.eyes = new IntersectionObserver(list => {
      list.forEach(x => { const i = +x.target.dataset.page; x.isIntersecting ? this.near.add(i) : this.near.delete(i); });
      this.draw();
    }, { root: this.stage, rootMargin: '80% 0px' });
    this.els.forEach(el => this.eyes.observe(el));
  },
  /** One page at a time, nearest first; far pages give their memory back. */
  async draw() {
    if (this.drawing) return void (this.again = true);
    this.drawing = true;
    try {
      const mid = this.now - 1;
      this.pages.forEach((p, i) => { if (p.done && Math.abs(i - mid) > 6 && !this.near.has(i)) { $('.pe-paper', p.el).innerHTML = ''; p.done = 0; } });
      const todo = [...this.near].filter(i => this.pages[i] && Math.abs(this.pages[i].done - this.sharp(this.pages[i])) > .02).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
      for (const i of todo) {
        const p = this.pages[i], pdf = this.pdf;
        if (this.again || !p) break;
        const scale = this.sharp(p), vp = p.page.getViewport({ scale }), c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await p.page.render({ canvasContext: g, viewport: vp, annotationMode: p.lib.AnnotationMode.ENABLE_FORMS }).promise;
        if (pdf !== this.pdf) return;
        $('.pe-paper', p.el).replaceChildren(c); p.done = scale;
        if (!this.asked[i]) await this.boxes(i);
      }
    } catch (err) { if (this.pdf) console.warn('A page could not be drawn', err); }
    finally { this.drawing = false; if (this.again) { this.again = false; this.draw(); } }
  },
  sharp(p) { const s = p.scale * Math.min(devicePixelRatio || 1, 3); return Math.min(s, Math.sqrt(9e6 / (p.w * p.h))); },

  scrolled() {
    const mid = this.stage.scrollTop + this.stage.clientHeight * .4;
    let n = this.els?.findIndex(el => el.offsetTop + el.offsetHeight > mid);
    if (n === undefined) return;
    this.now = (n < 0 ? this.els.length - 1 : n) + 1;
    $('#pe-count').textContent = `${this.now} / ${this.pages.length}`;
  },
  goTo(n) { const el = this.els[n - 1]; if (el) this.stage.scrollTop = el.offsetTop - 8; },

  /** The marks on one page. */
  paint(i) {
    const el = this.els[i], under = [], over = [];
    this.marks[i].forEach((k, j) => (k.t === 'hl' && k.style === 'highlight' ? under : over).push(PdfMark.svg(k, j)));
    const hit = (this.found?.list || []).filter(f => f.page === i).map(f => f.rects.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f === this.found.list[this.found.at] ? '#FFB74A' : '#FFF3A3'}"/>`).join('')).join('');
    $('.pe-under', el).innerHTML = hit + under.join('');
    let ring = '';
    if (this.picked?.page === i) {
      const k = this.marks[i][this.picked.at], b = k && PdfMark.box(k);
      if (b) ring = `<rect class="pe-ring" x="${b[0] - 3}" y="${b[1] - 3}" width="${b[2] + 6}" height="${b[3] + 6}" rx="2"/>`;
    }
    $('.pe-over', el).innerHTML = over.join('') + ring;
  },

  /* ================= fill in a form ================= */
  async boxes(i) {
    this.asked[i] = true;
    const p = this.pages[i], list = (await p.page.getAnnotations()).filter(a => a.subtype === 'Widget' && a.fieldName && !a.hidden && !a.pushButton && a.fieldType !== 'Sig');
    const pc = (v, of) => `${v / of * 100}%`;
    $('.pe-form', p.el).innerHTML = list.map(a => {
      const [[x0, y0], [x1, y1]] = [[a.rect[0], a.rect[1]], [a.rect[2], a.rect[3]]].map(([u, v]) => PdfMark.at(p.vp.transform, u, v)), x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
      const v = a.fieldName in this.answers ? this.answers[a.fieldName] : a.fieldValue;
      const asked = a.defaultAppearanceData?.fontSize || 0, size = PdfMark.fits(String(v ?? ''), w, h, a.multiLine, asked);
      const at = `data-field="${esc(a.fieldName)}" data-box="${[w, h, asked].map(n => +n.toFixed(2))}" aria-label="${esc(a.alternativeText || a.fieldName)}" ${a.readOnly || this.locked ? 'disabled' : ''} style="left:${pc(x, p.w)};top:${pc(y, p.h)};width:${pc(w, p.w)};height:${pc(h, p.h)};font-size:calc(${size}px * var(--s))${a.textAlignment ? `;text-align:${['', 'center', 'right'][a.textAlignment]}` : ''}"`;
      if (a.checkBox) return `<input type="checkbox" ${at} ${a.fieldName in this.answers ? (v ? 'checked' : '') : v === a.exportValue && v !== 'Off' ? 'checked' : ''}>`;
      if (a.radioButton) return `<input type="radio" name="${esc(a.fieldName)}" value="${esc(a.buttonValue)}" ${at} ${v === a.buttonValue ? 'checked' : ''}>`;
      if (a.fieldType === 'Ch') {
        const one = Array.isArray(v) ? v[0] : v;
        return `<select ${at}>${a.options.some(o => o.exportValue === one) ? '' : '<option value="" selected></option>'}${a.options.map(o => `<option value="${esc(o.exportValue)}" ${o.exportValue === one ? 'selected' : ''}>${esc(o.displayValue)}</option>`).join('')}</select>`;
      }
      const max = a.maxLen ? `maxlength="${a.maxLen}"` : '';
      return a.multiLine ? `<textarea ${at} ${max}>${esc(v || '')}</textarea>` : `<input type="text" ${at} ${max} value="${esc(v || '')}" autocomplete="off">`;
    }).join('');
  },
  typed(e) {
    const el = e.target, name = el.dataset?.field;
    if (!name) return;
    const v = el.type === 'checkbox' ? el.checked : el.value;
    if (this.answers[name] === v) return;
    this.answers = { ...this.answers, [name]: v };
    if (/^(text|textarea)$/.test(el.type)) { const [w, h, asked] = el.dataset.box.split(',').map(Number); el.style.fontSize = `calc(${PdfMark.fits(v, w, h, el.type === 'textarea', asked)}px * var(--s))`; }
    // The same question asked twice shows the same answer.
    $$('[data-field]', this.sheetEl).forEach(x => { if (x !== el && x.dataset.field === name) x.type === 'checkbox' ? x.checked = v : x.type === 'radio' ? x.checked = x.value === v : x.value = v; });
    this.noted(e.type === 'change' ? null : name);
  },

  /* ================= undo ================= */
  snap() { return { bytes: this.bytes, marks: JSON.stringify(this.marks), answers: { ...this.answers } }; },
  /** Something changed. Typing into one box counts as one step. */
  noted(run = null) {
    if (run && this.run === run) this.past.pop();
    this.run = run;
    this.past.push(this.snap()); this.ahead = [];
    if (this.past.length > 60) this.past.shift();
    // Whole files are kept for undo only while they stay a sensible size.
    const files = () => [...new Set(this.past.map(s => s.bytes))];
    while (files().length > 1 && files().reduce((n, b) => n + b.byteLength, 0) > 120e6) this.past.shift();
    this.made = null;
    if (this.signed && !this.warned) { this.warned = true; toast('This PDF carries a digital signature. Changing it will break that signature.'); }
    this.buttons(); Editor.markDirty();
  },
  async step(from, to) {
    if (this.busy || (from === this.past ? from.length < 2 : !from.length)) return;
    this.stopTyping();
    if (from === this.past) to.push(from.pop()); else to.push(from.pop());
    const s = this.past[this.past.length - 1];
    this.run = null; this.made = null; this.picked = null;
    if (s.bytes !== this.bytes) await this.show(s.bytes, { bytes: s.bytes, marks: JSON.parse(s.marks), answers: { ...s.answers }, signed: this.signed });
    else {
      this.marks = JSON.parse(s.marks); this.answers = { ...s.answers };
      this.marks.forEach((_, i) => this.paint(i));
      for (const i in this.asked) await this.boxes(+i);
    }
    this.context(); this.buttons(); Editor.markDirty();
  },
  buttons() {
    $$('#screen-editor [data-pdf="undo"]').forEach(b => { b.disabled = this.past.length < 2; });
    $$('#screen-editor [data-pdf="redo"]').forEach(b => { b.disabled = !this.ahead.length; });
  },

  /* ================= tools ================= */
  setTool(id) {
    this.stopTyping();
    this.tool = id; this.picked = null;
    this.stage.dataset.tool = id;
    $$('#editor-tools [data-pdf="tool"]').forEach(b => { const on = b.dataset.val === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    this.closePanel(); this.context();
    this.pages.forEach((_, i) => this.paint(i));
  },

  context() {
    const el = $('#pe-ctx');
    if (!el) return;
    const k = this.picked && this.marks[this.picked.page]?.[this.picked.at];
    const dots = (list, now) => list.map(([c, l]) => `<button type="button" class="dp-dot${c === now ? ' on' : ''}" style="--c:${c}" data-pdf="colour" data-val="${c}" aria-label="${l}" aria-pressed="${c === now}"></button>`).join('');
    const chip = (act, val, body, on, label) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-pdf="${act}" data-val="${val}" aria-pressed="${!!on}" ${label ? `aria-label="${label}"` : ''}>${body}</button>`;
    const done = `<span class="doc-sep"></span><button type="button" class="dp-chip pe-done" data-pdf="done">Done</button>`;
    let html = '';
    if (k) {
      html = (k.t === 'hl' ? '' : chip('grow', '.87', icon('i-minus'), 0, 'Smaller') + chip('grow', '1.15', icon('i-plus'), 0, 'Larger')) +
        (k.t === 'text' ? chip('retype', '', 'Edit') : '') + chip('delete', '', icon('i-trash') + 'Delete') +
        (k.t === 'pic' || k.t === 'cover' ? '' : dots(k.t === 'hl' && k.style === 'highlight' ? PDF_INKS : PDF_PENS, k.c)) + done;
    } else if (this.tool === 'mark') {
      const l = this.look.mark;
      html = [['highlight', '<mark>A</mark>', 'Highlight'], ['underline', '<u>A</u>', 'Underline'], ['strike', '<s>A</s>', 'Cross out'], ['copy', icon('i-copy'), 'Copy words']].map(([v, g, n]) => chip('style', v, g, l.style === v, n)).join('') +
        (l.style === 'copy' ? '' : dots(l.style === 'highlight' ? PDF_INKS : PDF_PENS, l.c)) + done;
    } else if (this.tool === 'pen') {
      const l = this.look.pen;
      html = [[1, 'Fine'], [2, 'Medium'], [4.5, 'Thick']].map(([w, n]) => chip('width', w, `<i class="pe-dash" style="height:${w + 1}px"></i>`, l.w === w, n)).join('') + dots(PDF_PENS, l.c) + done;
    } else if (this.tool === 'text') {
      const l = this.look.text;
      html = chip('today', '', 'Date') + chip('size', '-1', icon('i-minus'), 0, 'Smaller') + `<output class="pe-size">${Math.round(l.size)}</output>` + chip('size', '1', icon('i-plus'), 0, 'Larger') + dots(PDF_PENS, l.c) + done;
    } else if (this.tool === 'stamp') {
      const l = this.look.stamp;
      html = [['tick', 'i-check', 'Tick'], ['cross', 'i-close', 'Cross'], ['dot', 'i-dot', 'Dot']].map(([v, ic, n]) => chip('shape', v, icon(ic), l.t === v, n)).join('') + dots(PDF_PENS, l.c) + done;
    } else if (this.tool === 'shape') {
      const l = this.look.shape, g = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
      html = [['arrow', '<path d="M5 19 19 5M9 5h10v10"/>', 'Arrow'], ['line', '<path d="M5 19 19 5"/>', 'Line'], ['box', '<rect x="4" y="6" width="16" height="12" rx="1"/>', 'Box'], ['oval', '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>', 'Circle']].map(([v, d, n]) => chip('shape', v, g(d), l.t === v, n)).join('') + chip('shape', 'cover', 'White-out', l.t === 'cover') +
        (l.t === 'cover' ? '' : [[1, 'Fine'], [2, 'Medium'], [4.5, 'Thick']].map(([w, n]) => chip('width', w, `<i class="pe-dash" style="height:${w + 1}px"></i>`, l.w === w, n)).join('') + dots(PDF_PENS, l.c)) + done;
    }
    el.innerHTML = html; el.hidden = !html;
  },

  /* ---------- where a finger is on the page ---------- */
  spot(e) {
    const el = e.target.closest?.('.pe-page') || this.els.find(x => { const r = x.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!el) return null;
    const page = +el.dataset.page, r = el.getBoundingClientRect(), p = this.pages[page];
    return { page, x: Math.min(p.w, Math.max(0, (e.clientX - r.left) / r.width * p.w)), y: Math.min(p.h, Math.max(0, (e.clientY - r.top) / r.height * p.h)) };
  },
  /** Which mark is under it. A thin line gets some room around it. */
  under(s) {
    const near = 9 / this.pages[s.page].scale;
    for (let j = this.marks[s.page].length - 1; j >= 0; j--) {
      const k = this.marks[s.page][j], hit = ([x, y, w, h], g) => s.x >= x - g && s.x <= x + w + g && s.y >= y - g && s.y <= y + h + g;
      if (k.t === 'hl' ? k.rects.some(r => hit(r, 1)) : k.t !== 'ink' ? hit(PdfMark.box(k), near)
        : k.lines.some(l => l.some((v, i) => !(i % 2) && Math.hypot(v - s.x, l[i + 1] - s.y) < near + k.w))) return j;
    }
    return -1;
  },

  down(e) {
    if (this.pinching || this.locked || e.button || e.target.closest('.pe-type')) return;
    if (this.tool === 'read' && e.target.closest('[data-field]')) return;
    const s = this.spot(e);
    if (!s) return;
    if (this.typing) { this.stopTyping(); this.skip = true; return; }
    const g = this.go = { ...s, x0: s.x, y0: s.y, cx: e.clientX, cy: e.clientY, id: e.pointerId, far: false };
    // Something already picked can be dragged, whatever tool is out.
    if (this.picked?.page === s.page && this.under(s) === this.picked.at) { g.drag = true; g.was = JSON.stringify(this.marks[s.page][this.picked.at]); }
    else if (this.tool === 'pen') { g.k = { t: 'ink', lines: [[s.x, s.y]], ...this.look.pen }; }
    else if (this.tool === 'mark') { g.from = s; this.learn(s.page); }
    else if (this.tool === 'shape') { const { t, c, w } = this.look.shape; g.k = t === 'line' || t === 'arrow' ? { t, x: s.x, y: s.y, x2: s.x, y2: s.y, c, w } : { t, x: s.x, y: s.y, bw: 0, bh: 0, c: t === 'cover' ? '#FFFFFF' : c, w: t === 'cover' ? 0 : w }; }
    if (this.tool !== 'read' || g.drag) try { this.stage.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
  },
  move(e) {
    const g = this.go;
    if (!g || e.pointerId !== g.id) return;
    if (!g.far && Math.hypot(e.clientX - g.cx, e.clientY - g.cy) < 5) return;
    g.far = true;
    const p = this.pages[g.page], r = p.el.getBoundingClientRect();
    const place = ev => [Math.min(p.w, Math.max(0, (ev.clientX - r.left) / r.width * p.w)), Math.min(p.h, Math.max(0, (ev.clientY - r.top) / r.height * p.h))];
    const [x, y] = place(e);
    if (g.drag) {
      const k = JSON.parse(g.was);
      PdfMark.shift(k, x - g.x0, y - g.y0);
      this.marks[g.page][this.picked.at] = k; this.paint(g.page);
    } else if (g.k?.t === 'ink') {
      const line = g.k.lines[0];
      const all = e.getCoalescedEvents?.() || [];
      for (const ev of all.length ? all : [e]) {
        const [a, b] = place(ev);
        if (Math.hypot(a - line[line.length - 2], b - line[line.length - 1]) > .6) line.push(a, b);
      }
      this.sketch(g);
    } else if (g.k?.x2 !== undefined) {
      // Nearly level or upright means level or upright.
      const a = Math.abs(x - g.x0), b = Math.abs(y - g.y0); g.k.x2 = a < b * .06 ? g.x0 : x; g.k.y2 = b < a * .06 ? g.y0 : y; this.sketch(g);
    } else if (g.k && 'bw' in g.k) { Object.assign(g.k, { x: Math.min(g.x0, x), y: Math.min(g.y0, y), bw: Math.abs(x - g.x0), bh: Math.abs(y - g.y0) }); this.sketch(g); }
    else if (g.from) { g.k = this.across(g.page, g.x0, g.y0, x, y); this.sketch(g); }
  },
  sketch(g) {
    this.paint(g.page);
    if (g.k) $(g.k.t === 'hl' && g.k.style === 'highlight' ? '.pe-under' : '.pe-over', this.els[g.page]).insertAdjacentHTML('beforeend', PdfMark.svg(g.k, -1));
  },
  up(e) {
    const g = this.go; this.go = null;
    if (this.skip) { this.skip = false; return; }
    if (!g || e.pointerId !== g.id) return;
    if (g.drag) { if (g.far) this.noted(); return; }
    if (g.k && (g.far || g.k.t === 'ink')) {
      if (g.k.copy) { this.paint(g.page); return this.copy(g.k.copy); }
      if (('bw' in g.k && (g.k.bw < 4 || g.k.bh < 4)) || (g.k.x2 !== undefined && Math.hypot(g.k.x2 - g.k.x, g.k.y2 - g.k.y) < 6)) return this.paint(g.page);
      if (g.k.t !== 'hl' || g.k.rects.length) this.add(g.page, g.k, false);
      return;
    }
    if (g.far) return;
    const j = this.under(g);
    if (j >= 0) return this.pick(g.page, j);
    if (this.picked) { this.picked = null; this.paint(g.page); this.context(); if (this.tool !== 'text') return; }
    if (this.tool === 'text') return this.type(g.page, { t: 'text', x: g.x, y: Math.max(0, g.y - this.look.text.size * .6), text: '', ...this.look.text });
    if (this.tool === 'shape') return toast('Press and pull to draw it');
    if (this.tool === 'stamp') { const { t, c, s } = this.look.stamp; return this.add(g.page, { t, c, s, x: g.x - s / 2, y: g.y - s / 2 }, false); }
    if (this.tool === 'mark') toast(this.look.mark.style === 'copy' ? 'Drag across the words to copy them' : 'Drag across the words');
  },
  drop() { const g = this.go; this.go = null; this.skip = false; if (!g) return; if (g.drag) this.marks[g.page][this.picked.at] = JSON.parse(g.was); this.paint(g.page); },

  add(page, k, pick) { this.marks[page].push(k); if (pick) this.pick(page, this.marks[page].length - 1); else this.paint(page); this.noted(); },
  pick(page, at) {
    const was = this.picked?.page;
    this.picked = { page, at };
    if (was !== undefined && was !== page) this.paint(was);
    this.paint(page); this.closePanel(); this.context();
  },

  /* ---------- typing on the page ---------- */
  type(page, k, at = null) {
    this.stopTyping();
    this.picked = null;
    if (at !== null) { this.hidden = this.marks[page][at]; this.marks[page].splice(at, 1); }
    this.paint(page); this.context();
    const p = this.pages[page], box = document.createElement('textarea');
    box.className = 'pe-type'; box.value = k.text; box.rows = 1; box.spellcheck = false;
    box.setAttribute('aria-label', 'Text on the page');
    Object.assign(box.style, { left: `${k.x / p.w * 100}%`, top: `${k.y / p.h * 100}%`, fontSize: `calc(${k.size}px * var(--s))`, color: k.c, fontFamily: PdfMark.FONT });
    const fit = () => { const m = PdfMark.measure({ text: box.value || ' ', size: k.size }); box.style.width = `calc(${m.w + k.size}px * var(--s))`; box.style.height = `calc(${m.h}px * var(--s))`; };
    box.addEventListener('input', () => { fit(); this.made = null; Editor.markDirty(); }); fit();
    p.el.append(box);
    this.typing = { page, k, box, at };
    box.focus(); box.setSelectionRange(box.value.length, box.value.length);
    setTimeout(() => box.isConnected && box.scrollIntoView({ block: 'center', inline: 'nearest' }), 350);
  },
  stopTyping() {
    const t = this.typing;
    if (!t) return;
    this.typing = null;
    const text = t.box.value.replace(/\s+$/, '');
    t.box.remove();
    const old = t.at !== null ? this.hidden : null;
    if (text) this.marks[t.page].splice(t.at ?? this.marks[t.page].length, 0, { ...t.k, text });
    this.paint(t.page);
    if (text !== (old?.text || '') || (old && (old.size !== t.k.size || old.c !== t.k.c))) this.noted();
  },
  /** Change the thing in hand: what is being typed, what is picked, or the tool. */
  restyle(change) {
    if (this.typing) {
      const { page, k, box, at } = this.typing; Object.assign(k, change);
      this.look.text = { c: k.c, size: k.size };
      box.style.color = k.c; box.style.fontSize = `calc(${k.size}px * var(--s))`; box.dispatchEvent(new Event('input'));
      return this.context();
    }
    const k = this.picked && this.marks[this.picked.page][this.picked.at];
    if (k) { Object.assign(k, change); this.paint(this.picked.page); this.noted(); }
    else Object.assign(this.look[this.tool], change);
    this.context();
  },

  /* ---------- the words on a page ---------- */
  /** Where each run of text sits, so a drag can take whole words. */
  learn(i) {
    return this.words[i] ||= (async () => {
      const p = this.pages[i], { items } = await p.page.getTextContent(), out = [];
      let text = '';
      for (const it of items) {
        if (it.str) {
          const m = p.lib.Util.transform(p.vp.transform, it.transform), h = Math.hypot(m[2], m[3]);
          const flat = Math.abs(m[1]) < Math.abs(m[0]) * .05 && m[0] > 0;
          if (flat && h > 1) out.push({ from: text.length, str: it.str, x: m[4], y: m[5] - h * .84, w: it.width, h: h * 1.1 });
          text += it.str;
        }
        if (it.hasEOL) text += '\n';
      }
      const words = out.flatMap((r, run) => [...r.str.matchAll(/\S+/g)].map(m => ({ run, a: m.index, b: m.index + m[0].length, rect: this.part(r, m.index, m.index + m[0].length) })));
      return (this.words[i] = { text, runs: out, words });
    })();
  },
  part(r, a, b) {
    const g = PdfMark.pen ||= document.createElement('canvas').getContext('2d');
    g.font = `20px ${PdfMark.FONT}`;
    const all = g.measureText(r.str).width || 1, x = g.measureText(r.str.slice(0, a)).width / all * r.w, x2 = g.measureText(r.str.slice(0, b)).width / all * r.w;
    return [r.x + x, r.y, x2 - x, r.h];
  },
  across(page, x0, y0, x1, y1) {
    const W = this.words[page], { style, c } = this.look.mark, k = { t: 'hl', style: style === 'copy' ? 'highlight' : style, c: style === 'copy' ? '#BFE8FF' : c, rects: [] };
    if (W && !W.then && W.words.length) {
      const near = (x, y) => {
        let best = 0, far = Infinity;
        W.words.forEach(({ rect: [a, b, w, h] }, i) => { const d = Math.max(a - x, 0, x - a - w) + 4 * Math.max(b - y, 0, y - b - h); if (d < far) { far = d; best = i; } });
        return best;
      };
      const [a, b] = [near(x0, y0), near(x1, y1)].sort((m, n) => m - n), took = W.words.slice(a, b + 1);
      for (const { rect: [x, y, w, h] } of took) {
        const last = k.rects[k.rects.length - 1];
        if (last && Math.abs(last[1] - y) < h * .4 && x >= last[0] && x - last[0] - last[2] < h * 2) { last[2] = x + w - last[0]; last[3] = Math.max(last[3], h); } else k.rects.push([x, y, w, h]);
      }
      if (style === 'copy') k.copy = W.text.slice(W.runs[took[0].run].from + took[0].a, W.runs[took[took.length - 1].run].from + took[took.length - 1].b);
      return k;
    }
    // A scan has no words to take hold of, so the area itself is marked.
    if (style !== 'copy') k.rects = [[Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.max(style === 'highlight' ? 2 : 10, Math.abs(y1 - y0))]];
    else k.copy = ' ';
    return k;
  },
  async copy(text) {
    if (!text.trim()) return toast('This page is a picture. Use “Read the text” in More.');
    try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copying is not allowed here'); }
  },

  async find(q) {
    q = q.trim().toLowerCase();
    const job = this.seek = {};
    if (!q) { this.found = null; this.pages.forEach((_, i) => this.paint(i)); return this.tally(); }
    const list = [];
    let any = false;
    for (let i = 0; i < this.pages.length; i++) {
      const W = await this.learn(i);
      if (job !== this.seek) return;
      any ||= W.words.length > 0;
      const hay = W.text.replace(/\n/g, ' ').toLowerCase();
      for (let at = hay.indexOf(q); at >= 0 && list.length < 2000; at = hay.indexOf(q, at + q.length)) {
        const rects = W.runs.filter(r => r.from < at + q.length && r.from + r.str.length > at).map(r => this.part(r, Math.max(0, at - r.from), Math.min(r.str.length, at + q.length - r.from)));
        if (rects.length) list.push({ page: i, rects });
      }
    }
    this.found = { list, at: Math.max(0, list.findIndex(f => f.page >= this.now - 1)), any };
    this.pages.forEach((_, i) => this.paint(i));
    this.tally(); this.toHit();
  },
  tally() {
    const el = $('#pe-hits'), f = this.found;
    if (el) el.textContent = !f ? '' : f.list.length ? `${f.at + 1} of ${f.list.length}` : f.any ? 'None' : 'No text';
  },
  toHit(by = 0) {
    const f = this.found;
    if (!f?.list.length) return;
    const was = f.list[f.at].page;
    f.at = (f.at + by + f.list.length) % f.list.length;
    const h = f.list[f.at], p = this.pages[h.page];
    this.paint(was); this.paint(h.page); this.tally();
    this.stage.scrollTop = p.el.offsetTop + h.rects[0][1] * p.scale - this.stage.clientHeight * .3;
    if (this.zoom > 1) this.stage.scrollLeft = p.el.offsetLeft + h.rects[0][0] * p.scale - this.stage.clientWidth * .3;
  },

  /* ---------- two fingers ---------- */
  pinch(e) {
    const t = e.touches;
    if (e.type === 'touchmove' && this.go && this.tool !== 'read' && t.length === 1) e.preventDefault();
    if (e.type === 'touchmove' && this.go?.drag) e.preventDefault();
    if (t.length === 2 && this.pages.length) {
      e.preventDefault();
      const r = this.stage.getBoundingClientRect(), mx = (t[0].clientX + t[1].clientX) / 2 - r.left, my = (t[0].clientY + t[1].clientY) / 2 - r.top;
      const d = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      if (!this.pinching) {
        this.drop();
        this.pinching = { d, x: this.stage.scrollLeft + mx, y: this.stage.scrollTop + my, l: this.stage.scrollLeft, t: this.stage.scrollTop };
      }
      const q = this.pinching;
      q.k = Math.min(5 / this.zoom, Math.max(1 / this.zoom, d / q.d)); q.mx = mx; q.my = my;
      this.sheetEl.style.transformOrigin = '0 0';
      this.sheetEl.style.transform = `translate(${mx + q.l - q.x * q.k}px, ${my + q.t - q.y * q.k}px) scale(${q.k})`;
    } else if (this.pinching && t.length < 2) {
      const q = this.pinching;
      this.sheetEl.style.transform = '';
      if (q.k) {
        this.zoom *= q.k; this.layout();
        this.stage.scrollLeft = q.x * q.k - q.mx; this.stage.scrollTop = q.y * q.k - q.my;
      }
      this.pinching = t.length ? { ...q, k: 0 } : null;
      if (t.length) { const wait = () => { this.pinching = null; }; this.stage.addEventListener('touchend', wait, { once: true }); }
    }
  },

  key(e) {
    if (App.screen !== 'editor' || Sheet.isOpen) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), box = e.target.closest?.('input, textarea, select');
    if (ctrl && k === 's') { e.preventDefault(); this.stopTyping(); return void Editor.save({ quiet: false }); }
    if (ctrl && k === 'f') { e.preventDefault(); return this.openPanel('find'); }
    if (box) { if (e.key === 'Escape' && this.typing) this.stopTyping(); return; }
    if (ctrl && k === 'z') { e.preventDefault(); this.act(e.shiftKey ? 'redo' : 'undo'); }
    else if (ctrl && k === 'y') { e.preventDefault(); this.act('redo'); }
    else if (this.picked && (k === 'delete' || k === 'backspace')) { e.preventDefault(); this.act('delete'); }
    else if (e.key === 'Escape') this.back();
  },
  back() {
    if (this.typing) { this.stopTyping(); return true; }
    if (this.panel) { this.closePanel(); return true; }
    if (this.picked) { const { page } = this.picked; this.picked = null; this.paint(page); this.context(); return true; }
    if (this.tool !== 'read') { this.setTool('read'); return true; }
    return false;
  },

  /* ================= panels ================= */
  panels: {
    more() {
      const tile = (act, ic, label) => `<button type="button" class="dp-tile" data-pdf="${act}">${icon(ic)}${label}</button>`;
      return `<div class="dp-tiles">
        ${tile('find', 'i-search', 'Find words')}${tile('words', 'i-write', 'Change words')}${tile('photo', 'i-camera', 'Put a photo on')}${tile('rubber', 'i-track', 'Stamp')}${tile('sign', 'i-sign', 'Sign')}${tile('numbers', 'i-hash', 'Page numbers')}
        ${tile('scan', 'i-scan', 'Scan pages')}${tile('merge', 'i-merge', 'Add a PDF')}${tile('images', 'i-image', 'Pictures as pages')}${tile('final', 'i-lock', 'Fixed copy')}
        ${tile('compress', 'i-compress', 'Make smaller')}${tile('protect', 'i-shield', 'Password')}${tile('ocr', 'i-ocr', 'Read the text')}
        ${tile('open', 'i-import', 'Open another')}</div>`;
    },
    find() {
      return `<div class="dp-find pe-find"><input id="pe-find" type="search" placeholder="Find in this PDF" aria-label="Find in this PDF" autocomplete="off">
        <output id="pe-hits"></output>
        <button type="button" class="etool" data-pdf="hit" data-val="-1" aria-label="Previous">${icon('i-up')}</button>
        <button type="button" class="etool" data-pdf="hit" data-val="1" aria-label="Next">${icon('i-down')}</button></div>`;
    }
  },
  openPanel(name) {
    this.stopTyping();
    if (!this.bytes && name === 'find') return;
    this.panel = name;
    const el = $('#pe-panel');
    el.innerHTML = this.panels[name].call(this); el.hidden = false;
    $('#pe-ctx').hidden = true;
    $('#editor-tools [data-val="more"]').setAttribute('aria-expanded', name === 'more');
    const f = $('#pe-find');
    if (f) {
      let wait;
      f.focus();
      f.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => this.find(f.value), 250); });
      f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.toHit(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') this.closePanel(); });
    }
  },
  closePanel() {
    if (!this.panel) return;
    if (this.panel === 'find') { this.seek = {}; this.found = null; this.pages.forEach((_, i) => this.paint(i)); }
    this.panel = null;
    const el = $('#pe-panel'); el.hidden = true; el.innerHTML = '';
    $('#editor-tools [data-val="more"]').setAttribute('aria-expanded', 'false');
    this.context();
  },

  /* ================= buttons ================= */
  async act(a, val) {
    const needs = !['open', 'images', 'scan', 'stored', 'unlock', 'panel', 'merge'].includes(a);
    if (needs && !this.bytes) return toast('Open a PDF first');
    const changes = ['tool', 'photo', 'words', 'rubber', 'pages', 'sign', 'numbers', 'merge', 'compress', 'final'].includes(a) || (/^(images|scan)$/.test(a) && this.bytes);
    if (changes && this.locked) return toast('Unlock this PDF first, with Password in More');
    if (this.busy) return;
    try {
      switch (a) {
        case 'undo': return await this.step(this.past, this.ahead);
        case 'redo': return await this.step(this.ahead, this.past);
        case 'tool':
          this.setTool(this.tool === val ? 'read' : val);
          if (this.tool === 'text') toast('Tap the page and type');
          return;
        case 'done': return this.typing ? this.stopTyping() : this.picked ? this.back() : this.setTool('read');
        case 'panel': return this.panel === val ? this.closePanel() : this.openPanel(val);
        case 'find': return this.openPanel('find');
        case 'hit': return this.toHit(+val);
        case 'zoom': return this.zoomTo(this.zoom * (+val > 0 ? 1.25 : .8));
        case 'colour': return this.restyle({ c: val });
        case 'width': return this.restyle({ w: +val });
        case 'size': return this.restyle({ size: Math.min(96, Math.max(5, Math.round((this.typing?.k.size || this.look.text.size) + +val))) });
        case 'shape': this.look[this.tool].t = val; if (val === 'cover') toast('This only covers. To take words out for good, use Black out.'); return this.context();
        case 'photo': return await this.photo();
        case 'style': {
          const l = this.look.mark, was = l.style === 'highlight';
          l.style = val;
          if (val !== 'copy' && was !== (val === 'highlight')) l.c = val === 'highlight' ? '#FFE14D' : '#C81E1E';
          return this.context();
        }
        case 'grow': { const { page, at } = this.picked; PdfMark.grow(this.marks[page][at], +val); this.paint(page); return this.noted(); }
        case 'delete': { const { page, at } = this.picked; this.marks[page].splice(at, 1); this.picked = null; this.paint(page); this.context(); return this.noted(); }
        case 'retype': { const { page, at } = this.picked; return this.type(page, { ...this.marks[page][at] }, at); }
        case 'today': {
          const text = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
          if (this.typing) { const b = this.typing.box; b.setRangeText(text, b.selectionStart, b.selectionEnd, 'end'); return b.dispatchEvent(new Event('input')); }
          const p = this.pages[this.now - 1], y = Math.max(20, (this.stage.scrollTop + this.stage.clientHeight * .4 - p.el.offsetTop) / p.scale);
          this.add(this.now - 1, { t: 'text', x: p.w * .4, y: Math.min(p.h - 20, y), text, ...this.look.text }, true);
          return toast('Drag the date to its place');
        }
        case 'goto': {
          const n = await Dialog.ask({ title: 'Go to page', message: `1 to ${this.pages.length}`, value: String(this.now), type: 'number', ok: 'Go' });
          return n && this.goTo(Math.min(this.pages.length, Math.max(1, +n || 1)));
        }
        case 'open': return await this.openFile();
        case 'stored': return pickPdf();
        case 'merge': this.closePanel(); return this.bytes ? await this.mergeIn() : await this.openFile();
        case 'scan': return await ScanIn.into.pdf(this);
        case 'images': this.closePanel(); return await this.pictures();
        case 'pages': this.closePanel(); return await PdfPages.open(this);
        case 'numbers': return this.askNumbers();
        case 'final': return await this.fixed();
        case 'unlock': return ProtectFlow.start(this.held.slice(0), Editor.rec);
      }
      const tool = { sign: 'pdf-sign', protect: 'pdf-protect', compress: 'pdf-compress', words: 'pdf-edit', rubber: 'pdf-stamp' }[a];
      if (tool || a === 'ocr') {
        this.closePanel(); this.stopTyping();
        await Editor.save();
        return tool ? ToolKit.on(tool, Editor.rec) : OcrFlow.runOnFile(Editor.rec.id);
      }
    } catch (err) { console.error(err); toast(err.message || 'That did not work'); }
  },

  /** The file with everything on it. */
  async whole() {
    if (this.locked) return this.bytes.slice(0);
    if (!this.made) {
      // Saving by itself must not take the box away from someone still typing.
      const t = this.typing, marks = !t?.box.value.trim() ? this.marks
        : this.marks.map((l, i) => i === t.page ? [...l, { ...t.k, text: t.box.value.trimEnd() }] : l);
      const out = await PdfMark.bake(this.bytes, marks, this.answers);
      if (out.missed.length) toast(`${out.missed.length} answer${out.missed.length === 1 ? '' : 's'} could not be written into this form`);
      this.made = out.bytes;
    }
    return this.made.slice(0);
  },
  /** Change the pages themselves. Marks travel with the page they are on. */
  async change(fn, said) {
    if (this.busy) return;
    this.stopTyping();
    this.busy = true;
    try {
      const out = await fn(await this.whole());
      this.busy = false;
      if (await this.show(out)) { this.sorted = true; this.noted(); if (said) toast(said); }
    } finally { this.busy = false; }
  },

  async openFile() {
    const f = await pickFile('application/pdf');
    if (!f) return;
    // A second file never takes the place of the one that is open.
    if (this.bytes) {
      const rec = await Storage.save({ name: f.name.replace(/\.pdf$/i, ''), kind: 'pdf', bucket: 'recent' }, f);
      await Workspace.reload();
      return Editor.open('pdf', rec.id);
    }
    await this.load(f);
    if (/^PDF — /.test($('#editor-title').value)) $('#editor-title').value = f.name.replace(/\.pdf$/i, '');
    if (this.bytes) Editor.markDirty();
  },
  async mergeIn() {
    const files = await pickFile('application/pdf', true);
    if (!files?.length) return;
    const add = await Promise.all(files.map(f => f.arrayBuffer()));
    if (add.some(b => PdfSec.isEncrypted(new Uint8Array(b)))) return toast('One of those has a password. Unlock it first.');
    await this.change(async b => (await PdfOps.merge([b, ...add])).arrayBuffer(), files.length === 1 ? 'Added at the end' : `${files.length} files added at the end`);
  },
  /** A photo or logo on the page, to drag and size like any other mark. */
  async photo() {
    this.closePanel(); this.stopTyping(); const f = await pickFile('image/*'); if (!f) return;
    const im = await ToolKit.decode(f), z = Math.min(1, 1100 / Math.max(im.width, im.height)), c = Pic.canvas(im.width * z, im.height * z), g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
    // A logo keeps its see-through parts. A photo is kept as a JPG, which is far smaller.
    const d = /png|webp|gif|svg/.test(f.type) ? g.getImageData(0, 0, c.width, c.height).data : null, clear = d && d.some((v, i) => i % 4 === 3 && v < 250), src = c.toDataURL(clear ? 'image/png' : 'image/jpeg', .84), i = this.now - 1, p = this.pages[i], w = Math.min(p.w * .4, c.width), h = w * c.height / c.width;
    const y = (this.stage.scrollTop + this.stage.clientHeight * .4 - p.el.offsetTop) / p.scale - h / 2; if (this.tool !== 'read') this.setTool('read');
    this.add(i, { t: 'pic', x: (p.w - w) / 2, y: Math.max(8, Math.min(p.h - h - 8, y)), bw: w, bh: h, src }, true); toast('Drag it to its place');
  },
  async pictures() {
    const files = await pickFile('image/*', true);
    if (!files?.length) return;
    const ready = await Promise.all(files.map(async f => {
      if (/^image\/(png|jpeg)$/.test(f.type)) return f;
      const im = await createImageBitmap(f), c = document.createElement('canvas');
      c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
      return canvasBlob(c, 'image/jpeg', .92);
    }));
    const made = await PdfOps.fromImages(ready);
    if (this.bytes) return this.change(async b => (await PdfOps.merge([b, await made.arrayBuffer()])).arrayBuffer(), 'Added at the end');
    await this.load(made);
    Editor.markDirty();
  },

  askNumbers() {
    this.closePanel();
    const pick = { place: 'bottom', look: 'n', skip: false };
    const seg = (key, list) => `<div class="dp-seg">${list.map(([v, l]) => `<button type="button" data-k="${key}" data-v="${v}" class="${pick[key] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    Sheet.open(`<div id="pn-all"><h2 id="sheet-title">Page numbers</h2>
      <p class="sheet-sub">Printed on every page of this PDF.</p>
      <p class="dp-label">Where</p>${seg('place', [['bottom', 'Bottom'], ['bottom-right', 'Bottom right'], ['top-right', 'Top right']])}
      <p class="dp-label">Looks like</p>${seg('look', [['n', '1'], ['page', 'Page 1'], ['of', `1 of ${this.pages.length}`]])}
      <div class="opt-row" style="margin-top:var(--s4)"><div style="flex:1"><div class="t">Skip the first page</div><div class="d">For a cover</div></div>
        <button class="switch" type="button" id="pn-skip" role="switch" aria-checked="false" aria-label="Skip the first page"><i></i></button></div>
      <button class="btn btn-primary" id="pn-go" style="margin-top:var(--s5);width:100%">Add page numbers</button></div>`);
    $('#pn-all').onclick = e => {
      const b = e.target.closest('[data-k]'), s = e.target.closest('#pn-skip');
      if (b) { pick[b.dataset.k] = b.dataset.v; $$(`#sheet-content [data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('on', x === b)); }
      if (s) { pick.skip = !pick.skip; s.classList.toggle('on', pick.skip); s.setAttribute('aria-checked', pick.skip); }
      if (e.target.closest('#pn-go')) { Sheet.close(); this.change(b2 => PdfMark.number(b2, pick), 'Page numbers added').catch(err => toast(err.message)); }
    };
  },

  /** A copy whose marks and answers can no longer be moved or changed. */
  async fixed() {
    this.closePanel(); this.stopTyping();
    const { bytes } = await PdfMark.flatten(await this.whole());
    const name = `${($('#editor-title').value || 'PDF').replace(/\.pdf$/i, '')} (fixed)`;
    await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, new Blob([bytes], { type: 'application/pdf' }));
    await Workspace.reload();
    toast(`Saved “${name}”. Nothing in it can be moved or refilled.`);
  },

  async serialize() {
    if (!this.bytes) return new Blob([]);
    return new Blob([await this.whole()], { type: 'application/pdf' });
  },
  // Once the pages differ, the pictures a scan was made from no longer match it.
  props() { return { ...(Editor.rec?.props || {}), ...(this.sorted ? { sorted: true } : {}) }; },

  destroy() {
    this.off?.forEach(f => f());
    clearTimeout(this.soon); this.eyes?.disconnect();
    const pdf = this.pdf; this.pdf = null;
    PdfView.close(pdf);
  }
});

/* ---------- sorting the pages ---------- */
const PdfPages = {
  async open(ed) {
    ed.stopTyping();
    this.ed = ed; this.on = new Set(); this.edited = false;
    this.list = ed.pages.map((_, i) => ({ from: i, turn: 0 }));
    Sheet.open(`<div id="pp-all"><h2 id="sheet-title">Pages</h2>
      <p class="sheet-sub" id="pp-say"></p>
      <div class="pp-grid no-swipe" id="pp-grid"></div>
      <div class="pp-tools" role="toolbar" aria-label="Chosen pages">
        ${[['left', 'i-chev', 'Earlier'], ['right', 'i-chev', 'Later'], ['turn', 'i-turn-r', 'Turn'], ['copy', 'i-copy', 'Copy'], ['blank', 'i-plus', 'Blank'], ['save', 'i-split', 'Export'], ['delete', 'i-trash', 'Delete']]
          .map(([a, ic, l]) => `<button type="button" data-pp="${a}">${icon(ic)}<span>${l}</span></button>`).join('')}
      </div>
      <div class="ds-go"><button class="btn btn-primary" data-pp="done">Done</button><button class="btn btn-ghost" data-pp="all">Choose all</button></div></div>`);
    $('#pp-all').onclick = e => { const b = e.target.closest('[data-pp]'); if (b) this.act(b.dataset.pp, +b.dataset.i).catch(err => toast(err.message)); };
    this.paint();
    this.pictures();
  },
  pics: {},
  async pictures() {
    const ed = this.ed, pdf = ed.pdf;
    this.pics = {};
    for (let i = 0; i < ed.pages.length; i++) {
      if (!Sheet.isOpen || this.ed !== ed || ed.pdf !== pdf || !$('#pp-grid')) return;
      const p = ed.pages[i], s = 220 / Math.max(p.w, p.h), vp = p.page.getViewport({ scale: s }), c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await p.page.render({ canvasContext: g, viewport: vp }).promise;
      this.pics[i] = c.toDataURL('image/jpeg', .7);
      $$(`#pp-grid img[data-from="${i}"]`).forEach(im => { im.src = this.pics[i]; });
    }
  },
  paint() {
    const n = this.on.size;
    $('#pp-say').textContent = n ? `${n} page${n === 1 ? '' : 's'} chosen` : 'Tap the pages you want to move, turn or delete.';
    $('#pp-grid').innerHTML = this.list.map((s, i) => {
      const p = this.ed.pages[s.from ?? s.like];
      return `<button type="button" data-pp="pick" data-i="${i}" class="${this.on.has(s) ? 'on' : ''}" aria-pressed="${this.on.has(s)}" aria-label="Page ${i + 1}">
        <span class="pp-pic">${s.blank ? `<i style="aspect-ratio:${p.w}/${p.h}"></i>` : `<img alt="" data-from="${s.from}" style="aspect-ratio:${p.w}/${p.h};transform:rotate(${s.turn}deg)" ${this.pics[s.from] ? `src="${this.pics[s.from]}"` : ''}>`}</span><b>${i + 1}</b></button>`;
    }).join('');
    $$('#sheet-content .pp-tools button').forEach(b => { b.disabled = !n && b.dataset.pp !== 'blank'; });
    $('#sheet-content [data-pp="all"]').textContent = n === this.list.length ? 'Choose none' : 'Choose all';
  },
  async act(a, i) {
    const { list, on } = this, has = s => on.has(s);
    if (a === 'pick') { const s = list[i]; has(s) ? on.delete(s) : on.add(s); return this.paint(); }
    if (a === 'all') { const every = on.size === list.length; on.clear(); if (!every) list.forEach(s => on.add(s)); return this.paint(); }
    if (a === 'done') return this.done();
    if (a === 'save') return this.save();
    if (a === 'left') for (let j = 1; j < list.length; j++) { if (has(list[j]) && !has(list[j - 1])) [list[j - 1], list[j]] = [list[j], list[j - 1]]; }
    if (a === 'right') for (let j = list.length - 2; j >= 0; j--) { if (has(list[j]) && !has(list[j + 1])) [list[j + 1], list[j]] = [list[j], list[j + 1]]; }
    if (a === 'turn') list.forEach(s => { if (has(s)) s.turn = (s.turn + 90) % 360; });
    if (a === 'copy') this.list = list.flatMap(s => has(s) ? [s, { ...s }] : [s]);
    if (a === 'blank') { const at = Math.max(-1, ...list.map((s, j) => has(s) ? j : -1)), k = at < 0 ? list.length - 1 : at; list.splice(k + 1, 0, { blank: true, like: list[k].from ?? list[k].like, turn: 0 }); }
    if (a === 'delete') { if (on.size === list.length) return toast('A PDF needs at least one page'); this.list = list.filter(s => !has(s)); on.clear(); }
    this.edited = true;
    this.paint();
  },
  async save() {
    const ed = this.ed, name = `${($('#editor-title').value || 'PDF').replace(/\.pdf$/i, '')} (pages)`;
    if (this.edited && this.list.some(s => this.on.has(s) && (s.blank || s.turn))) return toast('Tap Done first, then take pages out');
    const out = await PdfMark.pick(await ed.whole(), this.list.filter(s => this.on.has(s)).map(s => s.from));
    await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, new Blob([out], { type: 'application/pdf' }));
    await Workspace.reload();
    toast(`Saved as a new file, “${name}”`);
  },
  async done() {
    const { ed, list, edited } = this;
    Sheet.close();
    if (!edited || (list.length === ed.pages.length && list.every((s, i) => s.from === i && !s.turn))) return;
    await ed.change(b => PdfMark.arrange(b, list), 'Pages updated');
  }
};
