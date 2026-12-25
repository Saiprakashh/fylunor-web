/* Fylunor — Tools, Edit document: start from a file there already is.
 *
 * Create gives an empty page. This asks which document, and takes nearly
 * anything: one kept here, or a Word file, a PDF, text or a photo of a page
 * from the phone. What comes in is turned into a document, opened straight
 * away, and says at the top what did not come across. THE FILE ITSELF IS
 * ALWAYS KEPT, unchanged, beside the copy.
 */
const DocEdit = {
  docs() { return State.files.filter(f => f.kind === 'doc' && !f.vault && !f.kept && !f.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt); },
  pages() { return State.files.filter(f => (f.kind === 'pdf' || f.kind === 'scan') && !f.vault && !f.kept && !f.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt); },

  start() {
    const docs = this.docs(), pages = this.pages(), many = docs.length + pages.length > 6;
    const row = (f, what) => `<button type="button" class="rec" data-id="${f.id}" data-what="${what}" data-name="${esc(f.name.toLowerCase())}">
      <span class="glyph">${icon(what === 'doc' ? 'i-doc' : f.kind === 'scan' ? 'i-scan' : 'i-pdf')}</span>
      <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc([f.edited, what === 'doc' ? this.about(f) : f.kind === 'scan' ? 'Scan' : 'PDF'].filter(Boolean).join(' · '))}</span></span>
      <span class="go">${icon('i-chev')}</span></button>`;
    Sheet.open(`
      <h2 id="sheet-title">Edit which document?</h2>
      <p class="sheet-sub">Word, PDF, OpenDocument, RTF, text, Markdown, web page or a photo of a page. The original is kept.</p>
      <button type="button" class="btn btn-primary" id="de-phone" style="width:100%;margin-top:var(--s4)">${icon('i-import')}Open from this device</button>
      ${many ? `<div class="search" style="margin-top:var(--s4)">${icon('i-search')}<input id="de-find" type="text" placeholder="Search your documents" aria-label="Search your documents" autocomplete="off"></div>` : ''}
      <div class="de-list" id="de-list">
        ${docs.length ? `<p class="dp-label">Your documents</p>${docs.slice(0, 40).map(f => row(f, 'doc')).join('')}` : ''}
        ${pages.length ? `<p class="dp-label">Turn a PDF or a scan into a document</p>${pages.slice(0, 30).map(f => row(f, 'pdf')).join('')}` : ''}
        ${docs.length || pages.length ? '' : '<p class="tiny" style="margin-top:var(--s4)">Nothing is kept here yet. Open a file from this device, or start a new page.</p>'}
        <p class="tiny" id="de-none" hidden>No document has that name.</p>
      </div>
      <button type="button" class="btn btn-ghost" id="de-new" style="width:100%;margin-top:var(--s4)">Start with an empty page</button>`);
    $('#de-phone').addEventListener('click', () => this.fromPhone());
    $('#de-new').addEventListener('click', () => { Sheet.close(); Editor.open('doc'); });
    $('#de-list').addEventListener('click', e => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      Sheet.close();
      if (b.dataset.what === 'doc') Editor.open('doc', b.dataset.id); else this.fromStored(b.dataset.id);
    });
    $('#de-find')?.addEventListener('input', e => {
      const q = e.target.value.trim().toLowerCase();
      let n = 0;
      for (const b of $$('#de-list [data-id]')) { b.hidden = !b.dataset.name.includes(q); n += !b.hidden; }
      for (const l of $$('#de-list .dp-label')) { let any = false; for (let s = l.nextElementSibling; s && s.matches('[data-id]'); s = s.nextElementSibling) any ||= !s.hidden; l.hidden = !any; }
      $('#de-none').hidden = n > 0;
    });
  },
  about(f) { const n = f.props?.words; return n ? `${n.toLocaleString()} ${n === 1 ? 'word' : 'words'}` : ''; },

  /* ---------- from the phone ---------- */
  async fromPhone() {
    const f = await pickFile('*/*');
    if (!f) return;
    if (Sheet.isOpen) Sheet.close();
    return this.take(f);
  },

  /** One file, whatever it is, opened as a document. */
  async take(f) {
    if (!f.size) return toast('That file is empty');
    const ext = Formats.ext(f.name), kind = kindFromName(f.name);
    if (ext === 'pdf' || f.type === 'application/pdf') {
      const rec = await Storage.save({ name: f.name, kind: 'pdf', bucket: 'recent' }, f);
      await Workspace.reload(); App.refresh();
      return this.fromStored(rec.id);
    }
    if (kind === 'image' || /^image\//.test(f.type)) {
      const rec = await Storage.save({ name: f.name, kind: 'image', bucket: 'recent' }, f);
      await Workspace.reload(); App.refresh();
      toast('Reading the words in that picture');
      return OcrFlow.runOnFile(rec.id);
    }
    if (Formats.READABLE[ext] !== 'doc') return openAny('', f);         // not a document: the editor that suits it
    this.busy('Opening', f.name);
    const here = OpenFile.alive = Sheet.still();
    let out;
    try { out = await Formats.read(f); }
    catch (err) {
      if (!await here.settled()) return toast(OpenFile.STOP.message);
      await Storage.save({ name: f.name, kind: 'doc', bucket: 'recent', props: { preservedOriginal: true, format: ext, why: err.message || '' } }, f);
      await Workspace.reload(); App.refresh();
      return Sheets.imported([{ name: f.name, note: err.message || 'It could not be read, so it was kept as it is.' }], 1);
    }
    if (!await here.settled()) return toast(OpenFile.STOP.message);
    const copy = await Storage.save({ name: f.name.replace(/\.[^.]+$/, ''), kind: 'doc', bucket: 'recent', props: out.page ? { page: out.page } : {} }, out.content);
    const kept = await Storage.save({ name: f.name, kind: 'doc', bucket: 'recent', props: { preservedOriginal: true, convertedTo: copy.id, format: ext } }, f);
    return this.show(copy, out.note, kept);
  },

  /* ---------- a PDF ---------- */
  async fromStored(id) {
    const rec = await Storage.get(id);
    if (!rec) return toast('File not found');
    const bytes = new Uint8Array(await Storage.bytes(id));
    let password;
    if (PdfSec.isEncrypted(bytes)) {
      password = await Dialog.ask({ title: 'This PDF is locked', message: 'Type its password to make a document from it. The PDF stays locked.', type: 'password', placeholder: 'Password', ok: 'Open' });
      if (!password) return;
    }
    this.busy('Reading the PDF', rec.name);
    const here = Sheet.still();
    let out;
    try { out = await DocFromPdf.read(bytes, { password, onProgress: (i, n) => { const o = $('#de-said'); if (o && n > 1) o.textContent = `Page ${i} of ${n}`; } }); }
    catch (err) {
      console.warn(err);
      if (!here()) return;
      Sheet.close();
      return toast(/password/i.test(`${err?.name}${err?.message}`) ? 'That password did not open the PDF' : 'That PDF could not be read');
    }
    if (!await here.settled()) return;       // closed while it was being read: nothing is made
    if (out.scanned) {
      if (password) { Sheet.close(); return toast('These pages are pictures. Take the password off first, then try again'); }
      toast('These pages are pictures, so their words are read first');
      return OcrFlow.runOnFile(id);
    }
    const copy = await Storage.save({ name: rec.name.replace(/\.pdf$/i, ''), kind: 'doc', bucket: 'recent', folderId: rec.folderId || null, props: { page: out.page } }, out.content);
    return this.show(copy, out.note, rec);
  },

  /** For work in steps: shows each one, and says false once the pop-up was closed, when the rest is left out. */
  steps() {
    let here = null;
    return { show: (title, name) => { if (here && !here()) return false; DocEdit.busy(title, name); here = Sheet.still(); return true; }, open: () => Boolean(here?.()), end: () => { if (here?.()) Sheet.close(); } };
  },
  busy(title, name) {
    Sheet.open(`<h2 id="sheet-title">${esc(title)}</h2><p class="sheet-sub">${esc(name)}</p><p class="tiny" id="de-said" aria-live="polite" style="margin-top:var(--s4)">One moment</p>`);
  },

  async show(copy, note, original) {
    await Workspace.reload(); App.refresh();
    if (Sheet.isOpen) Sheet.close();
    await Editor.open('doc', copy.id);
    if (Editor.rec?.id === copy.id) this.tell(note, original);
  },

  /** What did not come across, said above the page until it is closed. */
  tell(note, original) {
    const page = $('#editor-body .doc-page');
    if (!page || !note) return;
    page.insertAdjacentHTML('afterbegin', `<div class="doc-told" role="status"><p>${esc(note)} Your original is kept.</p>
      <div>${original?.kind === 'pdf' ? '<button type="button" class="fl-link" data-told="see">See the original</button>' : ''}<button type="button" class="fl-link" data-told="ok">Got it</button></div></div>`);
    page.firstElementChild.addEventListener('click', e => {
      const b = e.target.closest('[data-told]');
      if (!b) return;
      if (b.dataset.told === 'see') return Editor.open('pdf', original.id);
      page.querySelector('.doc-told').remove();
    });
  },

  /* ---------- where someone was ----------
     Kept beside the documents rather than in them: moving about is not a change. */
  KEY: 'fylunor.doc-places',
  places() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch { return {}; } },
  keepPlace(ed, rec) {
    if (!rec?.id || rec.vault || !ed.el?.isConnected) return;
    const kids = [...ed.el.children], at = ed.range && kids.findIndex(k => k.contains(ed.range.startContainer)), all = this.places();
    delete all[rec.id];
    if (at > 7) all[rec.id] = [at, kids.length, Date.now()];
    const last = Object.entries(all).sort((a, b) => b[1][2] - a[1][2]).slice(0, 60);
    try { localStorage.setItem(this.KEY, JSON.stringify(Object.fromEntries(last))); } catch { /* no room: only a convenience */ }
  },
  offerPlace(ed, rec) {
    const p = rec?.id && !rec.vault && this.places()[rec.id], n = p && ed.el.children[p[0]];
    if (!n || Math.abs(ed.el.children.length - p[1]) > 4) return;
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'doc-resume'; chip.innerHTML = `${icon('i-down')}Continue where you left off`;
    chip.addEventListener('click', () => { chip.remove(); if (!n.isConnected) return; ed.el.inputMode = 'none'; ed.caretIn(n.querySelector('li,td,p') || n, true); n.scrollIntoView({ block: 'center' }); });
    $('#editor-body .doc-status').before(chip);
    setTimeout(() => chip.remove(), 12000);
  }
};
