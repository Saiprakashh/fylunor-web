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
    const here = Sheet.still();

    try {
      const groups = await Storage.findDuplicates((done, total) => {
        const pct = total ? Math.round((done / total) * 100) : 100;
        const bar = $('#dupe-bar'), status = $('#dupe-status');
        if (bar) bar.style.width = `${Math.max(6, pct)}%`;
        if (status) status.textContent = `Comparing ${done} of ${total} possible matches…`;
      });
      if (!here()) return;
      this.groups = groups;
    } catch (err) {
      console.error('Duplicate scan failed', err);
      if (!here()) return;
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
  /* One reading. It redraws its pop-up with every step, so closing that pop-up has to
     stop the reading: otherwise the next step would open it again. */
  job: null,
  begin() { return this.job = { here: null }; },
  stopped(job) { return job !== this.job || Boolean(job.here && !job.here()); },

  /** Run OCR over a stored file (scan, image, or a PDF built from images). */
  /**
   * @param straightTo 'table' goes to the spreadsheet without stopping at the
   *                   result sheet — the one-tap path for someone who
   *                   photographed a table and wants the table. It still stops
   *                   when there is nothing to go to, because silently landing
   *                   on an empty sheet explains nothing.
   */
  async runOnFile(id, { straightTo = null } = {}) {
    const rec = await Storage.get(id);
    if (!rec) return toast('File not found');

    const job = this.begin(), pages = await this.pagesFor(rec, job);
    if (this.stopped(job)) return;
    if (!pages.length) return toast('Nothing in that file to read');
    this.straightTo = straightTo;
    return this.run(pages, rec);
  },

  /** Turn a stored record into a list of image blobs OCR can read. Shows how far it is only for a job of its own. */
  async pagesFor(rec, job = null) {
    if (rec.kind === 'image') {
      const blob = await Storage.blob(rec.id, 'image/png');
      return blob ? [blob] : [];
    }
    // Scans keep their page images as auxiliary blobs — see scan.js afterSave.
    const pages = await Storage.auxBlobs(rec.id, 'page');
    if (pages.length && !rec.props?.sorted) return pages;

    if (rec.kind === 'pdf' || rec.kind === 'scan') {
      const bytes = await Storage.bytes(rec.id);
      if (!bytes) return [];
      if (PdfSec.isEncrypted(new Uint8Array(bytes))) {
        toast('Unlock this PDF before reading it');
        return [];
      }
      if (job) this.render({ stage: 'Rendering pages', progress: 0, page: 1, pages: 1 }, job);
      return PdfView.rasterise(bytes, { onProgress: p => { if (job) this.render(p, job); } });
    }
    return [];
  },

  async run(pages, rec = null) {
    /* Cleared before every run: otherwise a second scan of a page with no
       table would still offer the previous scan's table, which is the kind of
       stale-state bug nobody reports because it looks like it worked. */
    this.structure = null;
    const job = this.begin();

    /* Free reads the first few pages rather than refusing the document. The
       count that was skipped is reported with the result, so a short answer is
       never mistaken for the whole thing. */
    const cap = State.limit('ocrPages');
    this.skipped = Math.max(0, pages.length - cap);
    if (this.skipped) pages = pages.slice(0, cap);

    this.render({ stage: 'Starting', progress: 0, page: 1, pages: pages.length }, job);

    try {
      const results = [];
      for (const [i, blob] of pages.entries()) {
        if (this.stopped(job)) return;
        const r = await OCR.recognize(blob, p =>
          this.render({ ...p, page: i + 1, pages: pages.length }, job));
        results.push({ blob, ocr: r });
      }
      if (this.stopped(job)) return;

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
      /* EVERY page is analysed, not just the first.
         It used to read page one alone, on the reasoning that a table rarely
         spans pages. The opposite is true of the documents people photograph:
         a bank statement, a ledger and a price list are all one table carried
         across several sheets of paper. Reading only the first meant the rest
         silently became paragraph text — complete-looking output with the
         columns gone. The layout work is geometry on words already in hand, so
         the extra cost is arithmetic, not another OCR pass. */
      this.structures = results.map(r => (r.ocr ? OcrStruct.analyse(r.ocr) : null));
      this.structure = this.structures[0];
      this.tables = OcrStruct.stitch(this.structures);

      /* The one-tap path. Falls back to the full result sheet rather than
         failing: someone who asked for a spreadsheet and whose photo had no
         table in it still has text worth keeping, and the sheet says so. */
      if (this.straightTo === 'table' && this.tables.length) {
        this.straightTo = null;
        await Workspace.reload();
        return this.saveTable();
      }
      if (this.straightTo === 'table') {
        toast('No table found in that photo — here is what it did read');
        this.straightTo = null;
      }

      this.renderDone(text, confidence, results.length);
      await Workspace.reload();
      App.refresh();
    } catch (err) {
      console.error(err);
      if (this.stopped(job)) return;
      Sheet.open(`
        <h2 id="sheet-title">OCR failed</h2>
        <p class="sheet-sub">${esc(err.message || 'The OCR engine could not start.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
  },

  render({ stage, progress, page, pages }, job) {
    if (this.stopped(job)) return;
    const pct = Math.round((progress || 0) * 100);
    Sheet.open(`
      <h2 id="sheet-title">Reading text</h2>
      <p class="sheet-sub">${pages > 1 ? `Page ${page} of ${pages} · ` : ''}${esc(stage || 'Working')}</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:${pct}%"></i></div>
      <p class="tiny" style="margin-top:var(--s3)">The OCR engine is about 6 MB and downloads once, then works offline.</p>
      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="ocr-cancel">Cancel</button>`);
    job.here = Sheet.still();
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
        ${this.tables?.length ? `<button class="create-item" data-act="ocr-table"><span class="glyph">${icon('i-sheet')}</span><span>${
          this.tables.length === 1
            ? (this.tables[0].pages.length > 1
                ? `Table to spreadsheet (${this.tables[0].pages.length} pages)`
                : 'Table to spreadsheet')
            : `${this.tables.length} tables to spreadsheets`}</span></button>` : ''}
        ${this.structure?.fields?.length ? `<button class="create-item" data-act="ocr-fields"><span class="glyph">${icon('i-invoice')}</span><span>What it found</span></button>` : ''}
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
    /* Where the page's geometry was read, its paragraphs and any table come
       across intact. Splitting on blank lines is the fallback, and loses both.
       Every page contributes: the document is the whole scan, not page one. */
    const measured = (this.structures || []).filter(Boolean);
    const html = measured.length
      ? measured.map(s => OcrStruct.toHtml(s)).join('')
      : text.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    const saved = await Storage.save({ name, kind: 'doc', bucket: 'recent' }, html);
    Sheet.close();
    await Workspace.reload();
    App.refresh();
    toast('Saved as a document');
    Editor.open('doc', saved.id);
  },

  /* §23. A table found by geometry becomes a spreadsheet, not a wall of text.
     Every table found does — one sheet each, in the order they sit in the
     document, with a table that ran across pages already joined back up. */
  async saveTable() {
    const tables = this.tables || [];
    if (!tables.length) return toast('No table was found in this document');

    const stem = (this.rec?.name || 'Scan').replace(/\.[^.]+$/, '');
    const saved = [];
    for (const [i, t] of tables.entries()) {
      const name = tables.length === 1 ? `${stem} — table` : `${stem} — table ${i + 1}`;
      saved.push(await Storage.save({ name, kind: 'sheet', bucket: 'recent' }, OcrStruct.toCsv(t)));
    }

    Sheet.close();
    await Workspace.reload();
    App.refresh();

    const rows = tables.reduce((n, t) => n + t.rows.length, 0);
    const spanned = tables.filter(t => t.pages.length > 1).length;
    toast(tables.length === 1
      ? `Saved ${rows} row${rows === 1 ? '' : 's'}${
          tables[0].pages.length > 1 ? ` from ${tables[0].pages.length} pages` : ''}`
      : `Saved ${tables.length} tables, ${rows} rows${spanned ? ' — one runs across pages' : ''}`);

    /* Open the biggest, which is the one someone came for. */
    const biggest = tables.reduce((b, t, i) =>
      (t.rows.length > tables[b].rows.length ? i : b), 0);
    Editor.open('sheet', saved[biggest].id);
  },

  /* Shows what the rules matched AND what they matched on, because the person
     is the one who has to decide whether it is right. Nothing is filled in
     anywhere on their behalf. */
  fieldsFound() {
    const fields = this.structure?.fields || [];
    if (!fields.length) return toast('Nothing recognisable was found');

    Sheet.open(`
      <h2 id="sheet-title">What it found</h2>
      <p class="sheet-sub">Read off the page by pattern, not understood. Check each one.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${fields.map(f => `
          <button class="rec" data-act="ocr-copy-field" data-v="${esc(String(f.value))}">
            <span class="glyph">${icon('i-organise')}</span>
            <span class="rec-body">
              <span class="t">${esc(f.label)}: ${esc(String(f.value))}</span>
              <span class="d">from “${esc(f.from)}” — ${esc(f.why)}</span>
            </span>
          </button>`).join('')}
      </div>

      <p class="tiny" style="margin-top:var(--s4)">These are pattern matches. A receipt ending
        “Total savings 50.00” will hand back 50, because that line says total and comes
        last. Tap one to copy it.</p>

      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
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
    const job = OcrFlow.begin();
    OcrFlow.render({ stage: 'Rendering pages', progress: 0, page: 1, pages: 1 }, job);
    const pages = await PdfView.rasterise(bytes, { onProgress: p => OcrFlow.render(p, job) });
    if (OcrFlow.stopped(job)) return;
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
    return DocEdit.fromStored(rec.id);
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
    const rec = await this.pickStored(f => f.kind === 'sheet' && !f.kept, 'Which spreadsheet?');
    if (!rec) return;
    const out = await SheetOut.make('csv', rec.name, await Storage.text(rec.id), rec.props?.formulas);
    downloadBlob(out.blob, out.name);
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

    const here = Sheet.still();

    try {
      const info = await PdfCompress.analyse(this.bytes);
      if (!here()) return;
      this.info = info;
    } catch (err) {
      if (!here()) return;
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

    const here = Sheet.still();

    try {
      const bytes = await ExportCentre.sourcePdf(rec);
      if (!here()) return;
      this.bytes = bytes;
    } catch (err) {
      return here() && this.fail(err.message || 'Could not read that file.');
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
    return Share.send(f.blob, f.filename);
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
        <button class="btn btn-ghost" data-act="tpl-import">Import from a file</button>
        <button class="btn btn-ghost" data-act="tpl-export-all">Save them all to a file</button>
        <p class="tiny">That file also holds your quick text. ${State.isSignedIn && Backup.prefs.saved ? 'Both are part of your backup too.' : 'Keep it somewhere safe: it is how to bring them to another phone.'}</p>
        <button class="btn btn-quiet" data-act="templates" data-kind="own">Back to all templates</button>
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
      return openTemplate(t);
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
      await Storage.saveTemplate({ name: `${t.name} copy`, kind: t.kind, detail: t.detail, content: t.content, page: t.page });
      toast('Duplicated');
      return this.list();
    }

    if (what === 'export') {
      const json = JSON.stringify({ fylunorTemplate: 1, name: t.name, kind: t.kind, detail: t.detail || '', content: t.content, page: t.page || null }, null, 2);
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

  /** `then` is where to go afterwards; the list of templates unless told. */
  import(then = () => this.list()) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        let d = null; try { d = JSON.parse(await file.text()); } catch { /* said below */ }
        // Their own things coming back are never held behind Pro.
        if (d?.fylunorSaved) { const got = await Saved.fromFile(d); toast(got.length ? `Added ${Saved.says(got)}` : 'Everything in that file is already here'); return then(); }
        if (!d || typeof d.content !== 'string') throw new Error('that file is not a Fylunor template');
        if (!Storage.TEMPLATABLE.includes(d.kind)) {
          throw new Error(`templates can only be documents or spreadsheets, not ${d.kind || 'that'}`);
        }
        if (!State.can('templates-own')) return Sheets.upgrade('templates-own');
        await Storage.saveTemplate({ name: d.name || 'Imported template', kind: d.kind, detail: d.detail || '', content: d.content, page: d.kind === 'doc' && d.page && typeof d.page === 'object' ? d.page : null });
        toast(`Imported "${d.name || 'template'}"`);
        then();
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
        : `<div class="empty-state">
             <span class="es-icon">${icon('i-filter')}</span>
             <span class="es-title">No filing rules yet</span>
             <span class="es-body">A rule files documents as they arrive — moving, renaming,
               tagging or starring them. Every change it makes is recorded and can be undone.</span>
             <button class="btn btn-primary" data-act="fr-new">Create a rule</button>
           </div>`}
      </div>

      <p class="tiny" style="margin-top:var(--s4);color:var(--text-3)">
        Rules can move, rename, tag and star. They cannot delete, overwrite or change what is inside a
        document — anything that rewrites a file stays in Batch and Workflows, which you start and watch.
        Files in the Vault are never matched.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${rules.length ? `<button class="btn btn-primary" data-act="fr-new">${icon('i-plus')} New rule</button>` : ''}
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
          : `<div class="empty-state">
             <span class="es-icon">${icon('i-board')}</span>
             <span class="es-title">No projects yet</span>
             <span class="es-body">A project keeps the files, checklist, tasks and deadline for
               one submission together. Nothing is moved or renamed by joining one.</span>
             <button class="btn btn-primary" data-act="pj-new">Create a project</button>
           </div>`}
      </div>

      ${archived.length ? `
        <div class="section" style="margin-top:var(--s5)">
          <div class="section-head"><h2 style="font-size:var(--fs-2)">Archived</h2></div>
          ${archived.map(card).join('')}
        </div>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${/* The empty state carries this action already; two primary buttons
              doing the same thing is worse than one. */
          live.length ? `<button class="btn btn-primary" data-act="pj-new">${icon('i-plus')} New project</button>` : ''}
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
    /* [caption, value] — caption small, value large. The order matters: these
       render as cards, where the number is what the eye should land on. Written
       the other way round (value first) an empty project showed a big "0 files"
       label above nothing at all. Every entry must have a value; a card with a
       blank one is a hole in the grid. */
    const facts = [
      ['Files', `${s.files.length}${s.bytes ? ` · ${humanSize(s.bytes)}` : ''}`],
      /* Rendered as its own large card below, so it is tagged rather than
         matched on its label text — copy changes should not break layout. */
      s.percent !== null ? ['Ready', `${s.ready} of ${s.required}`, 'progress'] : null,
      s.tasks.length ? ['Tasks open', `${s.openTasks.length} of ${s.tasks.length}`] : null,
      s.nextDue ? ['Next deadline', date(s.nextDue)] : null,
      s.backup ? ['Backup', s.backup === 'synced' ? 'All backed up'
        : s.backup === 'failed' ? 'Some failed' : `${s.notBacked} waiting`] : null,
      s.lastActivity ? ['Last change', relativeTime(s.lastActivity.at)] : null
    ].filter(Boolean).filter(([, value]) => value !== '' && value != null);

    Sheet.open(`
      <h2 id="sheet-title" style="border-left:3px solid ${hex};padding-left:10px">${esc(project.name)}</h2>
      <p class="sheet-sub">
        <span class="chip" data-tone="${st.tone}">${st.label}</span>
        ${project.deadline ? ` · deadline ${esc(date(project.deadline))}` : ''}
        ${s.overdue ? ` · <span style="color:var(--danger)">${s.overdue} overdue</span>` : ''}
      </p>
      ${project.note ? `<p class="tiny" style="margin-top:var(--s2)">${esc(project.note)}</p>` : ''}

      ${/* §31. The derived header as a bento rather than a list of rows: these
            are the numbers someone opens a project to check, and a grid lets
            them be read at a glance instead of scanned line by line. Progress
            is the largest because it answers "can I submit yet". */''}
      <div class="bento proj-bento">
        ${s.percent !== null ? `
          <div class="glass bento-card b-2x1">
            <span class="b-value">${s.percent}%</span>
            <span class="b-sub">${s.ready} of ${s.required} documents ready</span>
            <span class="progress-rail"><span style="width:${s.percent}%"></span></span>
          </div>` : ''}
        ${facts.filter(([, , tag]) => tag !== 'progress').map(([t, d]) => `
          <div class="glass bento-card b-1x1">
            <span class="b-sub">${esc(t)}</span>
            <span class="b-title">${esc(d)}</span>
          </div>`).join('')}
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
      /* Deliberately not called "Archive": the item below already uses that
         word for the grouping state, and one menu offering two different
         meanings of it would be a coin toss every time. */
      ['Download a copy of everything', 'i-import', 'export'],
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

    if (what === 'export') {
      const { files } = await Projects.resolve(project, { activity: false });
      if (!files.length) return toast('This project has no files yet');
      return ArchiveFlow.start(files.map(f => f.id), { title: project.name });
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
        : `<div class="empty-state">
             <span class="es-icon">${icon('i-form')}</span>
             <span class="es-title">No checklists yet</span>
             <span class="es-body">A checklist tracks what a submission needs, with each document
               either attached or still missing — and it stops claiming you have a file once you
               delete it.</span>
             <button class="btn btn-primary" data-act="ck-template">Start from a template</button>
           </div>`}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${lists.length
          ? `<button class="btn btn-primary" data-act="ck-template">${icon('i-template')} Start from a template</button>`
          : ''}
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

    const here = Sheet.still();
    try {
      const resolved = await Bundle.resolve(o.items, stage);
      if (!here()) return;
      const bad = resolved.filter(r => r.type === 'file' && !r.pages);
      const result = o.output === 'zip'
        ? { ...(await Bundle.zip(resolved, o, stage)), kind: 'zip' }
        : { ...(await Bundle.single(resolved, o, stage)), kind: 'pdf' };
      if (!here()) return;
      this.result = { ...result, skipped: bad.map(b => b.name) };
      this.renderResult();
    } catch (err) {
      if (!here()) return;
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
   Quick recipes — one-tap presets (§41)
   The list is filtered to what the file can actually take, so a recipe is
   never offered and then refused.
   ========================================================= */
const RecipeFlow = {
  rec: null,

  async start(rec) {
    this.rec = rec;
    const list = Recipes.for(rec);

    if (!list.length) {
      return Sheet.open(`
        <h2 id="sheet-title">No recipes for this file</h2>
        <p class="sheet-sub">Recipes work on PDFs, scans and images. This is a ${esc(rec.type || 'file')}.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    Sheet.open(`
      <h2 id="sheet-title">Quick recipes</h2>
      <p class="sheet-sub">One tap. Your original is kept — each recipe makes a new file.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${list.map(r => `
          <button class="rec" data-act="recipe-run" data-id="${r.id}">
            <span class="glyph">${icon(r.icon)}</span>
            <span class="rec-body">
              <span class="t">${esc(r.label)}</span>
              <span class="d">${esc(r.detail)} — ${esc(r.why)}</span>
            </span>
          </button>`).join('')}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async run(id) {
    const recipe = Recipes.byId(id);
    if (!recipe || !this.rec) return;

    Sheet.open(`
      <h2 id="sheet-title">${esc(recipe.label)}</h2>
      <p class="sheet-sub" id="rc-status">Starting…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="rc-bar" style="width:6%"></i></div>
      <ul class="tiny" style="margin-top:var(--s4)">
        ${Recipes.describe(recipe).map(s => `<li>${esc(s)}</li>`).join('')}
      </ul>`);

    let out;
    try {
      out = await Recipes.run(id, this.rec.id, ({ label, i, total }) => {
        const bar = $('#rc-bar'), status = $('#rc-status');
        const pct = total ? Math.round((i / total) * 100) : 50;
        if (bar) bar.style.width = `${Math.max(6, pct)}%`;
        if (status) status.textContent = label;
      });
    } catch (err) {
      console.error('Recipe failed', err);
      return Sheet.open(`
        <h2 id="sheet-title">That did not finish</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <p class="tiny">Your original file is untouched.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    await Workspace.reload();
    App.refresh();
    Sheet.open(`
      <h2 id="sheet-title">${esc(recipe.label)} — done</h2>
      <p class="sheet-sub">${esc(out.file.name)} · ${humanSize(out.file.size)}</p>
      ${out.notes.length ? `<ul class="tiny" style="margin-top:var(--s4)">
        ${out.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <p class="tiny" style="margin-top:var(--s4)">Your original is still in your files.</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="file-do" data-do="share" data-id="${out.file.id}">Share</button>
        <button class="btn btn-quiet" data-act="close-sheet">Done</button>
      </div>`);
  }
};

/* =========================================================
   Watched folders (§42)

   Checked when you open Fylunor, not in the background — every screen says so,
   because neither a browser nor an Android WebView can be woken by a file
   appearing in a folder.
   ========================================================= */
const WatchedFlow = {
  async open() {
    if (!Watched.supported) {
      return Sheet.open(`
        <h2 id="sheet-title">Not available on this device</h2>
        <p class="sheet-sub">Watching a folder needs a browser feature this one does not have.</p>
        <p class="tiny" style="margin-top:var(--s4)">Desktop Chrome and Edge can open a folder for
          Fylunor to read. The Android app cannot, so this is not offered there rather than being
          shown as a button that does nothing.</p>
        <p class="tiny" style="margin-top:var(--s3)">Importing files by hand works everywhere, and
          your filing rules run on those exactly the same way.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const folders = await Watched.all();
    const rules = (await Filing.list()).filter(r => r.enabled).length;

    Sheet.open(`
      <h2 id="sheet-title">Watched folders</h2>
      <p class="sheet-sub">Checked when you open Fylunor — not while it is closed.</p>

      ${folders.length ? `
        <div class="section" style="margin-top:var(--s4)">
          ${folders.map(w => `
            <button class="rec" data-act="wf-open" data-id="${w.id}">
              <span class="glyph">${icon('i-files')}</span>
              <span class="rec-body">
                <span class="t">${esc(w.name)}</span>
                <span class="d">${w.lastCheckedAt
                  ? `Last checked ${esc(relativeTime(w.lastCheckedAt))}`
                  : 'Not checked yet'}${w.enabled ? '' : ' · paused'}</span>
              </span>
            </button>`).join('')}
        </div>` : `
        <p class="tiny" style="margin-top:var(--s4)">Point Fylunor at a folder — a scanner's output
          folder, or wherever your downloads land — and new files in it are brought in and filed by
          your rules.</p>`}

      <p class="tiny" style="margin-top:var(--s4)">${rules
        ? `${rules} filing rule${rules === 1 ? '' : 's'} will run on whatever arrives.`
        : 'No filing rules are switched on yet, so files will arrive unfiled.'}
        Files are copied in — nothing in the folder is moved or deleted.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="wf-add">${icon('i-plus')} Watch a folder</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async add() {
    try {
      const w = await Watched.add();
      if (!w) return;                       // picker dismissed
      return this.detail(w.id);
    } catch (err) { toast(err.message || 'Could not open that folder'); }
  },

  async detail(id) {
    const w = await Watched.get(id);
    if (!w) return this.open();

    Sheet.open(`
      <h2 id="sheet-title">${esc(w.name)}</h2>
      <p class="sheet-sub">Looking at what is in there…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    const here = Sheet.still();

    let scan;
    try { scan = await Watched.scan(w); if (!here()) return; }
    catch (err) {
      if (!here()) return;
      return Sheet.open(`
        <h2 id="sheet-title">${esc(w.name)}</h2>
        <p class="sheet-sub">${esc(err.message)}</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="wf-open" data-id="${w.id}">Try again</button>
          <button class="btn btn-quiet" data-act="wf-forget" data-id="${w.id}">Stop watching it</button>
        </div>`);
    }

    const n = scan.files.length;

    Sheet.open(`
      <h2 id="sheet-title">${esc(w.name)}</h2>
      <p class="sheet-sub">${n
        ? `${n} file${n === 1 ? '' : 's'} Fylunor has not seen`
        : 'Nothing new in there'}${scan.skipped.length ? ` · ${scan.skipped.length} already brought in` : ''}</p>

      ${n ? `
        <div class="section" style="margin-top:var(--s4)">
          ${scan.files.slice(0, 8).map(f => `
            <div class="rec" style="cursor:default">
              <span class="glyph">${icon('i-doc')}</span>
              <span class="rec-body">
                <span class="t">${esc(f.name)}</span>
                <span class="d">${esc(humanSize(f.size))}</span>
              </span>
            </div>`).join('')}
        </div>
        ${n > 8 ? `<p class="tiny" style="margin-top:var(--s3)">and ${n - 8} more</p>` : ''}` : ''}

      ${scan.firstCheck && n ? `
        <p class="tiny" style="margin-top:var(--s4)">This is the first look at this folder, so
          nothing has been brought in. Bring these in now, or start from today and let Fylunor
          take only what arrives after this.</p>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${n ? `<button class="btn btn-primary" data-act="wf-import" data-id="${w.id}">Bring in ${n} file${n === 1 ? '' : 's'}</button>` : ''}
        ${scan.firstCheck && n ? `<button class="btn btn-ghost" data-act="wf-skip" data-id="${w.id}">Start from today instead</button>` : ''}
        <button class="btn btn-quiet" data-act="wf-forget" data-id="${w.id}">Stop watching it</button>
        <button class="btn btn-quiet" data-act="wf-open">Back</button>
      </div>`);
  },

  async importNow(id) {
    const w = await Watched.get(id);
    if (!w) return this.open();
    const { files } = await Watched.scan(w);
    if (!files.length) return this.detail(id);

    Sheet.open(`
      <h2 id="sheet-title">Bringing them in</h2>
      <p class="sheet-sub" id="wf-status">Starting…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="wf-bar" style="width:4%"></i></div>`);

    const out = await Watched.importFiles(w, files, ({ what, index, total }) => {
      const bar = $('#wf-bar'), st = $('#wf-status');
      if (st) st.textContent = what;
      if (bar) bar.style.width = `${Math.max(4, Math.round(((index + 1) / total) * 100))}%`;
    });

    await Workspace.reload();
    App.refresh();

    Sheet.open(`
      <h2 id="sheet-title">${out.imported.length} brought in</h2>
      <p class="sheet-sub">${esc(w.name)}</p>
      ${out.failed.length ? `<ul class="tiny" style="margin-top:var(--s4)">
        ${out.failed.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      <p class="tiny" style="margin-top:var(--s4)">Your filing rules ran on each one as it arrived,
        the same as any other import. Everything is still in the folder — nothing was moved.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  },

  async startFromToday(id) {
    const w = await Watched.get(id);
    if (!w) return this.open();
    await Watched.markAllSeen(w);
    toast('Only new files from now on');
    return this.detail(id);
  },

  async forget(id) {
    const w = await Watched.get(id);
    const yes = await Dialog.confirm({
      title: 'Stop watching this folder?',
      message: 'Files already brought in stay in Fylunor. Nothing in the folder is touched.',
      ok: 'Stop watching'
    });
    if (!yes) return this.detail(id);
    await Watched.remove(id);
    toast(`No longer watching ${w?.name || 'that folder'}`);
    return this.open();
  }
};

/* =========================================================
   Signing sequences (§27)

   Several people signing one document in an order, all on this device. The
   screen says so everywhere, because a signing feature that let someone
   believe an email had gone out would be the worst kind of wrong.
   ========================================================= */
const SigningFlow = {
  rec: null,
  draft: null,

  async open(rec) {
    this.rec = rec;
    const seq = await Signing.forFile(rec.id);
    return seq ? this.status(seq.id) : this.setup();
  },

  /* ---------- setting one up ---------- */

  setup() {
    this.draft = this.draft || { signers: [{ name: '', role: '' }, { name: '', role: '' }], order: 'sequence' };
    const d = this.draft;

    Sheet.open(`
      <h2 id="sheet-title">Who needs to sign?</h2>
      <p class="sheet-sub">${esc(this.rec.name)}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${d.signers.map((s, i) => `
          <div class="card" style="padding:var(--s3) var(--s4);margin-bottom:var(--s2)">
            <label class="form-field"><span>Signer ${i + 1}</span>
              <input type="text" data-act="sg-name" data-i="${i}" value="${esc(s.name)}"
                placeholder="Their name"></label>
            <label class="form-field"><span>Role <span class="muted">— optional</span></span>
              <input type="text" data-act="sg-role" data-i="${i}" value="${esc(s.role)}"
                placeholder="e.g. Tenant, Witness"></label>
            ${d.signers.length > 1
              ? `<button class="btn btn-quiet btn-sm" data-act="sg-drop" data-i="${i}">Remove</button>` : ''}
          </div>`).join('')}
      </div>

      <button class="btn btn-ghost" data-act="sg-add" style="margin-top:var(--s2)">${icon('i-plus')} Add another signer</button>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row"><div style="flex:1">
          <div class="t">Signing order</div>
          <div class="d">${d.order === 'sequence'
            ? 'Each person waits for the one before them.'
            : 'Anyone can sign whenever they are in front of you.'}</div></div>
          <div class="seg">
            <button class="${d.order === 'sequence' ? 'on' : ''}" data-act="sg-order" data-v="sequence">In order</button>
            <button class="${d.order === 'any' ? 'on' : ''}" data-act="sg-order" data-v="any">Any order</button>
          </div>
        </div>
      </div>

      <p class="tiny" style="margin-top:var(--s4)">Everyone signs on this device, in person.
        Fylunor does not email anyone, send a link, or notify a signer — it keeps track of
        whose turn it is and what each person signed.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="sg-create">Start signing</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  field(i, key, value) { this.draft.signers[i][key] = value; },
  setOrder(v) { this.draft.order = v; this.setup(); },
  add() { this.draft.signers.push({ name: '', role: '' }); this.setup(); },
  drop(i) { this.draft.signers.splice(i, 1); this.setup(); },

  async create() {
    // Read the inputs first: a re-render would otherwise discard what was typed.
    $$('[data-act="sg-name"]').forEach(el => this.field(+el.dataset.i, 'name', el.value));
    $$('[data-act="sg-role"]').forEach(el => this.field(+el.dataset.i, 'role', el.value));

    const named = this.draft.signers.filter(s => s.name.trim());
    if (!named.length) return toast('Give at least one signer a name');

    try {
      const seq = await Signing.start(this.rec, {
        title: this.rec.name, signers: named, order: this.draft.order
      });
      this.draft = null;
      return this.status(seq.id);
    } catch (err) { toast(err.message); }
  },

  /* ---------- the running sequence ---------- */

  async status(seqId) {
    const seq = await Signing.get(seqId);
    if (!seq) return toast('That signing no longer exists');
    const p = Signing.progress(seq);

    Sheet.open(`
      <h2 id="sheet-title">${esc(seq.title)}</h2>
      <p class="sheet-sub">
        <span class="chip-status" data-state="${p.complete ? 'ok' : p.expired ? 'danger' : 'warn'}">
          <span class="dot"></span>${p.complete ? 'Everyone has signed'
            : p.expired ? 'Passed its date' : `${p.done} of ${p.total} signed`}</span></p>

      <div class="section" style="margin-top:var(--s4)">
        ${seq.signers.map(s => {
          const turn = p.waitingOn && p.waitingOn.id === s.id;
          return `
          <div class="rec" style="cursor:default;align-items:flex-start">
            <span class="glyph">${icon(s.signedAt ? 'i-check' : turn ? 'i-write' : 'i-user')}</span>
            <span class="rec-body">
              <span class="t">${esc(s.name)}${s.role ? ` — ${esc(s.role)}` : ''}</span>
              <span class="d">${s.signedAt
                ? `Signed ${esc(new Date(s.signedAt).toLocaleString())}`
                : turn ? 'Their turn now' : seq.order === 'sequence' ? 'Waiting' : 'Not signed yet'}</span>
            </span>
            ${!s.signedAt && Signing.canSign(seq, s.id)
              ? `<button class="btn btn-quiet btn-sm" data-act="sg-sign" data-seq="${seq.id}" data-signer="${s.id}">Sign</button>` : ''}
          </div>`;
        }).join('')}
      </div>

      ${p.complete ? `
        <p class="tiny" style="margin-top:var(--s4)">A signing record can be added as a final page —
          it lists who signed and when, and a checksum of the document as it stands.</p>` : `
        <p class="tiny" style="margin-top:var(--s4)">Hand the device to whoever is next. Nothing has
          been sent to anyone.</p>`}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${p.complete ? `<button class="btn btn-primary" data-act="sg-cert" data-seq="${seq.id}">Add the signing record</button>` : ''}
        <button class="btn btn-ghost" data-act="sg-audit" data-seq="${seq.id}">What has happened</button>
        ${p.complete ? '' : `<button class="btn btn-quiet" data-act="sg-stop" data-seq="${seq.id}">Stop this signing</button>`}
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  /** Hands off to the existing signature capture, then records the result. */
  async sign(seqId, signerId) {
    const saved = await Signatures.list();
    if (!saved.length) {
      return Sheet.open(`
        <h2 id="sheet-title">No signature saved yet</h2>
        <p class="sheet-sub">This signer needs a signature to apply.</p>
        <p class="tiny" style="margin-top:var(--s4)">Create one from a document's Sign tool first —
          draw it, type it, or photograph one — and it will be available here.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const pick = await Dialog.choose({
      title: 'Which signature?',
      message: 'The person signing should pick their own.',
      options: saved.map(s => ({ value: s.id, label: s.name || 'Signature', icon: 'i-write' }))
    });
    if (!pick) return this.status(seqId);

    try {
      const out = await Signing.sign(seqId, signerId, { signatureId: pick });
      await Workspace.reload();
      App.refresh();
      toast(out.complete ? 'Everyone has signed' : 'Signed');
      return this.status(seqId);
    } catch (err) {
      toast(err.message || 'Could not sign');
      return this.status(seqId);
    }
  },

  async audit(seqId) {
    const seq = await Signing.get(seqId);
    if (!seq) return;
    Sheet.open(`
      <h2 id="sheet-title">What has happened</h2>
      <p class="sheet-sub">${esc(seq.title)}</p>
      <div class="section" style="margin-top:var(--s4)">
        ${seq.audit.slice().reverse().map(a => `
          <div class="rec" style="cursor:default;align-items:flex-start">
            <span class="glyph">${icon('i-clock')}</span>
            <span class="rec-body">
              <span class="t">${esc(a.who ? `${a.who} — ${a.event}` : a.event)}</span>
              <span class="d">${esc(new Date(a.at).toLocaleString())}${a.detail ? ` · ${esc(a.detail)}` : ''}</span>
            </span>
          </div>`).join('')}
      </div>
      <p class="tiny" style="margin-top:var(--s4)">This is what this device observed. It is not
        evidence of who was holding it.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)"
        data-act="sg-back" data-seq="${seq.id}">Back</button>`);
  },

  async certificate(seqId) {
    const seq = await Signing.get(seqId);
    if (!seq) return;
    try {
      const blob = await Signing.certificate(seq);
      const rec = await Storage.get(seq.fileId);
      const saved = await Storage.save({
        name: `${rec.name.replace(/\.pdf$/i, '')} (signed).pdf`, kind: 'pdf', bucket: 'recent',
        folderId: rec.folderId ?? null
      }, blob);
      await Workspace.reload();
      App.refresh();
      Sheet.open(`
        <h2 id="sheet-title">Signing record added</h2>
        <p class="sheet-sub">${esc(saved.name)}</p>
        <p class="tiny" style="margin-top:var(--s4)">A new copy, with the record as its final page.
          The document everyone signed is untouched.</p>
        <p class="tiny" style="margin-top:var(--s3)">The record says plainly that Fylunor did not
          verify anyone's identity, and that its checksum detects a later change rather than
          preventing one.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="file-do" data-do="share" data-id="${saved.id}">Share it</button>
          <button class="btn btn-quiet" data-act="close-sheet">Done</button>
        </div>`);
    } catch (err) { toast(err.message || 'Could not build the record'); }
  },

  async stop(seqId) {
    const yes = await Dialog.confirm({
      title: 'Stop this signing?',
      message: 'Signatures already applied stay on the document. Only the sequence stops.',
      ok: 'Stop it'
    });
    if (!yes) return this.status(seqId);
    await Signing.abandon(seqId);
    Sheet.close();
    toast('Signing stopped — the document keeps its signatures');
  }
};

/* =========================================================
   Backup verification and selective restore (§53)

   The one screen that answers "would my backup actually come back?" — and the
   only restore path here that cannot overwrite anything.
   ========================================================= */
const VerifyFlow = {
  report: null,

  open() {
    Sheet.open(`
      <h2 id="sheet-title">Check your backup</h2>
      <p class="sheet-sub">A backup nobody has restored is not yet a backup.</p>

      <div class="section" style="margin-top:var(--s4)">
        <button class="rec" data-act="vf-run" data-deep="0">
          <span class="glyph">${icon('i-check')}</span>
          <span class="rec-body">
            <span class="t">Quick check</span>
            <span class="d">Asks Drive what it holds and compares names, sizes and dates.
              Downloads nothing, so it costs no data.</span>
          </span>
        </button>
        <button class="rec" data-act="vf-run" data-deep="1">
          <span class="glyph">${icon('i-shield')}</span>
          <span class="rec-body">
            <span class="t">Full check</span>
            <span class="d">Downloads every backed-up file and compares it byte for byte.
              The only check that proves the files are intact — and it uses as much
              data as your backup is large.</span>
          </span>
        </button>
      </div>

      <p class="tiny" style="margin-top:var(--s4)">A quick check tells you a file is
        <i>there</i>. Only a full check tells you it is <i>right</i> — two different files
        of the same size pass a quick check.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async run(deep) {
    Sheet.open(`
      <h2 id="sheet-title">${deep ? 'Full check' : 'Quick check'}</h2>
      <p class="sheet-sub" id="vf-status">Asking Drive what it holds…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="vf-bar" style="width:6%"></i></div>`);

    const here = Sheet.still();

    try {
      const report = await Verify.run({ deep }, ({ what, index, total }) => {
        const bar = $('#vf-bar'), st = $('#vf-status');
        if (st && what) st.textContent = what;
        if (bar && total) bar.style.width = `${Math.max(6, Math.round(((index + 1) / total) * 100))}%`;
      });
      if (!here()) return;
      this.report = report;
    } catch (err) {
      if (!/Sign in with Google/.test(err.message || '')) console.error('Verify failed', err);
      if (!here()) return;
      return Sheet.open(`
        <h2 id="sheet-title">Could not check</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <p class="tiny">Nothing was changed.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    this.render();
  },

  render() {
    const r = this.report;
    const bad = r.problems.length;

    Sheet.open(`
      <h2 id="sheet-title">${bad ? `${bad} to look at` : 'Backup looks good'}</h2>
      <p class="sheet-sub">
        <span class="chip-status" data-state="${bad ? 'warn' : 'ok'}"><span class="dot"></span>
          ${r.good} of ${r.total} fine</span></p>

      ${bad ? `
        <div class="section" style="margin-top:var(--s4)">
          ${r.problems.map(p => `
            <div class="rec" style="cursor:default;align-items:flex-start">
              <span class="glyph">${icon(p.state === 'missing' ? 'i-shield' : 'i-bell')}</span>
              <span class="rec-body">
                <span class="t">${esc(p.name)}</span>
                <span class="d">${esc(p.detail)}</span>
              </span>
              ${p.state === 'not-backed-up' || p.state === 'missing'
                ? '<button class="btn btn-quiet btn-sm" data-act="backup-now">Back up</button>' : ''}
            </div>`).join('')}
        </div>` : ''}

      ${r.deep
        ? `<p class="tiny" style="margin-top:var(--s4)">${r.verified} file${r.verified === 1 ? ' was' : 's were'}
            compared byte for byte against Drive.</p>`
        : `<p class="tiny" style="margin-top:var(--s4)">This was a quick check: names, sizes and dates
            only. It shows a file is there, not that it is intact — run a full check for that.</p>`}

      ${r.onlyOnDrive.length ? `
        <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
          <div class="opt-row"><div style="flex:1">
            <div class="t">${r.onlyOnDrive.length} on Drive but not on this device</div>
            <div class="d">Usually another device's work. Restoring brings them here without
              touching anything already on this device.</div>
          </div></div>
        </div>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s3)">
          <button class="btn btn-ghost" data-act="vf-restore">Restore ${r.onlyOnDrive.length} file${r.onlyOnDrive.length === 1 ? '' : 's'}</button>
        </div>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="vf-test">Try restoring one file</button>
        <button class="btn btn-quiet" data-act="close-sheet">Done</button>
      </div>`);
  },

  /* A test restore is offered on the largest backed-up file, because if the
     biggest one comes back whole the small ones are not the worry. */
  async test() {
    const backed = (await Storage.list()).filter(f => f.driveId).sort((a, b) => (b.size || 0) - (a.size || 0));
    if (!backed.length) return toast('Nothing has been backed up yet');
    const rec = backed[0];

    Sheet.open(`
      <h2 id="sheet-title">Test restore</h2>
      <p class="sheet-sub">Fetching ${esc(rec.name)} from Drive…</p>
      <p class="tiny" style="margin-top:var(--s4)">Nothing on this device will be written to.</p>`);

    let out;
    try { out = await Verify.testRestore(rec); }
    catch (err) {
      return Sheet.open(`
        <h2 id="sheet-title">That did not come back</h2>
        <p class="sheet-sub">${esc(err.message || 'The file could not be restored.')}</p>
        <p class="tiny">Worth backing up again before relying on it. Nothing on this device was changed.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    Sheet.open(`
      <h2 id="sheet-title">${out.ok ? 'It came back' : 'It came back damaged'}</h2>
      <p class="sheet-sub">${esc(rec.name)}</p>
      <ul class="tiny" style="margin-top:var(--s4)">
        ${out.checks.map(c => `<li>${esc(c)}</li>`).join('')}
      </ul>
      <p class="tiny" style="margin-top:var(--s4)">The downloaded copy was discarded. Nothing on
        this device was written to, replaced or deleted.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  },

  async restore() {
    const entries = this.report?.onlyOnDrive || [];
    if (!entries.length) return toast('Nothing to restore');

    Sheet.open(`
      <h2 id="sheet-title">Restoring</h2>
      <p class="sheet-sub" id="vf-status">Starting…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="vf-bar" style="width:6%"></i></div>`);

    const out = await Verify.restoreSelected(entries, ({ what, index, total }) => {
      const bar = $('#vf-bar'), st = $('#vf-status');
      if (st) st.textContent = what;
      if (bar) bar.style.width = `${Math.max(6, Math.round(((index + 1) / total) * 100))}%`;
    });

    await Workspace.reload();
    App.refresh();

    Sheet.open(`
      <h2 id="sheet-title">${out.restored.length} restored</h2>
      <p class="sheet-sub">${out.skipped.length ? `${out.skipped.length} skipped.` : 'Nothing was skipped.'}</p>
      ${out.skipped.length ? `<ul class="tiny" style="margin-top:var(--s4)">
        ${out.skipped.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      <p class="tiny" style="margin-top:var(--s4)">Files already on this device were left exactly as
        they are — a restore never overwrites.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  }
};

/* =========================================================
   Multi-device sync (§54)

   Runs only when asked. A feature that reaches into someone's files on its own
   schedule should be one they started deliberately, and the sheet says what it
   did afterwards rather than a bare tick.
   ========================================================= */
const SyncFlow = {
  async open() {
    const waiting = State.isSignedIn ? (await Backup.pending()).length : 0;
    const last = State.data.lastSyncAt
      ? `Last synced ${relativeDay(State.data.lastSyncAt)} at ${formatTime(State.data.lastSyncAt)}.`
      : 'This device has not synced yet.';

    Sheet.open(`
      <h2 id="sheet-title">Sync across your devices</h2>
      <p class="sheet-sub">${esc(last)}</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row"><div style="flex:1">
          <div class="t">Through your own Drive</div>
          <div class="d">What you changed here goes up to your Google Drive, and what changed
            elsewhere comes down. Nothing about your files reaches Fylunor's servers.</div>
        </div></div>
        <div class="opt-row"><div style="flex:1">
          <div class="t">Deletions go to the trash</div>
          <div class="d">A file deleted on another device is moved to this device's trash,
            never erased. Emptying the trash stays your decision, here.</div>
        </div></div>
        <div class="opt-row"><div style="flex:1">
          <div class="t">Changed on two devices? You keep both</div>
          <div class="d">The one that reached Drive first keeps its name. The other stays beside it,
            with “second copy” in its name.</div>
        </div></div>
        <div class="opt-row"><div style="flex:1">
          <div class="t">The Vault stays out</div>
          <div class="d">Sealed documents and the folders you keep off Drive are not sent, and nothing
            replaces them.</div>
        </div></div>
      </div>

      <p class="tiny" style="margin-top:var(--s4)">${waiting ? `${waiting} file${waiting === 1 ? '' : 's'} here will go up to your Drive. ` : ''}Sync runs when you ask it to, not on a timer. Run it on each device.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="sync-run">${icon('i-cloud')} Sync now</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  async run() {
    Sheet.open(`
      <h2 id="sheet-title">Syncing</h2>
      <p class="sheet-sub" id="sy-status">Reading the other devices…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="sy-bar" style="width:8%"></i></div>`);

    let r;
    try {
      r = await Sync.run(({ what, part }) => {
        const bar = $('#sy-bar'), status = $('#sy-status');
        if (status && what) status.textContent = what;
        if (bar && part) bar.style.width = `${Math.max(8, Math.round(part * 100))}%`;
      });
    } catch (err) {
      /* Not signed in is a precondition, not a fault. Logging it as an error
         puts a red line in the console for something working exactly as
         intended, which is how real faults come to be ignored. */
      if (!/Sign in with Google/.test(err.message || '')) console.error('Sync failed', err);
      await Workspace.reload(); App.refresh();
      return Sheet.open(`
        <h2 id="sheet-title">Could not sync</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <p class="tiny">${State.isSignedIn ? 'Nothing is lost. What had already come over is kept, and the rest follows the next time you sync.' : 'Nothing on this device was changed.'}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    await Workspace.reload();
    App.refresh();

    /* Says what happened, item by item. "Synced ✓" would hide the one thing
       worth knowing — that something was moved to the trash. */
    const lines = [
      r.updated  && `${r.updated} brought up to date`,
      r.both     && `${r.both} changed on two devices, both kept`,
      r.pulled   && `${r.pulled} file${r.pulled === 1 ? '' : 's'} downloaded from your other devices`,
      r.trashed  && `${r.trashed} moved to the trash, deleted on another device`,
      r.restored && `${r.restored} brought back out of the trash`,
      r.renamed  && `${r.renamed} renamed`,
      r.retagged && `${r.retagged} had tags or folders updated`,
      r.folders  && `${r.folders} folder${r.folders === 1 ? '' : 's'} updated`,
      r.sent     && `${r.sent} sent to your Drive`,
      r.saved.length && `${Saved.says(r.saved)} brought over`
    ].filter(Boolean);

    Sheet.open(`
      <h2 id="sheet-title">${lines.length ? 'Sync finished' : 'Everything already matched'}</h2>
      <p class="sheet-sub">${lines.length
        ? 'This device is up to date. Sync your other devices to bring them level.'
        : 'Nothing needed changing on this device.'}</p>

      ${lines.length ? `<ul class="tiny" style="margin-top:var(--s4)">
        ${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}

      ${r.trashed ? `<p class="tiny" style="margin-top:var(--s3)">
        Nothing was erased — anything removed is in the trash and can be put back.</p>` : ''}

      ${r.both ? `<p class="tiny" style="margin-top:var(--s3)">
        Look for “second copy” in Files. Compare the two, and delete the one you do not need.</p>` : ''}

      ${r.busy ? `<p class="tiny" style="margin-top:var(--s3)">
        ${r.busy} left alone because ${r.busy === 1 ? 'it was' : 'they were'} being edited. Sync again when you are done.</p>` : ''}

      ${r.unsent || r.savedError ? `<p class="tiny" style="margin-top:var(--s3)">
        ${r.unsent ? `${r.unsent} file${r.unsent === 1 ? '' : 's'} could not be sent. ` : ''}${r.savedError ? 'Templates, quick text and page settings could not be sent. ' : ''}They will be tried again next time.</p>` : ''}

      ${r.failed.length ? `<p class="tiny" style="margin-top:var(--s3)">
        ${r.failed.length} item${r.failed.length === 1 ? '' : 's'} could not be applied and were
        left as they are. They will be tried again next time.</p>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${r.trashed ? '<button class="btn btn-ghost" data-act="show-trash">Open the trash</button>' : ''}
        <button class="btn btn-quiet" data-act="close-sheet">Done</button>
      </div>`);
  }
};

/* =========================================================
   Bulk Document Generation (§45)

   Three screens: choose the list, check the mapping, generate. The middle one
   is the important one — it shows exactly what will be substituted where,
   before anything is written, because the alternative is finding out from the
   two hundredth letter.
   ========================================================= */
const MergeFlow = {
  letter: null,     // the document acting as the template
  html: '',
  sheet: null,      // the spreadsheet supplying rows
  data: null,
  report: null,
  pattern: '',

  async start(rec) {
    this.letter = rec;
    this.sheet = null; this.data = null; this.report = null;

    const blob = await Storage.blob(rec.id);
    this.html = blob ? await blob.text() : '';

    const fields = Merge.fields(this.html);
    if (!fields.length) {
      return Sheet.open(`
        <h2 id="sheet-title">This document has no fields yet</h2>
        <p class="sheet-sub">${esc(rec.name)} has nothing to fill in.</p>
        <p class="tiny" style="margin-top:var(--s4)">Open it and write a field where each
          person's details should go, in double braces — for example
          <code>Dear {{Name}},</code> and <code>Your reference is {{Reference}}.</code>
          Then come back here and pick the spreadsheet those columns live in.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="file-do" data-do="open" data-id="${rec.id}">Open it</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }

    this.pickSheet(fields);
  },

  pickSheet(fields) {
    const sheets = State.files.filter(f => f.kind === 'sheet' && !f.vault && !f.kept);

    if (!sheets.length) {
      return Sheet.open(`
        <h2 id="sheet-title">No spreadsheet to read</h2>
        <p class="sheet-sub">${esc(this.letter.name)} is ready — it uses
          ${fields.length} field${fields.length === 1 ? '' : 's'} — but there is no
          spreadsheet here to fill them from.</p>
        <p class="tiny" style="margin-top:var(--s4)">Make one with a column for each field
          (${fields.map(f => esc(f)).join(', ')}), or bring a CSV in with
          <b>Tools → CSV to spreadsheet</b>.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    Sheet.open(`
      <h2 id="sheet-title">Which list?</h2>
      <p class="sheet-sub">${esc(this.letter.name)} will be written once for every row.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${sheets.map(s => `
          <button class="rec" data-act="merge-sheet" data-id="${s.id}">
            <span class="glyph">${icon('i-sheet')}</span>
            <span class="rec-body">
              <span class="t">${esc(s.name)}</span>
              <span class="d">${esc(s.edited)}</span>
            </span>
          </button>`).join('')}
      </div>
      <p class="tiny" style="margin-top:var(--s4)">The document needs
        ${fields.map(f => `<code>${esc(f)}</code>`).join(', ')} — the spreadsheet's first row
        should have a column with each of those names.</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  async useSheet(id) {
    const rec = State.files.find(f => f.id === id);
    if (!rec) return toast('That spreadsheet is no longer here');
    this.sheet = rec;

    try {
      this.data = await Merge.data(rec);
    } catch (err) {
      return Sheet.open(`
        <h2 id="sheet-title">Could not read that spreadsheet</h2>
        <p class="sheet-sub">${esc(err.message)}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    this.report = Merge.plan(this.html, this.data);
    this.pattern = this.report.mapping.length
      ? `${this.letter.name} — {{${this.report.mapping[0].field}}}`
      : this.letter.name;
    this.check();
  },

  check() {
    const r = this.report;
    const cap = State.limit('mergeRows');
    const over = r.count > cap;
    const willMake = Math.min(r.count, cap);
    const blocked = r.unmatched.length > 0;

    Sheet.open(`
      <h2 id="sheet-title">Check the fields</h2>
      <p class="sheet-sub">${esc(this.letter.name)} × ${esc(this.sheet.name)} —
        ${r.count} row${r.count === 1 ? '' : 's'}.</p>

      ${blocked ? `
        <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
          <div class="opt-row"><div style="flex:1">
            <div class="t">Nothing to fill ${r.unmatched.length === 1 ? 'this field' : 'these fields'} from</div>
            <div class="d">${r.unmatched.map(f => `<code>{{${esc(f)}}}</code>`).join(' ')}</div>
          </div></div>
        </div>
        <p class="tiny" style="margin-top:var(--s3)">Nothing will be generated until every field
          has a column. Either rename a column in ${esc(this.sheet.name)} to match, or edit the
          document to use a name the spreadsheet has:
          ${this.data.headers.filter(Boolean).map(h => `<code>${esc(h)}</code>`).join(', ')}.</p>
      ` : ''}

      ${r.mapping.length ? `
        <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
          <p class="sheet-sub" style="margin:0 0 var(--s2)">What goes where</p>
          ${r.mapping.map(m => {
            const sample = this.data.rows[0]?.[m.index];
            return `<div class="opt-row"><div style="flex:1">
              <div class="t"><code>{{${esc(m.field)}}}</code> → ${esc(m.column)}</div>
              <div class="d">First row: ${sample ? esc(String(sample)) : '<i>empty</i>'}</div>
            </div></div>`;
          }).join('')}
        </div>` : ''}

      ${r.clashes.length ? `<p class="tiny" style="margin-top:var(--s3)">
        ${esc(this.sheet.name)} has more than one column called
        ${r.clashes.map(c => `<code>${esc(c)}</code>`).join(', ')}. The first one is used.</p>` : ''}

      ${r.blanks.length ? `<p class="tiny" style="margin-top:var(--s3)">
        Some rows are missing values: ${r.blanks.map(b =>
          `${esc(b.field)} is empty in ${b.empty} row${b.empty === 1 ? '' : 's'}`).join(', ')}.
        Those places will simply be blank.</p>` : ''}

      ${blocked ? '' : `
        <label class="form-field" style="margin-top:var(--s4)"><span>Name each document</span>
          <input id="mg-pattern" type="text" value="${esc(this.pattern)}"></label>
        <p class="tiny">Fields work here too — ${r.mapping.map(m => `<code>{{${esc(m.field)}}}</code>`).join(', ')}.</p>`}

      ${over ? `<button class="selbar-note" data-act="upgrade" data-id="merge" style="margin-top:var(--s3)">
        ${icon('i-sparkle')} Free generates ${cap} at a time — Pro does all ${r.count}</button>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${blocked ? '' : `<button class="btn btn-primary" data-act="merge-run">Generate ${willMake} document${willMake === 1 ? '' : 's'}</button>`}
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  async run() {
    this.pattern = ($('#mg-pattern')?.value || '').trim() || this.letter.name;

    const cap = State.limit('mergeRows');
    const rows = this.data.rows.slice(0, cap === Infinity ? undefined : cap);

    Sheet.open(`
      <h2 id="sheet-title">Generating</h2>
      <p class="sheet-sub" id="mg-status">Writing ${rows.length} document${rows.length === 1 ? '' : 's'}…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="mg-bar" style="width:4%"></i></div>`);

    let out;
    try {
      out = await Merge.run({
        html: this.html, page: this.letter?.props?.page,
        data: { headers: this.data.headers, rows },
        plan: { ...this.report, count: rows.length },
        pattern: this.pattern,
        folderName: `${this.letter.name} — ${this.sheet.name}`
      }, ({ index, total }) => {
        const bar = $('#mg-bar'), status = $('#mg-status');
        if (bar) bar.style.width = `${Math.max(4, Math.round(((index + 1) / total) * 100))}%`;
        if (status) status.textContent = `Writing ${index + 1} of ${total}…`;
      });
    } catch (err) {
      console.error('Merge failed', err);
      return Sheet.open(`
        <h2 id="sheet-title">Could not generate</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <p class="tiny">Your document and spreadsheet are unchanged.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    await Workspace.reload();
    App.refresh();

    Sheet.open(`
      <h2 id="sheet-title">${out.made.length} document${out.made.length === 1 ? '' : 's'}</h2>
      <p class="sheet-sub">All of them are in a new folder, ${esc(out.folderName)}.</p>
      <div class="section" style="margin-top:var(--s4)">
        ${out.made.slice(0, 5).map(m => `
          <button class="rec" data-act="file" data-id="${m.id}">
            <span class="glyph">${icon('i-doc')}</span>
            <span class="rec-body"><span class="t">${esc(m.name)}</span></span>
          </button>`).join('')}
      </div>
      ${out.made.length > 5 ? `<p class="tiny" style="margin-top:var(--s3)">
        and ${out.made.length - 5} more in the folder.</p>` : ''}
      <p class="tiny" style="margin-top:var(--s4)">${esc(this.letter.name)} and
        ${esc(this.sheet.name)} were only read — neither has changed.</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="merge-folder" data-id="${out.folderId}">Open the folder</button>
        <button class="btn btn-quiet" data-act="close-sheet">Done</button>
      </div>`);
  },

  openFolder(id) {
    Sheet.close();
    Dashboard.openFolder = id;
    App.showTab('files');
    Dashboard.renderFilesTab();
  }
};

/* =========================================================
   Document Health (§36)

   Reports. Never changes anything. Where it offers a fix, the fix is an action
   that already exists elsewhere in the app, reached through the same dispatcher
   the file menu uses — so there is exactly one implementation of "make it
   smaller", and this screen cannot drift away from it.
   ========================================================= */
const HealthFlow = {
  rec: null,

  async start(rec) {
    this.rec = rec;

    Sheet.open(`
      <h2 id="sheet-title">Checking ${esc(rec.name)}</h2>
      <p class="sheet-sub">Reading the document. Nothing is being changed.</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    const here = Sheet.still();

    let report;
    try {
      report = await Health.inspect(rec);
      if (!here()) return;
    } catch (err) {
      console.error('Health check failed', err);
      if (!here()) return;
      return Sheet.open(`
        <h2 id="sheet-title">Could not check this document</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <p class="tiny">Your document has not been changed.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    this.render(report);
  },

  render(r) {
    const good = r.verdict === 'good';

    Sheet.open(`
      <h2 id="sheet-title">${esc(this.rec.name)}</h2>
      <p class="sheet-sub">
        <span class="chip-status" data-state="${good ? 'ok' : r.findings.some(f => f.tone === 'danger') ? 'danger' : 'warn'}">
          <span class="dot"></span>${good ? 'Good' : 'Needs attention'}</span>
      </p>

      ${r.findings.length ? `
        <div class="section" style="margin-top:var(--s4)">
          ${r.findings.map((f, i) => `
            <div class="rec" style="cursor:default;align-items:flex-start">
              <span class="glyph">${icon(f.tone === 'danger' ? 'i-shield' : 'i-bell')}</span>
              <span class="rec-body">
                <span class="t">${esc(f.title)}</span>
                <span class="d">${esc(f.detail)}</span>
              </span>
              ${f.fix ? `<button class="btn btn-quiet btn-sm" data-act="health-fix" data-i="${i}">${esc(f.fix.label)}</button>` : ''}
            </div>`).join('')}
        </div>` : ''}

      ${r.passed.length ? `
        <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
          <p class="sheet-sub" style="margin:0 0 var(--s2)">Checked and fine</p>
          ${r.passed.map(p => `
            <div class="opt-row"><div style="flex:1">
              <div class="t">${esc(p.title)}</div><div class="d">${esc(p.detail)}</div>
            </div></div>`).join('')}
        </div>` : ''}

      ${r.unchecked.length ? `
        <p class="tiny" style="margin-top:var(--s4)">Not checked:
          ${r.unchecked.map(u => `${esc(u.title.toLowerCase())} — ${esc(u.why)}`).join(' ')}</p>` : ''}

      <p class="tiny" style="margin-top:var(--s4)">This check only reads the document.
        Nothing here has been changed.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);

    this.report = r;
  },

  /* Fixes are the file menu's own actions, dispatched through the same handler.
     Duplicating any of them here would give the app two "make it smaller"s that
     could disagree. */
  fix(i) {
    const f = this.report?.findings[+i];
    if (!f?.fix || !this.rec) return;
    return ACTIONS['file-do']({ dataset: { do: f.fix.act, id: this.rec.id } });
  }
};

/* =========================================================
   Document Expiry Centre (§47)

   Dates are shown, never promised as notifications — the position checklists
   already took, and for the same reason: a web app cannot reliably wake itself,
   and a reminder that may not arrive stops people keeping track themselves.
   ========================================================= */
const ExpiryFlow = {
  async open() {
    const { items, sealed } = await Expiry.list();

    if (!items.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Expiry dates</h2>
        <p class="sheet-sub">Nothing is being tracked yet.</p>
        <p class="tiny" style="margin-top:var(--s4)">Open a document and choose
          <b>Expiry date</b> to start tracking one — a passport, a licence, an
          insurance policy. Fylunor will show it here and on your home screen as
          the date gets close.</p>
        ${sealed ? `<p class="tiny" style="margin-top:var(--s3)">${sealed}
          tracked document${sealed === 1 ? ' is' : 's are'} in the locked Vault and
          not shown. Unlock the Vault to see ${sealed === 1 ? 'it' : 'them'}.</p>` : ''}
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const group = (state) => items.filter(i => i.state === state);
    const section = (title, list, tone) => list.length ? `
      <div class="section" style="margin-top:var(--s4)">
        <p class="sheet-sub" style="margin:0 0 var(--s2)">${title}</p>
        ${list.map(i => {
          const k = Expiry.kind(i.entry.category);
          const name = i.file?.name || 'The document is no longer here';
          return `
          <button class="rec" data-act="expiry-menu" data-id="${esc(i.entry.id)}">
            <span class="glyph">${icon(k.icon)}</span>
            <span class="rec-body">
              <span class="t">${esc(name)}</span>
              <span class="d">${esc(k.label)} · ${esc(i.entry.expiresAt)} · ${
                i.state === 'expired' ? 'expired' : 'expires'} ${esc(Expiry.phrase(i.days))}${
                i.gone ? ' · file missing' : ''}</span>
            </span>
            <span class="chip-status" data-state="${tone}"><span class="dot"></span></span>
          </button>`;
        }).join('')}
      </div>` : '';

    Sheet.open(`
      <h2 id="sheet-title">Expiry dates</h2>
      <p class="sheet-sub">${items.length} document${items.length === 1 ? '' : 's'} tracked.</p>

      ${section('Expired', group('expired'), 'danger')}
      ${section('Coming up', group('soon'), 'warn')}
      ${section('Later', group('ok'), 'ok')}
      ${section('No usable date', group('unknown'), '')}

      ${sealed ? `<p class="tiny" style="margin-top:var(--s4)">${sealed} more
        ${sealed === 1 ? 'is' : 'are'} in the locked Vault and not shown here.</p>` : ''}

      <p class="tiny" style="margin-top:var(--s4)">Fylunor shows these when you open it.
        It does not send notifications — a reminder that might not arrive is worse
        than a date you can check.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  /* ---------- setting a date on one document ---------- */

  async set(rec) {
    const existing = await Expiry.forFile(rec.id);

    const category = await Dialog.choose({
      title: existing ? 'Change what this is' : 'What is this document?',
      message: 'This only decides how far ahead Fylunor starts warning you.',
      options: Expiry.KINDS.map(k => ({
        value: k.id, icon: k.icon,
        label: `${k.label} — ${k.lead >= 180 ? '6 months' : `${k.lead} days`} warning`
      }))
    });
    if (!category) return;

    const date = await Dialog.ask({
      title: 'Expiry date',
      message: 'The date printed on the document.',
      value: existing?.expiresAt || '',
      type: 'date',
      ok: 'Save'
    });
    if (!date) return;

    if (!Expiry.valid(date)) return toast('That is not a date Fylunor understands');

    try {
      await Expiry.set(rec.id, { expiresAt: date, category, note: existing?.note || '' });
    } catch (err) {
      return toast(err.message || 'Could not save that date');
    }

    await Workspace.reload();
    App.refresh();

    const days = Expiry.daysUntil(date);
    Sheet.close();
    toast(days < 0
      ? `Saved — that expired ${Expiry.phrase(days)}`
      : `Saved — expires ${Expiry.phrase(days)}`);
  },

  async menu(id) {
    const entry = await Expiry.get(id);
    if (!entry) return this.open();
    const rec = await Storage.get(entry.fileId);
    const k = Expiry.kind(entry.category);
    const st = Expiry.status(entry);

    const items = [
      ...(rec && !rec.deletedAt ? [['Open the document', 'i-doc', 'open']] : []),
      ['Change the date', 'i-clock', 'edit'],
      ['Stop tracking', 'i-erase', 'remove']
    ];

    Sheet.open(`
      <h2 id="sheet-title">${esc(rec?.name || 'The document is no longer here')}</h2>
      <p class="sheet-sub">${esc(k.label)} · ${esc(entry.expiresAt)} ·
        ${st.state === 'expired' ? 'expired' : 'expires'} ${esc(Expiry.phrase(st.days))}</p>
      <div class="create-grid">
        ${items.map(([l, i, a]) => `<button class="create-item" data-act="expiry-do"
          data-do="${a}" data-id="${esc(id)}"><span class="glyph">${icon(i)}</span><span>${l}</span></button>`).join('')}
      </div>`);
  },

  async act(id, what) {
    const entry = await Expiry.get(id);
    if (!entry) return this.open();

    if (what === 'open') {
      const rec = await Storage.get(entry.fileId);
      if (!rec || rec.deletedAt) return toast('That document is no longer here');
      Sheet.close();
      return Editor.open(rec.kind, rec.id);
    }

    if (what === 'edit') {
      const rec = await Storage.get(entry.fileId);
      /* Editing works even when the file is gone — the entry is still there to
         be corrected or cleared, and refusing would leave it unfixable. */
      return this.set(rec || { id: entry.fileId });
    }

    if (what === 'remove') {
      const ok = await Dialog.confirm({
        title: 'Stop tracking this date?',
        message: 'The reminder goes. The document itself is not touched, and stays exactly where it is.',
        ok: 'Stop tracking'
      });
      if (!ok) return this.menu(id);
      await Expiry.remove(id);
      await Workspace.reload();
      App.refresh();
      toast('No longer tracked — the document is untouched');
      return this.open();
    }
  }
};

/* =========================================================
   Archive Builder (§51)

   Deliberately NOT a Pro feature. Everything else that composes a new document
   can reasonably be sold; this one is how a person gets their own documents out
   of the app in a form they can verify, and putting that behind a subscription
   would be exactly the thing the product promises never to do. It is also the
   best possible argument for trusting the app with the files in the first place.
   ========================================================= */
const ArchiveFlow = {
  files: [],
  title: 'Archive',
  note: '',
  result: null,

  start(ids, { title = 'Archive' } = {}) {
    const files = ids.map(id => State.files.find(f => f.id === id)).filter(Boolean);
    if (!files.length) return toast('Nothing to archive');
    this.files = files;
    this.title = title;
    this.note = '';
    this.result = null;
    this.render();
  },

  render() {
    const plan = Archive.plan(this.files);
    const bytes = plan.included.reduce((n, f) => n + (f.size || 0), 0);
    const n = plan.included.length;

    if (!n) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing to archive</h2>
        <p class="sheet-sub">${plan.vaultSkipped
          ? 'Everything selected is in the Vault, and Vault files are never packed into an archive.'
          : 'Those files are in the trash.'}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    Sheet.open(`
      <h2 id="sheet-title">Build an archive</h2>
      <p class="sheet-sub">${n} document${n === 1 ? '' : 's'} · ${humanSize(bytes)} — a zip you can open
        anywhere, with a list of what is inside.</p>

      <label class="form-field" style="margin-top:var(--s4)"><span>Name</span>
        <input id="ar-title" type="text" value="${esc(this.title)}" placeholder="Archive"></label>

      <label class="form-field"><span>Note <span class="muted">— optional</span></span>
        <textarea id="ar-note" rows="2"
          placeholder="What this is, and why you kept it">${esc(this.note)}</textarea></label>
      <p class="tiny">Written into README.txt so it still makes sense years from now.</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row"><div style="flex:1">
          <div class="t">The documents</div>
          <div class="d">Exactly as they are, in their folders. Nothing is compressed or converted.</div>
        </div></div>
        <div class="opt-row"><div style="flex:1">
          <div class="t">MANIFEST.csv</div>
          <div class="d">Name, size, type, dates and tags for every document.</div>
        </div></div>
        <div class="opt-row"><div style="flex:1">
          <div class="t">CHECKSUMS.txt</div>
          <div class="d">${Archive.available()
            ? 'A SHA-256 for each one, so you can prove later that nothing changed.'
            : 'Not available on this device — checksums need https or localhost, and rather than write a weaker hash under the SHA-256 name, none is written.'}</div>
        </div></div>
      </div>

      ${plan.vaultSkipped ? `<p class="tiny" style="margin-top:var(--s3)">
        ${plan.vaultSkipped} Vault file${plan.vaultSkipped === 1 ? '' : 's'} left out — Vault files are
        stored encrypted and are only ever exported from the Vault itself.</p>` : ''}
      ${plan.trashedSkipped ? `<p class="tiny" style="margin-top:var(--s3)">
        ${plan.trashedSkipped} file${plan.trashedSkipped === 1 ? '' : 's'} in the trash left out.</p>` : ''}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="ar-build">${icon('i-files')} Build the archive</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
  },

  async build() {
    this.title = ($('#ar-title')?.value || '').trim() || 'Archive';
    this.note = $('#ar-note')?.value || '';

    Sheet.open(`
      <h2 id="sheet-title">Building ${esc(this.title)}</h2>
      <p class="sheet-sub" id="ar-status">Reading your documents…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i id="ar-bar" style="width:6%"></i></div>`);

    const here = Sheet.still();

    try {
      const result = await Archive.build(this.files, {
        title: this.title,
        note: this.note,
        folderName: id => State.folderById(id)?.name || ''
      }, ({ stage, index, total, name }) => {
        const bar = $('#ar-bar'), status = $('#ar-status');
        const pct = total ? Math.round(((index + 1) / total) * 100) : 50;
        if (bar) bar.style.width = `${Math.max(6, pct)}%`;
        if (status) status.textContent = `${stage} ${index + 1} of ${total}${name ? ` — ${name}` : ''}`;
      });
      if (!here()) return;
      this.result = result;
    } catch (err) {
      console.error('Archive failed', err);
      if (!here()) return;
      return Sheet.open(`
        <h2 id="sheet-title">Could not build the archive</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <p class="tiny">Nothing was changed.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    this.done();
  },

  done() {
    const r = this.result;
    Sheet.open(`
      <h2 id="sheet-title">${esc(r.name)}</h2>
      <p class="sheet-sub">${r.count} document${r.count === 1 ? '' : 's'} · ${humanSize(r.blob.size)}</p>

      <div class="card" style="padding:var(--s3) var(--s4);margin-top:var(--s4)">
        <div class="opt-row"><div style="flex:1">
          <div class="t">README.txt</div><div class="d">What this is and how to check it</div></div></div>
        <div class="opt-row"><div style="flex:1">
          <div class="t">MANIFEST.csv</div><div class="d">${r.count} row${r.count === 1 ? '' : 's'}</div></div></div>
        ${r.complete ? `<div class="opt-row"><div style="flex:1">
          <div class="t">CHECKSUMS.txt</div><div class="d">SHA-256 for all ${r.hashed}</div></div></div>` : ''}
      </div>

      ${r.unreadable.length ? `<p class="tiny" style="margin-top:var(--s4)">
        Could not be read, and named in the README rather than left out quietly:
        ${esc(r.unreadable.join(', '))}.</p>` : ''}

      ${r.complete ? `<p class="tiny" style="margin-top:var(--s4)">
        To check it later, unpack the zip and run <code>sha256sum -c CHECKSUMS.txt</code>
        (on a Mac, <code>shasum -a 256 -c CHECKSUMS.txt</code>).</p>` : ''}

      <p class="tiny" style="margin-top:var(--s4)">The files are stored rather than compressed, so the
        archive is about the size of its contents. Every document you chose is untouched.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="ar-download">${icon('i-import')} Download</button>
        <button class="btn btn-quiet" data-act="close-sheet">Done</button>
      </div>`);
  },

  download() {
    if (!this.result) return;
    // A zip is not a document Fylunor opens, so it leaves the app rather than
    // being filed as something the app cannot read back — the same call the
    // Bundle Builder makes for its zip output.
    downloadBlob(this.result.blob, this.result.name);
    toast('Downloaded');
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

    const here = Sheet.still();

    try {
      const result = await Privacy.build(this.rec, o, stage => {
        const el = $('#pv-stage'); if (el) el.textContent = stage;
      });
      if (!here()) return;
      this.result = result;
      this.renderResult();
    } catch (err) {
      if (!here()) return;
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
    return Share.send(this.result.blob, this.result.name);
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
    const here = Sheet.still();
    try {
      const facts = await Portal.inspect(this.rec);
      if (!here()) return;
      this.facts = facts;
      this.checks = Portal.checks(this.facts, this.req);
    } catch (err) {
      if (!here()) return;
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
    const here = Sheet.still();
    try {
      const out = await Portal.repair(this.rec, this.req, this.checks, stage => {
        const el = $('#pt-stage'); if (el) el.textContent = stage;
      });
      /* The point of the feature: read back what actually came out rather than
         assuming the fix did what it intended. */
      const facts = await this.inspectBlob(out);
      if (!here()) return;
      this.result = { ...out, facts, checks: Portal.checks(facts, this.req) };
      this.renderChecks(true);
    } catch (err) {
      if (!here()) return;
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
    // So the date and the cancel button are right even after cancelling elsewhere.
    if (PURCHASED_SOURCES.includes(Billing.source())) await Promise.race([Billing.refresh({ quiet: true }).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
    const pro = State.isPro;
    /* The server decides what may be offered. Asked every time this screen
       opens rather than cached across runs, because a launch offer is exactly
       the kind of thing that ends between one visit and the next. */
    const offers = pro ? { trialDays: 0, promo: null } : await Billing.offers();

    Sheet.open(`
      <h2 id="sheet-title">${pro ? 'Fylunor Pro' : 'Fylunor Free'}</h2>
      <p class="sheet-sub">${esc(Billing.describe())}</p>
      ${Billing.canCancel ? '<button class="btn btn-ghost" style="margin-top:var(--s4)" data-act="pro-cancel">Cancel Pro</button>' : ''}
      <p class="tiny" style="margin-top:var(--s2)">${pro
        ? 'Everything below is switched on. Here is where each part lives.'
        : 'Everything below works — the Pro column is what changes if you upgrade.'}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${rows.map(([id, f]) => `
          <div class="rec" style="cursor:default">
            <span class="glyph">${icon(pro ? 'i-check' : 'i-sparkle')}</span>
            <span class="rec-body">
              <span class="t">${esc(f.label)}</span>
              ${f.where ? `<span class="d">${esc(f.where)}</span>` : ''}
              ${/* A feature added without comparison copy used to render the
                    word "undefined" three times to the user. Absent copy is now
                    absent, not a bug on display. */
                (f.free || f.pro) ? `
                <span class="d" style="color:${pro ? 'var(--accent)' : 'var(--text-3)'}">
                  ${pro ? esc(f.pro || '') : `Free: ${esc(f.free || '—')} · Pro: ${esc(f.pro || 'Included')}`}</span>` : ''}
            </span>
          </div>`).join('')}
      </div>

      ${pro || !Billing.webStore ? '' : `
        <div class="pricing-grid">
          ${offers.promo ? `
            <button class="glass pricing-card is-best" data-act="buy" data-plan="promo">
              <span class="pc-badge">Launch price</span>
              <span class="pc-period">Annual</span>
              <span class="pc-price">${rupees(offers.promo.amount)}<span class="pc-per">/year</span></span>
              <span class="pc-note">Normally ${PRICING.yearly.label}${
                offers.promo.endsAt ? ` &middot; until ${esc(offers.promo.endsAt)}` : ''}</span>
              <span class="pc-save">Save ${promoSaving(offers.promo.amount)}%</span>
            </button>
          ` : `
            <button class="glass pricing-card is-best" data-act="buy" data-plan="yearly">
              <span class="pc-badge">Best value</span>
              <span class="pc-period">Annual</span>
              <span class="pc-price">${PRICING.yearly.label}<span class="pc-per">/year</span></span>
              <span class="pc-note">${PRICING_YEARLY_PER_MONTH_LABEL} a month, billed yearly</span>
              <span class="pc-save">Save ${PRICING_SAVING}%</span>
            </button>
          `}
          <button class="glass pricing-card" data-act="buy" data-plan="monthly">
            <span class="pc-period">Monthly</span>
            <span class="pc-price">${PRICING.monthly.label}<span class="pc-per">/month</span></span>
            <span class="pc-note">Cancel any time</span>
          </button>
        </div>

        ${offers.trialDays ? `
          <p class="tiny" style="margin-top:var(--s3);text-align:center">
            Free for the first ${offers.trialDays} days. Your card is authorised when you
            start, and the first charge is on ${esc(Billing.firstChargeOn(offers.trialDays))} —
            cancel before then and nothing is taken.</p>` : ''}`}

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="pro-expiry">What happens if Pro ends</button>
        ${pro || Billing.webStore ? ''
          : '<button class="btn btn-primary" data-act="upgrade">Compare and turn Pro on</button>'}
        ${pro && Billing.isTesting()
          ? '<button class="btn btn-quiet" data-act="toggle-plan">Switch back to Free</button>' : ''}
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>

      <p class="tiny" style="margin-top:var(--s4);text-align:center">
        ${pro
          ? (Billing.isTesting()
              ? 'This switch is local to this device. Nothing has been charged.'
              : Billing.source() === 'play' ? 'Cancel it in Google Play, under Payments and subscriptions.'
                : 'Pro follows your account, so it works on every device you sign in on.')
          : (Billing.webStore
              ? 'The price is shown before you pay. A subscription follows your account, so it works on every device you sign in on.'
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
      /* Read before the purchase, so the wording afterwards matches the deal
         that was actually taken rather than whatever the server says once the
         offer has moved on. */
      const { trialDays } = await Billing.offers();

      const r = await Billing.purchaseWeb(plan);
      App.refresh();
      if (r.confirmed) {
        Sheet.open(`
          <h2 id="sheet-title">${trialDays ? 'Your trial has started' : 'Fylunor Pro is on'}</h2>
          <p class="sheet-sub">${trialDays
            ? `Everything is unlocked now. Nothing has been charged — the first payment is on
               ${esc(Billing.firstChargeOn(trialDays))}, and cancelling before then costs nothing.`
            : 'Thank you. Everything is unlocked on any device you sign in to.'}</p>
          <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
      } else {
        /* The payment worked; only the confirmation is late. Saying "failed"
           here would be the worst thing this screen could do. During a trial it
           is not a payment at all, so it is not called one. */
        Sheet.open(`
          <h2 id="sheet-title">${trialDays ? 'Trial started' : 'Payment received'}</h2>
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

    const here = Sheet.still();

    const saved = rec.props?.ocrPages;
    const blobs = await OcrFlow.pagesFor(rec).catch(() => []);
    if (!here()) return;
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
    const here = Sheet.still();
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
    if (here()) this.render();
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
    this.opts = { corners: true, deskew: true, autoCrop: true, whiten: true, grayscale: false, punchHoles: true };

    Sheet.open(`
      <h2 id="sheet-title">Clean up</h2>
      <p class="sheet-sub">Looking at the page…</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    const here = Sheet.still();

    try {
      const pages = await this.sourcePages(rec);
      if (!here()) return;
      this.pages = pages;
    } catch (err) {
      return here() && this.fail(err.message || 'Could not read that file.');
    }
    if (!this.pages.length) {
      return this.fail(rec.kind === 'scan'
        ? 'This scan has no page images stored — only scans made in Fylunor keep them.'
        : 'There is nothing readable in that file.');
    }

    try {
      const canvas = await Cleanup.toCanvas(this.pages[0]);
      if (!here()) return;
      this.report = Cleanup.analyse(canvas);
      /* Two extra findings, both measured on the same downscaled copy the rest
         of the analysis uses. Neither acts on its own: holes are only filled
         if the switch is on, and a spread is never split without being asked. */
      const small = Cleanup.downscale(Cleanup.gray(canvas), Cleanup.ESTIMATE_WIDTH);
      this.report.holes = Cleanup.findPunchHoles(small).length;
      this.report.gutter = Cleanup.findGutter(small);
      this.report.smallWidth = small.w;
    } catch (err) {
      return this.fail(err.message || 'Could not read that image.');
    }
    this.render();
  },

  /* §22. Cuts a photographed spread into two pages and saves both, leaving the
     original alone — a split that overwrote the spread would be unrecoverable
     if the fold was found in the wrong place. */
  async split() {
    const g = this.report?.gutter;
    if (!g) return toast('No fold was found on this page');

    const canvas = await Cleanup.toCanvas(this.pages[0]);
    const halves = Cleanup.splitAt(canvas, g.x / this.report.smallWidth);
    const base = (this.rec.name || 'Scan').replace(/\.[^.]+$/, '');
    const made = [];

    for (const [i, half] of halves.entries()) {
      const blob = await canvasBlob(half, 'image/jpeg', 0.9);
      const rec = await Storage.save({
        name: `${base} — page ${i + 1}`, kind: 'image', bucket: 'recent',
        folderId: this.rec.folderId ?? null
      }, blob);
      made.push(rec.name);
    }

    await Workspace.reload();
    App.refresh();
    Sheet.open(`
      <h2 id="sheet-title">Split into two pages</h2>
      <p class="sheet-sub">${made.map(esc).join(' · ')}</p>
      <p class="tiny" style="margin-top:var(--s4)">The fold was found ${Math.round(g.confidence * 100)}% darker
        than the paper around it. The original spread is untouched — if the cut is in the wrong
        place, delete these two and keep it.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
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
          ${r.holes ? `
          <div class="opt-row">
            <div style="flex:1"><div class="t">Punch holes</div>
              <div class="d">${r.holes} found in the margin, filled with the paper around them</div></div>
            <span class="chip" data-tone="info">${r.holes}</span>
          </div>` : ''}
          ${r.gutter ? `
          <div class="opt-row">
            <div style="flex:1"><div class="t">Two pages in one</div>
              <div class="d">A book spread — there is a shadowed fold down the middle</div></div>
            <button class="btn btn-quiet btn-sm" data-act="cu-split">Split</button>
          </div>` : ''}
          <div class="opt-row">
            <div style="flex:1"><div class="t">Corners</div>
              <div class="d">${r.skewedCorners
                ? `Shot from an angle — the page is ${r.quad.offSquare.toFixed(1)}° out of square`
                : r.quad
                  ? 'Square on — nothing to flatten'
                  : 'The page outline could not be found, so it is left as it is'}</div></div>
            <span class="chip" data-tone="${r.skewedCorners ? 'info' : 'ok'}">${
              r.skewedCorners ? `${r.quad.offSquare.toFixed(1)}°` : 'OK'}</span>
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
          ${row('corners', 'Square the corners', r.skewedCorners
            ? 'Flatten the page back to a rectangle, as if it had been scanned'
            : 'Nothing to flatten on this page', o.corners)}
          ${row('deskew', 'Straighten', tilted ? `Rotate it back ${Math.abs(r.skew.degrees).toFixed(1)}°` : 'Nothing to correct on this page', o.deskew)}
          ${row('autoCrop', 'Trim the edges', r.skewedCorners
            ? 'Not needed when the corners are squared — that trims it already'
            : 'Cut away whatever is around the page', o.autoCrop)}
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

    const here = Sheet.still();

    try {
      const raw = await Storage.bytes(rec.id);
      if (!here()) return;
      this.bytes = new Uint8Array(raw);
      if (PdfSec.isEncrypted(this.bytes)) return this.fail('Unlock this PDF before redacting it.');
      this.art = Redact.analyse(this.bytes);
    } catch (err) {
      if (!here()) return;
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

    const here = Sheet.still();

    try {
      const hits = await Redact.find(this.bytes, this.phrases);
      if (!here()) return;
      this.hits = hits;
    } catch (err) {
      if (!here()) return;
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

    const here = Sheet.still();

    try {
      const bytes = await ExportCentre.sourcePdf(rec);
      if (!here()) return;
      this.bytes = bytes;
    } catch (err) {
      return here() && this.fail(err.message || 'Could not read that file.');
    }
    if (!this.bytes) {
      return this.fail(ExportCentre.supports(rec?.kind)
        ? 'That file appears to be empty.'
        : 'Printing cannot render this kind of file yet — documents and spreadsheets have no PDF renderer.');
    }

    const pages = await PdfOps.pageCount(this.bytes).catch(() => 0);
    if (!here()) return;
    this.pageCount = pages;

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
            ${Object.entries(PAPER_SIZES).filter(([, p]) => !p.own).map(([id, p]) => `<button class="${o.paper === id ? 'on' : ''}" data-act="pr-paper" data-v="${id}">${p.label}</button>`).join('')}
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
        value: k, label: kindName(k), kind: k,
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
        options: State.folders.map(f => ({ value: f.id, label: f.name, kind: 'folder' }))
      });
      if (!arg) return null;
      return { arg, argLabel: State.folderById(arg)?.name || 'that folder' };
    }

    if (needs === 'kind') {
      const kinds = [...new Set(State.files.map(f => f.kind))];
      if (!kinds.length) { toast('Add a file first'); return null; }
      const arg = await Dialog.choose({
        title: 'Which file type?',
        options: kinds.map(k => ({ value: k, label: KIND_LABEL[k] || k, kind: k }))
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

    const here = Sheet.still();

    try {
      const survey = await Cleaner.survey(stage => {
        const el = $('#cl-stage'); if (el) el.textContent = stage + '…';
      });
      if (!here()) return;
      this.survey = survey;
    } catch (err) {
      if (!here()) return;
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
        ${Sheets.kindBars(State.files)}
      </div>` : ''}

      ${s.largest.length ? `
      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Biggest files</h2></div>
        ${s.largest.map(f => `
          <div class="rec" data-id="${f.id}" style="cursor:default">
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
    const [health, cond, own, waits] = await Promise.all([Backup.health(), Backup.conditions(), Saved.all(), Saved.waiting()]);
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
          <div class="opt-row">
            <div style="flex:1"><div class="t">Templates and quick text</div>
              <div class="d">${!p.saved ? 'Kept on this device only' : !own.length ? 'None saved yet. They will go along when there are' : `${esc(Saved.says(own))}, ${!State.isSignedIn ? 'on this device only until you sign in' : waits ? 'waiting' : 'backed up'}`}</div></div>
            <button class="switch ${p.saved ? 'on' : ''}" data-act="bk-toggle" data-k="saved" role="switch" aria-checked="${p.saved}" aria-label="Back up templates and quick text"><i></i></button>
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

    const here = Sheet.still();

    try {
      const plan = await Backup.restorePlan();
      if (!here()) return;
      this.plan = plan;
    } catch (err) {
      if (!here()) return;
      return Sheet.open(`
        <h2 id="sheet-title">Could not read Drive</h2>
        <p class="sheet-sub">${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="bk-back">Back</button>`);
    }
    this.renderPlan();
  },

  renderPlan() {
    const p = this.plan, own = [...p.saved.fresh, ...p.saved.newer.map(n => n.far)];
    const nothing = !p.fresh.length && !p.conflicts.length && !own.length;

    Sheet.open(`
      <h2 id="sheet-title">${nothing ? 'Everything matches' : 'Differences found'}</h2>
      <p class="sheet-sub">${!p.remoteCount ? 'There are no files in Drive yet' : `${p.remoteCount} file${p.remoteCount === 1 ? '' : 's'} in Drive ·
        ${p.fresh.length} not on this device · ${p.conflicts.length} newer in Drive`}</p>

      ${nothing ? `<p class="tiny" style="margin-top:var(--s4)">
        ${p.remoteCount ? 'Every file in Drive is already here, and none of them has changed since it was uploaded.' : 'There is nothing in Drive that is not here.'}</p>` : ''}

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

      ${own.length ? `
        <div class="section" style="margin-top:var(--s5)">
          <div class="section-head"><h2 style="font-size:var(--fs-h3)">Templates and quick text</h2></div>
          ${own.slice(0, 5).map(t => `
            <div class="rec" style="cursor:default">
              <span class="glyph">${icon(t.kind === 'sheet' ? 'i-sheet' : 'i-doc')}</span>
              <span class="rec-body"><span class="t">${esc(t.name)}</span>
                <span class="d">${esc(Saved.KINDS[t.kind])} · ${esc(relativeTime(t.updatedAt))}${p.saved.newer.some(n => n.far === t) ? ' · newer than the one here' : ''}</span></span>
            </div>`).join('')}
          ${own.length > 5 ? `<p class="tiny" style="margin-top:var(--s2)">…and ${own.length - 5} more</p>` : ''}
          <button class="btn btn-primary" style="margin-top:var(--s3)" data-act="bk-saved">Bring back ${own.length === 1 ? 'this one' : `these ${own.length}`}</button>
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

  async bringSaved() {
    const own = [...this.plan.saved.fresh, ...this.plan.saved.newer.map(n => n.far)];
    try { await Saved.apply(this.plan.saved); toast(`Brought back ${Saved.says(own)}`); this.plan.saved.fresh = []; this.plan.saved.newer = []; }
    catch (err) { toast('Could not bring them back: ' + (err.message || 'unknown error')); }
    this.renderPlan();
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
        await Backup.takeRemote(c, this.plan.saved.files);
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
   * Three honest answers, one per kind. Documents get a real line diff in
   * document order; spreadsheets get changed CELLS with their references,
   * because a changed row tells someone which row and leaves them to find the
   * number themselves; everything else gets the facts that are knowable and a
   * plain statement that its contents were not compared.
   *
   * Comparing a PDF byte for byte is easy and useless — re-saving an untouched
   * document changes thousands of bytes as timestamps and object order move,
   * and a wall of red for a file nobody edited teaches people to ignore the
   * feature.
   */
  async compare(versionId) {
    const v = await Versions.get(versionId);
    const [oldBlob, nowBlob] = await Promise.all([
      Versions.content(versionId),
      Storage.blob(this.rec.id)
    ]);
    if (!oldBlob || !nowBlob) return toast('Nothing to compare');

    const r = await Diff.compare(this.rec.kind, oldBlob, nowBlob);
    let body;

    if (r.identical === true) {
      body = '<p class="tiny" style="margin-top:var(--s4)">Identical to the file as it stands now.</p>';

    } else if (r.mode === 'text') {
      /* Shown in document order with a line of context either side, so a
         change can be recognised rather than merely counted. */
      const marks = [];
      r.parts.forEach((p, i) => { if (p.type !== 'same' && p.text) marks.push(i); });
      const keep = new Set();
      for (const i of marks) for (let k = i - 1; k <= i + 1; k++) keep.add(k);

      const rows = [];
      let last = -2, shown = 0;
      for (let i = 0; i < r.parts.length && shown < 40; i++) {
        if (!keep.has(i)) continue;
        if (i > last + 1 && rows.length) rows.push('<div class="tiny muted">…</div>');
        const p = r.parts[i];
        if (!p.text) { last = i; continue; }
        const colour = p.type === 'add' ? 'var(--accent)' : p.type === 'remove' ? 'var(--danger)' : 'var(--text-3)';
        const sign = p.type === 'add' ? '+' : p.type === 'remove' ? '−' : ' ';
        rows.push(`<div class="tiny" style="color:${colour}">${sign} ${esc(p.text.slice(0, 90))}</div>`);
        last = i; shown++;
      }

      body = `
        <p class="tiny" style="margin-top:var(--s4)">${r.added} line${r.added === 1 ? '' : 's'} added ·
           ${r.removed} removed</p>
        <div class="section" style="margin-top:var(--s3)">${rows.join('')}</div>
        ${marks.length > shown ? `<p class="tiny muted" style="margin-top:var(--s2)">and ${marks.length - shown} more</p>` : ''}`;

    } else if (r.mode === 'cells') {
      const cells = r.changes.filter(c => c.type === 'cell');
      const rowsAdded = r.changes.filter(c => c.type === 'row-added').length;
      const rowsGone = r.changes.filter(c => c.type === 'row-removed').length;

      body = `
        <p class="tiny" style="margin-top:var(--s4)">${cells.length} cell${cells.length === 1 ? '' : 's'} changed${
          rowsAdded ? ` · ${rowsAdded} row${rowsAdded === 1 ? '' : 's'} added` : ''}${
          rowsGone ? ` · ${rowsGone} row${rowsGone === 1 ? '' : 's'} removed` : ''}</p>
        <div class="section" style="margin-top:var(--s3)">
          ${cells.slice(0, 12).map(c => `
            <div class="tiny"><b>${esc(Diff.ref(c.row, c.col))}</b>
              <span style="color:var(--danger)">${esc(String(c.before || '(empty)').slice(0, 30))}</span>
              → <span style="color:var(--accent)">${esc(String(c.after || '(empty)').slice(0, 30))}</span></div>`).join('')}
        </div>
        ${cells.length > 12 ? `<p class="tiny muted" style="margin-top:var(--s2)">and ${cells.length - 12} more</p>` : ''}
        <p class="tiny muted" style="margin-top:var(--s3)">Rows are matched by position, so inserting a
          row shifts everything under it.</p>`;

    } else if (r.mode === 'large') {
      body = `<p class="tiny" style="margin-top:var(--s4)">This document is too long to compare line by
        line here. It had ${r.before} lines then and has ${r.after} now.</p>`;

    } else {
      const delta = r.sizeAfter - r.sizeBefore;
      const pages = (r.pagesBefore != null && r.pagesAfter != null)
        ? `${r.pagesBefore} page${r.pagesBefore === 1 ? '' : 's'} then, ${r.pagesAfter} now. `
        : '';
      body = `
        <p class="tiny" style="margin-top:var(--s4)">The two are different files. ${esc(pages)}${
          humanSize(r.sizeBefore)} then, ${humanSize(r.sizeAfter)} now — ${
          delta === 0 ? 'the same size' : `${delta > 0 ? 'up' : 'down'} ${humanSize(Math.abs(delta))}`}.</p>
        <p class="tiny muted" style="margin-top:var(--s3)">Their contents were not compared. A
          ${esc(KIND_LABEL[this.rec.kind] || this.rec.kind)} changes throughout when it is re-saved even
          if nothing was edited, so a comparison of the bytes would say everything changed and mean
          nothing. Open both to see the difference.</p>`;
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
            ${Face.html(Face.STEPS[a.id] || 'i-tools')}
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


/* =========================================================
   Reading aloud and voice typing (§56)

   Offered only where the device can actually do them. Voice typing states
   plainly that speech leaves the device — it is the one thing in Fylunor that
   does, and someone dictating a medical letter deserves to know that before
   they start rather than afterwards.
   ========================================================= */
const SpeechFlow = {
  rec: null,
  parts: [],
  ocr: false,

  /** The words worth reading from a file, or a reason there are none. */
  async textFor(rec) {
    if (rec.kind === 'sheet') return { error: 'sheet' };

    if (['pdf', 'scan', 'image'].includes(rec.kind)) {
      const pages = rec.props?.ocrPages;
      if (!pages?.length && rec.kind === 'pdf') return this.fromPdf(rec);
      if (!pages?.length) return { error: 'notext' };
      return { text: pages.map(pg => pg.text || '').join('\n'), ocr: true };
    }

    const blob = await Storage.blob(rec.id);
    if (!blob) return { error: 'That file could not be opened.' };
    if (rec.kind === 'deck') return { text: this.fromDeck(await PptxOut.words(blob)), deck: true };
    const raw = await blob.text();

    if (rec.kind === 'doc') return { text: DocHtml.text(raw) };
    if (rec.kind === 'text') return { text: raw };

    /* The four own-format editors store JSON. Read raw, that recites braces and
       field names, so each goes through its own parser — the same one the
       editor uses, so a shape change cannot leave this reading stale fields. */
    if (rec.kind === 'form')    return { text: this.fromForm(parseForm(raw)) };
    if (rec.kind === 'invoice') return { text: this.fromInvoice(parseInvoice(raw)) };
    if (rec.kind === 'resume')  return { text: this.fromResume(parseResume(raw)) };

    return { error: 'That kind of file has no text to read.' };
  },

  /** Most PDFs hold their words. Only one made of pictures needs Extract. */
  async fromPdf(rec) {
    const bytes = new Uint8Array(await Storage.bytes(rec.id));
    if (PdfSec.isEncrypted(bytes)) return { error: 'This PDF is locked. Take its password off first, then it can be read.' };
    DocEdit.busy('Finding the words', rec.name);
    const here = Sheet.still();
    try {
      const got = await DocFromPdf.read(bytes);
      if (!here()) return { closed: true };
      return got.scanned ? { error: 'notext' } : { text: DocHtml.text(got.content) };
    } catch (err) { console.warn(err); return here() ? { error: 'That PDF could not be read. It may be damaged.' } : { closed: true }; }
  },

  fromDeck(slides) {
    /* Speaker notes are deliberately left out — they are written to be read by
       the presenter, not spoken, and mixing them into the slide text would
       make a rehearsal recite both halves as one. The sheet says so. */
    return slides.map((sl, i) => {
      const body = sl.body.map(l => l.trim()).filter(Boolean).join('. ');
      return `Slide ${i + 1}. ${[sl.title, body].filter(Boolean).join('. ')}`;
    }).join('\n');
  },

  fromForm(d) {
    if (!d.fields.length) return '';
    return FormKit.live(d, d.answers).map(f => !FormKit.asks(f) ? `${f.label}.`
      : `${f.label || 'Question'}. ${FormKit.words(d, f, d.answers) || 'not answered'}.`).join('\n');
  },

  fromInvoice(inv) {
    const t = invoiceTotals(inv);
    const items = inv.items
      .filter(i => i.description || Number(i.qty) || Number(i.rate))
      .map(i => `${i.description || 'Item'}, ${i.qty} at ${i.rate}`);
    return [
      `${Bill.title(inv)} ${inv.number}.`,
      inv.to?.name ? `To ${inv.to.name}.` : '',
      inv.issued ? `Issued ${inv.issued}.` : '',
      inv.due ? `Due ${inv.due}.` : '',
      ...items.map(l => l + '.'),
      `Total ${inv.currency} ${t.total.toFixed(2)}.`,
      inv.notes || '', inv.payment || ''
    ].filter(Boolean).join('\n');
  },

  fromResume(cv) {
    return Cv.plain(cv);
  },

  async readAloud(rec) {
    if (!Speech.canRead) {
      return Sheet.open(`
        <h2 id="sheet-title">Not available on this device</h2>
        <p class="sheet-sub">This browser has no voice to read text with.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const got = await this.textFor(rec);
    if (got.closed) return;

    if (got.error === 'notext') {
      return Sheet.open(`
        <h2 id="sheet-title">This has not been read yet</h2>
        <p class="sheet-sub">${esc(rec.name)} is a picture of text, not text.</p>
        <p class="tiny" style="margin-top:var(--s4)">Run Extract on it first. Fylunor can then read
          out what it recognised.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="file-do" data-do="ocr" data-id="${rec.id}">Extract text</button>
          <button class="btn btn-quiet" data-act="close-sheet">Close</button>
        </div>`);
    }
    if (got.error === 'sheet') {
      return Sheet.open(`
        <h2 id="sheet-title">Spreadsheets are not read aloud</h2>
        <p class="sheet-sub">${esc(rec.name)} is a grid.</p>
        <p class="tiny" style="margin-top:var(--s4)">Read row by row, a spreadsheet becomes a stream of
          numbers with nothing to hold them together — you would lose your place by the third row.
          It is left out rather than done badly.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    if (got.error) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing to read</h2>
        <p class="sheet-sub">${esc(got.error)}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const parts = Speech.sentences(got.text);
    if (!parts.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing to read</h2>
        <p class="sheet-sub">${esc(rec.name)} has no text in it yet.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    const voices = await this.voicesFor(parts);
    if (!voices) return;
    this.rec = rec;
    this.parts = parts;
    this.voices = voices;
    this.at = 0;
    this.ocr = Boolean(got.ocr);
    this.deck = Boolean(got.deck);
    this.render(0, 'ready');
  },

  /**
   * The languages that can be read here, or nothing when the reading is off.
   * Someone is told before it starts, not left listening to gaps.
   */
  async voicesFor(parts) {
    let r;
    try { r = await Speech.ready(parts); } catch { toast('The voice on this device did not answer. Try again'); return null; }
    if (r.missing.length) {
      const names = r.missing.map(l => Speech.nameOf(l)), list = word => names.length > 1 ? `${names.slice(0, -1).join(', ')} ${word} ${names[names.length - 1]}` : names[0];
      const pick = await Dialog.choose({
        title: `No ${list('or')} voice yet`,
        message: Speech.phone ? 'Your phone can add one. In voice settings, tap the gear beside the engine, then Install voice data, and pick the language. Then come back here.' : 'This device has no voice of its own for it. One can be added in the settings of the device.',
        options: [
          ...(Speech.phone ? [{ value: 'add', label: 'Open voice settings', detail: 'Part of your phone, not of Fylunor', icon: 'i-speaker' }] : []),
          ...(r.have.length ? [{ value: 'rest', label: 'Read the rest', detail: `${list('and')} ${names.length > 1 ? 'are' : 'is'} passed over`, icon: 'i-down' }] : [])
        ]
      });
      if (pick === 'add') { if (!await Speech.settings()) toast('Open your phone settings and search for text to speech'); return null; }
      if (pick !== 'rest') return null;
    }
    if (r.silent) toast('Your media volume is off. Turn it up to hear this');
    return r;
  },

  render(index, state) {
    const total = this.parts.length;
    const pct = state === 'ready' ? 0 : Math.round(((index + 1) / total) * 100);
    const line = state === 'ready' ? 'Ready when you are.'
      : state === 'paused' ? 'Paused.'
      : state === 'done' ? 'Finished.'
      : this.parts[index] || '';

    Sheet.open(`
      <h2 id="sheet-title">Read aloud</h2>
      <p class="sheet-sub">${esc(this.rec.name)} · ${total} sentence${total === 1 ? '' : 's'}</p>

      <div class="ocr-bar" style="margin-top:var(--s4)"><i style="width:${Math.max(pct, 2)}%"></i></div>
      <p class="tiny" id="sp-now" style="margin-top:var(--s3);min-height:3.4em">${esc(line.slice(0, 220))}</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${state === 'reading'
          ? `<button class="btn btn-ghost" data-act="sp-pause">Pause</button>`
          : `<button class="btn btn-primary" data-act="sp-play">${
              state === 'paused' ? 'Continue' : state === 'done' ? 'Read it again' : 'Start reading'}</button>`}
        <button class="btn btn-quiet" data-act="sp-stop">${state === 'ready' || state === 'done' ? 'Close' : 'Stop'}</button>
      </div>

      ${this.ocr ? `<p class="tiny muted" style="margin-top:var(--s4)">This is the text that was
        recognised from the picture. Recognition makes mistakes, so what you hear may not match the
        page exactly.</p>` : ''}
      ${this.deck ? `<p class="tiny muted" style="margin-top:var(--s4)">Slide titles and body text.
        Speaker notes are not read out.</p>` : ''}
      <p class="tiny muted" style="margin-top:var(--s3)">Uses a voice already on this device.
        Nothing is sent anywhere.</p>`);
  },

  async play() {
    const from = this.at;
    this.render(from, 'reading');
    const result = await Speech.read(this.parts.slice(from), {
      have: this.voices?.have, main: this.voices?.main,
      /* Re-rendering the sheet per sentence is wasteful but correct, and at one
         render every few seconds it is not worth a partial update. */
      onProgress: p => {
        this.at = from + p.index;
        // Swiped away or closed some other way: that means stop, not open it again.
        if (!Sheet.isOpen || !$('#sp-now')) return Speech.stop();
        this.render(this.at, 'reading');
      }
    });
    if (result.paused) { if (Sheet.isOpen && $('#sp-now')) this.render(this.at, 'paused'); return; }
    if (result.stopped) return;               // stopped by hand — the sheet has gone
    if (result.error) {
      /* A voice that dies mid-document used to just fall silent, which reads as
         the app having finished. Say what happened instead. */
      return Sheet.open(`
        <h2 id="sheet-title">The voice stopped</h2>
        <p class="sheet-sub">${esc(this.rec.name)}</p>
        <p class="tiny" style="margin-top:var(--s4)">This device's voice stopped part-way through
          (${esc(String(result.error))}). Nothing in your document has changed.</p>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" data-act="sp-play">Try again</button>
          <button class="btn btn-quiet" data-act="sp-stop">Close</button>
        </div>`);
    }
    this.at = 0;
    if (Sheet.isOpen && $('#sp-now')) this.render(this.parts.length - 1, 'done');
  },

  /* Not every voice can stop inside a sentence, so it goes on from the start of this one. */
  pause() {
    Speech.stop();
    this.render(this.at, 'paused');
  },

  stop() {
    Speech.stop();
    Sheet.close();
  },

  /* ---------- voice typing ---------- */

  /**
   * Dictate into a field.
   *
   * The warning comes BEFORE the microphone opens, once, and is remembered.
   * Afterwards is too late for it to be a choice.
   */
  async dictateInto(target, { label = 'this field' } = {}) {
    if (!Speech.canDictate) {
      return Sheet.open(`
        <h2 id="sheet-title">Voice typing is not available here</h2>
        <p class="sheet-sub">${Speech.inWebView
          ? 'The Fylunor app cannot do speech recognition.'
          : 'This browser does not offer speech recognition.'}</p>
        <p class="tiny" style="margin-top:var(--s4)">${Speech.inWebView
          ? 'Android’s built-in browser engine, which the app is built on, has no speech service behind it. Open Fylunor in Chrome on the same phone and voice typing works there. Typing works everywhere.'
          : 'Chrome has it; Firefox and Safari largely do not. Typing works everywhere.'}</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    if (!State.data.prefs.dictationAccepted) {
      const ok = await Dialog.confirm({
        title: 'Voice typing sends your speech away',
        message: 'Your documents stay on this device. Dictation does not: what you say is sent to '
               + 'your browser maker to be turned into text. Nothing else in Fylunor leaves the device.',
        ok: 'I understand'
      });
      if (!ok) return;
      State.setPref('dictationAccepted', true);
    }

    let committed = '';

    /* Two kinds of target, two ways to write.
     *
     * A plain field is rewritten whole from what has been heard so far, so a
     * revised phrase replaces the old one cleanly.
     *
     * A contenteditable document is different: the text has to land at the
     * caret, and opening the sheet has already moved focus away from it. The
     * caret position is therefore captured BEFORE the sheet opens and restored
     * for each insertion — without that, every dictated phrase lands at the
     * start of the document.
     */
    const editable = target.isContentEditable;
    const startText = editable ? '' : (target.value || '');

    const sel = window.getSelection();
    let range = editable && sel.rangeCount && target.contains(sel.anchorNode)
      ? sel.getRangeAt(0).cloneRange() : null;

    const write = phrase => {
      if (!editable) {
        target.value = startText + (startText && committed ? ' ' : '') + committed;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      target.focus();
      if (range) { sel.removeAllRanges(); sel.addRange(range); }
      else { /* no caret was set — append at the end rather than refuse */
        const end = document.createRange();
        end.selectNodeContents(target); end.collapse(false);
        sel.removeAllRanges(); sel.addRange(end);
      }
      /* Whether a space is needed depends on what is in front of the caret, not
         on whether this is the first phrase: dictating into the middle of a
         sentence needs one, dictating into an empty paragraph must not start
         with one.
         A space is added whenever anything precedes the caret, rather than only
         when that text ends in a non-space. Trailing whitespace at the end of a
         block is present in the DOM but not rendered, and the browser drops it
         when text is inserted after it — testing for it produced "Dear Sirthank
         you". Runs of spaces collapse in HTML, so the redundant case is
         invisible; only a newline is left alone, for the code block, where
         whitespace is kept as written. */
      const upto = document.createRange();
      upto.selectNodeContents(target);
      try { upto.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset); } catch { /* caret gone */ }
      const preceding = upto.toString();
      const needsSpace = preceding.length > 0 && !/\n$/.test(preceding);
      if (Editor.active?.el === target) Editor.active.note?.();      // tracked, when changes are
      document.execCommand('insertText', false, (needsSpace ? ' ' : '') + phrase);
      /* Carry the caret forward so the next phrase follows this one. */
      range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    };

    Sheet.open(`
      <h2 id="sheet-title">Listening</h2>
      <p class="sheet-sub">Speak, and it appears in ${esc(label)}.</p>
      <p class="tiny" id="sp-heard" style="margin-top:var(--s4);min-height:3.4em">…</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="sp-listen-stop">Stop listening</button>
      </div>
      <p class="tiny muted" style="margin-top:var(--s4)">Your speech is being sent away to be
        recognised.</p>`);

    try {
      Speech.dictate({
        onText: ({ text, final }) => {
          const heard = $('#sp-heard');
          if (final) {
            const phrase = text.trim();
            if (!phrase) return;
            committed += (committed ? ' ' : '') + phrase;
            write(phrase);
            if (heard) heard.textContent = committed.slice(-220);
          } else if (heard) {
            /* Interim words are shown but NOT written into the field: the engine
               revises them, and text that appears and then rewrites itself under
               someone's hands is worse than text that arrives a moment late. */
            heard.textContent = `${committed} ${text}`.trim().slice(-220);
          }
        },
        onEnd: ({ error }) => {
          Sheet.close();
          if (error) toast(`Voice typing stopped: ${error}`);
          else if (committed) toast('Added what was heard');
        }
      });
    } catch (err) {
      Sheet.close();
      toast(err.message || 'Could not start voice typing');
    }
  },

  stopListening() {
    Speech.stopDictation();
    Sheet.close();
  },

  /** The search row's microphone. */
  voiceSearch() {
    const input = $('#search-input');
    if (!input) return toast('Open search first');
    return this.dictateInto(input, { label: 'the search box' });
  }
};


/* =========================================================
   Comparing two files (§55)

   §49 compares a file with its own past; this compares two files a person
   chose. Every screen says what was compared and, more importantly, what was
   not.
   ========================================================= */
const CompareFlow = {
  first: null,

  /** Step one: pick the other file. */
  start(rec) {
    if (!Compare.can(rec)) {
      return Sheet.open(`
        <h2 id="sheet-title">This cannot be compared</h2>
        <p class="sheet-sub">${esc(rec.name)}</p>
        <p class="tiny" style="margin-top:var(--s4)">Documents, spreadsheets and PDFs can be
          compared. An image has nothing to compare but its pixels, and two photographs of the same
          page differ in every one of them.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    this.first = rec;
    /* Only the same kind is offered. A PDF against a document differs
       everywhere the two programs laid the words out differently, which is a
       comparison nobody can act on. */
    const others = State.files.filter(f => f.id !== rec.id && f.kind === rec.kind && !f.vault);

    if (!others.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing to compare it with</h2>
        <p class="sheet-sub">${esc(rec.name)} is the only ${esc(KIND_LABEL[rec.kind] || rec.kind)} here.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    Sheet.open(`
      <h2 id="sheet-title">Compare with</h2>
      <p class="sheet-sub">${esc(rec.name)} against another ${esc(KIND_LABEL[rec.kind] || rec.kind)}.</p>
      <div class="section" style="margin-top:var(--s4);max-height:52vh;overflow:auto">
        ${others.slice(0, 60).map(f => `
          <button class="rec" data-act="cmp-with" data-id="${f.id}">
            <span class="glyph">${icon('i-compare')}</span>
            <span class="rec-body"><span class="t">${esc(f.name)}</span>
              <span class="d">${esc(f.edited)}${f.size ? ` \u00b7 ${humanSize(f.size)}` : ''}</span></span>
          </button>`).join('')}
      </div>`);
  },

  async with(id) {
    const other = await Storage.get(id);
    if (!other || !this.first) return toast('File not found');

    Sheet.open(`
      <h2 id="sheet-title">Comparing…</h2>
      <p class="sheet-sub">${esc(this.first.name)} and ${esc(other.name)}</p>
      <div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`);

    const here = Sheet.still(), first = this.first;

    let r;
    try { r = await Compare.run(first, other); }
    catch (err) { return here() && toast(err?.message || 'They could not be compared'); }
    if (!here()) return;

    this.render(r, first, other);
  },

  render(r, a, b) {
    const head = `
      <h2 id="sheet-title">Compared</h2>
      <p class="sheet-sub">${esc(a.name)} \u2192 ${esc(b.name)}</p>`;
    const close = `
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`;

    if (r.mode === 'mismatch') {
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)">These are different kinds of file, so there is
          nothing meaningful to line up. The same words laid out by two different programs differ
          in almost every line.</p>${close}`);
    }

    if (r.mode === 'error') {
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)">${esc(r.why)}</p>${close}`);
    }

    if (r.mode === 'notext') {
      /* The branch that matters most: without it, two scans would both extract
         to nothing and be reported identical. */
      const which = { both: 'Neither of these PDFs has', first: `${a.name} has no`,
                      second: `${b.name} has no` }[r.which];
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)"><b>${esc(which)}${
          r.which === 'both' ? ' a text layer' : ' text layer'}.</b> They are pictures of pages, so
          there are no words to compare. They were <b>not</b> found to be the same — nothing was
          compared at all.</p>
        <p class="tiny muted" style="margin-top:var(--s3)">Run Extract on ${
          r.which === 'both' ? 'both' : 'it'} first, then compare.</p>
        <p class="tiny muted" style="margin-top:var(--s3)">${r.pagesA} page${r.pagesA === 1 ? '' : 's'}
          and ${r.pagesB}.</p>${close}`);
    }

    if (r.identical) {
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)">${
          r.mode === 'pdf' ? 'Their text is identical, page for page.' : 'These two are identical.'}</p>
        ${r.mode === 'pdf' ? `<p class="tiny muted" style="margin-top:var(--s3)">Only the text was
          compared. A moved picture, a different font or a changed colour would not show here.</p>` : ''}
        ${close}`);
    }

    if (r.mode === 'large') {
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)">These are too long to compare line by line here.
          One has ${r.before} lines, the other ${r.after}.</p>${close}`);
    }

    if (r.mode === 'cells') {
      const cells = r.changes.filter(c => c.type === 'cell');
      const added = r.changes.filter(c => c.type === 'row-added').length;
      const gone = r.changes.filter(c => c.type === 'row-removed').length;
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)">${cells.length} cell${cells.length === 1 ? ' differs' : 's differ'}${
          added ? ` \u00b7 ${added} row${added === 1 ? '' : 's'} added` : ''}${
          gone ? ` \u00b7 ${gone} row${gone === 1 ? '' : 's'} removed` : ''}</p>
        <div class="section" style="margin-top:var(--s3)">
          ${cells.slice(0, 14).map(c => `
            <div class="tiny"><b>${esc(Diff.ref(c.row, c.col))}</b>
              <span style="color:var(--danger)">${esc(String(c.before || '(empty)').slice(0, 28))}</span>
              \u2192 <span style="color:var(--accent)">${esc(String(c.after || '(empty)').slice(0, 28))}</span></div>`).join('')}
        </div>
        ${cells.length > 14 ? `<p class="tiny muted" style="margin-top:var(--s2)">and ${cells.length - 14} more</p>` : ''}
        <p class="tiny muted" style="margin-top:var(--s3)">Rows are matched by position, so an
          inserted row shifts everything under it.</p>${close}`);
    }

    if (r.mode === 'text') {
      return Sheet.open(`${head}
        <p class="tiny" style="margin-top:var(--s4)">${r.added} line${r.added === 1 ? '' : 's'} in the
          second that are not in the first \u00b7 ${r.removed} the other way</p>
        <div class="section" style="margin-top:var(--s3)">${this.lines(r.parts, 40)}</div>${close}`);
    }

    /* PDFs, page by page. */
    const changed = r.pages.filter(p => p.type !== 'same');
    return Sheet.open(`${head}
      <p class="tiny" style="margin-top:var(--s4)">${changed.length} of ${r.pages.length}
        page${r.pages.length === 1 ? '' : 's'} differ${
        r.pagesA !== r.pagesB ? ` \u00b7 ${r.pagesA} page${r.pagesA === 1 ? '' : 's'} against ${r.pagesB}` : ''}</p>
      <div style="margin-top:var(--s3);max-height:46vh;overflow:auto">
        ${changed.slice(0, 8).map(p => `
          <div class="section" style="margin-bottom:var(--s3)">
            <div class="tiny" style="font-weight:640">Page ${p.page}${
              p.type === 'added' ? ' \u2014 only in the second' :
              p.type === 'removed' ? ' \u2014 only in the first' :
              p.type === 'large' ? ' \u2014 too long to compare here' :
              ` \u2014 ${p.added} added, ${p.removed} removed`}</div>
            ${p.parts ? this.lines(p.parts, 8) : ''}
          </div>`).join('')}
      </div>
      ${changed.length > 8 ? `<p class="tiny muted">and ${changed.length - 8} more page${
        changed.length - 8 === 1 ? '' : 's'}</p>` : ''}
      <p class="tiny muted" style="margin-top:var(--s3)"><b>Only the text was compared.</b> A moved
        picture, a different font, a changed colour or a shifted layout would not show here.</p>
      ${close}`);
  },

  /** Changed lines in order, with a line of context either side. */
  lines(parts, limit) {
    const keep = new Set();
    parts.forEach((p, i) => {
      if (p.type === 'same' || !p.text) return;
      for (let k = i - 1; k <= i + 1; k++) keep.add(k);
    });

    const rows = [];
    let last = -2, shown = 0;
    for (let i = 0; i < parts.length && shown < limit; i++) {
      if (!keep.has(i)) continue;
      if (i > last + 1 && rows.length) rows.push('<div class="tiny muted">…</div>');
      const p = parts[i];
      last = i;
      if (!p.text) continue;
      const colour = p.type === 'add' ? 'var(--accent)' : p.type === 'remove' ? 'var(--danger)' : 'var(--text-3)';
      const sign = p.type === 'add' ? '+' : p.type === 'remove' ? '\u2212' : '\u00a0';
      rows.push(`<div class="tiny" style="color:${colour}">${sign} ${esc(p.text.slice(0, 88))}</div>`);
      shown++;
    }
    return rows.join('');
  }
};
