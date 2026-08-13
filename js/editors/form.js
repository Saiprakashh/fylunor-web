/* Fylunor — form builder.
 *
 * Build a form, fill it in, export it as a PDF. What it deliberately does NOT
 * do is send a form to other people and collect their responses: that needs a
 * server to receive them, and Fylunor has none. Offering a Share button that
 * quietly did nothing would be worse than not offering one.
 *
 * Two modes over the same data: Build (edit the questions) and Fill (answer
 * them). The answers live with the form, so a filled form is a document.
 */

const FIELD_TYPES = {
  short:    { label: 'Short answer', icon: 'i-write' },
  long:     { label: 'Paragraph',    icon: 'i-summarise' },
  number:   { label: 'Number',       icon: 'i-budget' },
  date:     { label: 'Date',         icon: 'i-clock' },
  choice:   { label: 'Choose one',   icon: 'i-check' },
  checkbox: { label: 'Tick box',     icon: 'i-check' }
};

const newField = (type = 'short') => ({
  id: 'q_' + Math.random().toString(36).slice(2, 8),
  type,
  label: '',
  required: false,
  options: type === 'choice' ? ['Option 1', 'Option 2'] : []
});

EDITORS.form = () => ({
  title: 'Form',
  ext: 'json',
  mime: 'application/json',
  fields: [],
  answers: {},
  mode: 'build',

  toolbar() {
    return `
      <div class="etool-group">
        <button class="etool" data-form="mode" data-v="build" id="form-mode-build">Build</button>
        <button class="etool" data-form="mode" data-v="fill" id="form-mode-fill">Fill</button>
      </div>
      <div class="etool-group" id="form-add-group">
        <select class="etool-select" id="form-add" aria-label="Add a question">
          <option value="">Add question…</option>
          ${Object.entries(FIELD_TYPES).map(([id, t]) => `<option value="${id}">${t.label}</option>`).join('')}
        </select>
      </div>
      <div class="etool-group">
        <button class="etool" data-form="pdf" title="Export as PDF" aria-label="Export as PDF">${icon('i-pdf')}</button>
      </div>
      <span class="etool-note" id="form-count"></span>`;
  },

  async mount(host, rec, content) {
    const raw = typeof content === 'string' ? content : (content ? await content.text() : '');
    const data = parseForm(raw);
    this.fields = data.fields;
    this.answers = data.answers;
    this.mode = this.fields.length ? 'fill' : 'build';

    host.innerHTML = `<div class="form-page"><div id="form-body"></div></div>`;
    this.body = $('#form-body', host);

    this.onTool = e => {
      const t = e.target.closest('[data-form]');
      if (t && $('#editor-tools').contains(t)) {
        e.preventDefault();
        if (t.dataset.form === 'mode') { this.mode = t.dataset.v; return this.render(); }
        if (t.dataset.form === 'pdf') return this.exportPdf();
      }
      const add = e.target.closest('#form-add');
      if (add && add.value) {
        this.fields.push(newField(add.value));
        add.value = '';
        this.mode = 'build';
        Editor.markDirty();
        this.render();
      }
    };
    $('#editor-tools').addEventListener('click', this.onTool);
    $('#editor-tools').addEventListener('change', this.onTool);

    this.onBody = e => this.handle(e);
    this.body.addEventListener('click', this.onBody);
    this.body.addEventListener('input', e => this.edit(e));
    this.body.addEventListener('change', e => this.edit(e));

    this.render();
  },

  field(id) { return this.fields.find(f => f.id === id); },

  handle(e) {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const f = this.field(b.dataset.id);
    if (!f) return;
    const i = this.fields.indexOf(f);
    switch (b.dataset.q) {
      case 'up':     if (i > 0) { this.fields.splice(i, 1); this.fields.splice(i - 1, 0, f); } break;
      case 'down':   if (i < this.fields.length - 1) { this.fields.splice(i, 1); this.fields.splice(i + 1, 0, f); } break;
      case 'delete': this.fields.splice(i, 1); delete this.answers[f.id]; break;
      case 'required': f.required = !f.required; break;
      case 'add-opt': f.options.push(`Option ${f.options.length + 1}`); break;
      case 'del-opt': {
        // A choice with one option is not a choice.
        if (f.options.length <= 2) { toast('A choice needs at least two options'); return; }
        f.options.splice(Number(b.dataset.opt), 1);
        break;
      }
      default: return;
    }
    Editor.markDirty();
    this.render();
  },

  edit(e) {
    const el = e.target;
    const f = el.dataset.id ? this.field(el.dataset.id) : null;
    if (!f) return;
    if (el.dataset.role === 'label') { f.label = el.value; Editor.markDirty(); return this.updateCount(); }
    if (el.dataset.role === 'option') { f.options[Number(el.dataset.opt)] = el.value; Editor.markDirty(); return; }
    if (el.dataset.role === 'answer') {
      this.answers[f.id] = f.type === 'checkbox' ? el.checked : el.value;
      Editor.markDirty();
      this.updateCount();
    }
  },

  render() {
    $('#form-mode-build')?.classList.toggle('on', this.mode === 'build');
    $('#form-mode-fill')?.classList.toggle('on', this.mode === 'fill');
    const addGroup = $('#form-add-group');
    if (addGroup) addGroup.hidden = this.mode !== 'build';

    if (!this.fields.length) {
      this.body.innerHTML = `
        <div class="form-empty">
          <span class="glyph">${icon('i-form')}</span>
          <p class="t">No questions yet</p>
          <p class="d">Use “Add question” in the toolbar to start. Short answer, paragraph,
            number, date, choose one, or a tick box.</p>
        </div>`;
      return this.updateCount();
    }

    this.body.innerHTML = this.fields
      .map((f, i) => this.mode === 'build' ? this.buildRow(f, i) : this.fillRow(f, i))
      .join('');
    this.updateCount();
  },

  buildRow(f, i) {
    const t = FIELD_TYPES[f.type];
    return `
      <div class="q-card">
        <div class="q-head">
          <span class="chip">${icon(t.icon)} ${esc(t.label)}</span>
          <div class="q-acts">
            <button class="icon-btn" data-q="up" data-id="${f.id}" aria-label="Move question ${i + 1} up">↑</button>
            <button class="icon-btn" data-q="down" data-id="${f.id}" aria-label="Move question ${i + 1} down">↓</button>
            <button class="icon-btn" data-q="delete" data-id="${f.id}" aria-label="Delete question ${i + 1}">${icon('i-erase')}</button>
          </div>
        </div>
        <input class="q-label" data-role="label" data-id="${f.id}" value="${esc(f.label)}"
               placeholder="Question ${i + 1}" aria-label="Question ${i + 1} text">
        ${f.type === 'choice' ? `
          <div class="q-options">
            ${f.options.map((o, n) => `
              <div class="q-option">
                <input data-role="option" data-id="${f.id}" data-opt="${n}" value="${esc(o)}"
                       aria-label="Option ${n + 1} of question ${i + 1}">
                <button class="icon-btn" data-q="del-opt" data-id="${f.id}" data-opt="${n}"
                        aria-label="Remove option ${n + 1}">${icon('i-erase')}</button>
              </div>`).join('')}
            <button class="btn btn-ghost btn-sm" data-q="add-opt" data-id="${f.id}">${icon('i-plus')} Add option</button>
          </div>` : ''}
        <button class="q-req${f.required ? ' on' : ''}" data-q="required" data-id="${f.id}"
                role="switch" aria-checked="${f.required}">
          ${icon(f.required ? 'i-check' : 'i-plus')} Required
        </button>
      </div>`;
  },

  fillRow(f, i) {
    const label = f.label || `Question ${i + 1}`;
    const v = this.answers[f.id] ?? '';
    const id = `a_${f.id}`;
    const control = {
      short:  `<input id="${id}" type="text" class="q-input" data-role="answer" data-id="${f.id}" value="${esc(v)}">`,
      number: `<input id="${id}" type="number" class="q-input" data-role="answer" data-id="${f.id}" value="${esc(v)}">`,
      date:   `<input id="${id}" type="date" class="q-input" data-role="answer" data-id="${f.id}" value="${esc(v)}">`,
      long:   `<textarea id="${id}" class="q-input q-area" data-role="answer" data-id="${f.id}">${esc(v)}</textarea>`,
      choice: `<div class="q-choices" role="radiogroup" aria-labelledby="l_${f.id}">
          ${f.options.map((o, n) => `
            <label class="q-choice">
              <input type="radio" name="${f.id}" value="${esc(o)}" data-role="answer" data-id="${f.id}"
                     ${v === o ? 'checked' : ''}>
              <span>${esc(o)}</span>
            </label>`).join('')}
        </div>`,
      checkbox: `<label class="q-choice">
          <input id="${id}" type="checkbox" data-role="answer" data-id="${f.id}" ${v === true ? 'checked' : ''}>
          <span>Yes</span>
        </label>`
    }[f.type];

    return `
      <div class="q-card is-fill">
        <label class="q-ask" id="l_${f.id}" for="${id}">
          ${esc(label)}${f.required ? ' <span class="q-star" aria-label="required">*</span>' : ''}
        </label>
        ${control}
      </div>`;
  },

  updateCount() {
    const el = $('#form-count');
    if (!el) return;
    const answered = this.fields.filter(f => {
      const v = this.answers[f.id];
      return f.type === 'checkbox' ? v === true : String(v ?? '').trim() !== '';
    }).length;
    const missing = this.fields.filter(f => f.required && !(
      f.type === 'checkbox' ? this.answers[f.id] === true : String(this.answers[f.id] ?? '').trim() !== ''
    )).length;
    el.textContent = this.mode === 'build'
      ? `${this.fields.length} question${this.fields.length === 1 ? '' : 's'}`
      : `${answered} of ${this.fields.length} answered${missing ? ` · ${missing} required still empty` : ''}`;
  },

  async exportPdf() {
    if (!this.fields.length) return toast('Add a question first');
    try {
      toast('Building the PDF…');
      const name = ($('#editor-title').value || 'Form').replace(/\.[^.]+$/, '');
      const bytes = await formToPdf(name, this.fields, this.answers);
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

  serialize() { return JSON.stringify({ v: 1, fields: this.fields, answers: this.answers }); },

  props() {
    return { questions: this.fields.length };
  },

  destroy() {
    $('#editor-tools')?.removeEventListener('click', this.onTool);
    $('#editor-tools')?.removeEventListener('change', this.onTool);
    this.body?.removeEventListener('click', this.onBody);
  }
});

function parseForm(raw) {
  const empty = { fields: [], answers: {} };
  if (!raw) return empty;
  try {
    const d = JSON.parse(raw);
    const fields = (Array.isArray(d.fields) ? d.fields : []).map(f => ({
      id: String(f?.id || newField().id),
      type: FIELD_TYPES[f?.type] ? f.type : 'short',
      label: String(f?.label ?? ''),
      required: f?.required === true,
      options: Array.isArray(f?.options) && f.options.length ? f.options.map(String) : (f?.type === 'choice' ? ['Option 1', 'Option 2'] : [])
    }));
    return { fields, answers: (d.answers && typeof d.answers === 'object') ? d.answers : {} };
  } catch {
    return empty;
  }
}

/* =========================================================
   Form → PDF. Answered questions print their answer; unanswered
   ones print a rule to write on, so one export serves both a
   filled record and a blank to hand out.
   ========================================================= */
async function formToPdf(title, fields, answers) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const body = await pdf.embedFont(StandardFonts.Helvetica);

  const W = 595, H = 842, M = 56;            // A4 portrait
  const ink = rgb(0.14, 0.11, 0.08);
  const quiet = rgb(0.45, 0.38, 0.29);
  const rule = rgb(0.78, 0.73, 0.64);

  let page = pdf.addPage([W, H]);
  let y = H - M;
  const room = need => {
    if (y - need > M) return;
    page = pdf.addPage([W, H]);
    y = H - M;
  };
  PdfText.reset();
  // Every string reaching the page goes through wrap(), so sanitising here is
  // enough — see js/pdftext.js for why it is needed at all.
  const wrap = (text, font, size, max) => {
    const out = [];
    let line = '';
    for (const word of PdfText.safe(text).split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > max && line) { out.push(line); line = word; }
      else line = next;
    }
    out.push(line);
    return out;
  };

  page.drawText(PdfText.safe(title), { x: M, y: y - 22, size: 22, font: bold, color: ink });
  y -= 46;

  fields.forEach((f, i) => {
    room(70);
    const label = `${i + 1}. ${f.label || 'Question ' + (i + 1)}${f.required ? ' *' : ''}`;
    for (const line of wrap(label, bold, 12, W - M * 2)) {
      page.drawText(line, { x: M, y: y - 12, size: 12, font: bold, color: ink });
      y -= 17;
    }
    y -= 4;

    const v = answers[f.id];
    const hasAnswer = f.type === 'checkbox' ? v === true : String(v ?? '').trim() !== '';

    if (f.type === 'checkbox') {
      page.drawRectangle({ x: M, y: y - 12, width: 12, height: 12, borderColor: quiet, borderWidth: 1 });
      if (hasAnswer) {
        page.drawText('X', { x: M + 3, y: y - 10, size: 10, font: bold, color: ink });
      }
      page.drawText('Yes', { x: M + 20, y: y - 11, size: 11, font: body, color: quiet });
      y -= 24;
    } else if (f.type === 'choice') {
      for (const opt of f.options) {
        room(20);
        page.drawCircle({ x: M + 6, y: y - 6, size: 5, borderColor: quiet, borderWidth: 1 });
        if (v === opt) page.drawCircle({ x: M + 6, y: y - 6, size: 2.6, color: ink });
        page.drawText(PdfText.safe(opt), { x: M + 18, y: y - 10, size: 11, font: body, color: ink });
        y -= 20;
      }
      y -= 4;
    } else if (hasAnswer) {
      const size = 11;
      for (const line of wrap(v, body, size, W - M * 2)) {
        room(20);
        page.drawText(line, { x: M, y: y - size, size, font: body, color: ink });
        y -= size * 1.5;
      }
      y -= 8;
    } else {
      // Blank: give it lines to write on rather than empty space.
      const lines = f.type === 'long' ? 3 : 1;
      for (let n = 0; n < lines; n++) {
        room(22);
        page.drawLine({ start: { x: M, y: y - 12 }, end: { x: W - M, y: y - 12 }, thickness: 0.7, color: rule });
        y -= 22;
      }
      y -= 4;
    }
  });

  PdfText.warnIfDropped();
  return pdf.save();
}
