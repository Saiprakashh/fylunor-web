/* Fylunor — presentation editor.
 *
 * A deck is a list of slides, stored as JSON. Each slide has a layout and its
 * own text; there is no free positioning and no drawing canvas, because a
 * half-working PowerPoint would be worse than an honest outline tool that
 * always produces a clean, readable deck.
 *
 * Layouts are the whole design system: pick one and the slide is laid out for
 * you. Exports to PDF, which is the format that opens everywhere.
 */

const DECK_LAYOUTS = {
  title:   { label: 'Title',    hint: 'Opening slide — title and subtitle' },
  bullets: { label: 'Bullets',  hint: 'Heading with points underneath' },
  section: { label: 'Section',  hint: 'A divider between parts of the talk' },
  quote:   { label: 'Quote',    hint: 'One statement, given room' },
  blank:   { label: 'Blank',    hint: 'Body text only' }
};

const emptySlide = (layout = 'bullets') => ({
  layout,
  title: '',
  body: ''            // one bullet per line for `bullets`, plain text otherwise
});

EDITORS.deck = () => ({
  title: 'Presentation',
  ext: 'json',
  mime: 'application/json',
  slides: [emptySlide('title')],
  current: 0,

  toolbar() {
    return `
      <div class="etool-group">
        <select class="etool-select" id="deck-layout" aria-label="Slide layout">
          ${Object.entries(DECK_LAYOUTS).map(([id, l]) =>
            `<option value="${id}">${l.label}</option>`).join('')}
        </select>
      </div>
      <div class="etool-group">
        <button class="etool" data-deck="add" title="Add slide" aria-label="Add slide">${icon('i-plus')}</button>
        <button class="etool" data-deck="duplicate" title="Duplicate slide" aria-label="Duplicate slide">${icon('i-organise')}</button>
        <button class="etool" data-deck="delete" title="Delete slide" aria-label="Delete slide">${icon('i-erase')}</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-deck="up" title="Move slide earlier" aria-label="Move slide earlier">↑</button>
        <button class="etool" data-deck="down" title="Move slide later" aria-label="Move slide later">↓</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-deck="present" title="Present" aria-label="Present">${icon('i-deck')}</button>
        <button class="etool" data-deck="pdf" title="Export as PDF" aria-label="Export as PDF">${icon('i-pdf')}</button>
      </div>
      <span class="etool-note" id="deck-count"></span>`;
  },

  async mount(host, rec, content) {
    const raw = typeof content === 'string' ? content : (content ? await content.text() : '');
    this.slides = parseDeck(raw);
    this.current = 0;

    host.innerHTML = `
      <div class="deck-stage">
        <div class="deck-rail" id="deck-rail" role="tablist" aria-label="Slides"></div>
        <div class="deck-main">
          <div class="deck-slide" id="deck-slide"></div>
          <p class="deck-hint" id="deck-hint"></p>
        </div>
      </div>`;

    this.rail = $('#deck-rail', host);
    this.stage = $('#deck-slide', host);

    this.onTool = e => {
      const t = e.target.closest('[data-deck]');
      if (t && $('#editor-tools').contains(t)) { e.preventDefault(); return this.command(t.dataset.deck); }
      const sel = e.target.closest('#deck-layout');
      if (sel) { this.slide().layout = sel.value; this.change(); }
    };
    $('#editor-tools').addEventListener('click', this.onTool);
    $('#editor-tools').addEventListener('change', this.onTool);

    this.onRail = e => {
      const b = e.target.closest('[data-slide]');
      if (!b) return;
      this.current = Number(b.dataset.slide);
      this.render();
    };
    this.rail.addEventListener('click', this.onRail);

    this.render();
  },

  slide() { return this.slides[this.current]; },

  change() {
    Editor.markDirty();
    this.render();
  },

  command(cmd) {
    const i = this.current;
    switch (cmd) {
      case 'add':
        this.slides.splice(i + 1, 0, emptySlide());
        this.current = i + 1;
        break;
      case 'duplicate':
        this.slides.splice(i + 1, 0, { ...this.slide() });
        this.current = i + 1;
        break;
      case 'delete':
        // A deck with no slides has nothing to edit, so the last one empties
        // rather than disappearing.
        if (this.slides.length === 1) this.slides[0] = emptySlide('title');
        else { this.slides.splice(i, 1); this.current = Math.max(0, i - 1); }
        break;
      case 'up':
        if (i === 0) return toast('Already the first slide');
        [this.slides[i - 1], this.slides[i]] = [this.slides[i], this.slides[i - 1]];
        this.current = i - 1;
        break;
      case 'down':
        if (i === this.slides.length - 1) return toast('Already the last slide');
        [this.slides[i + 1], this.slides[i]] = [this.slides[i], this.slides[i + 1]];
        this.current = i + 1;
        break;
      case 'present': return DeckPresenter.open(this.slides, this.current);
      case 'pdf': return this.exportPdf();
    }
    this.change();
  },

  render() {
    const s = this.slide();
    const layout = DECK_LAYOUTS[s.layout] ? s.layout : 'bullets';

    this.rail.innerHTML = this.slides.map((sl, i) => `
      <button class="deck-thumb${i === this.current ? ' on' : ''}" data-slide="${i}"
              role="tab" aria-selected="${i === this.current}"
              aria-label="Slide ${i + 1}${sl.title ? ': ' + esc(sl.title) : ''}">
        <span class="n">${i + 1}</span>
        <span class="deck-thumb-body" data-layout="${sl.layout}">
          <span class="t">${esc(sl.title || 'Untitled slide')}</span>
          ${sl.body ? `<span class="d">${esc(sl.body.split('\n')[0])}</span>` : ''}
        </span>
      </button>`).join('');

    const titleLabel = { title: 'Title', section: 'Section name', quote: 'Attribution', bullets: 'Heading', blank: 'Heading (optional)' }[layout];
    const bodyLabel = { title: 'Subtitle', section: 'Note', quote: 'The quote', bullets: 'One point per line', blank: 'Body text' }[layout];

    this.stage.dataset.layout = layout;
    this.stage.innerHTML = `
      <input class="deck-title" id="deck-title" value="${esc(s.title)}"
             placeholder="${titleLabel}" aria-label="${titleLabel}">
      <textarea class="deck-body" id="deck-body" placeholder="${bodyLabel}"
                aria-label="${bodyLabel}">${esc(s.body)}</textarea>`;

    $('#deck-title').addEventListener('input', e => { s.title = e.target.value; Editor.markDirty(); this.renderRailOnly(); });
    $('#deck-body').addEventListener('input', e => { s.body = e.target.value; Editor.markDirty(); this.renderRailOnly(); });

    const sel = $('#deck-layout');
    if (sel) sel.value = layout;
    const count = $('#deck-count');
    if (count) count.textContent = `Slide ${this.current + 1} of ${this.slides.length}`;
    const hint = $('#deck-hint');
    if (hint) hint.textContent = DECK_LAYOUTS[layout].hint;
  },

  /* Typing should not tear down and rebuild the field being typed into. */
  renderRailOnly() {
    const thumb = this.rail.querySelector(`[data-slide="${this.current}"]`);
    if (!thumb) return;
    const s = this.slide();
    thumb.querySelector('.t').textContent = s.title || 'Untitled slide';
    const d = thumb.querySelector('.d');
    const first = s.body.split('\n')[0];
    if (d) d.textContent = first;
    else if (first) thumb.querySelector('.deck-thumb-body').insertAdjacentHTML('beforeend', `<span class="d">${esc(first)}</span>`);
  },

  async exportPdf() {
    try {
      toast('Building the PDF…');
      const bytes = await deckToPdf(this.slides);
      const name = ($('#editor-title').value || 'Presentation').replace(/\.[^.]+$/, '');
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

  serialize() { return JSON.stringify({ v: 1, slides: this.slides }); },

  props() { return { slides: this.slides.length }; },

  destroy() {
    $('#editor-tools')?.removeEventListener('click', this.onTool);
    $('#editor-tools')?.removeEventListener('change', this.onTool);
    this.rail?.removeEventListener('click', this.onRail);
  }
});

/* A deck that fails to parse must not take the file down with it. */
function parseDeck(raw) {
  if (!raw) return [emptySlide('title')];
  try {
    const data = JSON.parse(raw);
    const slides = Array.isArray(data) ? data : data.slides;
    if (!Array.isArray(slides) || !slides.length) return [emptySlide('title')];
    return slides.map(s => ({
      layout: DECK_LAYOUTS[s?.layout] ? s.layout : 'bullets',
      title: String(s?.title ?? ''),
      body: String(s?.body ?? '')
    }));
  } catch {
    // Older files, or a document pasted in: keep the words rather than losing them.
    return [{ layout: 'blank', title: '', body: String(raw).slice(0, 4000) }];
  }
}

/* =========================================================
   Present mode — full screen, keyboard and tap
   ========================================================= */
const DeckPresenter = {
  slides: [],
  i: 0,

  open(slides, from = 0) {
    this.slides = slides;
    this.i = Math.max(0, Math.min(from, slides.length - 1));

    const host = document.createElement('div');
    host.className = 'present';
    host.id = 'present';
    host.tabIndex = -1;
    host.innerHTML = `
      <div class="present-slide" id="present-slide"></div>
      <div class="present-bar">
        <button class="btn btn-quiet btn-sm" data-present="prev">Back</button>
        <span id="present-count"></span>
        <button class="btn btn-quiet btn-sm" data-present="next">Next</button>
        <button class="btn btn-quiet btn-sm" data-present="exit">Exit</button>
      </div>`;
    document.body.appendChild(host);
    host.focus();

    this.onClick = e => {
      const b = e.target.closest('[data-present]');
      if (!b) return;
      if (b.dataset.present === 'exit') return this.close();
      this.go(b.dataset.present === 'next' ? 1 : -1);
    };
    host.addEventListener('click', this.onClick);

    this.onKey = e => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); this.go(1); }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); this.go(-1); }
      if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    };
    document.addEventListener('keydown', this.onKey, true);

    // Full screen is a request, not a requirement — declining it still presents.
    document.documentElement.requestFullscreen?.().catch(() => {});
    this.render();
  },

  go(step) {
    const next = this.i + step;
    if (next < 0 || next >= this.slides.length) return;
    this.i = next;
    this.render();
  },

  render() {
    const s = this.slides[this.i];
    const lines = s.body.split('\n').filter(Boolean);
    const body = s.layout === 'bullets'
      ? `<ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`
      : lines.map(l => `<p>${esc(l)}</p>`).join('');
    $('#present-slide').dataset.layout = s.layout;
    $('#present-slide').innerHTML =
      `${s.title ? `<h2>${esc(s.title)}</h2>` : ''}${body}`;
    $('#present-count').textContent = `${this.i + 1} / ${this.slides.length}`;
  },

  close() {
    document.removeEventListener('keydown', this.onKey, true);
    $('#present')?.removeEventListener('click', this.onClick);
    $('#present')?.remove();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
};

/* =========================================================
   Deck → PDF, landscape, one page per slide
   ========================================================= */
async function deckToPdf(slides) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const body = await pdf.embedFont(StandardFonts.Helvetica);

  const W = 720, H = 405;                 // 16:9
  const M = 54;
  const ink = rgb(0.14, 0.11, 0.08);
  const quiet = rgb(0.43, 0.36, 0.27);

  PdfText.reset();
  // Greedy wrap against the real measured width, so nothing runs off the page.
  // Sanitising here covers every string that reaches the page, since all of
  // them are wrapped before being drawn.
  const wrap = (text, font, size, max) => {
    const out = [];
    for (const para of PdfText.safe(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > max && line) { out.push(line); line = word; }
        else line = next;
      }
      out.push(line);
    }
    return out;
  };

  for (const s of slides) {
    const page = pdf.addPage([W, H]);
    const maxW = W - M * 2;
    let y = H - M;

    const centred = s.layout === 'title' || s.layout === 'section';
    const titleSize = s.layout === 'title' ? 34 : s.layout === 'section' ? 30 : 26;

    if (s.title) {
      const lines = wrap(s.title, bold, titleSize, maxW);
      if (centred) y = H / 2 + (lines.length * titleSize) / 2 + 10;
      for (const line of lines) {
        const w = bold.widthOfTextAtSize(line, titleSize);
        page.drawText(line, {
          x: centred ? (W - w) / 2 : M, y: y - titleSize,
          size: titleSize, font: bold, color: ink
        });
        y -= titleSize * 1.25;
      }
      y -= 10;
    }

    if (s.body) {
      const size = s.layout === 'quote' ? 20 : 16;
      const isList = s.layout === 'bullets';
      const indent = isList ? 18 : 0;
      for (const raw of s.body.split('\n').filter(Boolean)) {
        for (const [n, line] of wrap(raw, body, size, maxW - indent).entries()) {
          const w = body.widthOfTextAtSize(line, size);
          const x = centred ? (W - w) / 2 : M + indent;
          if (isList && n === 0) {
            page.drawCircle({ x: M + 5, y: y - size / 2 - 1, size: 2.4, color: quiet });
          }
          page.drawText(line, { x, y: y - size, size, font: body, color: centred ? quiet : ink });
          y -= size * 1.45;
        }
      }
    }
  }
  PdfText.warnIfDropped();
  return pdf.save();
}
