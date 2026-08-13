/* Fylunor — UI flows for OCR, conversion, compression, password protection and
   duplicate detection. */

/* =========================================================
   Duplicates — byte-identical files, not similarly named ones
   ========================================================= */
const DuplicateFlow = {
  groups: [],
  keep: 'oldest',        // which copy of each set survives

  /* The survivor, and the ones proposed for the trash. Files arrive oldest
     first, so "newest" is simply the other end — but the split lives here in
     one place because two screens and the delete both have to agree on it. */
  split(group) {
    const files = group.files;
    return this.keep === 'newest'
      ? { survivor: files[files.length - 1], doomed: files.slice(0, -1) }
      : { survivor: files[0], doomed: files.slice(1) };
  },

  async run() {
    Sheet.open(`
      <h2 id="sheet-title">Looking for duplicates</h2>
      <p class="sheet-sub" id="dupe-status">Comparing your files…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="dupe-bar" style="width:6%"></i></div>`);

    try {
      this.groups = await Storage.findDuplicates((done, total) => {
        const pct = total ? Math.round((done / total) * 100) : 100;
        const bar = $('#dupe-bar'), status = $('#dupe-status');
        if (bar) bar.style.width = `${Math.max(6, pct)}%`;
        if (status) status.textContent = `Comparing ${done} of ${total} possible matches…`;
      });
    } catch (err) {
      console.error('Duplicate scan failed', err);
      return Sheet.open(`
        <h2 id="sheet-title">Could not finish the scan</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong reading your files.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    this.render();
  },

  render() {
    if (!this.groups.length) {
      return Sheet.open(`
        <h2 id="sheet-title">No duplicates</h2>
        <p class="sheet-sub">Every file in your workspace has different contents.
          Files only count as duplicates when they are byte-for-byte identical, so
          two versions of the same document are left alone.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const extra = this.groups.reduce((n, g) => n + (g.files.length - 1), 0);
    const reclaim = this.groups.reduce((n, g) => n + g.size * (g.files.length - 1), 0);

    Sheet.open(`
      <h2 id="sheet-title">${this.groups.length} set${this.groups.length === 1 ? '' : 's'} of duplicates</h2>
      <p class="sheet-sub">${extra} extra cop${extra === 1 ? 'y' : 'ies'} · ${humanSize(reclaim)} to reclaim.</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Which copy to keep</div>
            <div class="d">${this.keep === 'newest' ? 'The most recently created copy survives' : 'The original — the first one created — survives'}</div></div>
          <div class="seg">
            <button class="${this.keep === 'oldest' ? 'on' : ''}" data-act="dupe-keep" data-v="oldest">Oldest</button>
            <button class="${this.keep === 'newest' ? 'on' : ''}" data-act="dupe-keep" data-v="newest">Newest</button>
          </div>
        </div>
      </div>

      <div class="section" style="margin-top:var(--s4)">
        ${this.groups.map((g, i) => {
          const { survivor } = this.split(g);
          return `
          <div class="dupe-group">
            <div class="dupe-head">
              <span class="t">${g.files.length} identical files · ${humanSize(g.size)} each</span>
              <button class="btn btn-ghost btn-sm" data-act="dupe-trash" data-id="${i}">Clean this set</button>
            </div>
            ${g.files.map(f => `
              <div class="dupe-file">
                <span class="glyph">${icon('i-doc')}</span>
                <span class="rec-body">
                  <span class="t">${esc(f.name)}</span>
                  <span class="d">${f.id === survivor.id ? 'Kept' : 'Would move to trash'} · ${esc(relativeTime(f.createdAt))}</span>
                </span>
              </div>`).join('')}
          </div>`;
        }).join('')}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-danger" data-act="dupe-trash-all">Clean every set</button>
        <button class="btn btn-quiet" data-act="close-sheet">Leave them alone</button>
      </div>`);
  },

  /* Nothing here erases anything — the extra copies go to the trash, where they
     can be restored like any other deletion. */
  async trashGroup(index) {
    const group = this.groups[index];
    if (!group) return;
    const ids = this.split(group).doomed.map(f => f.id);
    const n = await Storage.trashMany(ids);
    this.groups.splice(index, 1);
    await Workspace.reload();
    App.refresh();
    toast(`${n} cop${n === 1 ? 'y' : 'ies'} moved to the trash`);
    this.render();
  },

  async trashAll() {
    const ids = this.groups.flatMap(g => this.split(g).doomed.map(f => f.id));
    const yes = await Dialog.confirm({
      title: `Move ${ids.length} duplicate${ids.length === 1 ? '' : 's'} to the trash?`,
      message: `The ${this.keep} file in each set stays. You can restore anything from Files → Trash for ${TRASH_DAYS} days.`,
      ok: 'Move to trash', danger: true
    });
    if (!yes) return this.render();
    const n = await Storage.trashMany(ids);
    this.groups = [];
    await Workspace.reload();
    App.refresh();
    Sheet.close();
    toast(`${n} duplicate${n === 1 ? '' : 's'} moved to the trash`);
  }
};

/* =========================================================
   OCR
   ========================================================= */
const OcrFlow = {
  cancelled: false,

  /** Run OCR over a stored file (scan, image, or a PDF built from images). */
  async runOnFile(id) {
    const rec = await Storage.get(id);
    if (!rec) return toast('File not found');

    const pages = await this.pagesFor(rec);
    if (!pages.length) return toast('Nothing in that file to read');
    return this.run(pages, rec);
  },

  /** Turn a stored record into a list of image blobs OCR can read. */
  async pagesFor(rec) {
    if (rec.kind === 'image') {
      const blob = await Storage.blob(rec.id, 'image/png');
      return blob ? [blob] : [];
    }
    // Scans keep their page images as auxiliary blobs — see scan.js afterSave.
    const pages = await Storage.auxBlobs(rec.id, 'page');
    if (pages.length) return pages;

    if (rec.kind === 'pdf' || rec.kind === 'scan') {
      const bytes = await Storage.bytes(rec.id);
      if (!bytes) return [];
      if (PdfSec.isEncrypted(new Uint8Array(bytes))) {
        toast('Unlock this PDF before reading it');
        return [];
      }
      this.render({ stage: 'Rendering pages', progress: 0, page: 1, pages: 1 });
      return PdfView.rasterise(bytes, { onProgress: p => this.render(p) });
    }
    return [];
  },

  async run(pages, rec = null) {
    this.cancelled = false;

    /* Free reads the first few pages rather than refusing the document. The
       count that was skipped is reported with the result, so a short answer is
       never mistaken for the whole thing. */
    const cap = State.limit('ocrPages');
    this.skipped = Math.max(0, pages.length - cap);
    if (this.skipped) pages = pages.slice(0, cap);

    this.render({ stage: 'Starting', progress: 0, page: 1, pages: pages.length });

    try {
      const results = [];
      for (const [i, blob] of pages.entries()) {
        if (this.cancelled) return;
        const r = await OCR.recognize(blob, p =>
          this.render({ ...p, page: i + 1, pages: pages.length }));
        results.push({ blob, ocr: r });
      }
      if (this.cancelled) return;

      const text = results.map(r => r.ocr.text).join('\n\n').trim();
      const confidence = Math.round(results.reduce((a, r) => a + r.ocr.confidence, 0) / results.length);

      if (rec) await Storage.patch(rec.id, { props: {
        ...(rec.props || {}), ocrText: text, ocrConfidence: confidence,
        /* Keep the words, not just the joined text: without them a review
           has nothing to mark up and corrections would start from scratch. */
        ocrPages: results.map(r => r.ocr)
      } });
      this.results = results;
      this.rec = rec;
      this.renderDone(text, confidence, results.length);
      await Workspace.reload();
      App.refresh();
    } catch (err) {
      console.error(err);
      Sheet.open(`
        <h2 id="sheet-title">OCR failed</h2>
        <p class="sheet-sub">${esc(err.message || 'The OCR engine could not start.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
  },

  render({ stage, progress, page, pages }) {
    const pct = Math.round((progress || 0) * 100);
    Sheet.open(`
      <h2 id="sheet-title">Reading text</h2>
      <p class="sheet-sub">${pages > 1 ? `Page ${page} of ${pages} · ` : ''}${esc(stage || 'Working')}</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:${pct}%"></i></div>
      <p class="tiny" style="margin-top:var(--s3)">The OCR engine is about 6 MB and downloads once, then works offline.</p>
      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="ocr-cancel">Cancel</button>`);
  },

  renderDone(text, confidence, pageCount) {
    const preview = text ? esc(text.slice(0, 1200)) + (text.length > 1200 ? '…' : '') : '';
    Sheet.open(`
      <h2 id="sheet-title">${text ? 'Text extracted' : 'No text found'}</h2>
      <p class="sheet-sub">${pageCount} page${pageCount === 1 ? '' : 's'} · ${text.split(/\s+/).filter(Boolean).length} words · ${confidence}% confidence</p>
      ${this.skipped ? `
        <button class="rec" data-tone="warn" data-act="upgrade" data-id="ocr-long" style="margin-top:var(--s4)">
          <span class="glyph">${icon('i-sparkle')}</span>
          <span class="rec-body">
            <span class="t">${this.skipped} more page${this.skipped === 1 ? '' : 's'} not read</span>
            <span class="d">Free reads the first ${State.limit('ocrPages')}. Pro reads the whole document.</span>
          </span>
          <span class="go">${icon('i-chev')}</span>
        </button>` : ''}
      ${text ? `<pre class="ocr-preview">${preview}</pre>` : `
        <p class="tiny" style="margin-top:var(--s4)">The image may be too blurry, too dark, or contain handwriting. Try rescanning in better light, or use the B&amp;W scan mode.</p>`}
      ${text ? `
      <div class="create-grid" style="margin-top:var(--s5)">
        <button class="create-item" data-act="ocr-review"><span class="glyph">${icon('i-ocr')}</span><span>Review and correct</span></button>
        <button class="create-item" data-act="ocr-save-doc"><span class="glyph">${icon('i-doc')}</span><span>Save as document</span></button>
        <button class="create-item" data-act="ocr-searchable"><span class="glyph">${icon('i-pdf')}</span><span>Searchable PDF</span></button>
        <button class="create-item" data-act="ocr-copy"><span class="glyph">${icon('i-organise')}</span><span>Copy text</span></button>
      </div>
      ${(() => {
        /* Say up front how many words are doubtful. "94% confident" sounds fine
           and can still mean forty wrong words on a page. */
        const low = (this.results || []).reduce((n, r) =>
          n + (r.ocr.words || []).filter(w => w.confidence < ReviewFlow.LOW).length, 0);
        return low ? `<p class="tiny" style="margin-top:var(--s3)">
          ${low} word${low === 1 ? '' : 's'} came out uncertain — worth a look before you rely on this.</p>` : '';
      })()}` : ''}
      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  },

  get text() { return (this.results || []).map(r => r.ocr.text).join('\n\n').trim(); },

  async saveAsDocument() {
    const text = this.text;
    if (!text) return;
    const name = (this.rec?.name || 'Scan').replace(/\.[^.]+$/, '') + ' — text';
    const html = text.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    const saved = await Storage.save({ name, kind: 'doc', bucket: 'recent' }, html);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast('Saved as a document');
    Editor.open('doc', saved.id);
  },

  async saveSearchablePdf() {
    if (!this.results?.length) return;
    toast('Building searchable PDF…');
    const pdf = await OCR.searchablePdf(this.results);
    const name = (this.rec?.name || 'Scan').replace(/\.[^.]+$/, '') + ' (searchable).pdf';
    await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, pdf);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast('Searchable PDF saved — text is selectable and findable');
  },

  async copyText() {
    try { await navigator.clipboard.writeText(this.text); toast('Copied'); }
    catch { toast('Clipboard access was declined'); }
  }
};

/* =========================================================
   Password protection
   ========================================================= */
const ProtectFlow = {
  bytes: null,
  rec: null,

  async start(bytes, rec) {
    this.bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    this.rec = rec;
    if (PdfSec.isEncrypted(this.bytes)) return this.unlockSheet();
    this.protectSheet();
  },

  protectSheet() {
    Sheet.open(`
      <h2 id="sheet-title">Protect with a password</h2>
      <p class="sheet-sub">AES-256 encryption, applied on this device. The file is never uploaded.</p>

      <label class="form-field"><span>Password to open the document</span>
        <input id="pw-1" type="password" autocomplete="new-password" placeholder="Choose a strong password">
      </label>
      <div class="pw-meter" id="pw-meter"><i></i><i></i><i></i><i></i></div>
      <div class="tiny" id="pw-label">Enter a password</div>

      <label class="form-field"><span>Confirm password</span>
        <input id="pw-2" type="password" autocomplete="new-password" placeholder="Type it again">
      </label>

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Also restrict</h2></div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          <div class="opt-row">
            <div style="flex:1"><div class="t">Printing</div></div>
            <div class="seg">
              <button class="on" data-act="pw-print" data-v="full">Allow</button>
              <button data-act="pw-print" data-v="low">Low-res</button>
              <button data-act="pw-print" data-v="none">Block</button>
            </div>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Editing</div></div>
            <div class="seg">
              <button class="on" data-act="pw-modify" data-v="all">Allow</button>
              <button data-act="pw-modify" data-v="annotate">Comments</button>
              <button data-act="pw-modify" data-v="none">Block</button>
            </div>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Copying text</div><div class="d">Also affects screen readers</div></div>
            <button class="switch on" id="pw-extract" data-act="pw-toggle-extract"><i></i></button>
          </div>
        </div>
      </div>

      <p class="tiny" style="margin-top:var(--s4)">Fylunor cannot recover this password. If you lose it, the file cannot be opened.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="pw-apply">Protect the PDF</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);

    this.perms = { print: 'full', modify: 'all', extract: true };
    $('#pw-1')?.addEventListener('input', e => this.meter(e.target.value));
  },

  meter(pw) {
    const s = passwordStrength(pw);
    $$('#pw-meter i').forEach((bar, i) => {
      bar.dataset.on = i < s.score ? 'true' : 'false';
      bar.dataset.tone = s.tone;
    });
    const label = $('#pw-label');
    if (label) label.textContent = s.label;
  },

  setPerm(key, value) {
    this.perms[key] = value;
    $$(`[data-act="pw-${key}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === value));
  },

  async apply() {
    const pw = $('#pw-1')?.value || '';
    const confirm = $('#pw-2')?.value || '';
    if (!pw) return toast('Choose a password first');
    if (pw !== confirm) return toast('The passwords do not match');
    if (passwordStrength(pw).score < 2) {
      const go = await Dialog.confirm({
        title: 'That password is weak',
        message: 'A short or simple password is quick to guess. Protect it anyway?',
        ok: 'Use it anyway'
      });
      if (!go) return this.protectSheet();
    }

    toast('Encrypting…');
    try {
      const out = await PdfSec.protect(this.bytes, pw, null, this.perms);
      const name = (this.rec?.name || 'Document').replace(/\.pdf$/i, '') + ' (protected).pdf';
      await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, out);
      Sheet.close();
      await Workspace.reload();
      App.refresh();
      toast('Protected and saved as a new file');
    } catch (err) {
      toast('Could not protect: ' + err.message);
    }
  },

  unlockSheet(error) {
    Sheet.open(`
      <h2 id="sheet-title">This PDF is protected</h2>
      <p class="sheet-sub">Enter its password to remove the protection.</p>
      ${error ? `<div class="rec" data-tone="danger" style="margin-top:var(--s4)">
        <span class="glyph">${icon('i-warn')}</span>
        <span class="rec-body"><span class="t">${esc(error)}</span></span>
      </div>` : ''}
      <label class="form-field"><span>Password</span>
        <input id="pw-unlock" type="password" autocomplete="current-password" placeholder="Password">
      </label>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="pw-unlock">Unlock</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
    setTimeout(() => $('#pw-unlock')?.focus(), 60);
  },

  async unlock() {
    const pw = $('#pw-unlock')?.value || '';
    if (!pw) return toast('Enter the password');
    toast('Unlocking…');
    try {
      const out = await PdfSec.unlock(this.bytes, pw);
      const name = (this.rec?.name || 'Document').replace(/\.pdf$/i, '').replace(/ \(protected\)$/, '') + ' (unlocked).pdf';
      await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, out);
      Sheet.close();
      await Workspace.reload();
      App.refresh();
      toast('Unlocked and saved as a new file');
    } catch (err) {
      this.unlockSheet(err.message);
    }
  }
};

/* =========================================================
   Convert — every entry here runs on an engine already in the app.
   Nothing is listed that cannot actually complete.
   ========================================================= */
const ConvertFlow = {
  open() {
    Sheet.open(`
      <h2 id="sheet-title">Convert</h2>
      <p class="sheet-sub">Runs on this device. Nothing is uploaded.</p>
      <div class="create-grid" style="margin-top:var(--s5)">
        ${CONVERSIONS.map((c, i) => `
          <button class="create-item" style="animation-delay:${i * 22}ms" data-act="convert-run" data-id="${c.id}">
            <span class="glyph">${icon(c.icon)}</span><span>${esc(c.label)}</span>
          </button>`).join('')}
      </div>
      <p class="tiny" style="margin-top:var(--s5)">
        Converted files are saved as new files — the original is never replaced.
      </p>`);
  },

  async run(id) {
    const c = CONVERSIONS.find(x => x.id === id);
    if (!c) return;
    Sheet.close();
    try { await this[c.handler](); }
    catch (err) { toast(err.message || 'Conversion failed'); }
  },

  /* ---- images → one PDF ---- */
  async imagesToPdf() {
    const files = await pickFile('image/*', true);
    if (!files?.length) return;
    toast(`Building a ${files.length}-page PDF…`);
    const pdf = await PdfOps.fromImages(files);
    await Storage.save({ name: `Converted — ${files.length} image${files.length === 1 ? '' : 's'}.pdf`, kind: 'pdf', bucket: 'recent' }, pdf);
    await this.done('PDF created');
  },

  /* ---- PDF → one image per page ---- */
  async pdfToImages() {
    const rec = await this.pickStored(f => f.kind === 'pdf' || f.kind === 'scan', 'Which PDF?');
    if (!rec) return;
    const bytes = await Storage.bytes(rec.id);
    if (PdfSec.isEncrypted(new Uint8Array(bytes))) return toast('Unlock this PDF first');
    OcrFlow.render({ stage: 'Rendering pages', progress: 0, page: 1, pages: 1 });
    const pages = await PdfView.rasterise(bytes, { onProgress: p => OcrFlow.render(p) });
    const base = rec.name.replace(/\.pdf$/i, '');
    for (const [i, blob] of pages.entries()) {
      await Storage.save({ name: `${base} — page ${i + 1}.jpg`, kind: 'image', bucket: 'recent' }, blob);
    }
    await this.done(`${pages.length} image${pages.length === 1 ? '' : 's'} saved`);
  },

  /* ---- PDF → editable document (text layer, else OCR) ---- */
  async pdfToText() {
    const rec = await this.pickStored(f => f.kind === 'pdf' || f.kind === 'scan', 'Which PDF?');
    if (!rec) return;
    const bytes = await Storage.bytes(rec.id);
    if (PdfSec.isEncrypted(new Uint8Array(bytes))) return toast('Unlock this PDF first');

    let text = '';
    try { text = await PdfView.extractText(bytes); } catch { /* fall through to OCR */ }
    if (text.trim().length > 20) {
      const html = text.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
      const saved = await Storage.save({ name: `${rec.name.replace(/\.pdf$/i, '')} — text`, kind: 'doc', bucket: 'recent' }, html);
      await this.done('Document created');
      return Editor.open('doc', saved.id);
    }
    // No text layer — it's a scan, so read it
    toast('No text layer — reading the pages instead');
    return OcrFlow.runOnFile(rec.id);
  },

  /* ---- image → another image format ---- */
  async imageFormat() {
    const rec = await this.pickStored(f => f.kind === 'image', 'Which image?');
    if (rec) return Editor.open('image', rec.id);
    const file = await pickFile('image/*');
    if (!file) return;
    const saved = await Storage.save({ name: file.name, kind: 'image', bucket: 'recent' }, file);
    await Workspace.reload();
    Editor.open('image', saved.id);
  },

  /* ---- CSV → spreadsheet ---- */
  async csvToSheet() {
    const file = await pickFile('.csv,text/csv,text/plain');
    if (!file) return;
    const saved = await Storage.save(
      { name: file.name.replace(/\.csv$/i, ''), kind: 'sheet', bucket: 'recent' }, await file.text());
    await this.done('Spreadsheet created');
    Editor.open('sheet', saved.id);
  },

  /* ---- spreadsheet → CSV on disk ---- */
  async sheetToCsv() {
    const rec = await this.pickStored(f => f.kind === 'sheet', 'Which spreadsheet?');
    if (!rec) return;
    const csv = await Storage.text(rec.id);
    downloadBlob(new Blob([csv], { type: 'text/csv' }), `${rec.name.replace(/\.csv$/i, '')}.csv`);
    toast('CSV downloaded');
  },

  /* ---- shared helpers ---- */
  pickStored(filter, title) {
    const list = State.files.filter(filter);
    if (!list.length) { toast('No matching files yet'); return Promise.resolve(null); }
    return new Promise(resolve => {
      Sheet.open(`
        <h2 id="sheet-title">${esc(title)}</h2>
        <div class="section" style="margin-top:var(--s4)">
          ${list.map(f => `
            <button class="rec" data-pick="${f.id}">
              <span class="glyph">${icon(f.kind === 'sheet' ? 'i-sheet' : f.kind === 'image' ? 'i-image' : 'i-pdf')}</span>
              <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.edited)} · ${humanSize(f.size)}</span></span>
              <span class="go">${icon('i-chev')}</span>
            </button>`).join('')}
        </div>`);
      $('#sheet-content').addEventListener('click', async e => {
        const b = e.target.closest('[data-pick]');
        if (!b) return;
        Sheet.close();
        resolve(await Storage.get(b.dataset.pick));
      }, { once: true });
    });
  },

  async done(message) {
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(message);
  }
};

const CONVERSIONS = [
  { id: 'img-pdf',   label: 'Images to PDF',    icon: 'i-pdf',     handler: 'imagesToPdf' },
  { id: 'pdf-img',   label: 'PDF to images',    icon: 'i-image',   handler: 'pdfToImages' },
  { id: 'pdf-text',  label: 'PDF to document',  icon: 'i-doc',     handler: 'pdfToText' },
  { id: 'img-fmt',   label: 'Change image format', icon: 'i-convert', handler: 'imageFormat' },
  { id: 'csv-sheet', label: 'CSV to spreadsheet', icon: 'i-sheet', handler: 'csvToSheet' },
  { id: 'sheet-csv', label: 'Spreadsheet to CSV', icon: 'i-csv',   handler: 'sheetToCsv' }
];

/* =========================================================
   Compression
   ========================================================= */
const CompressFlow = {
  bytes: null,
  rec: null,
  info: null,
  preset: 'balanced',
  target: 1024 * 1024,   // only read when preset === 'target'
  result: null,

  async start(bytes, rec) {
    this.bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    this.rec = rec;
    this.result = null;

    if (PdfSec.isEncrypted(this.bytes)) return toast('Unlock this PDF before compressing it');

    Sheet.open(`
      <h2 id="sheet-title">Compress PDF</h2>
      <p class="sheet-sub">Looking at the file…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    try {
      this.info = await PdfCompress.analyse(this.bytes);
    } catch (err) {
      return Sheet.open(`
        <h2 id="sheet-title">Could not read that PDF</h2>
        <p class="sheet-sub">${esc(err.message || 'The file may be damaged.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    // Photo-heavy files gain nothing from a lossless pass; text files gain a lot
    this.preset = this.info.photographic || this.info.images > 0 ? 'balanced' : 'lossless';
    this.render();
  },

  render() {
    const i = this.info;
    const suited = id => {
      if (id === 'lossless') return i.alreadyObjStm ? 'Already restructured — little to gain' : 'Recommended for text documents';
      return i.images ? 'Recommended for scans and photos' : 'Will turn live text into pixels';
    };

    Sheet.open(`
      <h2 id="sheet-title">Compress PDF</h2>
      <p class="sheet-sub">${humanSize(i.size)} · ${i.pages} page${i.pages === 1 ? '' : 's'} · ${i.images ? `${i.images} image${i.images === 1 ? '' : 's'}` : 'no images'}${i.hasTextLayer ? ' · has text' : ''}</p>

      <div class="section" style="margin-top:var(--s5)">
        ${COMPRESS_PRESETS.map(p => `
          <button class="rec ${p.id === this.preset ? 'on' : ''}" data-act="cmp-preset" data-id="${p.id}">
            <span class="glyph">${icon(p.id === 'lossless' ? 'i-shield' : 'i-compress')}</span>
            <span class="rec-body">
              <span class="t">${p.label}</span>
              <span class="d">${esc(p.hint)}</span>
              <span class="d" style="color:var(--accent)">${esc(suited(p.id))}</span>
            </span>
          </button>`).join('')}

        <button class="rec ${this.preset === 'target' ? 'on' : ''}" data-act="cmp-preset" data-id="target">
          <span class="glyph">${icon('i-compress')}</span>
          <span class="rec-body">
            <span class="t">Fit a size limit${State.isPro ? '' : ' <span class="chip" data-tone="pro">PRO</span>'}</span>
            <span class="d">Name a maximum size. Fylunor finds the best quality that stays under it.</span>
            <span class="d" style="color:var(--accent)">For upload forms and attachment limits</span>
          </span>
        </button>
      </div>

      <div id="cmp-target" ${this.preset === 'target' ? '' : 'hidden'} style="margin-top:var(--s4)">
        <div class="hscroll">
          ${SIZE_TARGETS.map(t => `
            <button class="chip ${t.bytes === this.target ? 'on' : ''}" data-act="cmp-size" data-bytes="${t.bytes}"
                    title="${esc(t.hint)}">${t.label}</button>`).join('')}
        </div>
        <div class="opt-row" style="margin-top:var(--s3);border:0">
          <div style="flex:1"><div class="t">Custom limit</div><div class="d">In megabytes</div></div>
          <input class="num-input" type="number" id="cmp-custom" min="0.05" max="200" step="0.05"
                 inputmode="decimal" style="width:104px;text-align:right"
                 value="${(this.target / 1048576).toFixed(2).replace(/\.?0+$/, '')}"
                 aria-label="Custom size limit in megabytes">
        </div>
        ${this.info.size <= this.target ? `
          <p class="tiny" style="margin-top:var(--s3);color:var(--accent)">
            This file is already ${humanSize(this.info.size)} — under that limit. Nothing to do.
          </p>` : ''}
      </div>

      ${this.info.hasTextLayer ? `
        <div class="opt-row" style="margin-top:var(--s4);border:0">
          <div style="flex:1"><div class="t">Keep the text searchable</div><div class="d">Re-draws the text invisibly over the image</div></div>
          <button class="switch on" id="cmp-keeptext" data-act="cmp-toggle-text"><i></i></button>
        </div>` : ''}

      <div id="cmp-progress" hidden>
        <p class="tiny" id="cmp-stage" style="margin-top:var(--s5)"></p>
        <div class="ocr-bar" style="margin-top:var(--s2)"><i id="cmp-bar" style="width:0%"></i></div>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="cmp-run">${icon('i-compress')} Compress</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);

    this.bindCustom();
  },

  /* Typing a custom limit and tapping a preset chip have to stay in agreement,
     so both write `target` and both re-highlight the chips. */
  bindCustom() {
    const f = $('#cmp-custom');
    if (!f) return;
    f.addEventListener('input', () => {
      const mb = parseFloat(f.value);
      if (!(mb > 0)) return;
      this.target = Math.round(mb * 1048576);
      $$('[data-act="cmp-size"]').forEach(b => b.classList.toggle('on', Number(b.dataset.bytes) === this.target));
    });
  },

  setPreset(id) {
    if (id === 'target' && !State.can('target-size')) return Sheets.upgrade('target-size');
    this.preset = id;
    $$('[data-act="cmp-preset"]').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    const box = $('#cmp-target');
    if (box) box.hidden = id !== 'target';
  },

  setSize(bytes) {
    this.target = bytes;
    $$('[data-act="cmp-size"]').forEach(b => b.classList.toggle('on', Number(b.dataset.bytes) === bytes));
    const f = $('#cmp-custom');
    if (f) f.value = (bytes / 1048576).toFixed(2).replace(/\.?0+$/, '');
  },

  progress({ stage, page, pages, progress }) {
    const host = $('#cmp-progress');
    if (host) host.hidden = false;
    const s = $('#cmp-stage');
    if (s) s.textContent = pages ? `${stage} ${page} of ${pages}` : stage + '…';
    const bar = $('#cmp-bar');
    if (bar) bar.style.width = `${Math.round((progress || 0) * 100)}%`;
  },

  async runTarget() {
    const target = this.target;
    if (!(target > 0)) return toast('Enter a size limit first');
    if (this.info.size <= target) return toast(`Already under ${humanSize(target)} — nothing to compress`);

    const keepText = $('#cmp-keeptext') ? $('#cmp-keeptext').classList.contains('on') : true;
    $$('[data-act="cmp-run"], [data-act="cmp-preset"], [data-act="cmp-size"]').forEach(b => b.disabled = true);
    this.progress({ stage: 'Starting', progress: 0.02 });

    try {
      const r = await PdfCompress.toTarget(this.bytes, target, { keepText, onProgress: p => this.progress(p) });
      this.result = { ...r, saved: r.original - r.size, ratio: r.size / r.original };
      this.showTargetResult(target, r);
    } catch (err) {
      Sheet.open(`
        <h2 id="sheet-title">Compression failed</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
  },

  showTargetResult(target, r) {
    const how = r.mode === 'lossless'
      ? 'Restructured only — nothing was re-encoded, so it looks identical.'
      : `Re-encoded at ${r.dpi} DPI.`;

    Sheet.open(`
      <h2 id="sheet-title">${r.ok ? `Fits under ${humanSize(target)}` : `Could not reach ${humanSize(target)}`}</h2>
      <p class="sheet-sub">${esc(how)}</p>

      <div class="cmp-compare">
        <div><span class="cmp-label">Before</span><span class="cmp-size">${humanSize(r.original)}</span></div>
        <span class="cmp-arrow">${icon('i-chev')}</span>
        <div><span class="cmp-label">After</span><span class="cmp-size" data-good="${r.ok}">${humanSize(r.size)}</span></div>
      </div>

      ${r.ok ? `
        <p class="tiny" style="margin-top:var(--s4)">
          This is the best quality that stays under the limit — anything sharper went over.
          The original is kept; this saves as a new file.
        </p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="cmp-save">Save the compressed copy</button>
          <button class="btn btn-ghost" data-act="cmp-again">Try a different setting</button>
          <button class="btn btn-quiet" data-act="close-sheet">Discard</button>
        </div>
      ` : `
        <p class="tiny" style="margin-top:var(--s4)">
          ${humanSize(r.size)} is the smallest this file goes without becoming unreadable.
          ${r.original > target * 20 ? 'The limit is a long way below the original — it may not be achievable for a document this long.' : 'Try a slightly higher limit, or split the document and compress the parts.'}
        </p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="cmp-save">Save it anyway at ${humanSize(r.size)}</button>
          <button class="btn btn-ghost" data-act="cmp-again">Try a different setting</button>
          <button class="btn btn-quiet" data-act="close-sheet">Keep the original</button>
        </div>
      `}`);
  },

  async run() {
    if (this.preset === 'target') return this.runTarget();
    const preset = { ...COMPRESS_PRESETS.find(p => p.id === this.preset) };
    if ($('#cmp-keeptext')) preset.keepText = $('#cmp-keeptext').classList.contains('on');

    $$('[data-act="cmp-run"], [data-act="cmp-preset"]').forEach(b => b.disabled = true);
    this.progress({ stage: 'Starting', progress: 0.02 });

    try {
      this.result = await PdfCompress.run(this.bytes, preset, p => this.progress(p));
      this.showResult(preset);
    } catch (err) {
      Sheet.open(`
        <h2 id="sheet-title">Compression failed</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
  },

  showResult(preset) {
    const r = this.result;
    const pct = Math.round((1 - r.ratio) * 100);
    const worthIt = r.saved > 0;

    Sheet.open(`
      <h2 id="sheet-title">${worthIt ? `${pct}% smaller` : 'Already as small as it gets'}</h2>
      <p class="sheet-sub">${esc(preset.label)}${preset.dpi ? ` · ${preset.dpi} DPI` : ''}</p>

      <div class="cmp-compare">
        <div><span class="cmp-label">Before</span><span class="cmp-size">${humanSize(r.original)}</span></div>
        <span class="cmp-arrow">${icon('i-chev')}</span>
        <div><span class="cmp-label">After</span><span class="cmp-size" data-good="${worthIt}">${humanSize(r.size)}</span></div>
      </div>

      ${worthIt ? `
        <p class="tiny" style="margin-top:var(--s4)">Saved ${humanSize(r.saved)}. The original is kept — this saves as a new file.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="cmp-save">Save the compressed copy</button>
          <button class="btn btn-ghost" data-act="cmp-again">Try a different setting</button>
          <button class="btn btn-quiet" data-act="close-sheet">Discard</button>
        </div>
      ` : `
        <p class="tiny" style="margin-top:var(--s4)">
          This setting produced a ${humanSize(Math.abs(r.saved))} larger file, so there is nothing worth saving.
          ${preset.mode === 'lossless' ? 'The file is already well packed — try Balanced if it is mostly scans.' : 'Try Lossless instead, or accept the original.'}
        </p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="cmp-again">Try a different setting</button>
          <button class="btn btn-quiet" data-act="close-sheet">Keep the original</button>
        </div>
      `}`);
  },

  async save() {
    if (!this.result || !this.result.blob || this.result.saved <= 0) return;
    const base = (this.rec?.name || 'Document').replace(/\.pdf$/i, '');
    await Storage.save({ name: `${base} (compressed).pdf`, kind: 'pdf', bucket: 'recent' }, this.result.blob);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(`Saved — ${humanSize(this.result.saved)} smaller`);
  }
};

/* =========================================================
   Export Centre
   ========================================================= */
const ExportFlow = {
  rec: null,
  bytes: null,
  result: null,
  opts: null,
  format: 'pdf',
  quality: 'balanced',

  async start(rec) {
    if (!State.can('export-centre')) return Sheets.upgrade('export-centre');
    this.rec = rec;
    this.result = null;

    Sheet.open(`
      <h2 id="sheet-title">Export</h2>
      <p class="sheet-sub">Reading the file…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    try {
      this.bytes = await ExportCentre.sourcePdf(rec);
    } catch (err) {
      return this.fail(err.message || 'Could not read that file.');
    }
    if (!this.bytes) {
      return this.fail(ExportCentre.supports(rec?.kind)
        ? 'That file appears to be empty.'
        : 'Export cannot render this kind of file yet — documents and spreadsheets have no PDF renderer.');
    }
    this.render();
  },

  fail(message) {
    Sheet.open(`
      <h2 id="sheet-title">Cannot export this</h2>
      <p class="sheet-sub">${esc(message)}</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  render() {
    const base = (this.rec?.name || 'Document').replace(/\.[a-z0-9]+$/i, '');
    Sheet.open(`
      <h2 id="sheet-title">Export</h2>
      <p class="sheet-sub">${esc(base)} · ${humanSize(this.bytes.length)}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${EXPORT_PRESETS.map(p => `
          <button class="rec" data-act="exp-preset" data-id="${p.id}">
            <span class="glyph">${icon(p.icon)}</span>
            <span class="rec-body"><span class="t">${p.label}</span><span class="d">${esc(p.hint)}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')}

        <button class="rec" data-act="exp-custom">
          <span class="glyph">${icon('i-settings')}</span>
          <span class="rec-body"><span class="t">Custom settings</span><span class="d">Format, pages, quality, watermark, password</span></span>
          <span class="go">${icon('i-chev')}</span>
        </button>
      </div>

      <div id="exp-progress" hidden>
        <p class="tiny" id="exp-stage" style="margin-top:var(--s5)"></p>
        <div class="ocr-bar" style="margin-top:var(--s2)"><i id="exp-bar" style="width:0%"></i></div>
      </div>

      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="close-sheet">Cancel</button>`);
  },

  custom() {
    Sheet.open(`
      <h2 id="sheet-title">Custom export</h2>
      <p class="sheet-sub">Everything is applied on this device.</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Format</div></div>
          <div class="seg">
            <button class="on" data-act="exp-format" data-v="pdf">PDF</button>
            <button data-act="exp-format" data-v="jpeg">JPEG</button>
            <button data-act="exp-format" data-v="png">PNG</button>
            <button data-act="exp-format" data-v="txt">Text</button>
          </div>
        </div>
        <div class="opt-row" id="exp-quality-row">
          <div style="flex:1"><div class="t">Quality</div><div class="d">Higher keeps more detail and more bytes</div></div>
          <div class="seg">
            <button data-act="exp-quality" data-v="max">Max</button>
            <button data-act="exp-quality" data-v="high">High</button>
            <button class="on" data-act="exp-quality" data-v="balanced">Balanced</button>
            <button data-act="exp-quality" data-v="small">Small</button>
          </div>
        </div>
      </div>

      <label class="form-field" id="exp-f-pages"><span>Pages</span>
        <input id="exp-pages" type="text" placeholder="all, or 1-3, 5, 9-" value="all" autocapitalize="off" spellcheck="false">
      </label>

      <label class="form-field" id="exp-f-target"><span>Maximum size in MB <span class="muted">— optional, overrides quality</span></span>
        <input id="exp-target" type="number" min="0.05" max="200" step="0.05" inputmode="decimal" placeholder="No limit">
      </label>

      <label class="form-field" id="exp-f-watermark"><span>Watermark text <span class="muted">— optional</span></span>
        <input id="exp-watermark" type="text" placeholder="e.g. CONFIDENTIAL" maxlength="40">
      </label>

      <label class="form-field" id="exp-f-password"><span>Password to open <span class="muted">— optional</span></span>
        <input id="exp-password" type="password" autocomplete="new-password" placeholder="No password">
      </label>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Grayscale</div><div class="d">Smaller, and what most scan uploads want</div></div>
          <button class="switch" id="exp-gray" data-act="exp-toggle"><i></i></button>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Remove metadata</div><div class="d">Clears title, author and creator fields</div></div>
          <button class="switch" id="exp-strip" data-act="exp-toggle"><i></i></button>
        </div>
      </div>

      <div id="exp-progress" hidden>
        <p class="tiny" id="exp-stage" style="margin-top:var(--s5)"></p>
        <div class="ocr-bar" style="margin-top:var(--s2)"><i id="exp-bar" style="width:0%"></i></div>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="exp-run">Export</button>
        <button class="btn btn-quiet" data-act="exp-back">Back</button>
      </div>`);

    this.setFormat('pdf');
    this.setQuality('balanced');
  },

  /* Only show what the chosen format can actually honour. A quality slider on a
     text export, or a password field on a JPEG, is a control that silently does
     nothing — worse than not offering it. */
  setFormat(v) {
    this.format = v;
    $$('[data-act="exp-format"]').forEach(b => b.classList.toggle('on', b.dataset.v === v));

    const show = (id, on) => { const el = $(id); if (el) el.hidden = !on; };
    const rendered = v !== 'txt';
    show('#exp-quality-row', rendered && v === 'pdf');
    show('#exp-f-pages', rendered);
    show('#exp-f-target', v === 'pdf');
    show('#exp-f-watermark', rendered);
    show('#exp-f-password', v === 'pdf');
  },

  setQuality(v) {
    this.quality = v;
    $$('[data-act="exp-quality"]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  },

  progress({ stage, page, pages, progress }) {
    const host = $('#exp-progress');
    if (host) host.hidden = false;
    const s = $('#exp-stage');
    if (s) s.textContent = pages ? `${stage} ${page} of ${pages}` : stage + '…';
    const bar = $('#exp-bar');
    if (bar) bar.style.width = `${Math.round((progress || 0) * 100)}%`;
  },

  runPreset(id) {
    const p = EXPORT_PRESETS.find(x => x.id === id);
    if (!p) return;
    const { id: _id, label, hint, icon: _icon, ...opts } = p;
    return this.execute(opts, label);
  },

  runCustom() {
    const mb = parseFloat($('#exp-target')?.value);
    return this.execute({
      format: this.format,
      pages: $('#exp-pages')?.value || 'all',
      quality: this.quality,
      target: mb > 0 ? Math.round(mb * 1048576) : null,
      grayscale: $('#exp-gray')?.classList.contains('on') || false,
      watermark: $('#exp-watermark')?.value || '',
      password: $('#exp-password')?.value || '',
      stripMetadata: $('#exp-strip')?.classList.contains('on') || false
    }, 'Custom');
  },

  async execute(opts, label) {
    const base = (this.rec?.name || 'Document').replace(/\.[a-z0-9]+$/i, '');
    this.opts = { ...opts, baseName: base };

    $$('[data-act="exp-run"], [data-act="exp-preset"], [data-act="exp-custom"]').forEach(b => b.disabled = true);
    this.progress({ stage: 'Starting', progress: 0.02 });

    try {
      this.result = await ExportCentre.build(this.bytes, this.opts, p => this.progress(p));
      this.result.label = label;
      this.showResult();
    } catch (err) {
      Sheet.open(`
        <h2 id="sheet-title">Export failed</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="exp-back">Try different settings</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }
  },

  showResult() {
    const r = this.result;
    const total = r.files.reduce((n, f) => n + f.blob.size, 0);
    const many = r.files.length > 1;
    const glyph = r.format === 'txt' ? 'i-extract' : r.format === 'pdf' ? 'i-pdf' : 'i-image';

    Sheet.open(`
      <h2 id="sheet-title">Ready</h2>
      <p class="sheet-sub">${esc(r.label)} · ${many ? `${r.files.length} files · ` : ''}${humanSize(total)}</p>

      ${r.note ? `<p class="tiny" style="margin-top:var(--s4)">${esc(r.note)}</p>` : ''}

      <div class="section" style="margin-top:var(--s4)">
        ${r.files.slice(0, 6).map(f => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(glyph)}</span>
            <span class="rec-body"><span class="t">${esc(f.filename)}</span><span class="d">${humanSize(f.blob.size)}</span></span>
          </div>`).join('')}
        ${r.files.length > 6 ? `<p class="tiny" style="margin-top:var(--s2)">…and ${r.files.length - 6} more</p>` : ''}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="exp-save">Save ${many ? 'them' : 'it'} to Fylunor</button>
        <button class="btn btn-ghost" data-act="exp-download">Download</button>
        ${!many && Share.supported ? '<button class="btn btn-ghost" data-act="exp-share">Share</button>' : ''}
        <button class="btn btn-quiet" data-act="exp-back">Different settings</button>
      </div>`);
  },

  async save() {
    if (!this.result) return;
    const kind = { pdf: 'pdf', txt: 'doc', jpeg: 'image', png: 'image' }[this.result.format] || 'pdf';
    for (const f of this.result.files) {
      await Storage.save({ name: f.filename, kind, bucket: 'recent', folderId: this.rec?.folderId ?? null }, f.blob);
    }
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(this.result.files.length === 1 ? `Saved ${this.result.files[0].filename}` : `Saved ${this.result.files.length} files`);
  },

  download() {
    if (!this.result) return;
    this.result.files.forEach(f => downloadBlob(f.blob, f.filename));
    toast(this.result.files.length === 1 ? 'Downloaded' : `Downloading ${this.result.files.length} files`);
  },

  async share() {
    if (!this.result || this.result.files.length !== 1) return;
    const f = this.result.files[0];
    const file = new File([f.blob], f.filename, { type: f.blob.type });
    if (!Share.canShare(file)) {
      downloadBlob(f.blob, f.filename);
      return toast('Sharing is not available in this browser — downloaded instead');
    }
    try {
      await navigator.share({ files: [file], title: f.filename });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      downloadBlob(f.blob, f.filename);
      toast('Could not open the share sheet — downloaded instead');
    }
  }
};

/* =========================================================
   Template Studio
   Saving a template was already possible; everything afterwards was not. A
   template you could name once and then only delete is a write-only feature —
   the moment the wording is wrong or the name no longer fits, the only move is
   to throw it away and start again.
   ========================================================= */
const TemplateStudio = {
  async list() {
    const mine = await Storage.listTemplates();

    Sheet.open(`
      <h2 id="sheet-title">Your templates</h2>
      <p class="sheet-sub">${mine.length
        ? `${mine.length} saved · the built-in ones are always available too`
        : 'None yet — open a document or spreadsheet menu and choose Save as template.'}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${mine.map(t => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(t.kind === 'sheet' ? 'i-sheet' : 'i-doc')}</span>
            <span class="rec-body">
              <span class="t">${esc(t.name)}</span>
              <span class="d">${t.detail ? esc(t.detail) + ' · ' : ''}${esc(relativeTime(t.updatedAt || t.createdAt))}</span>
            </span>
            <button class="btn btn-quiet btn-sm" data-act="tpl-menu" data-id="${esc(t.id)}">Options</button>
          </div>`).join('')}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="tpl-import">Import a template file</button>
        <button class="btn btn-quiet" data-act="templates">Back to all templates</button>
      </div>`);
  },

  async menu(id) {
    const t = (await Storage.listTemplates()).find(x => x.id === id);
    if (!t) return this.list();
    Sheet.open(`
      <h2 id="sheet-title">${esc(t.name)}</h2>
      <p class="sheet-sub">${esc(KIND_LABEL[t.kind] || t.kind)} · ${humanSize(new Blob([t.content]).size)}</p>
      <div class="create-grid">
        ${[['Use', 'i-check', 'use'], ['Rename', 'i-write', 'rename'], ['Describe', 'i-tag', 'describe'],
           ['Duplicate', 'i-organise', 'copy'], ['Export', 'i-share', 'export'], ['Delete', 'i-erase', 'delete']]
          .map(([l, ic, a]) => `<button class="create-item" data-act="tpl-do" data-do="${a}" data-id="${esc(t.id)}">
            <span class="glyph">${icon(ic)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="tpl-list">Back</button>`);
  },

  async act(id, what) {
    const t = (await Storage.listTemplates()).find(x => x.id === id);
    if (!t) return this.list();

    if (what === 'use') {
      Sheet.close();
      return Editor.open(t.kind, null, { name: t.name, content: t.content });
    }

    if (what === 'rename') {
      const name = await Dialog.ask({ title: 'Rename template', value: t.name, ok: 'Rename' });
      if (!name) return this.menu(id);
      await Storage.saveTemplate({ id: t.id, name });
      toast('Renamed');
      return this.list();
    }

    if (what === 'describe') {
      const detail = await Dialog.ask({
        title: 'Describe this template',
        message: 'A line to remind you what it is for. Shown under the name.',
        value: t.detail || '', placeholder: 'e.g. Monthly retainer, 30-day terms', ok: 'Save'
      });
      if (detail === null) return this.menu(id);
      await Storage.saveTemplate({ id: t.id, detail });
      toast('Description saved');
      return this.list();
    }

    if (what === 'copy') {
      if (!State.can('templates-own')) return Sheets.upgrade('templates-own');
      await Storage.saveTemplate({ name: `${t.name} copy`, kind: t.kind, detail: t.detail, content: t.content });
      toast('Duplicated');
      return this.list();
    }

    if (what === 'export') {
      const json = JSON.stringify({ fylunorTemplate: 1, name: t.name, kind: t.kind, detail: t.detail || '', content: t.content }, null, 2);
      downloadBlob(new Blob([json], { type: 'application/json' }), `${t.name}.fylunor-template.json`);
      return toast('Exported');
    }

    if (what === 'delete') {
      const yes = await Dialog.confirm({
        title: `Delete the "${t.name}" template?`,
        message: 'Files you already made from it are not affected.',
        ok: 'Delete template', danger: true
      });
      if (!yes) return this.menu(id);
      await Storage.removeTemplate(t.id);
      toast('Template deleted');
      return this.list();
    }
  },

  import() {
    if (!State.can('templates-own')) return Sheets.upgrade('templates-own');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const d = JSON.parse(await file.text());
        if (!d || typeof d.content !== 'string') throw new Error('that file is not a Fylunor template');
        if (!Storage.TEMPLATABLE.includes(d.kind)) {
          throw new Error(`templates can only be documents or spreadsheets, not ${d.kind || 'that'}`);
        }
        await Storage.saveTemplate({ name: d.name || 'Imported template', kind: d.kind, detail: d.detail || '', content: d.content });
        toast(`Imported "${d.name || 'template'}"`);
        this.list();
      } catch (err) {
        toast('Could not import: ' + (err.message || 'unreadable file'));
      }
    });
    input.click();
  }
};

/* =========================================================
   Auto filing
   ========================================================= */
let FILING_DRAFT = null;

const FilingFlow = {

  async open() {
    const rules = await Filing.list();
    Sheet.open(`
      <h2 id="sheet-title">Auto filing</h2>
      <p class="sheet-sub">Rules that file documents as they arrive. Every change a rule makes is recorded in Activity and can be undone.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${rules.length ? rules.map(r => `
          <button class="rec" data-act="fr-open" data-id="${esc(r.id)}">
            <span class="glyph">${icon(r.enabled ? 'i-check' : 'i-filter')}</span>
            <span class="rec-body">
              <span class="t">${esc(r.name)}</span>
              <span class="d">${esc(Filing.describeWhen(r))} → ${esc(Filing.describeActions(r))}</span>
              ${r.runs ? `<span class="d" style="color:var(--text-3)">used on ${r.runs} file${r.runs === 1 ? '' : 's'}</span>` : ''}
            </span>
            <span class="chip" data-tone="${r.enabled ? 'ok' : ''}">${r.enabled ? 'On' : 'Off'}</span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')
        : `<p class="tiny">No rules yet. A rule watches for documents arriving — imported, scanned or created — and files them.</p>`}
      </div>

      <p class="tiny" style="margin-top:var(--s4);color:var(--text-3)">
        Rules can move, rename, tag and star. They cannot delete, overwrite or change what is inside a
        document — anything that rewrites a file stays in Batch and Workflows, which you start and watch.
        Files in the Vault are never matched.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="fr-new">${icon('i-plus')} New rule</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async create() {
    const rules = await Filing.list();
    if (rules.length >= FREE_LIMITS.rules && !State.can('auto-filing')) return Sheets.upgrade('auto-filing');
    const name = await Dialog.ask({
      title: 'Name this rule',
      message: 'Something you will recognise later — "Invoices to Accounts".',
      placeholder: 'e.g. Invoices to Accounts', ok: 'Create'
    });
    if (!name) return this.open();
    FILING_DRAFT = { ...Filing.empty(name) };
    return this.editor();
  },

  async edit(id) {
    const rule = await Filing.get(id);
    if (!rule) return this.open();
    FILING_DRAFT = { ...rule };
    return this.editor();
  },

  editor() {
    const r = FILING_DRAFT;
    const problem = Filing.incomplete(r);

    Sheet.open(`
      <h2 id="sheet-title">${esc(r.name)}</h2>
      <p class="sheet-sub">${r.id ? (r.enabled ? 'On — new files are filed by this rule' : 'Off — this rule is not running') : 'Not saved yet'}</p>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-2)">When a file arrives and</h2></div>
        ${r.when.length ? r.when.map((c, i) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-filter')}</span>
            <span class="rec-body"><span class="t">${esc(WORKFLOW_CONDITIONS[c.id]?.describe(c.arg) || c.id)}</span></span>
            <button class="btn btn-quiet btn-sm" data-act="fr-when-remove" data-i="${i}">Remove</button>
          </div>`).join('')
        : '<p class="tiny">No conditions — this rule would apply to every file that arrives.</p>'}
        ${r.when.length > 1 ? `
          <div class="opt-row" style="margin-top:var(--s2)">
            <div style="flex:1"><div class="t">Match</div><div class="d">${r.match === 'any' ? 'any one of them is enough' : 'all of them must hold'}</div></div>
            <button class="btn btn-ghost btn-sm" data-act="fr-match">${r.match === 'any' ? 'Require all' : 'Any one'}</button>
          </div>` : ''}
        <button class="btn btn-ghost btn-sm" style="margin-top:var(--s2)" data-act="fr-when-add">${icon('i-plus')} Add a condition</button>
      </div>

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-2)">Then</h2></div>
        ${r.actions.length ? r.actions.map((a, i) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(FILING_ACTIONS[a.id]?.icon || 'i-tools')}</span>
            <span class="rec-body"><span class="t">${esc(FILING_ACTIONS[a.id]?.describe(a.arg) || a.id)}</span></span>
            <button class="btn btn-quiet btn-sm" data-act="fr-act-remove" data-i="${i}">Remove</button>
          </div>`).join('')
        : '<p class="tiny">Nothing yet.</p>'}
        <button class="btn btn-ghost btn-sm" style="margin-top:var(--s2)" data-act="fr-act-add">${icon('i-plus')} Add an action</button>
      </div>

      ${problem ? `<p class="tiny" style="margin-top:var(--s4);color:var(--warn)">${esc(problem)}</p>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="fr-preview" ${problem ? 'disabled' : ''}>
          See what this would do</button>
        <button class="btn btn-ghost" data-act="fr-save">${r.id ? 'Save changes' : 'Save rule'}</button>
        ${r.id ? `<button class="btn btn-quiet" data-act="fr-history">Recent runs</button>
                  <button class="btn btn-quiet" data-act="fr-delete">Delete rule</button>` : ''}
        <button class="btn btn-quiet" data-act="fr-list">Back</button>
      </div>`);
  },

  toggleMatch() {
    FILING_DRAFT.match = FILING_DRAFT.match === 'any' ? 'all' : 'any';
    this.editor();
  },

  async addCondition() {
    const pick = await Dialog.choose({
      title: 'When the file…',
      options: Object.entries(WORKFLOW_CONDITIONS).map(([id, c]) => ({ value: id, label: c.label, icon: 'i-filter' }))
    });
    if (!pick) return this.editor();
    const got = await StepArgs.collect(WORKFLOW_CONDITIONS[pick].needs, { purpose: 'condition' });
    if (!got) return this.editor();
    FILING_DRAFT.when = [...FILING_DRAFT.when, { id: pick, arg: got.arg }];
    this.editor();
  },

  removeCondition(i) { FILING_DRAFT.when.splice(i, 1); this.editor(); },

  async addAction() {
    const pick = await Dialog.choose({
      title: 'Then…',
      message: 'Only changes that can be undone from Activity are offered here.',
      options: Object.entries(FILING_ACTIONS).map(([id, a]) => ({ value: id, label: a.label, icon: a.icon }))
    });
    if (!pick) return this.editor();
    const got = await StepArgs.collect(FILING_ACTIONS[pick].needs, { purpose: 'action' });
    if (!got) return this.editor();
    FILING_DRAFT.actions = [...FILING_DRAFT.actions, { id: pick, arg: got.arg }];
    this.editor();
  },

  removeAction(i) { FILING_DRAFT.actions.splice(i, 1); this.editor(); },

  async save({ quiet = false } = {}) {
    const problem = Filing.incomplete(FILING_DRAFT);
    if (problem) { toast(problem); return null; }
    if (!FILING_DRAFT.id) {
      const rules = await Filing.list();
      if (rules.length >= FREE_LIMITS.rules && !State.can('auto-filing')) { Sheets.upgrade('auto-filing'); return null; }
    }
    const saved = await Filing.save(FILING_DRAFT);
    FILING_DRAFT = { ...saved };
    if (!quiet) { toast('Rule saved'); this.editor(); }
    return saved;
  },

  /**
   * What this rule would do to the files already here.
   *
   * Shown before a rule can be switched on, and not skippable: turning on
   * something that writes by itself without first seeing what it would touch
   * is the one place in this app where a surprise is unrecoverable in bulk.
   */
  async preview() {
    const r = FILING_DRAFT;
    const files = State.files.filter(f => !f.vault);
    const p = await Filing.preview(r, files);

    Sheet.open(`
      <h2 id="sheet-title">What this rule would do</h2>
      <p class="sheet-sub">${esc(Filing.describeWhen(r))} → ${esc(Filing.describeActions(r))}</p>

      <div class="section" style="margin-top:var(--s4)">
        <div class="opt-row"><div style="flex:1">
          <div class="t">${p.changing} of your ${p.considered} file${p.considered === 1 ? '' : 's'} would change</div>
          <div class="d">${p.matched} match${p.matched === 1 ? 'es' : ''} the conditions${
            p.already ? ` · ${p.already} already ${p.already === 1 ? 'looks' : 'look'} the way the rule wants` : ''}</div>
        </div></div>
      </div>

      <div class="section" style="margin-top:var(--s4)">
        ${p.rows.length ? p.rows.slice(0, 40).map(row => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(row.already ? 'i-check' : 'i-doc')}</span>
            <span class="rec-body">
              <span class="t">${esc(row.rec.name)}</span>
              <span class="d">${row.already ? 'nothing to do' : esc(row.will.join(' · '))}</span>
            </span>
          </div>`).join('')
        : '<p class="tiny">Nothing you have now matches this rule. It would still apply to files that arrive later.</p>'}
        ${p.rows.length > 40 ? `<p class="tiny">…and ${p.rows.length - 40} more.</p>` : ''}
      </div>

      <p class="tiny" style="margin-top:var(--s4);color:var(--text-3)">
        Nothing has been written. Turning the rule on files documents that arrive from then on; it does
        not touch these unless you ask for it on the next screen.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="fr-enable">${FILING_DRAFT.enabled ? 'Keep it on' : 'Turn this rule on'}</button>
        ${FILING_DRAFT.enabled ? '<button class="btn btn-ghost" data-act="fr-disable">Turn it off</button>' : ''}
        <button class="btn btn-quiet" data-act="fr-back">Back to the rule</button>
      </div>`);
  },

  /**
   * Turn it on, then ask separately about the files already here.
   *
   * Two questions, not one, and the second defaults to no: switching a rule on
   * is a decision about the future, and rewriting a hundred existing documents
   * is a different decision that deserves its own answer.
   */
  async enable() {
    const saved = await this.save({ quiet: true });
    if (!saved) return;
    await Filing.save({ ...saved, enabled: true });
    FILING_DRAFT = await Filing.get(saved.id);
    toast('Rule is on — new files will be filed by it');

    const files = State.files.filter(f => !f.vault);
    const p = await Filing.preview(FILING_DRAFT, files);
    if (!p.changing) return this.editor();

    const yes = await Dialog.confirm({
      title: `Apply it to the ${p.changing} file${p.changing === 1 ? '' : 's'} you already have?`,
      message: 'Not required — the rule is already on for anything that arrives from now on. If you do, every change is recorded in Activity and can be undone one by one.',
      ok: `Apply to ${p.changing}`, cancel: 'Leave them as they are'
    });
    if (!yes) return this.editor();

    Sheet.open(`<h2 id="sheet-title">Filing…</h2><p class="sheet-sub" id="fr-prog">Starting</p>`);
    const changed = await Filing.applyToExisting(FILING_DRAFT, files, p2 => {
      const el = document.querySelector('#fr-prog');
      if (el) el.textContent = `${p2.index + 1} of ${p2.total} — ${p2.name}`;
    });
    await Workspace.reload();
    Dashboard.renderAll?.();
    toast(`${changed} file${changed === 1 ? '' : 's'} filed — undo any of it from Activity`);
    FILING_DRAFT = await Filing.get(FILING_DRAFT.id);
    return this.editor();
  },

  async disable() {
    await Filing.save({ ...FILING_DRAFT, enabled: false });
    FILING_DRAFT = await Filing.get(FILING_DRAFT.id);
    toast('Rule is off — nothing it has already done is changed');
    return this.editor();
  },

  async history() {
    const r = await Filing.get(FILING_DRAFT.id);
    const runs = r?.history || [];
    Sheet.open(`
      <h2 id="sheet-title">Recent runs</h2>
      <p class="sheet-sub">${esc(r.name)} · the last ${FILING_HISTORY_LIMIT}. Activity holds the full record, and the Undo.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${runs.length ? runs.map(h => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-clock')}</span>
            <span class="rec-body">
              <span class="t">${esc(h.fileName)}</span>
              <span class="d">${esc(h.done.join(' · '))} · ${esc(relativeTime(h.at))}</span>
            </span>
          </div>`).join('')
        : '<p class="tiny">This rule has not run yet.</p>'}
      </div>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="activity">Open Activity</button>
        <button class="btn btn-quiet" data-act="fr-back">Back</button>
      </div>`);
  },

  async remove() {
    const yes = await Dialog.confirm({
      title: `Delete “${FILING_DRAFT.name}”?`,
      message: 'The rule stops running. Everything it has already done stays as it is — undo any of it from Activity.',
      ok: 'Delete rule', danger: true
    });
    if (!yes) return this.editor();
    await Filing.remove(FILING_DRAFT.id);
    FILING_DRAFT = null;
    toast('Rule deleted');
    return this.open();
  }
};

/* =========================================================
   Project workspaces
   ========================================================= */
const ProjectFlow = {
  current: null,

  async open() {
    const cards = await Projects.summaries();
    const live = cards.filter(s => !s.project.archivedAt);
    const archived = cards.filter(s => s.project.archivedAt);

    const card = s => {
      const st = PROJECT_STATUSES[s.status];
      const bits = [`${s.files.length} file${s.files.length === 1 ? '' : 's'}`];
      if (s.percent !== null) bits.push(`${s.percent}%`);
      if (s.openTasks.length) bits.push(`${s.openTasks.length} task${s.openTasks.length === 1 ? '' : 's'} open`);
      if (s.nextDue) bits.push(`due ${new Date(s.nextDue).toLocaleDateString()}`);
      return `
        <button class="rec" data-act="pj-open" data-id="${esc(s.project.id)}">
          <span class="glyph" style="color:${Projects.colour(s.project.colour).hex}">${icon('i-board')}</span>
          <span class="rec-body">
            <span class="t">${s.project.pinned ? '★ ' : ''}${esc(s.project.name)}</span>
            <span class="d">${esc(bits.join(' · '))}</span>
          </span>
          <span class="chip" data-tone="${st.tone}">${st.label}</span>
          <span class="go">${icon('i-chev')}</span>
        </button>`;
    };

    Sheet.open(`
      <h2 id="sheet-title">Projects</h2>
      <p class="sheet-sub">Files, checklists, tasks and a deadline, grouped. Nothing is moved or renamed by joining one.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${live.length ? live.map(card).join('')
          : '<p class="tiny">No projects yet. One holds everything for a single submission.</p>'}
      </div>

      ${archived.length ? `
        <div class="section" style="margin-top:var(--s5)">
          <div class="section-head"><h2 style="font-size:var(--fs-2)">Archived</h2></div>
          ${archived.map(card).join('')}
        </div>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="pj-new">${icon('i-plus')} New project</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async create() {
    /* The limit is on keeping projects, not on the files inside one — a Free
       user's documents are never shut away behind this. */
    const live = (await Projects.list()).length;
    if (live >= FREE_LIMITS.projects && !State.can('projects')) return Sheets.upgrade('projects');

    const name = await Dialog.ask({
      title: 'Name this project',
      message: 'What is it for — a visa application, a loan file, a client.',
      placeholder: 'e.g. Visa application', ok: 'Create'
    });
    if (!name) return this.open();
    const made = await Projects.save({ ...Projects.empty(name) });
    return this.detail(made.id);
  },

  async detail(id) {
    const project = await Projects.get(id);
    if (!project) return this.open();
    this.current = id;
    const s = await Projects.resolve(project);
    const st = PROJECT_STATUSES[s.status];
    const hex = Projects.colour(project.colour).hex;
    const date = d => new Date(d).toLocaleDateString();

    /* Every one of these is read from the files, checklists and tasks
       themselves each time this screen opens. None of it is stored on the
       project, so none of it can drift out of date. */
    const facts = [
      [`${s.files.length} file${s.files.length === 1 ? '' : 's'}`, s.bytes ? humanSize(s.bytes) : ''],
      s.percent !== null ? [`${s.percent}% ready`, `${s.ready} of ${s.required} documents`] : null,
      s.openTasks.length ? [`${s.openTasks.length} task${s.openTasks.length === 1 ? '' : 's'} open`, `of ${s.tasks.length}`] : null,
      s.nextDue ? ['Next deadline', date(s.nextDue)] : null,
      s.backup ? ['Backup', s.backup === 'synced' ? 'All backed up'
        : s.backup === 'failed' ? 'Some failed' : `${s.notBacked} not backed up`] : null,
      s.lastActivity ? ['Last change', `${s.lastActivity.fileName || 'A file'} · ${relativeTime(s.lastActivity.at)}`] : null
    ].filter(Boolean);

    Sheet.open(`
      <h2 id="sheet-title" style="border-left:3px solid ${hex};padding-left:10px">${esc(project.name)}</h2>
      <p class="sheet-sub">
        <span class="chip" data-tone="${st.tone}">${st.label}</span>
        ${project.deadline ? ` · deadline ${esc(date(project.deadline))}` : ''}
        ${s.overdue ? ` · <span style="color:var(--danger)">${s.overdue} overdue</span>` : ''}
      </p>
      ${project.note ? `<p class="tiny" style="margin-top:var(--s2)">${esc(project.note)}</p>` : ''}

      <div class="section" style="margin-top:var(--s4)">
        ${facts.map(([t, d]) => `
          <div class="opt-row"><div style="flex:1"><div class="t">${esc(t)}</div>
          <div class="d">${esc(d)}</div></div></div>`).join('')}
      </div>

      ${s.gone.length ? `<p class="tiny" style="color:var(--danger)">
        ${s.gone.length} file${s.gone.length === 1 ? ' that was' : 's that were'} in this project
        ${s.gone.length === 1 ? 'is' : 'are'} no longer in your files. ${s.gone.length === 1 ? 'It is' : 'They are'}
        not counted above.</p>` : ''}

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-2)">Files</h2></div>
        ${s.files.length ? s.files.map(f => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-doc')}</span>
            <span class="rec-body"><span class="t">${esc(f.name)}</span>
              <span class="d">${esc(f.type)}${f.size ? ` · ${humanSize(f.size)}` : ''}${
                f.backup === 'synced' ? ' · backed up' : ' · not backed up'}</span></span>
            <button class="btn btn-quiet btn-sm" data-act="pj-drop" data-fid="${esc(f.id)}">Remove</button>
          </div>`).join('')
        : '<p class="tiny">No files yet.</p>'}
        <button class="btn btn-ghost btn-sm" style="margin-top:var(--s2)" data-act="pj-add-files">${icon('i-plus')} Add files</button>
      </div>

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-2)">Checklists</h2></div>
        ${s.checklists.length ? s.checklists.map(c => `
          <button class="rec" data-act="pj-checklist" data-id="${esc(c.list.id)}">
            <span class="glyph">${icon(c.progress.complete ? 'i-check' : 'i-form')}</span>
            <span class="rec-body"><span class="t">${esc(c.list.name)}</span>
              <span class="d">${c.progress.ready} of ${c.progress.required} ready · ${c.progress.percent}%${
                c.progress.gone ? ` · ${c.progress.gone} file${c.progress.gone === 1 ? '' : 's'} gone` : ''}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')
        : '<p class="tiny">None attached.</p>'}
        <button class="btn btn-ghost btn-sm" style="margin-top:var(--s2)" data-act="pj-add-checklist">${icon('i-plus')} Add a checklist</button>
      </div>

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-2)">Tasks</h2></div>
        ${s.tasks.length ? s.tasks.map((t, i) => `
          <div class="rec" style="cursor:default">
            <button class="glyph" data-act="pj-task-toggle" data-i="${i}"
                    aria-pressed="${t.done ? 'true' : 'false'}"
                    aria-label="Mark ${esc(t.label)} ${t.done ? 'not done' : 'done'}">${icon(t.done ? 'i-check' : 'i-form')}</button>
            <span class="rec-body">
              <span class="t" style="${t.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.label)}</span>
              ${t.due ? `<span class="d"${!t.done && new Date(t.due) < new Date() ? ' style="color:var(--danger)"' : ''}>due ${esc(date(t.due))}</span>` : ''}
            </span>
            <button class="btn btn-quiet btn-sm" data-act="pj-task-remove" data-i="${i}">Remove</button>
          </div>`).join('')
        : '<p class="tiny">Nothing to do that is not a document.</p>'}
        <button class="btn btn-ghost btn-sm" style="margin-top:var(--s2)" data-act="pj-task-add">${icon('i-plus')} Add a task</button>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${s.files.length ? `<button class="btn btn-primary" data-act="pj-bundle">Build a bundle from the ${s.files.length} file${s.files.length === 1 ? '' : 's'}</button>` : ''}
        <button class="btn btn-quiet" data-act="pj-menu">Project options</button>
        <button class="btn btn-quiet" data-act="pj-list">Back</button>
      </div>`);
  },

  /* ---------- files ---------- */

  async addFiles() {
    /* Vault files are absent from the list rather than shown and refused —
       offering something that cannot be chosen only wastes a tap. */
    const project = await Projects.get(this.current);
    const candidates = State.files.filter(f => !f.vault && !project.fileIds.includes(f.id));
    if (!candidates.length) return toast('Nothing left to add');

    const id = await Dialog.choose({
      title: 'Add to this project',
      message: 'The file stays exactly where it is — same folder, same name.',
      options: candidates.slice(0, 60).map(f => ({
        value: f.id, label: f.name, detail: `${f.type} · ${humanSize(f.size)}`, icon: 'i-doc'
      }))
    });
    if (!id) return this.detail(this.current);
    const r = await Projects.addFiles(this.current, [id]);
    if (r.vaulted.length) toast('Vault files are kept out of projects');
    return this.detail(this.current);
  },

  async dropFile(fileId) {
    await Projects.removeFile(this.current, fileId);
    toast('Removed from the project — the file itself is untouched');
    return this.detail(this.current);
  },

  /* ---------- checklists ---------- */

  async addChecklist() {
    const pick = await Dialog.choose({
      title: 'Add a checklist',
      options: [
        ...CHECKLIST_TEMPLATES.map(t => ({ value: t.name, label: t.name, detail: `${t.items.length} documents`, icon: 'i-form' })),
        { value: '__blank', label: 'Empty checklist', detail: 'Add the items yourself', icon: 'i-plus' }
      ]
    });
    if (!pick) return this.detail(this.current);

    const project = await Projects.get(this.current);
    const made = pick === '__blank'
      ? await Checklists.save({ ...Checklists.empty(project.name), projectId: project.id })
      : await Checklists.fromTemplate(pick, project.id);
    await Projects.save({ ...project, checklistIds: [...project.checklistIds, made.id] });
    return ChecklistFlow.detail(made.id);
  },

  openChecklist(id) { return ChecklistFlow.detail(id); },

  /* ---------- tasks ---------- */

  async taskAdd() {
    const label = await Dialog.ask({
      title: 'What needs doing?',
      message: 'For the things that are not documents — an appointment, a phone call.',
      placeholder: 'e.g. Book the appointment', ok: 'Add'
    });
    if (!label) return this.detail(this.current);
    const due = await Dialog.ask({
      title: 'By when?', message: 'Optional. Shown and marked overdue — Fylunor cannot send you a notification.',
      placeholder: 'YYYY-MM-DD', ok: 'Add task'
    });
    const project = await Projects.get(this.current);
    const task = Projects.newTask(label);
    if (due && !isNaN(Date.parse(due))) task.due = due;
    else if (due) toast('That date could not be read — the task was added without one');
    await Projects.save({ ...project, tasks: [...project.tasks, task] });
    return this.detail(this.current);
  },

  async taskToggle(i) {
    const project = await Projects.get(this.current);
    const tasks = project.tasks.map((t, n) => n === i ? { ...t, done: !t.done } : t);
    await Projects.save({ ...project, tasks });
    return this.detail(this.current);
  },

  async taskRemove(i) {
    const project = await Projects.get(this.current);
    const tasks = [...project.tasks];
    tasks.splice(i, 1);
    await Projects.save({ ...project, tasks });
    return this.detail(this.current);
  },

  /* ---------- project options ---------- */

  async menu() {
    const project = await Projects.get(this.current);
    const items = [
      ['Rename', 'i-write', 'rename'],
      ['Colour', 'i-tag', 'colour'],
      ['Deadline', 'i-clock', 'deadline'],
      ['Note', 'i-write', 'note'],
      [project.pinned ? 'Unpin from home' : 'Pin to home', 'i-star', 'pin'],
      ['Duplicate', 'i-organise', 'copy'],
      [project.archivedAt ? 'Restore from archive' : 'Archive', 'i-files', 'archive'],
      ['Delete project', 'i-erase', 'delete']
    ];
    Sheet.open(`
      <h2 id="sheet-title">${esc(project.name)}</h2>
      <p class="sheet-sub">Everything here changes the grouping. None of it changes a file.</p>
      <div class="create-grid">
        ${items.map(([l, ic, a]) => `<button class="create-item" data-act="pj-do" data-do="${a}">
          <span class="glyph">${icon(ic)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="pj-back">Back</button>`);
  },

  async act(what) {
    const project = await Projects.get(this.current);

    if (what === 'rename') {
      const name = await Dialog.ask({ title: 'Rename project', value: project.name, ok: 'Rename' });
      if (!name) return this.menu();
      await Projects.save({ ...project, name });
    }

    if (what === 'colour') {
      const pick = await Dialog.choose({
        title: 'Colour', message: 'Only for telling projects apart at a glance.',
        options: PROJECT_COLOURS.map(c => ({ value: c.id, label: c.label, icon: 'i-board' }))
      });
      if (!pick) return this.menu();
      await Projects.save({ ...project, colour: pick });
    }

    if (what === 'deadline') {
      const due = await Dialog.ask({
        title: 'Deadline', value: project.deadline || '', placeholder: 'YYYY-MM-DD',
        message: 'Shown and marked when overdue. Leave empty to remove it.', ok: 'Save'
      });
      if (due === null) return this.menu();
      const parsed = due && !isNaN(Date.parse(due)) ? due : null;
      if (due && !parsed) { toast('That date could not be read — use YYYY-MM-DD'); return this.menu(); }
      await Projects.save({ ...project, deadline: parsed });
    }

    if (what === 'note') {
      const note = await Dialog.ask({ title: 'Note', value: project.note || '', placeholder: 'Anything worth remembering', ok: 'Save' });
      if (note === null) return this.menu();
      await Projects.save({ ...project, note });
    }

    if (what === 'pin') {
      await Projects.save({ ...project, pinned: !project.pinned });
      await this.refreshHome();
    }

    if (what === 'copy') {
      if (!State.can('projects')) return Sheets.upgrade('projects');
      const made = await Projects.duplicate(this.current);
      toast('Duplicated — the same files, in a second grouping');
      return this.detail(made.id);
    }

    if (what === 'archive') {
      await Projects.archive(this.current, !project.archivedAt);
      toast(project.archivedAt ? 'Restored' : 'Archived — nothing was removed');
      await this.refreshHome();
    }

    if (what === 'delete') {
      /* The one confirmation in this app that has to say what it is NOT doing:
         "delete project" reads as "delete everything in it", and every file
         listed on the previous screen stays exactly where it is. */
      const s = await Projects.resolve(project);
      const yes = await Dialog.confirm({
        title: `Delete “${project.name}”?`,
        message: `Only the grouping goes. ${s.files.length === 1
          ? 'The file in it stays'
          : `All ${s.files.length} files stay`} in your files, in the same folders, unchanged — and any checklist stays too. This cannot be undone.`,
        ok: 'Delete the grouping', danger: true
      });
      if (!yes) return this.menu();
      await Projects.remove(this.current);
      this.current = null;
      toast('Project deleted — your files are untouched');
      await this.refreshHome();
      return this.open();
    }

    return this.detail(this.current);
  },

  /* The home cards are a cache. Anything that changes which projects exist, or
     their order, has to refill it — a pin that does not move the card until the
     next reload reads as a broken button. */
  async refreshHome() {
    try { State.projectCards = await Projects.summaries({ includeArchived: false }); } catch { /* leave it */ }
    Dashboard.renderHomeBody?.();
  },

  /** Hand the project's files, in the order they were added, to the bundler. */
  async toBundle() {
    const s = await Projects.resolve(await Projects.get(this.current));
    const items = Projects.bundleItems(s);
    if (!items.length) return toast('There are no files in this project');
    if (!State.can('bundle')) return Sheets.upgrade('bundle');
    BundleFlow.opts = emptyBundle();
    BundleFlow.opts.items = items;
    BundleFlow.opts.title = s.project.name;
    BundleFlow.result = null;
    BundleFlow.render();
  },

  /** From a file's own menu, or from a selection: put these into a project. */
  async addTo(fileIds) {
    const ids = [].concat(fileIds);
    const projects = await Projects.list({ includeArchived: false });
    const options = projects.map(p => ({ value: p.id, label: p.name, detail: `${p.fileIds.length} files`, icon: 'i-board' }));
    options.push({ value: '__new', label: 'New project…', icon: 'i-plus' });

    const pick = await Dialog.choose({
      title: ids.length === 1 ? 'Add to a project' : `Add ${ids.length} files to a project`,
      message: 'The files stay where they are. A project only groups them.',
      options
    });
    if (!pick) return;

    let id = pick;
    if (pick === '__new') {
      if (projects.length >= FREE_LIMITS.projects && !State.can('projects')) return Sheets.upgrade('projects');
      const name = await Dialog.ask({ title: 'Name this project', placeholder: 'e.g. Visa application', ok: 'Create' });
      if (!name) return;
      id = (await Projects.save({ ...Projects.empty(name) })).id;
    }

    const r = await Projects.addFiles(id, ids);
    const said = [];
    if (r.added) said.push(`${r.added} added`);
    if (r.already) said.push(`${r.already} already there`);
    if (r.vaulted.length) said.push(`${r.vaulted.length} kept out — Vault files are not put in projects`);
    if (r.missing) said.push(`${r.missing} no longer in your files`);
    toast(said.join(' · ') || 'Nothing to add');
    this.current = id;
    await this.refreshHome();
    return this.detail(id);
  }
};

/* =========================================================
   Document checklists
   ========================================================= */
const ChecklistFlow = {
  current: null,

  async open() {
    if (!State.can('checklists')) return Sheets.upgrade('checklists');
    const lists = await Checklists.list();
    const withProgress = [];
    for (const l of lists) withProgress.push({ l, p: Checklists.progress(await Checklists.resolve(l)) });

    Sheet.open(`
      <h2 id="sheet-title">Checklists</h2>
      <p class="sheet-sub">What a submission needs, and what is still missing.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${withProgress.length ? withProgress.map(({ l, p }) => `
          <button class="rec" data-act="ck-open" data-id="${esc(l.id)}">
            <span class="glyph">${icon(p.complete ? 'i-check' : 'i-form')}</span>
            <span class="rec-body">
              <span class="t">${esc(l.name)}</span>
              <span class="d">${p.ready} of ${p.required} ready · ${p.percent}%${
                p.gone ? ` · ${p.gone} file${p.gone === 1 ? '' : 's'} gone` : ''}${
                p.overdue ? ` · ${p.overdue} overdue` : ''}</span>
            </span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')
        : '<p class="tiny">None yet. Start from a template, or build your own.</p>'}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="ck-template">${icon('i-template')} Start from a template</button>
        <button class="btn btn-ghost" data-act="ck-new">${icon('i-plus')} Empty checklist</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async fromTemplate() {
    const pick = await Dialog.choose({
      title: 'Which kind of submission?',
      message: 'These are the documents such an application usually wants — not a claim about any authority\'s current rules.',
      options: CHECKLIST_TEMPLATES.map(t => ({
        value: t.name, label: t.name, detail: `${t.items.length} documents`, icon: 'i-form'
      }))
    });
    if (!pick) return this.open();
    const made = await Checklists.fromTemplate(pick);
    return this.detail(made.id);
  },

  async create() {
    const name = await Dialog.ask({ title: 'Name this checklist', placeholder: 'e.g. Visa application', ok: 'Create' });
    if (!name) return this.open();
    const made = await Checklists.save({ ...Checklists.empty(name) });
    return this.detail(made.id);
  },

  async detail(id) {
    const list = await Checklists.get(id);
    if (!list) return this.open();
    this.current = id;
    const resolved = await Checklists.resolve(list);
    const p = Checklists.progress(resolved);

    const row = (it, i) => {
      const s = CHECKLIST_STATUSES[it.state];
      return `
        <div class="rec" style="cursor:default">
          <span class="glyph">${icon(it.state === 'ready' ? 'i-check' : it.state === 'gone' ? 'i-warn' : 'i-doc')}</span>
          <span class="rec-body">
            <span class="t">${esc(it.label)}</span>
            <span class="d">${it.file ? esc(it.file.name)
              : it.wasDeleted ? `${esc(it.fileName || 'the attached file')} is no longer here`
              : 'Nothing attached'}${it.due ? ` · due ${esc(new Date(it.due).toLocaleDateString())}` : ''}</span>
            ${it.note ? `<span class="d" style="color:var(--text-3)">${esc(it.note)}</span>` : ''}
          </span>
          <span style="display:flex;gap:6px;align-items:center">
            <span class="chip" data-tone="${s.tone}">${esc(s.label)}</span>
            <button class="btn btn-quiet btn-sm" data-act="ck-item" data-i="${i}">Options</button>
          </span>
        </div>`;
    };

    Sheet.open(`
      <h2 id="sheet-title">${esc(list.name)}</h2>
      <p class="sheet-sub">${p.ready} of ${p.required} ready · ${p.percent}% complete${
        p.nextDue ? ` · next due ${esc(new Date(p.nextDue).toLocaleDateString())}` : ''}</p>

      ${p.gone ? `<p class="tiny" style="margin-top:var(--s3);color:var(--danger)">
        ${p.gone} attached file${p.gone === 1 ? ' is' : 's are'} no longer in your files. Those items count as
        missing again rather than staying ticked.</p>` : ''}

      <div class="section" style="margin-top:var(--s4)">
        ${resolved.items.length ? resolved.items.map(row).join('')
          : '<p class="tiny">No items yet.</p>'}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="ck-add">${icon('i-plus')} Add an item</button>
        ${p.ready ? `<button class="btn btn-primary" data-act="ck-bundle">Build a bundle from the ${p.ready} attached</button>` : ''}
        <button class="btn btn-quiet" data-act="ck-menu">Checklist options</button>
        <button class="btn btn-quiet" data-act="ck-list">Back</button>
      </div>`);
  },

  async add() {
    const label = await Dialog.ask({ title: 'What document?', placeholder: 'e.g. Bank statement', ok: 'Add' });
    if (!label) return this.detail(this.current);
    const list = await Checklists.get(this.current);
    list.items.push(Checklists.newItem(label));
    await Checklists.save(list);
    return this.detail(this.current);
  },

  async item(i) {
    const list = await Checklists.get(this.current);
    const it = list.items[i];
    if (!it) return this.detail(this.current);

    Sheet.open(`
      <h2 id="sheet-title">${esc(it.label)}</h2>
      <p class="sheet-sub">${it.fileName ? esc(it.fileName) : 'Nothing attached yet'}</p>
      <div class="create-grid">
        ${[[it.fileId ? 'Replace file' : 'Attach a file', 'i-files', 'attach'],
           ...(it.fileId ? [['Detach', 'i-erase', 'detach']] : []),
           ['Set status', 'i-tag', 'status'],
           ['Add a note', 'i-write', 'note'],
           ['Set a deadline', 'i-clock', 'due'],
           [it.optional ? 'Mark required' : 'Mark optional', 'i-check', 'optional'],
           ['Remove item', 'i-erase', 'remove']]
          .map(([l, ic, a]) => `<button class="create-item" data-act="ck-do" data-do="${a}" data-i="${i}">
            <span class="glyph">${icon(ic)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="ck-back">Back</button>`);
  },

  async act(i, what) {
    const list = await Checklists.get(this.current);
    const it = list.items[i];
    if (!it) return this.detail(this.current);

    if (what === 'attach') {
      const candidates = State.files.filter(f => !f.vault);
      if (!candidates.length) { toast('No files to attach yet'); return this.item(i); }
      const id = await Dialog.choose({
        title: `Attach to “${it.label}”`,
        options: candidates.slice(0, 40).map(f => ({
          value: f.id, label: f.name, detail: `${f.type} · ${humanSize(f.size)}`, icon: 'i-doc'
        }))
      });
      if (!id) return this.item(i);
      const rec = await Storage.get(id);
      it.fileId = id; it.fileName = rec?.name || null;
      /* Attaching answers the question the status was standing in for, so a
         stale "needs scanning" does not survive the thing being provided. */
      it.status = null;
    }

    if (what === 'detach') { it.fileId = null; it.fileName = null; }

    if (what === 'status') {
      const options = Object.entries(CHECKLIST_STATUSES)
        .filter(([, v]) => !v.derived)
        .map(([k, v]) => ({ value: k, label: v.label, icon: 'i-tag' }));
      options.push({ value: '__clear', label: 'Work it out from the attachment', icon: 'i-check' });
      const pick = await Dialog.choose({ title: 'Status', options });
      if (!pick) return this.item(i);
      it.status = pick === '__clear' ? null : pick;
      if (pick === 'optional') it.optional = true;
    }

    if (what === 'note') {
      const note = await Dialog.ask({ title: 'Note', value: it.note || '', placeholder: 'Anything worth remembering', ok: 'Save' });
      if (note === null) return this.item(i);
      it.note = note;
    }

    if (what === 'due') {
      const due = await Dialog.ask({
        title: 'Deadline', value: it.due || '', placeholder: 'YYYY-MM-DD',
        message: 'Shown in the app and marked when overdue. Fylunor cannot send you a notification for it.',
        ok: 'Save'
      });
      if (due === null) return this.item(i);
      it.due = due && !isNaN(Date.parse(due)) ? due : null;
      if (due && !it.due) toast('That date could not be read — use YYYY-MM-DD');
    }

    if (what === 'optional') it.optional = !it.optional;

    if (what === 'remove') {
      const yes = await Dialog.confirm({
        title: `Remove “${it.label}”?`,
        message: 'Only the checklist entry goes. Any file attached to it stays exactly where it is.',
        ok: 'Remove', danger: true
      });
      if (!yes) return this.item(i);
      list.items.splice(i, 1);
    }

    await Checklists.save(list);
    return this.detail(this.current);
  },

  async menu() {
    const list = await Checklists.get(this.current);
    Sheet.open(`
      <h2 id="sheet-title">${esc(list.name)}</h2>
      <p class="sheet-sub">${list.items.length} item${list.items.length === 1 ? '' : 's'}</p>
      <div class="create-grid">
        ${[['Rename', 'i-write', 'rename'], ['Duplicate', 'i-organise', 'copy'], ['Delete', 'i-erase', 'delete']]
          .map(([l, ic, a]) => `<button class="create-item" data-act="ck-list-do" data-do="${a}">
            <span class="glyph">${icon(ic)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="ck-back">Back</button>`);
  },

  async listAct(what) {
    const list = await Checklists.get(this.current);
    if (what === 'rename') {
      const name = await Dialog.ask({ title: 'Rename checklist', value: list.name, ok: 'Rename' });
      if (!name) return this.menu();
      list.name = name;
      await Checklists.save(list);
      return this.detail(this.current);
    }
    if (what === 'copy') {
      const made = await Checklists.duplicate(this.current);
      toast('Duplicated');
      return this.detail(made.id);
    }
    if (what === 'delete') {
      const yes = await Dialog.confirm({
        title: `Delete “${list.name}”?`,
        message: 'The checklist goes. Every file attached to it stays exactly where it is.',
        ok: 'Delete', danger: true
      });
      if (!yes) return this.menu();
      await Checklists.remove(this.current);
      toast('Checklist deleted');
      return this.open();
    }
  },

  /** Hand the attached files, in list order, straight to the bundle builder. */
  async toBundle() {
    const resolved = await Checklists.resolve(await Checklists.get(this.current));
    const items = Checklists.attachments(resolved);
    if (!items.length) return toast('Nothing is attached yet');
    if (!State.can('bundle')) return Sheets.upgrade('bundle');
    BundleFlow.opts = emptyBundle();
    BundleFlow.opts.items = items;
    BundleFlow.opts.title = resolved.name;
    BundleFlow.result = null;
    BundleFlow.render();
  }
};

/* =========================================================
   Document Bundle
   ========================================================= */
const BundleFlow = {
  opts: null,
  result: null,

  async start(ids) {
    if (!State.can('bundle')) return Sheets.upgrade('bundle');
    const files = ids.map(id => State.files.find(f => f.id === id))
      .filter(f => f && ExportCentre.supports(f.kind));
    if (!files.length) return toast('Choose some documents a bundle can hold');

    this.opts = emptyBundle();
    this.opts.items = files.map(f => ({ type: 'file', id: f.id, name: f.name }));
    this.result = null;
    this.render();
  },

  render() {
    const o = this.opts;
    const files = o.items.filter(i => i.type === 'file').length;

    Sheet.open(`
      <h2 id="sheet-title">Document bundle</h2>
      <p class="sheet-sub">${files} document${files === 1 ? '' : 's'} · they are combined into a new file, and none of them is changed</p>

      <label class="form-field"><span>Title</span>
        <input id="bd-title" value="${esc(o.title)}" placeholder="e.g. Visa application"></label>
      <label class="form-field"><span>Description <span class="muted">— optional, on the cover</span></span>
        <textarea id="bd-desc" rows="2" placeholder="Supporting documents">${esc(o.description)}</textarea></label>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Order</h2></div>
        ${o.items.map((it, i) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(it.type === 'section' ? 'i-tag' : 'i-doc')}</span>
            <span class="rec-body">
              <span class="t">${it.type === 'section' ? esc(String(it.title || 'Section').toUpperCase()) : esc(it.name)}</span>
              <span class="d">${it.type === 'section' ? 'Section divider' : ''}</span>
            </span>
            <span style="display:flex;gap:4px">
              <button class="icon-btn" data-act="bd-up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
              <button class="icon-btn" data-act="bd-down" data-i="${i}" ${i === o.items.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
              <button class="icon-btn" data-act="bd-remove" data-i="${i}" aria-label="Remove">${icon('i-erase')}</button>
            </span>
          </div>`).join('')}
        <button class="btn btn-ghost btn-sm" style="margin-top:var(--s3)" data-act="bd-section">${icon('i-plus')} Add a section divider</button>
      </div>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        ${[['cover', 'Cover page', 'Title, description and date'],
           ['toc', 'Contents page', 'Lists each document and the page it starts on'],
           ['pageNumbers', 'Page numbers', 'Numbered through the whole bundle']]
          .map(([k, t, d]) => `
          <div class="opt-row">
            <div style="flex:1"><div class="t">${t}</div><div class="d">${d}</div></div>
            <button class="switch ${o[k] ? 'on' : ''}" data-act="bd-toggle" data-k="${k}"><i></i></button>
          </div>`).join('')}
        <div class="opt-row">
          <div style="flex:1"><div class="t">Output</div><div class="d">${
            o.output === 'pdf' ? 'One PDF' : 'A zip of numbered files, sections as folders'}</div></div>
          <div class="seg">
            <button class="${o.output === 'pdf' ? 'on' : ''}" data-act="bd-output" data-v="pdf">One PDF</button>
            <button class="${o.output === 'zip' ? 'on' : ''}" data-act="bd-output" data-v="zip">Zip</button>
          </div>
        </div>
      </div>

      <label class="form-field"><span>Watermark <span class="muted">— optional</span></span>
        <input id="bd-watermark" value="${esc(o.watermark)}" placeholder="e.g. COPY"></label>
      <label class="form-field"><span>Password <span class="muted">— optional</span></span>
        <input id="bd-password" type="password" autocomplete="new-password" value="${esc(o.password)}" placeholder="No password"></label>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="bd-build" ${files ? '' : 'disabled'}>Build the bundle</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  capture() {
    const v = id => $('#' + id)?.value ?? '';
    Object.assign(this.opts, {
      title: v('bd-title'), description: v('bd-desc'),
      watermark: v('bd-watermark'), password: v('bd-password')
    });
    return this.opts;
  },

  toggle(k) { this.capture(); this.opts[k] = !this.opts[k]; this.render(); },
  setOutput(v) { this.capture(); this.opts.output = v; this.render(); },
  move(i, d) {
    this.capture();
    const a = this.opts.items, j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    this.render();
  },
  remove(i) { this.capture(); this.opts.items.splice(i, 1); this.render(); },

  async addSection() {
    this.capture();
    const title = await Dialog.ask({ title: 'Section name', placeholder: 'e.g. Identity', ok: 'Add' });
    if (!title) return this.render();
    this.opts.items.push({ type: 'section', title });
    this.render();
  },

  async build() {
    const o = this.capture();
    Sheet.open(`<h2 id="sheet-title">Building…</h2><p class="sheet-sub" id="bd-stage">Reading the documents</p>
      <div class="ocr-bar" style="margin-top:var(--s3)"><i style="width:30%"></i></div>`);
    const stage = p => { const el = $('#bd-stage'); if (el) el.textContent = p.name ? `${p.stage} — ${p.name}` : p.stage; };

    try {
      const resolved = await Bundle.resolve(o.items, stage);
      const bad = resolved.filter(r => r.type === 'file' && !r.pages);
      this.result = o.output === 'zip'
        ? { ...(await Bundle.zip(resolved, o, stage)), kind: 'zip' }
        : { ...(await Bundle.single(resolved, o, stage)), kind: 'pdf' };
      this.result.skipped = bad.map(b => b.name);
      this.renderResult();
    } catch (err) {
      Sheet.open(`<h2 id="sheet-title">Could not build that</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="bd-back">Change something</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }
  },

  renderResult() {
    const r = this.result;
    Sheet.open(`
      <h2 id="sheet-title">Bundle ready</h2>
      <p class="sheet-sub">${r.kind === 'zip'
        ? `${r.count} files · ${humanSize(r.blob.size)}`
        : `${r.pages} page${r.pages === 1 ? '' : 's'} plus ${r.front} of front matter · ${humanSize(r.blob.size)}`}</p>

      ${r.skipped?.length ? `<p class="tiny" style="margin-top:var(--s4)">
        Left out because ${r.skipped.length === 1 ? 'it' : 'they'} could not be read:
        ${esc(r.skipped.join(', '))}.</p>` : ''}

      ${r.kind === 'zip' ? `<p class="tiny" style="margin-top:var(--s4)">
        The files are stored rather than compressed, so the zip is about the size of its
        contents — PDFs and photos are already compressed and squeezing them again gains
        almost nothing.</p>` : ''}

      <p class="tiny" style="margin-top:var(--s4)">Every document you chose is untouched.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="bd-save">Save the bundle</button>
        <button class="btn btn-ghost" data-act="bd-download">Download</button>
        <button class="btn btn-quiet" data-act="close-sheet">Discard</button>
      </div>`);
  },

  name() {
    const base = (this.opts.title || 'Bundle').replace(/[\\/:*?"<>|]/g, '-');
    return this.result.kind === 'zip' ? `${base}.zip` : `${base}.pdf`;
  },

  async save() {
    if (!this.result) return;
    if (this.result.kind === 'zip') {
      // A zip is not a document Fylunor can open, so downloading is the honest
      // action rather than filing something the app cannot read back.
      downloadBlob(this.result.blob, this.name());
      Sheet.close();
      return toast('Downloaded — a zip is not something Fylunor opens');
    }
    await Storage.save({ name: this.name(), kind: 'pdf', bucket: 'recent' }, this.result.blob);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(`Saved ${this.name()}`);
  },

  download() {
    if (this.result) downloadBlob(this.result.blob, this.name());
  }
};

/* =========================================================
   Privacy Share
   ========================================================= */
const PrivacyFlow = {
  rec: null,
  opts: null,
  result: null,

  async start(rec) {
    if (!State.can('privacy-share')) return Sheets.upgrade('privacy-share');
    this.rec = rec;
    this.result = null;
    this.opts = {
      phrases: [], stripMetadata: true, flatten: false, password: '',
      watermark: { recipient: '', purpose: '', includeDate: true, custom: '' }
    };
    this.render();
  },

  /* The two documents are named as separate things from the first screen.
     Redaction cannot be undone, so a user who confuses the copy with the
     original has lost something permanently. */
  header() {
    return `
      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Original</div>
            <div class="d">${esc(this.rec.name)} — stays exactly as it is</div></div>
          <span class="chip" data-tone="ok">Untouched</span>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Sharing copy</div>
            <div class="d">A new file, with less in it</div></div>
          <span class="chip">${this.result ? 'Ready' : 'Not made yet'}</span>
        </div>
      </div>`;
  },

  render() {
    const o = this.opts, w = o.watermark;
    const preview = Privacy.watermarkText(w);

    Sheet.open(`
      <h2 id="sheet-title">Privacy Share</h2>
      <p class="sheet-sub">Prepare a copy that is safe to send to one person.</p>
      ${this.header()}

      <label class="form-field"><span>Information to remove <span class="muted">— one per line</span></span>
        <textarea id="pv-phrases" rows="3" placeholder="Account number&#10;Phone number">${esc(o.phrases.join('\n'))}</textarea></label>
      <p class="tiny">Each line is searched for and permanently removed. The result is read back
        and checked; if anything is still readable the copy is refused rather than saved.</p>

      <label class="form-field"><span>Who is it for <span class="muted">— appears as a watermark</span></span>
        <input id="pv-recipient" value="${esc(w.recipient)}" placeholder="e.g. ABC Bank"></label>
      <label class="form-field"><span>What for</span>
        <input id="pv-purpose" value="${esc(w.purpose)}" placeholder="e.g. Rental verification"></label>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Include today's date</div>
            <div class="d">${preview ? esc(preview) : 'Nothing to watermark yet'}</div></div>
          <button class="switch ${w.includeDate ? 'on' : ''}" data-act="pv-toggle" data-k="includeDate"><i></i></button>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Remove metadata</div>
            <div class="d">Author, title and creator fields</div></div>
          <button class="switch ${o.stripMetadata ? 'on' : ''}" data-act="pv-toggle" data-k="stripMetadata"><i></i></button>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Flatten</div>
            <div class="d">Text cannot be selected, copied or edited afterwards</div></div>
          <button class="switch ${o.flatten ? 'on' : ''}" data-act="pv-toggle" data-k="flatten"><i></i></button>
        </div>
      </div>

      <label class="form-field"><span>Password for the copy <span class="muted">— optional</span></span>
        <input id="pv-password" type="password" autocomplete="new-password" value="${esc(o.password)}" placeholder="No password"></label>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="pv-run">Make the sharing copy</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  capture() {
    const v = id => $('#' + id)?.value ?? '';
    this.opts.phrases = v('pv-phrases').split('\n').map(s => s.trim()).filter(Boolean);
    this.opts.watermark.recipient = v('pv-recipient');
    this.opts.watermark.purpose = v('pv-purpose');
    this.opts.password = v('pv-password');
    return this.opts;
  },

  toggle(key) {
    this.capture();
    if (key === 'includeDate') this.opts.watermark.includeDate = !this.opts.watermark.includeDate;
    else this.opts[key] = !this.opts[key];
    this.render();
  },

  async run() {
    const o = this.capture();
    const steps = Privacy.plan(o);
    if (!steps.length) return toast('Choose at least one thing to change');

    const yes = await Dialog.confirm({
      title: 'Make the sharing copy?',
      message: `${steps.join('\n')}\n\nThe original is not changed. Removing information cannot be undone in the copy.`,
      ok: 'Make the copy'
    });
    if (!yes) return this.render();

    Sheet.open(`<h2 id="sheet-title">Preparing…</h2>
      <p class="sheet-sub" id="pv-stage">Starting</p>
      <div class="ocr-bar" style="margin-top:var(--s3)"><i style="width:35%"></i></div>`);

    try {
      this.result = await Privacy.build(this.rec, o, stage => {
        const el = $('#pv-stage'); if (el) el.textContent = stage;
      });
      this.renderResult();
    } catch (err) {
      Sheet.open(`
        <h2 id="sheet-title">Nothing was saved</h2>
        <p class="sheet-sub">${esc(err.message || 'The copy could not be made.')}</p>
        <p class="tiny" style="margin-top:var(--s4)">Your original is untouched.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="pv-back">Change something</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }
  },

  renderResult() {
    const r = this.result;
    Sheet.open(`
      <h2 id="sheet-title">Sharing copy ready</h2>
      <p class="sheet-sub">${esc(r.name)} · ${humanSize(r.blob.size)}</p>
      ${this.header()}

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">What was done</h2></div>
        ${r.done.map(d => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-check')}</span>
            <span class="rec-body"><span class="t">${esc(d.charAt(0).toUpperCase() + d.slice(1))}</span></span>
          </div>`).join('')}
      </div>

      ${r.redaction ? `<p class="tiny" style="margin-top:var(--s4)">
        The copy was read back and checked: none of the removed text is readable in it.
        ${r.redaction.lostImages ? `Note that ${r.redaction.lostImages} image${r.redaction.lostImages === 1 ? '' : 's'} could not be carried over by that method.` : ''}</p>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="pv-save">Save the copy</button>
        ${Share.supported ? '<button class="btn btn-ghost" data-act="pv-share">Share it now</button>' : ''}
        <button class="btn btn-quiet" data-act="close-sheet">Discard the copy</button>
      </div>`);
  },

  async save() {
    if (!this.result) return;
    await Storage.save({
      name: this.result.name, kind: 'pdf', bucket: 'recent',
      folderId: this.rec.folderId ?? null
    }, this.result.blob);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(`Saved ${this.result.name} — the original is unchanged`);
  },

  async share() {
    if (!this.result) return;
    const file = new File([this.result.blob], this.result.name, { type: 'application/pdf' });
    if (!Share.canShare(file)) {
      downloadBlob(this.result.blob, this.result.name);
      return toast('Sharing is not available here — downloaded instead');
    }
    try { await navigator.share({ files: [file], title: this.result.name }); }
    catch (err) { if (err?.name !== 'AbortError') downloadBlob(this.result.blob, this.result.name); }
  }
};

/* =========================================================
   Portal Submission
   ========================================================= */
const PortalFlow = {
  rec: null, req: null, facts: null, checks: null, result: null,

  async start(rec) {
    if (!State.can('portal')) return Sheets.upgrade('portal');
    this.rec = rec; this.result = null;
    await Portal.seedExamples();
    return this.pickRequirement();
  },

  summarise(p) {
    const bits = [];
    if (p.format) bits.push(p.format.toUpperCase());
    if (p.maxBytes) bits.push(`under ${humanSize(p.maxBytes)}`);
    if (p.width && p.height) bits.push(`${p.width}×${p.height}`);
    if (p.maxPages) bits.push(`max ${p.maxPages} pages`);
    if (p.colour) bits.push(p.colour);
    if (!p.passwordAllowed) bits.push('no password');
    return bits.join(' · ') || 'no rules set';
  },

  async pickRequirement() {
    const presets = await Portal.listPresets();
    Sheet.open(`
      <h2 id="sheet-title">What does the upload need?</h2>
      <p class="sheet-sub">${esc(this.rec.name)} · ${humanSize(this.rec.size)}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${presets.map(p => `
          <button class="rec" data-act="pt-use" data-id="${esc(p.id)}">
            <span class="glyph">${icon(p.favourite ? 'i-star-on' : 'i-check')}</span>
            <span class="rec-body"><span class="t">${esc(p.name)}</span>
              <span class="d">${esc(this.summarise(p))}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')}
      </div>

      <p class="tiny" style="margin-top:var(--s4)">These are your own notes about what a portal
        asked for. Fylunor does not know any portal's current rules — check them on the site
        before relying on one.</p>

      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="close-sheet">Cancel</button>`);
  },

  async use(id) {
    const presets = await Portal.listPresets();
    this.req = presets.find(p => p.id === id);
    if (!this.req) return this.pickRequirement();
    return this.analyse();
  },

  async analyse() {
    Sheet.open(`<h2 id="sheet-title">Checking…</h2>
      <p class="sheet-sub">${esc(this.rec.name)} against ${esc(this.req.name)}</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:45%"></i></div>`);
    try {
      this.facts = await Portal.inspect(this.rec);
      this.checks = Portal.checks(this.facts, this.req);
    } catch (err) {
      return Sheet.open(`<h2 id="sheet-title">Could not read that file</h2>
        <p class="sheet-sub">${esc(err.message || 'It may be damaged or password protected.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    this.renderChecks(false);
  },

  renderChecks(forResult) {
    const checks = forResult ? this.result.checks : this.checks;
    const ready = Portal.ready(checks);
    const fixable = Portal.fixable(checks);
    const name = forResult ? this.result.name : this.rec.name;

    Sheet.open(`
      <h2 id="sheet-title">${ready ? 'Ready to upload' : 'Needs attention'}</h2>
      <p class="sheet-sub">${esc(name)} · ${esc(this.req.name)}</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        ${checks.map(c => `
          <div class="opt-row">
            <div style="flex:1">
              <div class="t">${esc(c.label)}</div>
              <div class="d">${esc(c.actual)}${c.ok ? '' : ` · needs ${esc(c.required)}`}</div>
              ${!c.ok && c.note ? `<div class="d" style="color:var(--text-3)">${esc(c.note)}</div>` : ''}
            </div>
            <span class="chip" data-tone="${c.ok ? 'ok' : 'danger'}">${c.ok ? 'OK' : 'Fix'}</span>
          </div>`).join('')}
      </div>

      ${forResult ? `<p class="tiny" style="margin-top:var(--s4)">
        Checked again on the file that came out, not on the original — a fix for one rule
        can break another.</p>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${!ready && fixable.length && !forResult
          ? `<button class="btn btn-primary" data-act="pt-fix">Fix ${fixable.length} and make a copy</button>` : ''}
        ${forResult ? '<button class="btn btn-primary" data-act="pt-save">Save the upload-ready copy</button>' : ''}
        <button class="btn btn-quiet" data-act="close-sheet">${forResult ? 'Discard' : 'Close'}</button>
      </div>`);
  },

  async fix() {
    Sheet.open(`<h2 id="sheet-title">Fixing…</h2><p class="sheet-sub" id="pt-stage">Starting</p>
      <div class="ocr-bar" style="margin-top:var(--s3)"><i style="width:35%"></i></div>`);
    try {
      const out = await Portal.repair(this.rec, this.req, this.checks, stage => {
        const el = $('#pt-stage'); if (el) el.textContent = stage;
      });
      /* The point of the feature: read back what actually came out rather than
         assuming the fix did what it intended. */
      const facts = await this.inspectBlob(out);
      this.result = { ...out, facts, checks: Portal.checks(facts, this.req) };
      this.renderChecks(true);
    } catch (err) {
      Sheet.open(`<h2 id="sheet-title">Could not fix that</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
  },

  /** Inspect a blob that is not in storage yet — the repaired copy. */
  async inspectBlob(out) {
    const facts = {
      kind: out.kind, name: out.name, bytes: out.blob.size,
      ext: (out.name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase()
    };
    if (out.kind === 'image') {
      const bmp = await createImageBitmap(out.blob);
      facts.width = bmp.width; facts.height = bmp.height; bmp.close?.();
      facts.orientation = facts.width === facts.height ? 'square'
        : facts.width > facts.height ? 'landscape' : 'portrait';
      facts.dpi = Portal.dpiOf(new Uint8Array(await out.blob.arrayBuffer()));
      facts.grayscale = await Portal.isGrayscale(out.blob);
      facts.format = facts.ext === 'png' ? 'png' : 'jpg';
    } else {
      const bytes = new Uint8Array(await out.blob.arrayBuffer());
      facts.format = 'pdf';
      facts.encrypted = PdfSec.isEncrypted(bytes);
      if (!facts.encrypted) {
        try {
          facts.pages = await PdfOps.pageCount(bytes);
          const sizes = await PdfView.pageSizes(bytes).catch(() => null);
          const f = sizes && sizes[0];
          if (f) facts.orientation = f.width === f.height ? 'square'
            : f.width > f.height ? 'landscape' : 'portrait';
        } catch { /* the checks report what they can */ }
      }
    }
    return facts;
  },

  async save() {
    if (!this.result) return;
    await Storage.save({
      name: this.result.name, kind: this.result.kind, bucket: 'recent',
      folderId: this.rec.folderId ?? null
    }, this.result.blob);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(`Saved ${this.result.name}`);
  }
};

/* =========================================================
   Activity & Undo
   ========================================================= */
const ActivityFlow = {
  fileId: null,

  async open(fileId = null) {
    this.fileId = fileId;
    const entries = await Activity.list({ limit: 120, fileId });
    const rec = fileId ? await Storage.get(fileId) : null;

    const when = at => relativeTime(at);
    const row = e => {
      const detail = Activity.describe(e);
      const can = Activity.undoable(e);
      return `
        <div class="rec" style="cursor:default">
          <span class="glyph">${icon(e.undoneAt ? 'i-clock' : can ? 'i-organise' : 'i-warn')}</span>
          <span class="rec-body">
            <span class="t">${esc(Activity.LABELS[e.action] || e.action)}${e.undoneAt ? ' · undone' : ''}</span>
            <span class="d">${esc(e.fileName || 'a file')}${detail ? ' · ' + esc(detail) : ''}</span>
            <span class="d" style="color:var(--text-3)">${esc(when(e.at))}</span>
          </span>
          ${e.undoneAt
            ? (e.undo?.kind === 'fields'
                ? `<button class="btn btn-quiet btn-sm" data-act="act-redo" data-id="${e.id}">Redo</button>` : '')
            : (can
                ? `<button class="btn btn-ghost btn-sm" data-act="act-undo" data-id="${e.id}">Undo</button>`
                : '<span class="d" style="color:var(--text-3);white-space:nowrap">Cannot be undone</span>')}
        </div>`;
    };

    Sheet.open(`
      <h2 id="sheet-title">${fileId ? 'History' : 'Activity'}</h2>
      <p class="sheet-sub">${fileId
        ? `Everything that has happened to ${esc(rec?.name || 'this file')}.`
        : 'What has happened to your files, and a way back from most of it.'}</p>

      ${entries.length ? `
        <div class="section" style="margin-top:var(--s4)">
          ${entries.map(row).join('')}
        </div>` : `
        <p class="tiny" style="margin-top:var(--s4)">Nothing yet. Renaming, moving, tagging,
        trashing or editing a file will show up here.</p>`}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${entries.length && !fileId ? '<button class="btn btn-quiet" data-act="act-clear">Clear this list</button>' : ''}
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async undo(id) {
    try {
      const r = await Activity.undo(id);
      await Workspace.reload();
      Dashboard.renderFilesTab?.();
      App.refresh();
      toast(`Undone — ${esc(r.fileName || 'file')} put back`);
    } catch (err) {
      toast(err.message || 'Could not undo that');
    }
    return this.open(this.fileId);
  },

  async redo(id) {
    try {
      await Activity.redo(id);
      await Workspace.reload();
      Dashboard.renderFilesTab?.();
      App.refresh();
      toast('Redone');
    } catch (err) {
      toast(err.message || 'Could not redo that');
    }
    return this.open(this.fileId);
  },

  async clear() {
    const yes = await Dialog.confirm({
      title: 'Clear the activity list?',
      message: 'The list goes; your files are untouched. Anything still shown as undoable stops being undoable from here.',
      ok: 'Clear list', danger: true
    });
    if (!yes) return this.open(this.fileId);
    await Activity.clear();
    toast('Activity cleared');
    return this.open(this.fileId);
  }
};

/* =========================================================
   Brand Kit
   ========================================================= */
const BrandFlow = {
  draft: null,

  async list() {
    if (!State.can('brand-kit')) return Sheets.upgrade('brand-kit');
    const all = await Brand.list();

    Sheet.open(`
      <h2 id="sheet-title">Brand Kit</h2>
      <p class="sheet-sub">Your details, typed once and stamped onto invoices and resumes.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${all.length ? all.map(b => `
          <div class="rec" style="cursor:default">
            <span class="glyph" style="background:${esc(b.colour)};color:#fff">
              ${b.logo ? `<img src="${esc(b.logo)}" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:inherit;background:#fff">` : icon('i-user')}
            </span>
            <span class="rec-body">
              <span class="t">${esc(b.name)}${b.isDefault ? ' · default' : ''}</span>
              <span class="d">${esc(b.business.name || 'No business name')}${b.business.email ? ` · ${esc(b.business.email)}` : ''}</span>
            </span>
            <button class="btn btn-quiet btn-sm" data-act="brand-menu" data-id="${b.id}">Options</button>
          </div>`).join('') : '<p class="tiny">No brands yet. Add one and it fills in every invoice you make.</p>'}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="brand-new">${icon('i-plus')} New brand</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  edit(profile) {
    this.draft = profile ? structuredClone(profile) : Brand.empty();
    this.render();
  },

  render() {
    const d = this.draft;
    const b = d.business;

    Sheet.open(`
      <h2 id="sheet-title">${d.id ? 'Edit brand' : 'New brand'}</h2>
      <p class="sheet-sub">Everything here is optional — fill in what you actually use.</p>

      <label class="form-field"><span>Profile name</span>
        <input id="br-name" value="${esc(d.name)}" placeholder="e.g. Consulting"></label>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Logo</div>
            <div class="d">${d.logo ? 'Set — appears at the top of invoices' : `PNG or JPEG, under ${humanSize(LOGO_MAX_BYTES)}`}</div></div>
          <div style="display:flex;gap:var(--s2);align-items:center">
            ${d.logo ? `<img src="${esc(d.logo)}" alt="Current logo" style="height:32px;max-width:72px;object-fit:contain;background:#fff;border-radius:6px">` : ''}
            <button class="btn btn-ghost btn-sm" data-act="brand-logo">${d.logo ? 'Change' : 'Choose'}</button>
            ${d.logo ? '<button class="btn btn-quiet btn-sm" data-act="brand-logo-clear">Remove</button>' : ''}
          </div>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Colour</div><div class="d">Used for headings and rules on generated PDFs</div></div>
          <input class="num-input" type="color" id="br-colour" value="${esc(d.colour)}" style="width:60px;padding:4px" aria-label="Brand colour">
        </div>
      </div>

      <label class="form-field"><span>Business name</span>
        <input id="br-bname" value="${esc(b.name)}" placeholder="Trading name"></label>
      <label class="form-field"><span>Email</span>
        <input id="br-email" type="email" value="${esc(b.email)}" placeholder="you@example.com"></label>
      <label class="form-field"><span>Phone</span>
        <input id="br-phone" value="${esc(b.phone)}" placeholder="Phone"></label>
      <label class="form-field"><span>Address</span>
        <textarea id="br-address" rows="3" placeholder="Street, city, postcode">${esc(b.address)}</textarea></label>
      <label class="form-field"><span>Tax or registration number</span>
        <input id="br-taxid" value="${esc(b.taxId)}" placeholder="GSTIN, VAT, company number"></label>
      <label class="form-field"><span>Website</span>
        <input id="br-website" value="${esc(b.website)}" placeholder="example.com"></label>
      <label class="form-field"><span>Payment details</span>
        <textarea id="br-payment" rows="3" placeholder="Bank, account, terms — printed on invoices">${esc(d.payment)}</textarea></label>
      <label class="form-field"><span>Footer note</span>
        <input id="br-footer" value="${esc(d.footer)}" placeholder="e.g. Thank you for your business"></label>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Use this one by default</div>
            <div class="d">New invoices and resumes start from it</div></div>
          <button class="switch ${d.isDefault ? 'on' : ''}" id="br-default" data-act="brand-toggle-default"><i></i></button>
        </div>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="brand-save">Save brand</button>
        <button class="btn btn-quiet" data-act="brand-list">Cancel</button>
      </div>`);
  },

  /* Read the form back before anything that re-renders the sheet, or typed
     values vanish the moment a logo is picked. */
  capture() {
    const v = id => $('#' + id)?.value ?? '';
    const d = this.draft;
    d.name = v('br-name');
    d.colour = v('br-colour') || d.colour;
    d.payment = v('br-payment');
    d.footer = v('br-footer');
    d.business = {
      name: v('br-bname'), email: v('br-email'), phone: v('br-phone'),
      address: v('br-address'), taxId: v('br-taxid'), website: v('br-website')
    };
    if ($('#br-default')) d.isDefault = $('#br-default').classList.contains('on');
    return d;
  },

  pickLogo() {
    this.capture();
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg';
    input.addEventListener('change', async () => {
      try {
        this.draft.logo = await Brand.readLogo(input.files?.[0]);
        this.render();
      } catch (err) {
        toast(err.message || 'Could not use that image');
      }
    });
    input.click();
  },

  clearLogo() { this.capture(); this.draft.logo = null; this.render(); },

  async save() {
    const d = this.capture();
    if (!d.name.trim() && !d.business.name.trim()) {
      toast('Give the brand a name');
      return $('#br-name')?.focus();
    }
    await Brand.save(d);
    toast('Brand saved');
    this.list();
  },

  async menu(id) {
    const b = await Brand.get(id);
    if (!b) return this.list();
    Sheet.open(`
      <h2 id="sheet-title">${esc(b.name)}</h2>
      <p class="sheet-sub">${esc(b.business.name || 'No business name')}</p>
      <div class="create-grid">
        ${[['Edit', 'i-write', 'edit'], ...(b.isDefault ? [] : [['Make default', 'i-star', 'default']]),
           ['Delete', 'i-erase', 'delete']]
          .map(([l, ic, a]) => `<button class="create-item" data-act="brand-do" data-do="${a}" data-id="${b.id}">
            <span class="glyph">${icon(ic)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="brand-list">Back</button>`);
  },

  async act(id, what) {
    const b = await Brand.get(id);
    if (!b) return this.list();
    if (what === 'edit') return this.edit(b);
    if (what === 'default') { await Brand.setDefault(id); toast(`"${b.name}" is the default`); return this.list(); }
    if (what === 'delete') {
      const yes = await Dialog.confirm({
        title: `Delete "${b.name}"?`,
        message: 'Invoices and resumes you already made keep the details they were given — the brand was copied onto them, not linked.',
        ok: 'Delete', danger: true
      });
      if (!yes) return this.menu(id);
      await Brand.remove(id);
      toast('Brand deleted');
      return this.list();
    }
  },

  /* ---------- applying to a document ---------- */

  async applyTo(rec) {
    if (!State.can('brand-kit')) return Sheets.upgrade('brand-kit');
    const all = await Brand.list();
    if (!all.length) { toast('Make a brand first'); return this.list(); }

    const id = all.length === 1 ? all[0].id : await Dialog.choose({
      title: 'Which brand?',
      options: all.map(b => ({ value: b.id, label: b.name, detail: b.business.name || '', icon: 'i-user' }))
    });
    if (!id) return;

    const b = await Brand.get(id);
    const raw = await Storage.text(rec.id);
    let next;
    if (rec.kind === 'invoice') next = Brand.applyToInvoice(parseInvoice(raw), b);
    else if (rec.kind === 'resume') next = Brand.applyToResume(parseResume(raw), b);
    else return toast('A brand applies to invoices and resumes');

    await Storage.save({ ...rec, id: rec.id }, JSON.stringify(next));
    await Workspace.reload();
    App.refresh();
    toast(`"${b.name}" applied — the previous version is in this file's history`);
  }
};

/* =========================================================
   Pro settings
   Pro capabilities live wherever they belong — batch in the file list, redaction
   in a file's menu, the Brand Kit in settings. That is right for using them and
   useless for finding them, so this is the one screen that says what Pro does
   and where each part is.
   ========================================================= */
const ProFlow = {
  async settings() {
    const rows = Object.entries(PRO_FEATURES);
    const pro = State.isPro;

    Sheet.open(`
      <h2 id="sheet-title">${pro ? 'Fylunor Pro' : 'Fylunor Free'}</h2>
      <p class="sheet-sub">${esc(Billing.describe())}</p>
      <p class="tiny" style="margin-top:var(--s2)">${pro
        ? 'Everything below is switched on. Here is where each part lives.'
        : 'Everything below works — the Pro column is what changes if you upgrade.'}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${rows.map(([id, f]) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(pro ? 'i-check' : 'i-sparkle')}</span>
            <span class="rec-body">
              <span class="t">${esc(f.label)}</span>
              <span class="d">${esc(f.where)}</span>
              <span class="d" style="color:${pro ? 'var(--accent)' : 'var(--text-3)'}">
                ${pro ? esc(f.pro) : `Free: ${esc(f.free)} · Pro: ${esc(f.pro)}`}</span>
            </span>
          </div>`).join('')}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="pro-expiry">What happens if Pro ends</button>
        ${pro ? '' : (Billing.webStore ? `
          <button class="btn btn-primary" data-act="buy" data-plan="monthly">Subscribe monthly</button>
          <button class="btn btn-ghost" data-act="buy" data-plan="yearly">Subscribe yearly</button>`
          : '<button class="btn btn-primary" data-act="upgrade">Compare and turn Pro on</button>')}
        ${pro && Billing.isTesting()
          ? '<button class="btn btn-quiet" data-act="toggle-plan">Switch back to Free</button>' : ''}
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>

      <p class="tiny" style="margin-top:var(--s4);text-align:center">
        ${pro
          ? (Billing.isTesting()
              ? 'This switch is local to this device. Nothing has been charged.'
              : 'Manage or cancel this subscription wherever you bought it.')
          : (Billing.webStore
              ? 'The price is shown before you pay. A subscription follows your Google account, not this browser.'
              : 'Payment is not available here yet. The switch is local to this device.')}
      </p>`);
  },

  /**
   * Buy on the web. Razorpay shows the price and takes the payment; the server
   * decides the entitlement. Deliberately no price on the button — a number
   * typed here could disagree with the one actually charged.
   */
  async buy(plan) {
    try {
      const r = await Billing.purchaseWeb(plan);
      App.refresh();
      if (r.confirmed) {
        Sheet.open(`
          <h2 id="sheet-title">Fylunor Pro is on</h2>
          <p class="sheet-sub">Thank you. Everything is unlocked on any device you sign in to.</p>
          <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
      } else {
        /* The payment worked; only the confirmation is late. Saying "failed"
           here would be the worst thing this screen could do. */
        Sheet.open(`
          <h2 id="sheet-title">Payment received</h2>
          <p class="sheet-sub">${esc(r.message)}</p>
          <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
            <button class="btn btn-ghost" data-act="pro-recheck">Check again</button>
            <button class="btn btn-quiet" data-act="close-sheet">Close</button>
          </div>`);
      }
    } catch (err) {
      if (/cancelled/i.test(err.message || '')) return;   // not a failure
      toast(err.message || 'The purchase did not complete');
    }
  },

  async recheck() {
    const r = await Billing.refresh();
    App.refresh();
    if (State.isPro) return this.settings();
    toast(r.checked ? 'Not confirmed yet — try again in a moment' : (r.reason || 'Could not check just now'));
  },

  /** §12, stated the same way before and after the fact. */
  expiry() {
    const list = (items, tone) => items.map(t => `
      <div class="rec" style="cursor:default">
        <span class="glyph">${icon(tone === 'keep' ? 'i-check' : 'i-clock')}</span>
        <span class="rec-body"><span class="t" style="font-weight:520">${esc(t)}</span></span>
      </div>`).join('');

    Sheet.open(`
      <h2 id="sheet-title">If Pro ends</h2>
      <p class="sheet-sub">Nothing you made is taken away or locked. Automation stops; access does not.</p>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Stays exactly as it is</h2></div>
        ${list(PRO_EXPIRY.keeps, 'keep')}
      </div>

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Stops</h2></div>
        ${list(PRO_EXPIRY.stops, 'stop')}
      </div>

      <p class="tiny" style="margin-top:var(--s4)">
        Switching does not delete anything by itself. The one thing that changes over
        time is version history: on Free a file keeps its newest
        ${FREE_LIMITS.versions}, so older ones drop off as you save again.
        <strong>Pin any version you want to keep</strong> — pinned ones are never
        pruned, on either plan, however many there are.
      </p>

      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  /**
   * Turning Pro off says what will stop, first.
   *
   * The specification asks for the user to be warned before the first
   * limitation applies; the honest moment for that is the instant they choose
   * it, not after something quietly fails to run.
   */
  /** How many versions would eventually be pruned by the free cap. */
  async unpinnedOverCap() {
    const usage = await Cleaner.versionUsage();
    let over = 0;
    for (const f of usage.files) {
      const loose = (await Versions.list(f.fileId)).filter(v => !v.pinned).length;
      over += Math.max(0, loose - FREE_LIMITS.versions);
    }
    return over;
  },

  async toggle() {
    if (!State.isPro) {
      Billing.setPlan('pro', 'testing');
      Sheet.close(); App.refresh(); Ads.sync();
      return toast('Pro on for testing — nothing was charged');
    }

    /* Say the one thing that is genuinely lossy, and say what to do about it,
       BEFORE the switch rather than after a version has quietly dropped off. */
    const overCap = await this.unpinnedOverCap();
    const yes = await Dialog.confirm({
      title: 'Switch back to Free?',
      message: `${PRO_EXPIRY.stops.join('. ')}. Nothing is deleted right now, and every file, template, brand and workflow stays.`
        + (overCap
            ? ` But ${overCap} unpinned version${overCap === 1 ? '' : 's'} will drop off as you save again — pin any you want to keep first.`
            : ''),
      ok: 'Switch to Free'
    });
    if (!yes) return;

    Billing.setPlan('free');
    Sheet.close(); App.refresh(); Ads.sync();
    toast('Switched back to Free — nothing was removed');
  }
};

/* =========================================================
   OCR review
   OCR is a guess, and a guess presented as a result is the problem. Tesseract
   already reports how sure it is of every word; this shows the page with the
   doubtful ones marked so they can be read against the original and fixed,
   rather than discovered months later inside a search that found nothing.

   Works on the page IMAGES a scan keeps beside its PDF, so — like the scanner
   cleanup — it needs no pdf.js rendering.
   ========================================================= */
const ReviewFlow = {
  rec: null,
  pages: [],        // [{ blob, ocr:{ text, confidence, words:[{text,bbox,confidence,edited}] } }]
  index: 0,
  dirty: false,
  LOW: 70,          // below this, a word is worth a second look

  /** Open from a finished OCR run, or from a file that was read earlier. */
  async start(rec, pages = null) {
    if (!State.can('ocr-review')) return Sheets.upgrade('ocr-review');
    this.rec = rec;
    this.index = 0;
    this.dirty = false;

    if (pages) { this.pages = pages; return this.render(); }

    Sheet.open(`
      <h2 id="sheet-title">Review text</h2>
      <p class="sheet-sub">Loading what was read…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    const saved = rec.props?.ocrPages;
    const blobs = await OcrFlow.pagesFor(rec).catch(() => []);
    if (!saved?.length || !blobs.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing to review yet</h2>
        <p class="sheet-sub">${esc(rec.name)} has not been read, or its page images are gone.</p>
        <p class="tiny" style="margin-top:var(--s4)">Run Extract on it first — the review needs both the
          text and the picture it came from, so they can be compared.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    /* If the saved text and the stored pictures disagree in number, the file has
       changed since it was read — pages added, or a cleanup that rebuilt them.
       Showing whichever pages happen to line up would quietly review the wrong
       picture against the wrong text, so say so instead. */
    if (saved.length !== blobs.length) {
      return Sheet.open(`
        <h2 id="sheet-title">This has changed since it was read</h2>
        <p class="sheet-sub">${esc(rec.name)} now has ${blobs.length} page${blobs.length === 1 ? '' : 's'},
          but the saved text covers ${saved.length}.</p>
        <p class="tiny" style="margin-top:var(--s4)">Reviewing them side by side would mean checking
          one page's text against another page's picture. Read it again and the two will match.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="file-do" data-do="ocr" data-id="${rec.id}">Read it again</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }

    this.pages = saved.map((ocr, i) => ({ blob: blobs[i], ocr }));
    this.render();
  },

  page() { return this.pages[this.index]; },

  lowCount(ocr) { return (ocr.words || []).filter(w => !w.edited && w.confidence < this.LOW).length; },

  render() {
    const p = this.page();
    if (!p) return Sheet.close();
    const { ocr } = p;
    const low = this.lowCount(ocr);
    const edited = (ocr.words || []).filter(w => w.edited).length;
    const url = URL.createObjectURL(p.blob);

    /* Percentages of the natural image size — the container is the image, so
       the boxes line up whatever width it is displayed at. */
    const nw = ocr.imageWidth || 1, nh = ocr.imageHeight || 1;
    const boxes = (ocr.words || []).map((w, i) => {
      const b = w.bbox; if (!b) return '';
      const cls = w.edited ? 'is-edited' : (w.confidence < this.LOW ? 'is-low' : '');
      return `<button class="ocr-word ${cls}" data-act="ocr-word" data-i="${i}"
        style="left:${(b.x0 / nw * 100).toFixed(3)}%;top:${(b.y0 / nh * 100).toFixed(3)}%;
               width:${((b.x1 - b.x0) / nw * 100).toFixed(3)}%;height:${((b.y1 - b.y0) / nh * 100).toFixed(3)}%"
        title="${esc(w.text)} · ${Math.round(w.confidence)}% sure"
        aria-label="Correct ${esc(w.text)}, ${Math.round(w.confidence)} percent confident"></button>`;
    }).join('');

    Sheet.open(`
      <h2 id="sheet-title">Review text</h2>
      <p class="sheet-sub">${esc(this.rec.name)} · page ${this.index + 1} of ${this.pages.length} ·
        ${Math.round(ocr.confidence)}% confident overall</p>

      <div class="ocr-page" style="margin-top:var(--s4)">
        <img src="${url}" alt="Page ${this.index + 1}">
        ${boxes}
      </div>

      <div class="ocr-review-bar">
        <span class="count">${low
          ? `${low} word${low === 1 ? '' : 's'} worth checking`
          : 'Nothing marked on this page'}${edited ? ` · ${edited} corrected` : ''}</span>
        <span style="display:flex;gap:var(--s2)">
          <button class="btn btn-ghost btn-sm" data-act="ocr-prev" ${this.index ? '' : 'disabled'}>Back</button>
          <button class="btn btn-ghost btn-sm" data-act="ocr-next" ${this.index < this.pages.length - 1 ? '' : 'disabled'}>Next</button>
        </span>
      </div>

      <p class="tiny" style="margin-top:var(--s3)">
        Tap a marked word to correct it. Marks mean Tesseract was unsure, not that it was wrong —
        and an unmarked word can still be wrong, so the picture is the thing to read against.
      </p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="ocr-save" ${this.dirty ? '' : 'disabled'}>Save corrections</button>
        <button class="btn btn-ghost" data-act="ocr-pdf">Searchable PDF</button>
        <button class="btn btn-ghost" data-act="ocr-txt">Export the text</button>
        <button class="btn btn-quiet" data-act="ocr-close">${this.dirty ? 'Discard and close' : 'Close'}</button>
      </div>`);
  },

  async edit(i) {
    const w = this.page().ocr.words[i];
    if (!w) return;
    const next = await Dialog.ask({
      title: 'Correct this word',
      message: `Read as "${w.text}" · ${Math.round(w.confidence)}% confident`,
      value: w.text, ok: 'Use this'
    });
    if (next === null) return this.render();
    w.text = next;
    w.edited = true;
    w.confidence = 100;               // a person read it; that outranks the engine
    this.dirty = true;
    this.rebuildText();
    this.render();
  },

  /** Keep the page's plain text in step with the words it is made of. */
  rebuildText() {
    const ocr = this.page().ocr;
    ocr.text = (ocr.words || []).map(w => w.text).join(' ');
  },

  go(delta) {
    const next = this.index + delta;
    if (next < 0 || next >= this.pages.length) return;
    this.index = next;
    this.render();
  },

  async save() {
    const text = this.pages.map(p => p.ocr.text).join('\n\n').trim();
    const confidence = Math.round(
      this.pages.reduce((n, p) => n + p.ocr.confidence, 0) / this.pages.length);

    await Storage.patch(this.rec.id, {
      props: {
        ...(this.rec.props || {}),
        ocrText: text,
        ocrConfidence: confidence,
        ocrPages: this.pages.map(p => p.ocr),
        ocrReviewedAt: Date.now()
      }
    });
    this.dirty = false;
    await Workspace.reload();
    App.refresh();
    toast('Corrections saved — search will find them now');
    this.render();
  },

  async exportPdf() {
    Sheet.open(`<h2 id="sheet-title">Building the PDF…</h2>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:45%"></i></div>`);
    try {
      const bytes = await OCR.searchablePdf(this.pages);
      const base = (this.rec.name || 'Scan').replace(/\.[a-z0-9]+$/i, '');
      await Storage.save({ name: `${base} (searchable).pdf`, kind: 'pdf', bucket: 'recent',
                           folderId: this.rec.folderId ?? null },
                         new Blob([bytes], { type: 'application/pdf' }));
      await Workspace.reload(); App.refresh();
      toast('Saved a searchable PDF with your corrections');
    } catch (err) {
      toast('Could not build the PDF: ' + (err.message || 'unknown error'));
    }
    this.render();
  },

  exportText() {
    const text = this.pages.map(p => p.ocr.text).join('\n\n').trim();
    const base = (this.rec.name || 'Scan').replace(/\.[a-z0-9]+$/i, '');
    downloadBlob(new Blob([text], { type: 'text/plain' }), `${base}.txt`);
  },

  async close() {
    if (this.dirty) {
      const yes = await Dialog.confirm({
        title: 'Close without saving?',
        message: 'The corrections you made on this page would be lost.',
        ok: 'Discard them', danger: true
      });
      if (!yes) return this.render();
    }
    Sheet.close();
  }
};

/* =========================================================
   Scanner cleanup
   Operates on the page IMAGES, which is why it works: a scan keeps its pictures
   alongside its PDF, so nothing here has to rasterise anything. A multi-page
   scan is cleaned page by page and rebuilt with pdf-lib.
   ========================================================= */
const CleanupFlow = {
  rec: null,
  pages: [],        // source blobs
  report: null,     // analysis of page one
  opts: null,

  async start(rec) {
    if (!State.can('cleanup')) return Sheets.upgrade('cleanup');
    this.rec = rec;
    this.opts = { deskew: true, autoCrop: true, whiten: true, grayscale: false };

    Sheet.open(`
      <h2 id="sheet-title">Clean up</h2>
      <p class="sheet-sub">Looking at the page…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    try {
      this.pages = await this.sourcePages(rec);
    } catch (err) {
      return this.fail(err.message || 'Could not read that file.');
    }
    if (!this.pages.length) {
      return this.fail(rec.kind === 'scan'
        ? 'This scan has no page images stored — only scans made in Fylunor keep them.'
        : 'There is nothing readable in that file.');
    }

    try {
      const canvas = await Cleanup.toCanvas(this.pages[0]);
      this.report = Cleanup.analyse(canvas);
    } catch (err) {
      return this.fail(err.message || 'Could not read that image.');
    }
    this.render();
  },

  async sourcePages(rec) {
    if (rec.kind === 'image') {
      const blob = await Storage.blob(rec.id, 'image/png');
      return blob ? [blob] : [];
    }
    return Storage.auxBlobs(rec.id, 'page');
  },

  fail(message) {
    Sheet.open(`
      <h2 id="sheet-title">Cannot clean this up</h2>
      <p class="sheet-sub">${esc(message)}</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  render() {
    const r = this.report;
    const o = this.opts;
    const tilted = Math.abs(r.skew.degrees) >= 0.4 && r.skew.confidence > 0.05;

    const row = (key, title, detail, on) => `
      <div class="opt-row">
        <div style="flex:1"><div class="t">${title}</div><div class="d">${detail}</div></div>
        <button class="switch ${on ? 'on' : ''}" data-act="cu-toggle" data-k="${key}"><i></i></button>
      </div>`;

    Sheet.open(`
      <h2 id="sheet-title">Clean up</h2>
      <p class="sheet-sub">${esc(this.rec.name)} · ${this.pages.length} page${this.pages.length === 1 ? '' : 's'}</p>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">What was found</h2></div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          <div class="opt-row">
            <div style="flex:1"><div class="t">Tilt</div>
              <div class="d">${tilted
                ? `Off by ${Math.abs(r.skew.degrees).toFixed(1)}°`
                : r.skew.confidence <= 0.05
                  ? 'No text lines to measure against — left as it is'
                  : 'Straight already'}</div></div>
            <span class="chip" data-tone="${tilted ? 'info' : 'ok'}">${tilted ? `${Math.abs(r.skew.degrees).toFixed(1)}°` : 'OK'}</span>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Border</div>
              <div class="d">${r.croppable ? 'There is something around the page to trim' : 'The page fills the frame'}</div></div>
            <span class="chip" data-tone="${r.croppable ? 'info' : 'ok'}">${r.croppable ? 'Trim' : 'OK'}</span>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Paper</div>
              <div class="d">Brightest paper reads ${r.paperLevel} of 255${r.paperLevel < 235 ? ' — dim or tinted' : ''}</div></div>
            <span class="chip" data-tone="${r.paperLevel < 235 ? 'info' : 'ok'}">${r.paperLevel < 235 ? 'Whiten' : 'OK'}</span>
          </div>
          ${r.blank ? `
          <div class="opt-row">
            <div style="flex:1"><div class="t">This page looks blank</div>
              <div class="d">Almost no ink on it — worth checking before you keep it</div></div>
            <span class="chip" data-tone="warn">Blank</span>
          </div>` : ''}
        </div>
      </div>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">What to do</h2></div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          ${row('deskew', 'Straighten', tilted ? `Rotate it back ${Math.abs(r.skew.degrees).toFixed(1)}°` : 'Nothing to correct on this page', o.deskew)}
          ${row('autoCrop', 'Trim the edges', 'Cut away whatever is around the page', o.autoCrop)}
          ${row('whiten', 'Even out the light', 'Make the paper white without losing faint ink', o.whiten)}
          ${row('grayscale', 'Remove colour', 'Smaller, and what most upload forms want', o.grayscale)}
        </div>
      </div>

      ${this.pages.length > 1 ? `<p class="tiny" style="margin-top:var(--s3)">
        Every page gets the same treatment, each measured on its own.</p>` : ''}

      <p class="tiny muted" style="margin-top:var(--s3)">
        Saved as a new file. Your original is untouched.
      </p>

      <div id="cu-progress" hidden>
        <p class="tiny" id="cu-stage" style="margin-top:var(--s4)"></p>
        <div class="ocr-bar" style="margin-top:var(--s2)"><i id="cu-bar" style="width:0%"></i></div>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="cu-apply">Clean it up</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  toggle(key) {
    this.opts[key] = !this.opts[key];
    this.render();
  },

  progress({ stage, progress }, pageIndex) {
    const host = $('#cu-progress'); if (host) host.hidden = false;
    const s = $('#cu-stage');
    if (s) s.textContent = this.pages.length > 1
      ? `Page ${pageIndex + 1} of ${this.pages.length} — ${stage}…`
      : stage + '…';
    const bar = $('#cu-bar');
    if (bar) {
      const share = (pageIndex + (progress || 0)) / this.pages.length;
      bar.style.width = `${Math.round(share * 100)}%`;
    }
  },

  async apply() {
    if (!Object.values(this.opts).some(Boolean)) return toast('Nothing selected to do');
    $$('[data-act="cu-apply"]').forEach(b => b.disabled = true);

    const cleaned = [];
    const notes = new Set();
    try {
      for (const [i, page] of this.pages.entries()) {
        const out = await Cleanup.run(page, { ...this.opts, onProgress: p => this.progress(p, i) });
        cleaned.push(out.blob);
        out.applied.forEach(a => notes.add(a));
      }
    } catch (err) {
      return this.fail(err.message || 'Could not clean that up.');
    }

    const base = (this.rec.name || 'Scan').replace(/\.[a-z0-9]+$/i, '');
    let saved;
    if (this.rec.kind === 'image') {
      saved = await Storage.save({ name: `${base} (cleaned).png`, kind: 'image', bucket: 'recent',
                                   folderId: this.rec.folderId ?? null }, cleaned[0]);
    } else {
      // Rebuild the PDF from the cleaned pages — pdf-lib only, no rasterising.
      const pdf = await PdfOps.fromImages(cleaned);
      saved = await Storage.save({ name: `${base} (cleaned).pdf`, kind: 'scan', bucket: 'recent',
                                  folderId: this.rec.folderId ?? null }, pdf);
      // Keep the cleaned pictures too, so this file can be cleaned or read again.
      for (const [i, blob] of cleaned.entries()) await Storage.saveAux(saved.id, `page${i}`, blob);
    }

    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(notes.size ? `Done — ${[...notes].join(', ')}` : 'Saved a copy');
  }
};

/* =========================================================
   Redaction
   Search-driven rather than draw-a-box, because drawing needs the page on
   screen and this removes by text run. It also happens to be what people
   actually want: "take every account number out of this", not "cover this
   particular rectangle".
   ========================================================= */
const RedactFlow = {
  rec: null,
  bytes: null,
  phrases: [],
  hits: [],
  mode: 'auto',
  art: null,

  async start(rec) {
    if (!State.can('redact')) return Sheets.upgrade('redact');
    this.rec = rec;
    this.phrases = [];
    this.hits = [];
    this.mode = 'auto';

    Sheet.open(`
      <h2 id="sheet-title">Redact</h2>
      <p class="sheet-sub">Reading the file…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    try {
      const raw = await Storage.bytes(rec.id);
      this.bytes = new Uint8Array(raw);
      if (PdfSec.isEncrypted(this.bytes)) return this.fail('Unlock this PDF before redacting it.');
      this.art = Redact.analyse(this.bytes);
    } catch (err) {
      return this.fail(err.message || 'Could not read that file.');
    }
    this.render();
  },

  fail(message) {
    Sheet.open(`
      <h2 id="sheet-title">Cannot redact this</h2>
      <p class="sheet-sub">${esc(message)}</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  render() {
    Sheet.open(`
      <h2 id="sheet-title">Redact</h2>
      <p class="sheet-sub">${esc(this.rec.name)}</p>

      <p class="tiny" style="margin-top:var(--s4)">
        Type what must not appear — one per line. Every line of text containing it is
        removed from the document, not covered over. The result is checked before you
        get it back.
      </p>

      <label class="form-field" style="margin-top:var(--s3)"><span>Words to remove</span>
        <textarea id="rd-terms" rows="4" placeholder="e.g.&#10;1234-5678&#10;Jane Doe"
                  autocapitalize="off" spellcheck="false">${esc(this.phrases.join('\n'))}</textarea></label>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="rd-find">Find them</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  async find() {
    const raw = ($('#rd-terms')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
    if (!raw.length) return toast('Type at least one word to remove');
    this.phrases = raw;

    Sheet.open(`
      <h2 id="sheet-title">Searching…</h2>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:45%"></i></div>`);

    try {
      this.hits = await Redact.find(this.bytes, this.phrases);
    } catch (err) {
      return this.fail(err.message || 'Could not read the text in that PDF.');
    }
    this.preview();
  },

  preview() {
    const h = this.hits;
    if (!h.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing found</h2>
        <p class="sheet-sub">None of those words appear in this document's text.</p>
        <p class="tiny" style="margin-top:var(--s4)">A scan with no OCR has no text to search.
          Run Extract on it first, or check the spelling.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="rd-back">Try different words</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }

    const pages = [...new Set(h.map(x => x.page + 1))];
    const chosen = this.mode === 'auto' ? (this.art.images ? 'raster' : 'rebuild') : this.mode;
    const loses = chosen === 'rebuild' && (this.art.images || this.art.vectors);

    Sheet.open(`
      <h2 id="sheet-title">${h.length} line${h.length === 1 ? '' : 's'} will be removed</h2>
      <p class="sheet-sub">On page${pages.length === 1 ? '' : 's'} ${pages.join(', ')}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${h.slice(0, 8).map(x => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-erase')}</span>
            <span class="rec-body">
              <span class="t" style="font-weight:520">${esc(x.str.slice(0, 80))}</span>
              <span class="d">page ${x.page + 1} · matched ${esc(x.matched.join(', '))}</span>
            </span>
          </div>`).join('')}
        ${h.length > 8 ? `<p class="tiny" style="margin-top:var(--s2)">…and ${h.length - 8} more</p>` : ''}
      </div>

      <p class="tiny" style="margin-top:var(--s4)">
        Whole lines go, not just the matching words — boxing part of a line means guessing
        where a word sits inside it, and being slightly wrong there leaves the number showing.
        Removing too much is the safe way to be wrong.
      </p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">How</div>
            <div class="d">${chosen === 'rebuild'
              ? 'Rewrite the text, leaving those lines out — exact, and the rest stays real text'
              : 'Render to pixels and paint over — needed when there are pictures'}</div></div>
          <div class="seg">
            <button class="${chosen === 'rebuild' ? 'on' : ''}" data-act="rd-mode" data-v="rebuild">Rewrite</button>
            <button class="${chosen === 'raster' ? 'on' : ''}" data-act="rd-mode" data-v="raster">Flatten</button>
          </div>
        </div>
      </div>

      ${loses ? `<p class="tiny" style="margin-top:var(--s3);color:var(--text-2)">
        Rewriting cannot carry ${this.art.images ? `${this.art.images} image${this.art.images === 1 ? '' : 's'}` : 'the vector artwork'} across —
        that page would come back as text only. Choose Flatten to keep the look.</p>` : ''}

      <p class="tiny muted" style="margin-top:var(--s3)">
        Saved as a new file. Your original is untouched — delete it yourself once you have
        checked the result.
      </p>

      <div id="rd-progress" hidden>
        <p class="tiny" id="rd-stage" style="margin-top:var(--s4)"></p>
        <div class="ocr-bar" style="margin-top:var(--s2)"><i id="rd-bar" style="width:0%"></i></div>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-danger" data-act="rd-apply">Remove ${h.length} line${h.length === 1 ? '' : 's'}</button>
        <button class="btn btn-ghost" data-act="rd-back">Different words</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  progress({ stage, page, pages, progress }) {
    const host = $('#rd-progress'); if (host) host.hidden = false;
    const s = $('#rd-stage'); if (s) s.textContent = pages ? `${stage} ${page} of ${pages}` : stage + '…';
    const bar = $('#rd-bar'); if (bar) bar.style.width = `${Math.round((progress || 0) * 100)}%`;
  },

  async apply() {
    $$('[data-act="rd-apply"]').forEach(b => b.disabled = true);
    this.progress({ stage: 'Starting', progress: 0.05 });

    let out;
    try {
      out = await Redact.run(this.bytes, this.phrases, { mode: this.mode, onProgress: p => this.progress(p) });
    } catch (err) {
      /* The self-check refusing is the feature working, not a crash — say so in
         those terms, and be clear nothing was written. */
      return Sheet.open(`
        <h2 id="sheet-title">Not saved</h2>
        <p class="sheet-sub">${esc(err.message || 'Redaction failed.')}</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-ghost" data-act="rd-back">Try different words</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }

    const base = (this.rec.name || 'Document').replace(/\.[a-z0-9]+$/i, '');
    await Storage.save({ name: `${base} (redacted).pdf`, kind: 'pdf', bucket: 'recent', folderId: this.rec.folderId ?? null }, out.blob);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(`${out.found} line${out.found === 1 ? '' : 's'} removed and checked — saved as a new file`);
  }
};

/* =========================================================
   Print centre
   Printing a file as it stands is free — it is an escape route, like download
   and share, and putting a paywall in front of "get this onto paper" would be
   the same mistake as paywalling the Vault. What Pro adds is the layout:
   ranges, several pages per sheet, paper and orientation.
   ========================================================= */
const PrintFlow = {
  rec: null,
  bytes: null,
  opts: null,

  async start(rec) {
    this.rec = rec;
    this.opts = { pages: 'all', perSheet: 1, paper: 'a4', orientation: 'portrait' };

    Sheet.open(`
      <h2 id="sheet-title">Print</h2>
      <p class="sheet-sub">Preparing…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    try {
      this.bytes = await ExportCentre.sourcePdf(rec);
    } catch (err) {
      return this.fail(err.message || 'Could not read that file.');
    }
    if (!this.bytes) {
      return this.fail(ExportCentre.supports(rec?.kind)
        ? 'That file appears to be empty.'
        : 'Printing cannot render this kind of file yet — documents and spreadsheets have no PDF renderer.');
    }

    try {
      this.pageCount = await PdfOps.pageCount(this.bytes);
    } catch { this.pageCount = 0; }

    this.render();
  },

  fail(message) {
    Sheet.open(`
      <h2 id="sheet-title">Cannot print this</h2>
      <p class="sheet-sub">${esc(message)}</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  render() {
    const o = this.opts;
    const pro = State.can('print-layout');
    const lock = pro ? '' : ' <span class="chip" data-tone="pro">PRO</span>';

    Sheet.open(`
      <h2 id="sheet-title">Print</h2>
      <p class="sheet-sub">${esc(this.rec.name)}${this.pageCount ? ` · ${this.pageCount} page${this.pageCount === 1 ? '' : 's'}` : ''}</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1"><div class="t">Pages per sheet${lock}</div>
            <div class="d">Fits more on less paper</div></div>
          <div class="seg">
            ${PER_SHEET.map(p => `<button class="${o.perSheet === p.value ? 'on' : ''}" data-act="pr-per" data-v="${p.value}">${p.label}</button>`).join('')}
          </div>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Paper${lock}</div></div>
          <div class="seg">
            ${Object.entries(PAPER_SIZES).map(([id, p]) => `<button class="${o.paper === id ? 'on' : ''}" data-act="pr-paper" data-v="${id}">${p.label}</button>`).join('')}
          </div>
        </div>
        <div class="opt-row">
          <div style="flex:1"><div class="t">Orientation${lock}</div></div>
          <div class="seg">
            <button class="${o.orientation === 'portrait' ? 'on' : ''}" data-act="pr-orient" data-v="portrait">Portrait</button>
            <button class="${o.orientation === 'landscape' ? 'on' : ''}" data-act="pr-orient" data-v="landscape">Landscape</button>
          </div>
        </div>
      </div>

      <label class="form-field"><span>Pages${lock}</span>
        <input id="pr-pages" type="text" value="${esc(o.pages)}" placeholder="all, or 1-3, 5, 9-"
               autocapitalize="off" spellcheck="false" ${pro ? '' : 'disabled'}></label>

      <p class="tiny muted" style="margin-top:var(--s3)">
        Copies, double-sided, colour and which printer to use are set in your
        device's print dialog — no page can choose them for you. Paper size and
        orientation are a hint the dialog may override.
      </p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="pr-go">Print</button>
        <button class="btn btn-ghost" data-act="pr-save">Save the print layout instead</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  /* Every layout control funnels through here, so the gate is stated once. */
  set(key, value) {
    if (!State.can('print-layout')) return Sheets.upgrade('print-layout');
    this.opts[key] = key === 'perSheet' ? Number(value) : value;
    this.render();
  },

  readPages() {
    if (!State.can('print-layout')) return 'all';
    return $('#pr-pages')?.value || 'all';
  },

  async build() {
    const opts = { ...this.opts, pages: this.readPages() };
    return Printing.layout(this.bytes, opts);
  },

  async go() {
    let out;
    try {
      out = await this.build();
    } catch (err) {
      return toast(err.message || 'Could not lay that out');
    }

    Sheet.open(`
      <h2 id="sheet-title">Sent to the print dialog</h2>
      <p class="sheet-sub">${out.sourcePages} page${out.sourcePages === 1 ? '' : 's'} on
        ${out.sheets} sheet${out.sheets === 1 ? '' : 's'} · ${esc(out.paper)} ${esc(out.orientation)}</p>
      <p class="tiny" style="margin-top:var(--s4)">If nothing appeared, your browser may have blocked
        the print window — use "Save the print layout instead" and print that file.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);

    try {
      await Printing.send(out.blob);
    } catch (err) {
      toast(err.message || 'Could not open the print dialog');
    }
  },

  async save() {
    let out;
    try {
      out = await this.build();
    } catch (err) {
      return toast(err.message || 'Could not lay that out');
    }
    const base = (this.rec?.name || 'Document').replace(/\.[a-z0-9]+$/i, '');
    await Storage.save({ name: `${base} (print).pdf`, kind: 'pdf', bucket: 'recent', folderId: this.rec?.folderId ?? null }, out.blob);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast(`Saved — ${out.sheets} sheet${out.sheets === 1 ? '' : 's'}`);
  }
};

/* =========================================================
   Workflow builder
   A saved workflow is an ordered list of steps — the same list the batch
   workspace builds on the fly. So running one goes through Batch.run rather
   than a second runner: one place decides how steps are applied, how conditions
   are evaluated, and what cancel means.
   ========================================================= */
let WF_DRAFT = null;

const WorkflowFlow = {
  async list() {
    const saved = await Storage.listWorkflows();
    const cap = State.limit('workflows');
    const atCap = saved.length >= cap;

    Sheet.open(`
      <h2 id="sheet-title">Workflows</h2>
      <p class="sheet-sub">A saved chain of steps you can run over any number of files.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${saved.length ? saved.map(w => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-tools')}</span>
            <span class="rec-body">
              <span class="t">${esc(w.name)}</span>
              <span class="d">${esc(w.steps.map(s => WORKFLOW_STEPS[s.id]?.label || s.id).join(' → '))}</span>
            </span>
            <button class="btn btn-quiet btn-sm" data-act="wf-menu" data-id="${w.id}">Options</button>
          </div>`).join('') : '<p class="tiny">No workflows yet.</p>'}
      </div>

      ${atCap ? `<button class="selbar-note" data-act="upgrade" data-id="workflows" style="margin-top:var(--s3)">
        Free keeps ${cap} workflow${cap === 1 ? '' : 's'} — Pro saves as many as you like</button>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${atCap ? '' : `<button class="btn btn-primary" data-act="wf-new">${icon('i-plus')} New workflow</button>`}
        ${atCap ? '' : '<button class="btn btn-ghost" data-act="wf-templates">Start from a template</button>'}
        <button class="btn btn-ghost" data-act="wf-import">Import from a file</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  /* ---------- creating ---------- */

  async templates() {
    const pick = await Dialog.choose({
      title: 'Start from a template',
      message: 'Each one is a working chain you can change before saving.',
      options: WORKFLOW_TEMPLATES.map(t => ({ value: t.id, label: t.name, detail: t.detail, icon: 'i-template' }))
    });
    if (!pick) return this.list();
    const t = WORKFLOW_TEMPLATES.find(x => x.id === pick);
    WF_DRAFT = { name: t.name, startKind: t.startKind, steps: structuredClone(t.steps) };
    this.builder();
  },

  async blank() {
    const kinds = [...new Set(State.files.map(f => f.kind))];
    if (!kinds.length) return toast('Add a file first — a workflow runs over one');
    const startKind = await Dialog.choose({
      title: 'What does it start from?',
      message: 'Steps are offered based on the kind of file, so a workflow that cannot run cannot be built.',
      options: kinds.map(k => ({
        value: k, label: `${KIND_LABEL[k] || k} files`, icon: 'i-doc',
        detail: `${State.files.filter(f => f.kind === k).length} in your workspace`
      }))
    });
    if (!startKind) return this.list();
    WF_DRAFT = { name: '', startKind, steps: [] };
    this.builder();
  },

  /* ---------- the canvas ---------- */

  builder() {
    const d = WF_DRAFT;
    const check = Workflows.validate(d.steps, d.startKind);
    const endsAs = check.ok ? check.endsAs : d.startKind;
    const next = Workflows.availableFor(endsAs);

    Sheet.open(`
      <h2 id="sheet-title">${d.id ? 'Edit workflow' : 'New workflow'}</h2>
      <p class="sheet-sub">Starting from a ${esc(KIND_LABEL[d.startKind] || d.startKind)} file${check.ok ? '' : ' · this chain no longer runs'}</p>

      <label class="form-field"><span>Name</span>
        <input id="wf-name" value="${esc(d.name)}" placeholder="e.g. Receipt to text, filed"></label>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Steps</h2></div>
        ${d.steps.length ? d.steps.map((s, i) => {
          const def = WORKFLOW_STEPS[s.id];
          return `
          <div class="card" style="padding:var(--s3) var(--s4);margin-bottom:var(--s2)">
            <div style="display:flex;align-items:flex-start;gap:var(--s3)">
              <div style="flex:1">
                <div class="t">${i + 1}. ${esc(def?.label || s.id)}</div>
                ${s.argLabel ? `<div class="d">${esc(s.argLabel)}</div>` : ''}
                ${s.when?.length ? `<div class="d" style="color:var(--accent)">only if ${esc(Conditions.describe(s.when))}</div>` : ''}
              </div>
              <div style="display:flex;gap:4px">
                <button class="icon-btn" data-act="wf-up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move step ${i + 1} up">↑</button>
                <button class="icon-btn" data-act="wf-down" data-i="${i}" ${i === d.steps.length - 1 ? 'disabled' : ''} aria-label="Move step ${i + 1} down">↓</button>
                <button class="icon-btn" data-act="wf-step-remove" data-i="${i}" aria-label="Remove step ${i + 1}">${icon('i-erase')}</button>
              </div>
            </div>
            <div style="display:flex;gap:var(--s2);margin-top:var(--s3)">
              <button class="btn btn-ghost btn-sm" data-act="wf-when" data-i="${i}">
                ${s.when?.length ? `Conditions (${s.when.length})` : 'Add a condition'}</button>
            </div>
          </div>`;
        }).join('') : '<p class="tiny">No steps yet — pick one below.</p>'}
      </div>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Add a step</h2></div>
        ${next.length ? next.map(s => `
          <button class="rec" data-act="wf-step-add" data-id="${s.id}">
            <span class="glyph">${icon('i-plus')}</span>
            <span class="rec-body"><span class="t">${esc(s.label)}</span><span class="d">${esc(s.detail)}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')
        : `<p class="tiny">Nothing can follow a ${esc(KIND_LABEL[endsAs] || endsAs)} file.</p>`}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="wf-save" ${d.steps.length ? '' : 'disabled'}>Save workflow</button>
        <button class="btn btn-ghost" data-act="wf-dry" ${d.steps.length ? '' : 'disabled'}>Test on a sample file</button>
        <button class="btn btn-quiet" data-act="wf-list">Cancel</button>
      </div>`);
  },

  keepName() { WF_DRAFT.name = $('#wf-name')?.value ?? WF_DRAFT.name; },

  async addStep(id) {
    this.keepName();
    const def = WORKFLOW_STEPS[id];
    if (!def) return;
    const sample = State.files.find(f => f.kind === WF_DRAFT.startKind) || null;
    const got = await StepArgs.collect(def.needs, { sample, purpose: 'step' });
    if (!got) return this.builder();
    WF_DRAFT.steps.push({ id, arg: got.arg, argLabel: got.argLabel });
    this.builder();
  },

  move(i, delta) {
    this.keepName();
    const steps = WF_DRAFT.steps;
    const j = i + delta;
    if (j < 0 || j >= steps.length) return;
    [steps[i], steps[j]] = [steps[j], steps[i]];
    /* Reordering can make the chain impossible — the builder shows that in its
       header rather than silently refusing the move, so the fix is visible. */
    this.builder();
  },

  removeStep(i) {
    this.keepName();
    WF_DRAFT.steps.splice(i, 1);
    this.builder();
  },

  /* ---------- conditions ---------- */

  async conditions(i) {
    this.keepName();
    const step = WF_DRAFT.steps[i];
    const def = WORKFLOW_STEPS[step.id];

    Sheet.open(`
      <h2 id="sheet-title">${esc(def?.label || step.id)}</h2>
      <p class="sheet-sub">Runs only when every condition holds. A file that fails one has this
        step skipped — the rest of the workflow still runs on it.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${step.when?.length ? step.when.map((c, j) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-filter')}</span>
            <span class="rec-body"><span class="t">${esc(WORKFLOW_CONDITIONS[c.id]?.describe(c.arg) || c.id)}</span></span>
            <button class="btn btn-quiet btn-sm" data-act="wf-when-remove" data-i="${i}" data-j="${j}">Remove</button>
          </div>`).join('') : '<p class="tiny">No conditions — this step runs on every file.</p>'}
      </div>

      <div class="section" style="margin-top:var(--s4)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Add a condition</h2></div>
        ${Object.entries(WORKFLOW_CONDITIONS).map(([id, c]) => `
          <button class="rec" data-act="wf-when-add" data-i="${i}" data-id="${id}">
            <span class="glyph">${icon('i-filter')}</span>
            <span class="rec-body"><span class="t">${esc(c.label)}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')}
      </div>

      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="wf-back">Back to the workflow</button>`);
  },

  async addCondition(i, id) {
    const def = WORKFLOW_CONDITIONS[id];
    if (!def) return;
    const got = await StepArgs.collect(def.needs, { purpose: 'condition' });
    if (!got) return this.conditions(i);
    const step = WF_DRAFT.steps[i];
    step.when = [...(step.when || []), { id, arg: got.arg }];
    this.conditions(i);
  },

  removeCondition(i, j) {
    WF_DRAFT.steps[i].when.splice(j, 1);
    this.conditions(i);
  },

  /* ---------- dry run ---------- */

  /**
   * Walk the chain against one real file and report what WOULD happen.
   * Conditions are evaluated for real; nothing is written.
   */
  async dryRun() {
    this.keepName();
    const candidates = State.files.filter(f => !f.vault && Workflows.validate(WF_DRAFT.steps, f.kind).ok);
    if (!candidates.length) return toast('No file in your workspace can take this chain');

    const id = await Dialog.choose({
      title: 'Test on which file?',
      message: 'Nothing is written — this only reports what would happen.',
      options: candidates.slice(0, 12).map(f => ({ value: f.id, label: f.name, detail: `${f.type} · ${humanSize(f.size)}`, icon: 'i-doc' }))
    });
    if (!id) return this.builder();

    const rec = await Storage.get(id);
    const lines = [];
    let kind = rec.kind;
    for (const step of WF_DRAFT.steps) {
      const def = WORKFLOW_STEPS[step.id];
      if (!def) { lines.push({ ok: false, text: `${step.id} — no longer exists` }); break; }
      if (def.accepts !== '*' && !def.accepts.includes(kind)) {
        lines.push({ ok: false, text: `${def.label} — cannot run on a ${KIND_LABEL[kind] || kind} file` });
        break;
      }
      if (step.when?.length && !(await Conditions.all(step.when, rec))) {
        lines.push({ ok: null, text: `${def.label} — skipped, ${Conditions.describe(step.when)} does not hold` });
        continue;
      }
      lines.push({ ok: true, text: `${def.label}${step.argLabel ? ` — ${step.argLabel}` : ''}${def.produces ? ` → new ${KIND_LABEL[def.produces] || def.produces} file` : ''}` });
      if (def.produces) kind = def.produces;
    }

    Sheet.open(`
      <h2 id="sheet-title">What would happen</h2>
      <p class="sheet-sub">${esc(rec.name)} · nothing was written</p>
      <div class="section" style="margin-top:var(--s4)">
        ${lines.map(l => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(l.ok === true ? 'i-check' : l.ok === null ? 'i-filter' : 'i-warn')}</span>
            <span class="rec-body"><span class="t" style="font-weight:550">${esc(l.text)}</span></span>
          </div>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="wf-back">Back to the workflow</button>`);
  },

  /* ---------- saving and managing ---------- */

  async save() {
    this.keepName();
    const name = (WF_DRAFT.name || '').trim();
    if (!name) { toast('Give the workflow a name'); return $('#wf-name')?.focus(); }
    if (!WF_DRAFT.steps.length) return toast('Add at least one step');

    const saved = await Storage.listWorkflows();
    const isNew = !WF_DRAFT.id;
    if (isNew && saved.length >= State.limit('workflows')) return Sheets.upgrade('workflows');

    await Storage.saveWorkflow({ id: WF_DRAFT.id, name, steps: WF_DRAFT.steps });
    toast(`Saved "${name}"`);
    this.list();
  },

  async menu(id) {
    const w = (await Storage.listWorkflows()).find(x => x.id === id);
    if (!w) return this.list();
    Sheet.open(`
      <h2 id="sheet-title">${esc(w.name)}</h2>
      <p class="sheet-sub">${esc(w.steps.map(s => WORKFLOW_STEPS[s.id]?.label || s.id).join(' → '))}</p>
      <div class="create-grid">
        ${[['Run', 'i-check', 'run'], ['Edit', 'i-write', 'edit'], ['Duplicate', 'i-organise', 'copy'],
           ['Export', 'i-share', 'export'], ['Delete', 'i-erase', 'delete']]
          .map(([l, ic, a]) => `<button class="create-item" data-act="wf-do" data-do="${a}" data-id="${w.id}">
            <span class="glyph">${icon(ic)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="wf-list">Back</button>`);
  },

  async act(id, what) {
    const w = (await Storage.listWorkflows()).find(x => x.id === id);
    if (!w) return this.list();

    if (what === 'edit') {
      WF_DRAFT = { id: w.id, name: w.name, startKind: w.startKind || 'pdf', steps: structuredClone(w.steps) };
      return this.builder();
    }

    if (what === 'copy') {
      const saved = await Storage.listWorkflows();
      if (saved.length >= State.limit('workflows')) return Sheets.upgrade('workflows');
      await Storage.saveWorkflow({ name: `${w.name} copy`, steps: structuredClone(w.steps) });
      toast('Duplicated');
      return this.list();
    }

    if (what === 'export') {
      const json = JSON.stringify({ fylunorWorkflow: 1, name: w.name, startKind: w.startKind || null, steps: w.steps }, null, 2);
      downloadBlob(new Blob([json], { type: 'application/json' }), `${w.name}.fylunor-workflow.json`);
      return toast('Exported');
    }

    if (what === 'delete') {
      const yes = await Dialog.confirm({
        title: `Delete "${w.name}"?`,
        message: 'Files it already produced are not affected.',
        ok: 'Delete', danger: true
      });
      if (!yes) return this.menu(id);
      await Storage.removeWorkflow(w.id);
      toast('Workflow deleted');
      return this.list();
    }

    if (what === 'run') return this.run(w);
  },

  async import() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!data || !Array.isArray(data.steps)) throw new Error('that file is not a Fylunor workflow');
        const unknown = data.steps.filter(s => !WORKFLOW_STEPS[s.id]).map(s => s.id);
        if (unknown.length) throw new Error(`it uses steps this version does not have: ${unknown.join(', ')}`);
        const saved = await Storage.listWorkflows();
        if (saved.length >= State.limit('workflows')) return Sheets.upgrade('workflows');
        await Storage.saveWorkflow({ name: data.name || 'Imported workflow', steps: data.steps });
        toast(`Imported "${data.name || 'workflow'}"`);
        this.list();
      } catch (err) {
        toast('Could not import: ' + (err.message || 'unreadable file'));
      }
    });
    input.click();
  },

  /* ---------- running ---------- */

  /** Runs through the batch workspace, so progress, pause, cancel and retry
      all behave exactly as they do for an ad-hoc batch. */
  async run(w) {
    const candidates = State.files.filter(f => !f.vault && Workflows.validate(w.steps, f.kind).ok);
    if (!candidates.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing to run it on</h2>
        <p class="sheet-sub">"${esc(w.name)}" starts with a step none of your files can take.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="wf-list">Back</button>`);
    }
    BatchFlow.start(candidates.map(f => f.id));
    BatchFlow.actions = structuredClone(w.steps);
    BatchFlow.render();
  }
};

/* =========================================================
   Step arguments — shared by the batch workspace and the workflow builder
   Both need "which tag / which folder / what pattern" and were asking in two
   different places with two different levels of care; the folder case in
   particular used to silently take the first folder in the list.
   ========================================================= */
const StepArgs = {
  /** Resolves { arg, argLabel }, or null if the user backed out. */
  async collect(needs, { sample = null, purpose = 'step' } = {}) {
    if (!needs) return { arg: null, argLabel: '' };

    if (needs === 'pattern') {
      const arg = await Dialog.ask({
        title: 'Naming pattern',
        message: '{name} the current name · {n} position · {nn} padded · {date} today · {kind} the type',
        value: '{name} {nn}', placeholder: '{name} {nn}', ok: 'Use pattern'
      });
      if (!arg) return null;
      const preview = sample ? ` — first file becomes "${Batch.applyPattern(arg, sample, 0)}"` : '';
      return { arg, argLabel: arg + preview };
    }

    if (needs === 'size') {
      const mb = await Dialog.ask({ title: 'Size in megabytes', value: '1', placeholder: '1', ok: 'Set' });
      const v = parseFloat(mb);
      if (!(v > 0)) return null;
      const arg = Math.round(v * 1048576);
      return { arg, argLabel: humanSize(arg) };
    }

    if (needs === 'number') {
      const n = await Dialog.ask({ title: 'How many?', value: '1', placeholder: '1', ok: 'Set' });
      const v = parseInt(n, 10);
      if (!(v >= 0)) return null;
      return { arg: v, argLabel: String(v) };
    }

    if (needs === 'text') {
      const arg = await Dialog.ask({ title: `Text for this ${purpose}`, placeholder: 'Type it', ok: 'Use' });
      if (!arg) return null;
      return { arg, argLabel: `"${arg}"` };
    }

    if (needs === 'tag') {
      const arg = await Dialog.ask({ title: 'Which tag?', placeholder: 'Tag name', ok: 'Use tag' });
      if (!arg) return null;
      return { arg, argLabel: `tag "${arg}"` };
    }

    if (needs === 'password') {
      const arg = await Dialog.ask({
        title: 'Password for every file in this batch',
        message: 'Applied on this device and never saved. If you lose it the files cannot be opened.',
        placeholder: 'Choose a strong password', ok: 'Use password', type: 'password'
      });
      if (!arg) return null;
      return { arg, argLabel: 'one password for all of them' };
    }

    /* A signature needs two answers, not one: which signature, and where it
       goes. Asking for both here keeps the batch runner free of any idea that
       signing is special. */
    if (needs === 'signature') {
      if (!State.can('signatures-pro')) { Sheets.upgrade('signatures-pro'); return null; }

      const sigs = await Signatures.list();
      if (!sigs.length) {
        toast('Save a signature first — sign a PDF and tick Remember');
        return null;
      }
      const signatureId = sigs.length === 1 ? sigs[0].id : await Dialog.choose({
        title: 'Which signature?',
        options: sigs.map(s => ({ value: s.id, label: s.name, icon: 'i-sign',
                                  detail: s.isDefault ? 'default' : '' }))
      });
      if (!signatureId) return null;

      const corner = await Dialog.choose({
        title: 'Where on the page?',
        message: 'The same corner on every file. Positions are a share of the page, so a preset set on A4 lands the same on Letter.',
        options: [
          { value: 'bottom-right', label: 'Bottom right', detail: 'Where most signatures go', icon: 'i-sign' },
          { value: 'bottom-left', label: 'Bottom left', icon: 'i-sign' },
          { value: 'top-right', label: 'Top right', icon: 'i-sign' },
          { value: 'top-left', label: 'Top left', icon: 'i-sign' }
        ]
      });
      if (!corner) return null;

      const page = await Dialog.choose({
        title: 'Which page?',
        options: [
          { value: 'last', label: 'The last page', detail: 'Where a document is usually signed', icon: 'i-pdf' },
          { value: 'first', label: 'The first page', icon: 'i-pdf' },
          { value: 'all', label: 'Every page', detail: 'For initialling a contract throughout', icon: 'i-pdf' }
        ]
      });
      if (!page) return null;

      const name = sigs.find(s => s.id === signatureId)?.name || 'signature';
      const where = { last: 'last page', first: 'first page', all: 'every page' }[page];
      return {
        arg: { signatureId, placement: { corner, page } },
        argLabel: `${name} · ${corner.replace('-', ' ')} of the ${where}`
      };
    }

    if (needs === 'folder') {
      if (!State.folders.length) { toast('Make a folder first'); return null; }
      const arg = await Dialog.choose({
        title: 'Which folder?',
        options: State.folders.map(f => ({ value: f.id, label: f.name, icon: 'i-files' }))
      });
      if (!arg) return null;
      return { arg, argLabel: State.folderById(arg)?.name || 'that folder' };
    }

    if (needs === 'kind') {
      const kinds = [...new Set(State.files.map(f => f.kind))];
      if (!kinds.length) { toast('Add a file first'); return null; }
      const arg = await Dialog.choose({
        title: 'Which file type?',
        options: kinds.map(k => ({ value: k, label: KIND_LABEL[k] || k, icon: 'i-doc' }))
      });
      if (!arg) return null;
      return { arg, argLabel: KIND_LABEL[arg] || arg };
    }

    return { arg: null, argLabel: '' };
  }
};

/* =========================================================
   Storage cleaner
   ========================================================= */
const CleanerFlow = {
  survey: null,

  async open() {
    if (!State.can('cleaner')) return Sheets.upgrade('cleaner');

    Sheet.open(`
      <h2 id="sheet-title">Deep clean</h2>
      <p class="sheet-sub" id="cl-stage">Adding it up…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:35%"></i></div>`);

    try {
      this.survey = await Cleaner.survey(stage => {
        const el = $('#cl-stage'); if (el) el.textContent = stage + '…';
      });
    } catch (err) {
      return Sheet.open(`
        <h2 id="sheet-title">Could not survey storage</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    this.render();
  },

  render() {
    const s = this.survey;
    const row = (title, detail, bytes, action) => `
      <div class="opt-row">
        <div style="flex:1"><div class="t">${title}</div><div class="d">${detail}</div></div>
        ${action || `<span class="chip">${humanSize(bytes)}</span>`}
      </div>`;

    Sheet.open(`
      <h2 id="sheet-title">Deep clean</h2>
      <p class="sheet-sub">${s.reclaimable > 0
        ? `${humanSize(s.reclaimable)} can be given back without touching a live file`
        : 'Nothing to reclaim — this is as tidy as it gets'}</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        ${row('Your files', `${s.live.count} file${s.live.count === 1 ? '' : 's'}`, s.live.bytes)}
        ${s.trash.count ? row('Trash', `${s.trash.count} file${s.trash.count === 1 ? '' : 's'} · erased after ${TRASH_DAYS} days`, s.trash.bytes,
          `<button class="btn btn-ghost btn-sm" data-act="cl-trash">Empty</button>`) : ''}
        ${s.versions.count ? row('Version history', `${s.versions.count} version${s.versions.count === 1 ? '' : 's'} across ${s.versions.files.length} file${s.versions.files.length === 1 ? '' : 's'}`, s.versions.bytes,
          `<button class="btn btn-ghost btn-sm" data-act="cl-versions">Trim</button>`) : ''}
        ${s.orphans.count ? row('Stranded data', `${s.orphans.count} block${s.orphans.count === 1 ? '' : 's'} nothing can reach`, s.orphans.bytes,
          `<button class="btn btn-ghost btn-sm" data-act="cl-orphans">Erase</button>`) : ''}
        ${s.estimate?.usage != null ? row('Total on device', 'Includes the offline app and its engines', s.estimate.usage) : ''}
      </div>

      ${s.byKind.length ? `
      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">By type</h2></div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          ${s.byKind.map(k => row(esc(k.label), `${k.count} file${k.count === 1 ? '' : 's'}`, k.bytes)).join('')}
        </div>
      </div>` : ''}

      ${s.largest.length ? `
      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Biggest files</h2></div>
        ${s.largest.map(f => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-doc')}</span>
            <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${humanSize(f.size)}</span></span>
          </div>`).join('')}
      </div>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="find-dupes">${icon('i-compare')} Find duplicates</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async emptyTrash() {
    const s = this.survey;
    const yes = await Dialog.confirm({
      title: `Erase ${s.trash.count} file${s.trash.count === 1 ? '' : 's'} in the trash?`,
      message: `This frees ${humanSize(s.trash.bytes)} and cannot be undone — trashed files are recoverable only until they are erased.`,
      ok: 'Erase them', danger: true
    });
    if (!yes) return this.render();
    const n = await Storage.emptyTrash();
    await Workspace.reload(); App.refresh();
    toast(`Erased ${n} file${n === 1 ? '' : 's'}`);
    return this.open();
  },

  async orphans() {
    const s = this.survey;
    const yes = await Dialog.confirm({
      title: `Erase ${humanSize(s.orphans.bytes)} of stranded data?`,
      message: 'These blocks belong to files or versions that no longer exist, so nothing can open them. Erasing them frees the space and affects nothing you can see.',
      ok: 'Erase', danger: true
    });
    if (!yes) return this.render();
    const n = await Cleaner.removeOrphans(s.orphans.items);
    toast(`Erased ${n} stranded block${n === 1 ? '' : 's'}`);
    return this.open();
  },

  async trimVersions() {
    const keep = await Dialog.ask({
      title: 'Keep how many versions per file?',
      message: 'Anything older than that is erased, oldest first. Pinned versions are always kept and never counted.',
      value: '3', placeholder: '3', ok: 'Trim'
    });
    const n = parseInt(keep, 10);
    if (!(n >= 0)) return this.render();

    const yes = await Dialog.confirm({
      title: `Keep the newest ${n} version${n === 1 ? '' : 's'} of every file?`,
      message: 'Older versions are erased and cannot be recovered. Pinned versions stay regardless.',
      ok: 'Trim history', danger: true
    });
    if (!yes) return this.render();

    const r = await Cleaner.pruneAllVersions(n);
    toast(r.removed ? `Erased ${r.removed} version${r.removed === 1 ? '' : 's'} — ${humanSize(r.bytes)} freed` : 'Nothing to trim');
    return this.open();
  }
};

/* =========================================================
   Backup settings, health and conflict-aware restore
   ========================================================= */
const BackupFlow = {
  plan: null,

  async settings() {
    const caps = Backup.caps();
    const p = Backup.prefs;
    const [health, cond] = await Promise.all([Backup.health(), Backup.conditions()]);
    const folders = State.folders;

    const every = [[15, '15 min'], [60, 'Hourly'], [360, '6 hours'], [1440, 'Daily']];

    Sheet.open(`
      <h2 id="sheet-title">Backup</h2>
      <p class="sheet-sub">To a Fylunor folder in your own Google Drive. Nothing goes anywhere else.</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1">
            <div class="t">Back up automatically</div>
            <div class="d">While Fylunor is open — a web app cannot upload once it is closed</div>
          </div>
          <button class="switch ${p.auto ? 'on' : ''}" data-act="bk-toggle" data-k="auto"><i></i></button>
        </div>

        ${p.auto ? `
        <div class="opt-row">
          <div style="flex:1"><div class="t">How often</div></div>
          <div class="seg">
            ${every.map(([v, l]) => `<button class="${p.everyMinutes === v ? 'on' : ''}" data-act="bk-every" data-v="${v}">${l}</button>`).join('')}
          </div>
        </div>

        ${caps.network ? `
        <div class="opt-row">
          <div style="flex:1"><div class="t">Only on Wi-Fi</div><div class="d">Never upload over mobile data</div></div>
          <button class="switch ${p.wifiOnly ? 'on' : ''}" data-act="bk-toggle" data-k="wifiOnly"><i></i></button>
        </div>` : ''}

        ${caps.battery ? `
        <div class="opt-row">
          <div style="flex:1"><div class="t">Only while charging</div><div class="d">Keeps a long upload off your battery</div></div>
          <button class="switch ${p.chargingOnly ? 'on' : ''}" data-act="bk-toggle" data-k="chargingOnly"><i></i></button>
        </div>` : ''}
        ` : ''}
      </div>

      ${p.auto && (!caps.network || !caps.battery) ? `<p class="tiny muted" style="margin-top:var(--s3)">
        This browser cannot report ${[!caps.network && 'the connection type', !caps.battery && 'the charging state'].filter(Boolean).join(' or ')},
        so ${[!caps.network && 'Wi-Fi-only', !caps.battery && 'charging-only'].filter(Boolean).join(' and ')}
        ${!caps.network && !caps.battery ? 'are' : 'is'} not offered here. The option appears on browsers that support it.</p>` : ''}

      ${p.auto && !cond.ok ? `<p class="tiny" style="margin-top:var(--s3);color:var(--text-2)">
        Waiting: ${esc(cond.blocked.join(' · '))}</p>` : ''}

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Where it stands</h2></div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          <div class="opt-row">
            <div style="flex:1"><div class="t">${health.synced} of ${health.eligible} backed up</div>
              <div class="d">${health.waiting} waiting${health.failed ? ` · ${health.failed} failed` : ''}${health.excluded ? ` · ${health.excluded} excluded` : ''}</div></div>
            <button class="btn btn-ghost btn-sm" data-act="backup-now">Run now</button>
          </div>
          ${health.failed ? `
          <div class="opt-row">
            <div style="flex:1"><div class="t">Problems</div><div class="d">Why each one did not upload</div></div>
            <button class="btn btn-ghost btn-sm" data-act="bk-failures">See ${health.failed}</button>
          </div>` : ''}
          <div class="opt-row">
            <div style="flex:1"><div class="t">Restore from Drive</div><div class="d">Compare both copies before anything is written</div></div>
            <button class="btn btn-ghost btn-sm" data-act="bk-restore">Check</button>
          </div>
        </div>
      </div>

      ${folders.length ? `
      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Never back up</h2></div>
        <p class="tiny">Files in these folders stay on this device. Vault files are always excluded.</p>
        <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s3)">
          ${folders.map(f => `
            <div class="opt-row">
              <div style="flex:1"><div class="t">${esc(f.name)}</div></div>
              <button class="switch ${p.excludeFolders.includes(f.id) ? 'on' : ''}" data-act="bk-folder" data-id="${f.id}"><i></i></button>
            </div>`).join('')}
        </div>
      </div>` : ''}

      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
  },

  async toggle(key) {
    Backup.setPrefs({ [key]: !Backup.prefs[key] });
    return this.settings();
  },

  async setEvery(v) {
    Backup.setPrefs({ everyMinutes: Number(v) });
    return this.settings();
  },

  async toggleFolder(id) {
    const list = Backup.prefs.excludeFolders;
    const next = list.includes(id) ? list.filter(x => x !== id) : [...list, id];
    Backup.setPrefs({ excludeFolders: next });
    return this.settings();
  },

  async failures() {
    const health = await Backup.health();
    Sheet.open(`
      <h2 id="sheet-title">${health.failed} did not upload</h2>
      <p class="sheet-sub">Each with the reason it gave.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${health.failures.map(f => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon('i-warn')}</span>
            <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.reason)}</span></span>
          </div>`).join('')}
      </div>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="bk-retry">Try these again</button>
        <button class="btn btn-quiet" data-act="bk-back">Back</button>
      </div>`);
  },

  async retry() {
    const health = await Backup.health();
    const ids = health.failures.map(f => f.id);
    if (!ids.length) return this.settings();
    Sheet.open(`<h2 id="sheet-title">Retrying ${ids.length}…</h2>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);
    const r = await Drive.backupAll(null, ids);
    await Workspace.reload(); App.refresh();
    toast(r.failed ? `${r.uploaded} uploaded, ${r.failed} still failing` : `All ${r.uploaded} uploaded`);
    return this.settings();
  },

  /* ---------- restore ---------- */

  async restore() {
    Sheet.open(`<h2 id="sheet-title">Checking Drive…</h2>
      <p class="sheet-sub">Comparing both copies. Nothing is written yet.</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    try {
      this.plan = await Backup.restorePlan();
    } catch (err) {
      return Sheet.open(`
        <h2 id="sheet-title">Could not read Drive</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="bk-back">Back</button>`);
    }
    this.renderPlan();
  },

  renderPlan() {
    const p = this.plan;
    const nothing = !p.fresh.length && !p.conflicts.length;

    Sheet.open(`
      <h2 id="sheet-title">${nothing ? 'Everything matches' : 'Differences found'}</h2>
      <p class="sheet-sub">${p.remoteCount} file${p.remoteCount === 1 ? '' : 's'} in Drive ·
        ${p.fresh.length} not on this device · ${p.conflicts.length} newer in Drive</p>

      ${nothing ? `<p class="tiny" style="margin-top:var(--s4)">
        Every file in Drive is already here, and none of them has changed since it was uploaded.</p>` : ''}

      ${p.fresh.length ? `
        <div class="section" style="margin-top:var(--s4)">
          <div class="section-head"><h2 style="font-size:var(--fs-h3)">Only in Drive</h2></div>
          ${p.fresh.slice(0, 5).map(f => `
            <div class="rec" style="cursor:default">
              <span class="glyph">${icon('i-cloud')}</span>
              <span class="rec-body"><span class="t">${esc(f.remote.name)}</span>
                <span class="d">${esc(relativeTime(f.mtime))}${f.remote.size ? ` · ${humanSize(+f.remote.size)}` : ''}</span></span>
            </div>`).join('')}
          ${p.fresh.length > 5 ? `<p class="tiny" style="margin-top:var(--s2)">…and ${p.fresh.length - 5} more</p>` : ''}
          <button class="btn btn-primary" style="margin-top:var(--s3)" data-act="bk-pull">Download ${p.fresh.length}</button>
        </div>` : ''}

      ${p.conflicts.length ? `
        <div class="section" style="margin-top:var(--s5)">
          <div class="section-head"><h2 style="font-size:var(--fs-h3)">Changed in both places</h2></div>
          <p class="tiny">Pick one for each. Taking the Drive copy keeps yours in that file's history, so it is reversible.</p>
          ${p.conflicts.map((c, i) => `
            <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s3)">
              <div class="t">${esc(c.local.name)}</div>
              <div class="d" style="margin-top:2px">
                This device: ${esc(relativeTime(c.local.updatedAt))} · ${humanSize(c.local.size)}<br>
                Drive: ${esc(relativeTime(c.mtime))}${c.remote.size ? ` · ${humanSize(+c.remote.size)}` : ''}
              </div>
              <div style="display:flex;gap:var(--s2);margin-top:var(--s3)">
                <button class="btn btn-ghost btn-sm" data-act="bk-keep" data-i="${i}">Keep mine</button>
                <button class="btn btn-ghost btn-sm" data-act="bk-take" data-i="${i}">Take Drive's</button>
              </div>
            </div>`).join('')}
        </div>` : ''}

      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="bk-back">Back</button>`);
  },

  async pull() {
    const total = this.plan.fresh.length;
    Sheet.open(`<h2 id="sheet-title">Downloading…</h2>
      <p class="sheet-sub" id="bk-file"></p>
      <div class="ocr-bar" style="margin-top:var(--s3)"><i id="bk-bar" style="width:2%"></i></div>`);
    try {
      const n = await Backup.restoreNew(this.plan, (i, t, name) => {
        const f = $('#bk-file'); if (f) f.textContent = `${name} (${i + 1} of ${t})`;
        const bar = $('#bk-bar'); if (bar) bar.style.width = `${Math.round((i / t) * 100) || 2}%`;
      });
      await Workspace.reload(); App.refresh();
      toast(`Restored ${n} file${n === 1 ? '' : 's'}`);
    } catch (err) {
      toast('Restore failed: ' + (err.message || 'unknown error'));
    }
    this.plan.fresh = [];
    return this.restore();
  },

  async resolve(index, choice) {
    const c = this.plan.conflicts[index];
    if (!c) return;
    try {
      if (choice === 'take') {
        await Backup.takeRemote(c);
        toast(`Took the Drive copy — yours is in ${c.local.name}'s history`);
      } else {
        await Backup.keepLocal(c);
        toast('Kept your copy and sent it to Drive');
      }
      this.plan.conflicts.splice(index, 1);
      await Workspace.reload(); App.refresh();
    } catch (err) {
      toast('Could not resolve that: ' + (err.message || 'unknown error'));
    }
    this.renderPlan();
  }
};

/* =========================================================
   Version history
   ========================================================= */
const VersionsFlow = {
  rec: null,

  async open(rec) {
    this.rec = rec;
    if (rec.vault) return toast('Vault files are not versioned');
    const [list, stats] = await Promise.all([Versions.list(rec.id), Versions.stats(rec.id)]);
    this.render(list, stats);
  },

  async refresh() {
    if (this.rec) return this.open(await Storage.get(this.rec.id));
  },

  render(list, stats) {
    const atCap = !State.isPro && stats.count - stats.pinned >= stats.cap;

    Sheet.open(`
      <h2 id="sheet-title">History</h2>
      <p class="sheet-sub">${esc(this.rec.name)} · ${stats.count
        ? `${stats.count} version${stats.count === 1 ? '' : 's'} · ${humanSize(stats.bytes)}`
        : 'no earlier versions yet'}</p>

      ${list.length ? '' : `<p class="tiny" style="margin-top:var(--s4)">
        A version is kept automatically each time this file is saved over. Nothing has
        replaced it yet, so there is nothing to go back to.</p>`}

      ${atCap ? `<button class="selbar-note" data-act="upgrade" data-id="versions" style="margin-top:var(--s3)">
        Free keeps ${stats.cap} versions — Pro keeps ${VERSION_CAP_PRO}</button>` : ''}

      <div class="section" style="margin-top:var(--s4)">
        ${list.map((v, i) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(v.pinned ? 'i-star-on' : 'i-clock')}</span>
            <span class="rec-body">
              <span class="t">${esc(v.label || (i === 0 ? 'Previous version' : 'Earlier version'))}</span>
              <span class="d">${esc(relativeTime(v.createdAt))} · ${humanSize(v.size)}${v.pinned ? ' · pinned' : ''}${v.auto ? '' : ' · checkpoint'}</span>
            </span>
            <button class="btn btn-quiet btn-sm" data-act="ver-menu" data-id="${v.id}">Options</button>
          </div>`).join('')}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="ver-mark">Save a checkpoint now</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async menu(versionId) {
    const v = await Versions.get(versionId);
    if (!v) return toast('That version is gone');
    Sheet.open(`
      <h2 id="sheet-title">${esc(v.label || 'Version')}</h2>
      <p class="sheet-sub">${esc(relativeTime(v.createdAt))} · ${humanSize(v.size)}</p>
      <div class="create-grid">
        ${[
          ['Restore', 'i-organise', 'restore'],
          ['Compare', 'i-compare', 'compare'],
          [v.pinned ? 'Unpin' : 'Pin', 'i-star', 'pin'],
          ['Download', 'i-import', 'download'],
          ['Delete', 'i-erase', 'delete']
        ].map(([l, i, a]) => `<button class="create-item" data-act="ver-do" data-do="${a}" data-id="${v.id}">
          <span class="glyph">${icon(i)}</span><span>${l}</span></button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="ver-back">Back</button>`);
  },

  async act(versionId, what) {
    const v = await Versions.get(versionId);
    if (!v) return toast('That version is gone');

    if (what === 'pin') {
      await Versions.setPinned(versionId, !v.pinned);
      toast(v.pinned ? 'Unpinned' : 'Pinned — it will not be pruned');
      return this.refresh();
    }

    if (what === 'download') {
      const blob = await Versions.content(versionId);
      if (!blob) return toast('That version’s contents are missing');
      const stamp = new Date(v.createdAt).toISOString().slice(0, 10);
      const base = v.name.replace(/\.[^.]+$/, '');
      const ext = (v.name.match(/\.[^.]+$/) || [''])[0];
      downloadBlob(blob, `${base} (${stamp})${ext}`);
      return;
    }

    if (what === 'delete') {
      const yes = await Dialog.confirm({
        title: 'Delete this version?',
        message: 'Only this saved version goes. The file itself and every other version stay exactly as they are. This one cannot be recovered.',
        ok: 'Delete version', danger: true
      });
      if (!yes) return this.menu(versionId);
      await Versions.remove(versionId);
      toast('Version deleted');
      return this.refresh();
    }

    if (what === 'restore') {
      const yes = await Dialog.confirm({
        title: `Restore the version from ${relativeTime(v.createdAt)}?`,
        message: 'The current contents are saved as a version first, so you can undo this straight afterwards. Nothing is lost either way.',
        ok: 'Restore it'
      });
      if (!yes) return this.menu(versionId);
      try {
        await Versions.restore(this.rec.id, versionId);
        await Workspace.reload();
        Dashboard.renderFilesTab?.();
        App.refresh();
        toast('Restored — the version you replaced is at the top of the history');
        return this.refresh();
      } catch (err) {
        return toast(err.message || 'Could not restore that version');
      }
    }

    if (what === 'compare') return this.compare(versionId);
  },

  /**
   * What changed between a version and the file as it stands.
   *
   * Text-backed kinds get a real line-level comparison. Everything else gets
   * size and an identical/different verdict from the hash — claiming to diff a
   * PDF's pages when all we can do is compare bytes would be a lie.
   */
  async compare(versionId) {
    const v = await Versions.get(versionId);
    const [oldBlob, nowBlob] = await Promise.all([
      Versions.content(versionId),
      Storage.blob(this.rec.id)
    ]);
    if (!oldBlob || !nowBlob) return toast('Nothing to compare');

    const textual = ['doc', 'sheet'].includes(this.rec.kind);
    let body;

    if (textual) {
      const strip = s => s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
                          .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
      const lines = s => strip(s).split('\n').map(l => l.trim()).filter(Boolean);
      const a = lines(await oldBlob.text());
      const b = lines(await nowBlob.text());
      const setA = new Map(), setB = new Map();
      for (const l of a) setA.set(l, (setA.get(l) || 0) + 1);
      for (const l of b) setB.set(l, (setB.get(l) || 0) + 1);
      const removed = a.filter(l => { const n = setB.get(l) || 0; if (n) { setB.set(l, n - 1); return false; } return true; });
      for (const l of b) setB.set(l, (setB.get(l) || 0));
      const added = b.filter(l => { const n = setA.get(l) || 0; if (n) { setA.set(l, n - 1); return false; } return true; });

      body = (!added.length && !removed.length)
        ? '<p class="tiny" style="margin-top:var(--s4)">The text is identical.</p>'
        : `
          <p class="tiny" style="margin-top:var(--s4)">${added.length} line${added.length === 1 ? '' : 's'} added ·
             ${removed.length} removed</p>
          <div class="section" style="margin-top:var(--s3)">
            ${removed.slice(0, 6).map(l => `<div class="tiny" style="color:var(--danger)">− ${esc(l.slice(0, 90))}</div>`).join('')}
            ${added.slice(0, 6).map(l => `<div class="tiny" style="color:var(--accent)">+ ${esc(l.slice(0, 90))}</div>`).join('')}
            ${added.length + removed.length > 12 ? `<p class="tiny muted" style="margin-top:var(--s2)">…and ${added.length + removed.length - 12} more changes</p>` : ''}
          </div>`;
    } else {
      const nowHash = await digestHex(await nowBlob.arrayBuffer());
      const same = nowHash === v.hash;
      const delta = nowBlob.size - v.size;
      body = `<p class="tiny" style="margin-top:var(--s4)">
        ${same ? 'Byte-for-byte identical to the file as it stands now.'
               : `The contents differ. ${humanSize(v.size)} then, ${humanSize(nowBlob.size)} now — ${delta === 0 ? 'the same size' : `${delta > 0 ? 'up' : 'down'} ${humanSize(Math.abs(delta))}`}.`}
        </p>
        <p class="tiny muted" style="margin-top:var(--s3)">
        A ${esc(KIND_LABEL[this.rec.kind] || this.rec.kind)} file can only be compared byte-for-byte here — open both to see the difference.</p>`;
    }

    Sheet.open(`
      <h2 id="sheet-title">Compared with now</h2>
      <p class="sheet-sub">${esc(relativeTime(v.createdAt))} versus the current file</p>
      ${body}
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="ver-do" data-do="restore" data-id="${versionId}">Restore this version</button>
        <button class="btn btn-quiet" data-act="ver-back">Back</button>
      </div>`);
  },

  async mark() {
    const label = await Dialog.ask({
      title: 'Name this checkpoint',
      message: 'Keeps the file as it is right now, under a name you will recognise. Checkpoints are pruned like any other version unless you pin them.',
      placeholder: 'e.g. Before the rewrite', ok: 'Save checkpoint'
    });
    if (!label) return this.refresh();
    const v = await Versions.mark(this.rec.id, label);
    toast(v ? `Checkpoint "${label}" saved` : 'Nothing to checkpoint yet');
    return this.refresh();
  }
};

/* =========================================================
   Batch workspace
   ========================================================= */
const BatchFlow = {
  files: [],
  actions: [],
  output: 'new',
  running: false,

  async start(ids) {
    const all = ids.map(id => State.files.find(f => f.id === id)).filter(Boolean);
    if (!all.length) return toast('Nothing selected');

    /* Free processes the first few rather than refusing the batch. The count
       left out is stated here and again on the preview, so a short run is never
       mistaken for the whole selection. */
    const cap = State.limit('batchFiles');
    this.left = Math.max(0, all.length - cap);
    this.files = this.left ? all.slice(0, cap) : all;
    this.actions = [];
    this.output = 'new';
    this.render();
  },

  kinds() { return this.files.map(f => f.kind); },

  /** The kind the chain leaves behind, which decides what may follow. */
  endKind() {
    let kinds = this.kinds();
    for (const step of this.actions) {
      const def = BATCH_ACTIONS[step.id];
      if (def?.produces) kinds = [def.produces];
    }
    return kinds;
  },

  render() {
    const n = this.files.length;
    const available = Batch.availableFor(this.endKind());

    Sheet.open(`
      <h2 id="sheet-title">Batch</h2>
      <p class="sheet-sub">${n} file${n === 1 ? '' : 's'}${this.left ? ` · ${this.left} left out — Free does ${State.limit('batchFiles')} at a time` : ''}</p>

      ${this.left ? `<button class="selbar-note" data-act="upgrade" data-id="batch" style="margin-top:var(--s3)">
        Process the whole selection with Pro</button>` : ''}

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Actions</h2></div>
        ${this.actions.length ? this.actions.map((s, i) => {
          const def = BATCH_ACTIONS[s.id];
          return `
            <div class="rec" style="cursor:default">
              <span class="glyph">${icon('i-tools')}</span>
              <span class="rec-body">
                <span class="t">${i + 1}. ${esc(def?.label || s.id)}</span>
                <span class="d">${esc(s.argLabel || def?.detail || '')}</span>
              </span>
              <button class="btn btn-quiet btn-sm" data-act="batch-drop" data-i="${i}">Remove</button>
            </div>`;
        }).join('') : '<p class="tiny">No actions yet. Add at least one.</p>'}

        ${available.length
          ? `<button class="btn btn-ghost" style="margin-top:var(--s3)" data-act="batch-add">${icon('i-plus')} Add an action</button>`
          : '<p class="tiny" style="margin-top:var(--s3)">Nothing else can follow the actions above.</p>'}
      </div>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row">
          <div style="flex:1">
            <div class="t">What to do with the originals</div>
            <div class="d">${this.output === 'replace'
              ? `Originals move to the trash — restorable for ${TRASH_DAYS} days`
              : 'Originals are kept exactly as they are'}</div>
          </div>
          <div class="seg">
            <button class="${this.output === 'new' ? 'on' : ''}" data-act="batch-output" data-v="new">Keep</button>
            <button class="${this.output === 'replace' ? 'on' : ''}" data-act="batch-output" data-v="replace">Replace</button>
          </div>
        </div>
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="batch-preview" ${this.actions.length ? '' : 'disabled'}>Preview the changes</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  addSheet() {
    const available = Batch.availableFor(this.endKind());
    if (!available.length) return toast('Nothing else can follow those actions');

    Sheet.open(`
      <h2 id="sheet-title">Add an action</h2>
      <p class="sheet-sub">Only actions that can run on every selected file are listed.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${available.map(a => `
          <button class="rec" data-act="batch-pick" data-id="${a.id}">
            <span class="glyph">${icon('i-tools')}</span>
            <span class="rec-body"><span class="t">${esc(a.label)}</span><span class="d">${esc(a.detail)}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')}
      </div>
      <button class="btn btn-quiet" style="margin-top:var(--s4)" data-act="batch-back">Back</button>`);
  },

  /** Collect whatever the chosen action needs before it joins the chain. */
  async pick(id) {
    const def = BATCH_ACTIONS[id];
    if (!def) return;
    const got = await StepArgs.collect(def.needs, { sample: this.files[0], purpose: 'action' });
    if (!got) return this.render();
    this.actions.push({ id, arg: got.arg, argLabel: got.argLabel || def.detail });
    this.render();
  },

  preview() {
    const plan = Batch.plan(this.files, this.actions, { output: this.output });
    this.planned = plan;

    Sheet.open(`
      <h2 id="sheet-title">${plan.runnable} file${plan.runnable === 1 ? '' : 's'} will change</h2>
      <p class="sheet-sub">
        ${plan.skipped ? `${plan.skipped} skipped · ` : ''}${plan.creates ? `${plan.creates} new file${plan.creates === 1 ? '' : 's'} · ` : ''}about ${plan.seconds < 60 ? `${Math.max(2, plan.seconds)} seconds` : `${Math.ceil(plan.seconds / 60)} minutes`}
      </p>

      ${this.output === 'replace' ? `<p class="tiny" style="margin-top:var(--s4)">
        The originals will move to the trash. You can restore them for ${TRASH_DAYS} days.</p>` : ''}

      <div class="section" style="margin-top:var(--s4)">
        ${plan.rows.slice(0, 8).map(r => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(r.ok ? 'i-check' : 'i-warn')}</span>
            <span class="rec-body">
              <span class="t">${esc(r.rec.name)}</span>
              <span class="d">${r.ok
                ? esc(`${r.newName !== r.rec.name ? `→ ${r.newName}` : 'in place'}${r.creates ? ' · new file' : ''}`)
                : esc('skipped — ' + r.reason)}</span>
            </span>
          </div>`).join('')}
        ${plan.rows.length > 8 ? `<p class="tiny" style="margin-top:var(--s2)">…and ${plan.rows.length - 8} more</p>` : ''}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="batch-run" ${plan.runnable ? '' : 'disabled'}>
          Run on ${plan.runnable} file${plan.runnable === 1 ? '' : 's'}</button>
        <button class="btn btn-quiet" data-act="batch-back">Back</button>
      </div>`);
  },

  async run(files) {
    const todo = files || this.planned.rows.filter(r => r.ok).map(r => r.rec);
    if (!todo.length) return;

    if (this.output === 'replace') {
      const yes = await Dialog.confirm({
        title: `Move ${todo.length} original${todo.length === 1 ? '' : 's'} to the trash?`,
        message: `Each file is processed first, then the original goes to the trash where you can restore it for ${TRASH_DAYS} days. Nothing is erased.`,
        ok: 'Replace them', danger: true
      });
      if (!yes) return this.preview();
    }

    this.running = true;
    this.renderRunning({ index: 0, total: todo.length, name: todo[0].name });

    const summary = await Batch.run(todo, this.actions, { output: this.output }, {
      onFile: p => this.renderProgress(p),
      onStep: p => this.renderStep(p)
    });

    this.running = false;
    this.summary = summary;
    this.todo = todo;
    await Workspace.reload();
    Dashboard.renderFilesTab?.();
    App.refresh();
    this.renderResult();
  },

  renderRunning({ index, total, name }) {
    Sheet.open(`
      <h2 id="sheet-title">Working…</h2>
      <p class="sheet-sub" id="batch-file">${esc(name)}</p>
      <p class="tiny" id="batch-step" style="margin-top:var(--s3)"></p>
      <div class="ocr-bar" style="margin-top:var(--s2)"><i id="batch-bar" style="width:2%"></i></div>
      <p class="tiny" id="batch-count" style="margin-top:var(--s3)">1 of ${total}</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="batch-pause">Pause</button>
        <button class="btn btn-quiet" data-act="batch-cancel">Stop after this file</button>
      </div>`);
  },

  renderProgress({ index, total, name }) {
    const f = $('#batch-file'); if (f) f.textContent = name;
    const c = $('#batch-count'); if (c) c.textContent = `${index + 1} of ${total}`;
    const bar = $('#batch-bar'); if (bar) bar.style.width = `${Math.round(((index) / total) * 100) || 2}%`;
  },

  renderStep({ step, total, label }) {
    const s = $('#batch-step');
    if (s) s.textContent = `${label} (${step + 1} of ${total})`;
  },

  togglePause(el) {
    if (Batch.paused) { Batch.resume(); el.textContent = 'Pause'; }
    else { Batch.pause(); el.textContent = 'Resume'; }
  },

  renderResult() {
    const s = this.summary;
    const failed = s.results.filter(r => !r.ok);

    Sheet.open(`
      <h2 id="sheet-title">${s.cancelled ? 'Stopped' : s.failed ? 'Finished with problems' : 'Done'}</h2>
      <p class="sheet-sub">
        ${s.succeeded} succeeded${s.failed ? ` · ${s.failed} failed` : ''}${s.remaining ? ` · ${s.remaining} not started` : ''}
      </p>

      ${failed.length ? `
        <div class="section" style="margin-top:var(--s4)">
          ${failed.slice(0, 6).map(r => `
            <div class="rec" style="cursor:default">
              <span class="glyph">${icon('i-warn')}</span>
              <span class="rec-body"><span class="t">${esc(r.name)}</span><span class="d">${esc(r.error)}</span></span>
            </div>`).join('')}
          ${failed.length > 6 ? `<p class="tiny" style="margin-top:var(--s2)">…and ${failed.length - 6} more</p>` : ''}
        </div>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${failed.length ? '<button class="btn btn-ghost" data-act="batch-retry">Retry the failed ones</button>' : ''}
        ${s.remaining ? '<button class="btn btn-ghost" data-act="batch-continue">Carry on with the rest</button>' : ''}
        <button class="btn btn-primary" data-act="close-sheet">Close</button>
      </div>`);
  },

  retry() {
    const ids = new Set(this.summary.results.filter(r => !r.ok).map(r => r.id));
    this.run(this.todo.filter(f => ids.has(f.id)));
  },

  carryOn() {
    const done = new Set(this.summary.results.map(r => r.id));
    this.run(this.todo.filter(f => !done.has(f.id)));
  }
};
