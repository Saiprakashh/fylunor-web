/* Fylunor — resume studio.
 *
 * A structured resume that exports to a clean PDF. Two layouts, both plain and
 * single-column: no columns, no photo, no bars rating your own skills out of
 * five. That is a deliberate choice, not a missing feature — plain single-column
 * text is what survives being pasted into an application form.
 *
 * There is no "ATS score" and no wording advice. Fylunor cannot see the job you
 * are applying for, so any score it showed would be invented.
 */

const RESUME_LAYOUTS = {
  classic: { label: 'Classic', hint: 'Roomy, one section at a time' },
  compact: { label: 'Compact', hint: 'Tighter spacing — fits more on a page' }
};

const emptyResume = () => ({
  v: 1,
  layout: 'classic',
  name: '',
  headline: '',
  email: '',
  phone: '',
  location: '',
  links: [],
  summary: '',
  experience: [{ role: '', org: '', period: '', detail: '' }],
  education: [{ qualification: '', org: '', period: '', detail: '' }],
  skills: ''
});

/* The two repeating sections share one shape, so one set of controls drives
   both instead of two near-identical copies. */
const RESUME_LISTS = {
  experience: {
    heading: 'Experience',
    add: 'Add a role',
    fields: [['role', 'Role'], ['org', 'Company'], ['period', 'Dates']],
    detail: 'What you did — one point per line'
  },
  education: {
    heading: 'Education',
    add: 'Add a qualification',
    fields: [['qualification', 'Qualification'], ['org', 'Institution'], ['period', 'Dates']],
    detail: 'Detail (optional)'
  }
};

EDITORS.resume = () => ({
  title: 'Resume',
  ext: 'json',
  mime: 'application/json',
  cv: emptyResume(),

  toolbar() {
    return `
      <div class="etool-group">
        <select class="etool-select" id="cv-layout" aria-label="Layout">
          ${Object.entries(RESUME_LAYOUTS).map(([id, l]) => `<option value="${id}">${l.label}</option>`).join('')}
        </select>
      </div>
      <div class="etool-group">
        <button class="etool" data-cv="add-experience" title="Add a role" aria-label="Add a role">${icon('i-plus')}</button>
        <button class="etool" data-cv="add-link" title="Add a link" aria-label="Add a link">${icon('i-convert')}</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-cv="pdf" title="Export as PDF" aria-label="Export as PDF">${icon('i-pdf')}</button>
      </div>
      <span class="etool-note" id="cv-note"></span>`;
  },

  async mount(host, rec, content) {
    const raw = typeof content === 'string' ? content : (content ? await content.text() : '');
    this.cv = parseResume(raw);

    host.innerHTML = `<div class="sheetdoc"><div id="cv-body"></div></div>`;
    this.body = $('#cv-body', host);

    this.onTool = e => {
      const t = e.target.closest('[data-cv]');
      if (t && $('#editor-tools').contains(t)) { e.preventDefault(); return this.command(t.dataset.cv); }
      const sel = e.target.closest('#cv-layout');
      if (sel) { this.cv.layout = sel.value; Editor.markDirty(); this.render(); }
    };
    $('#editor-tools').addEventListener('click', this.onTool);
    $('#editor-tools').addEventListener('change', this.onTool);

    this.onBody = e => {
      const b = e.target.closest('[data-cvrow]');
      if (!b) return;
      const list = this.cv[b.dataset.list];
      const i = Number(b.dataset.i);
      switch (b.dataset.cvrow) {
        case 'up':   if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]]; break;
        case 'down': if (i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]]; break;
        case 'delete': list.splice(i, 1); break;
        case 'add': list.push(b.dataset.list === 'links' ? { label: '', url: '' } : blankEntry(b.dataset.list)); break;
        default: return;
      }
      Editor.markDirty();
      this.render();
    };
    this.body.addEventListener('click', this.onBody);

    this.onEdit = e => {
      const el = e.target;
      const { field, list, i, part } = el.dataset;
      if (list && i !== undefined) this.cv[list][Number(i)][part] = el.value;
      else if (field) this.cv[field] = el.value;
      else return;
      Editor.markDirty();
      this.updateNote();
    };
    this.body.addEventListener('input', this.onEdit);

    this.render();
  },

  command(cmd) {
    if (cmd === 'add-experience') { this.cv.experience.push(blankEntry('experience')); Editor.markDirty(); return this.render(); }
    if (cmd === 'add-link') { this.cv.links.push({ label: '', url: '' }); Editor.markDirty(); return this.render(); }
    if (cmd === 'pdf') return this.exportPdf();
  },

  render() {
    const cv = this.cv;
    const fld = (label, value, attrs, tag = 'input') => tag === 'textarea'
      ? `<label class="fld"><span>${esc(label)}</span><textarea ${attrs} rows="3">${esc(value ?? '')}</textarea></label>`
      : `<label class="fld"><span>${esc(label)}</span><input value="${esc(value ?? '')}" ${attrs}></label>`;

    const listBlock = (key) => {
      const cfg = RESUME_LISTS[key];
      return `
        <section class="inv-block">
          <h3>${cfg.heading}</h3>
          ${cv[key].map((entry, i) => `
            <div class="cv-entry">
              <div class="inv-grid">
                ${cfg.fields.map(([part, label]) =>
                  fld(label, entry[part], `data-list="${key}" data-i="${i}" data-part="${part}"`)).join('')}
              </div>
              ${fld(cfg.detail, entry.detail, `data-list="${key}" data-i="${i}" data-part="detail"`, 'textarea')}
              <div class="inv-row-acts">
                <button class="icon-btn" data-cvrow="up" data-list="${key}" data-i="${i}" aria-label="Move ${cfg.heading} entry ${i + 1} up">↑</button>
                <button class="icon-btn" data-cvrow="down" data-list="${key}" data-i="${i}" aria-label="Move ${cfg.heading} entry ${i + 1} down">↓</button>
                <button class="icon-btn" data-cvrow="delete" data-list="${key}" data-i="${i}" aria-label="Delete ${cfg.heading} entry ${i + 1}">${icon('i-erase')}</button>
              </div>
            </div>`).join('')}
          <button class="btn btn-ghost btn-sm" data-cvrow="add" data-list="${key}">${icon('i-plus')} ${esc(cfg.add)}</button>
        </section>`;
    };

    this.body.innerHTML = `
      <section class="inv-block">
        <h3>Header</h3>
        <div class="inv-grid">
          ${fld('Full name', cv.name, 'data-field="name"')}
          ${fld('Headline', cv.headline, 'data-field="headline" placeholder="e.g. Frontend developer"')}
          ${fld('Email', cv.email, 'type="email" data-field="email"')}
          ${fld('Phone', cv.phone, 'data-field="phone"')}
          ${fld('Location', cv.location, 'data-field="location"')}
        </div>
      </section>

      <section class="inv-block">
        <h3>Summary</h3>
        ${fld('A few lines about you', cv.summary, 'data-field="summary"', 'textarea')}
      </section>

      ${listBlock('experience')}
      ${listBlock('education')}

      <section class="inv-block">
        <h3>Skills</h3>
        ${fld('Comma separated, or one per line', cv.skills, 'data-field="skills"', 'textarea')}
      </section>

      <section class="inv-block">
        <h3>Links</h3>
        ${cv.links.length ? cv.links.map((l, i) => `
          <div class="cv-link">
            ${fld('Label', l.label, `data-list="links" data-i="${i}" data-part="label"`)}
            ${fld('URL', l.url, `data-list="links" data-i="${i}" data-part="url" type="url"`)}
            <button class="icon-btn" data-cvrow="delete" data-list="links" data-i="${i}" aria-label="Delete link ${i + 1}">${icon('i-erase')}</button>
          </div>`).join('') : '<p class="tiny">No links yet.</p>'}
        <button class="btn btn-ghost btn-sm" data-cvrow="add" data-list="links">${icon('i-plus')} Add a link</button>
      </section>

      <p class="tiny">Exports as a plain single-column PDF — no columns, no photo, no skill
        ratings. That is what survives being pasted into an application form.</p>`;

    const sel = $('#cv-layout');
    if (sel) sel.value = RESUME_LAYOUTS[cv.layout] ? cv.layout : 'classic';
    this.updateNote();
  },

  updateNote() {
    const el = $('#cv-note');
    if (!el) return;
    const cv = this.cv;
    const filled = [cv.name, cv.headline, cv.email, cv.summary].filter(v => String(v).trim()).length;
    el.textContent = `${cv.experience.length} role${cv.experience.length === 1 ? '' : 's'} · ${filled}/4 header fields`;
  },

  async exportPdf() {
    try {
      toast('Building the PDF…');
      const name = ($('#editor-title').value || this.cv.name || 'Resume').replace(/\.[^.]+$/, '');
      const bytes = await resumeToPdf(this.cv);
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

  serialize() { return JSON.stringify(this.cv); },

  props() { return { roles: this.cv.experience.length }; },

  destroy() {
    $('#editor-tools')?.removeEventListener('click', this.onTool);
    $('#editor-tools')?.removeEventListener('change', this.onTool);
    this.body?.removeEventListener('click', this.onBody);
    this.body?.removeEventListener('input', this.onEdit);
  }
});

const blankEntry = key => key === 'education'
  ? { qualification: '', org: '', period: '', detail: '' }
  : { role: '', org: '', period: '', detail: '' };

function parseResume(raw) {
  const base = emptyResume();
  if (!raw) return base;
  try {
    const d = JSON.parse(raw);
    const list = (arr, key) => Array.isArray(arr) && arr.length
      ? arr.map(e => ({ ...blankEntry(key), ...e }))
      : base[key];
    return {
      ...base, ...d,
      layout: RESUME_LAYOUTS[d.layout] ? d.layout : 'classic',
      links: Array.isArray(d.links) ? d.links.map(l => ({ label: String(l?.label ?? ''), url: String(l?.url ?? '') })) : [],
      experience: list(d.experience, 'experience'),
      education: list(d.education, 'education')
    };
  } catch {
    return base;
  }
}

/* =========================================================
   Resume → PDF, A4 portrait, single column
   ========================================================= */
async function resumeToPdf(cv) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const body = await pdf.embedFont(StandardFonts.Helvetica);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const tight = cv.layout === 'compact';
  const W = 595, H = 842, M = tight ? 44 : 54;
  const ink = rgb(0.12, 0.10, 0.07);
  const quiet = rgb(0.42, 0.36, 0.28);
  const rule = rgb(0.80, 0.75, 0.66);
  const gap = tight ? 0.78 : 1;

  let page = pdf.addPage([W, H]);
  let y = H - M;
  const maxW = W - M * 2;
  PdfText.reset();
  const room = need => { if (y - need <= M) { page = pdf.addPage([W, H]); y = H - M; } };
  // Sanitised on the way in — see js/pdftext.js.
  const wrap = (s, font, size, max) => {
    const out = [];
    for (const para of PdfText.safe(s).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(next, size) > max && line) { out.push(line); line = w; }
        else line = next;
      }
      if (line || para === '') out.push(line);
    }
    return out;
  };
  const para = (s, size, font = body, color = ink, indent = 0) => {
    for (const l of wrap(s, font, size, maxW - indent)) {
      room(size + 6);
      page.drawText(l, { x: M + indent, y: y - size, size, font, color });
      y -= size * 1.4 * gap;
    }
  };
  const heading = label => {
    room(34);
    y -= 8 * gap;
    page.drawText(PdfText.safe(label).toUpperCase(), { x: M, y: y - 9, size: 9, font: bold, color: quiet });
    y -= 13;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: rule });
    y -= 12 * gap;
  };

  // Header
  if (cv.name) { para(cv.name, tight ? 22 : 26, bold); }
  if (cv.headline) { para(cv.headline, tight ? 11 : 12, italic, quiet); }
  const contact = [cv.email, cv.phone, cv.location].filter(Boolean).join('  ·  ');
  if (contact) para(contact, 9, body, quiet);
  if (cv.links?.length) {
    para(cv.links.map(l => l.label ? `${l.label}: ${l.url}` : l.url).filter(Boolean).join('  ·  '), 9, body, quiet);
  }

  if (String(cv.summary || '').trim()) { heading('Summary'); para(cv.summary, 10); }

  const listOut = (key, cfg) => {
    const entries = (cv[key] || []).filter(e => Object.values(e).some(v => String(v).trim()));
    if (!entries.length) return;
    heading(cfg.heading);
    for (const e of entries) {
      room(46);
      const lead = key === 'education' ? e.qualification : e.role;
      if (lead) {
        page.drawText(PdfText.safe(lead), { x: M, y: y - 11, size: 11, font: bold, color: ink });
      }
      if (e.period) {
        const per = PdfText.safe(e.period);
        const w = body.widthOfTextAtSize(per, 9);
        page.drawText(per, { x: W - M - w, y: y - 10, size: 9, font: body, color: quiet });
      }
      y -= 15 * gap;
      if (e.org) { para(e.org, 10, italic, quiet); }
      if (String(e.detail || '').trim()) {
        for (const line of String(e.detail).split('\n').filter(Boolean)) {
          const lines = wrap(line, body, 10, maxW - 14);
          lines.forEach((l, n) => {
            room(18);
            if (n === 0) page.drawCircle({ x: M + 3, y: y - 5, size: 1.7, color: quiet });
            page.drawText(l, { x: M + 14, y: y - 10, size: 10, font: body, color: ink });
            y -= 14 * gap;
          });
        }
      }
      y -= 6 * gap;
    }
  };
  listOut('experience', RESUME_LISTS.experience);
  listOut('education', RESUME_LISTS.education);

  if (String(cv.skills || '').trim()) { heading('Skills'); para(cv.skills, 10); }

  PdfText.warnIfDropped();
  return pdf.save();
}
