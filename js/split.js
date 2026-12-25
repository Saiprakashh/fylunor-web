/* Fylunor — a second document beside the one being edited (§55).
 *
 * THE COMPANION PANE IS READ-ONLY, AND THAT IS A DECISION, NOT A SHORTFALL.
 *
 * `Editor` is a singleton: one `active`, one `rec`, one dirty flag, one save
 * timer, and one set of DOM ids that every editor writes into. Two live editors
 * would mean two writers for one of each, and the failure that produces is the
 * worst kind — the wrong document silently saved over the right one. Making the
 * shell instantiable is a rewrite of a working, shipped system, which the master
 * instruction explicitly says not to do.
 *
 * So the second pane renders a document rather than editing it. That covers
 * what side-by-side is actually for — reading one thing while writing another,
 * copying figures across, checking a letter against a form — without inventing
 * a way to lose work. Swapping the two is one tap, so the companion is never a
 * dead end: to edit it, put it in the editor.
 *
 * It appears only at 1200px and above. Below that there is no width for two
 * columns, and a split view that squeezes both into unreadability is worse than
 * one readable document.
 */

const Split = {
  rec: null,             // the record shown in the companion pane
  url: null,             // object URL held for a PDF or an image, released on close

  /**
   * Open means VISIBLE, not merely loaded.
   *
   * Below 1200px the CSS hides the pane, and a pane nobody can see must not
   * behave like one that is there: Escape peels the companion off before the
   * editor, so an invisible "open" pane would make Escape appear to do nothing
   * on a phone. Narrowing the window and widening it again brings the same
   * companion back, because the record and the markup are kept either way.
   */
  get open() { return Boolean(this.rec) && this.fits; },

  /** Wide enough for two columns? Asked of the same media query the CSS uses. */
  get fits() { return window.matchMedia('(min-width: 1200px)').matches; },

  async show(id) {
    /* Guarded here as well as in the picker: nothing should be able to load a
       companion into a window with no room to draw it. */
    if (!this.fits) return SplitFlow.pick();

    const rec = await Storage.get(id);
    if (!rec) return toast('File not found');
    if (rec.id === Editor.rec?.id) return toast('That is the document you are editing');

    /* A sealed file is decrypted only into the editor the person opened it in.
       Rendering it into a second pane would put its plain contents on screen
       through a path the Vault was never asked about. */
    if (rec.vault) return toast('A Vault file opens on its own, not beside another');

    this.release();
    this.rec = rec;
    $('#screen-editor')?.classList.add('esplit-on');
    await this.render();
  },

  close() {
    this.release();
    this.rec = null;
    $('#screen-editor')?.classList.remove('esplit-on');
    const host = $('#editor-split');
    if (host) host.innerHTML = '';
  },

  /** Object URLs are revoked here and nowhere else, so none can be orphaned. */
  release() {
    if (this.url) { URL.revokeObjectURL(this.url); this.url = null; }
  },

  /**
   * Swap: the companion becomes the document being edited, and the document
   * being edited becomes the companion. The editor saves on the way out — its
   * own `open()` closes the previous one, which flushes any pending change.
   */
  async swap() {
    const incoming = this.rec;
    const outgoing = Editor.rec;
    if (!incoming || !outgoing?.id) return toast('Save this document first');
    this.close();
    await Editor.open(incoming.kind, incoming.id);
    await this.show(outgoing.id);
  },

  async render() {
    const host = $('#editor-split');
    if (!host || !this.rec) return;
    const rec = this.rec;

    host.innerHTML = `
      <div class="esplit-top">
        <span class="esplit-name" title="${esc(rec.name)}">${esc(rec.name)}</span>
        <button class="icon-btn" data-act="split-swap" aria-label="Edit this one instead">${icon('i-convert')}</button>
        <button class="icon-btn" data-act="split-close" aria-label="Close the second pane">${icon('i-close')}</button>
      </div>
      <div class="esplit-body" id="split-body"><p class="tiny">Opening…</p></div>`;

    const body = $('#split-body');
    try {
      body.innerHTML = await this.viewFor(rec);
    } catch (err) {
      body.innerHTML = `<p class="tiny">It could not be shown here. ${esc(err?.message || '')}</p>`;
    }
  },

  /**
   * A read-only view per kind.
   *
   * Every branch renders from the stored bytes rather than by starting an
   * editor, so nothing here can mark a file dirty or queue a save.
   */
  async viewFor(rec) {
    const kind = rec.kind;

    if (kind === 'pdf' || kind === 'scan') {
      const blob = await Storage.blob(rec.id, 'application/pdf');
      if (!blob) return '<p class="tiny">Its contents are missing.</p>';
      this.url = URL.createObjectURL(blob);
      /* #toolbar=0 is a hint, not a guarantee — some viewers ignore it. The
         pane is read-only because the file is opened read-only, not because a
         viewer chrome is hidden. */
      return `<iframe class="esplit-frame" src="${this.url}#toolbar=0" title="${esc(rec.name)}"></iframe>`;
    }

    if (kind === 'image') {
      const blob = await Storage.blob(rec.id);
      if (!blob) return '<p class="tiny">Its contents are missing.</p>';
      this.url = URL.createObjectURL(blob);
      return `<img class="esplit-img" src="${this.url}" alt="${esc(rec.name)}">`;
    }

    const blob = await Storage.blob(rec.id);
    const raw = blob && kind !== 'deck' ? await blob.text() : '';

    if (kind === 'doc') {
      /* The stored HTML is this app's own output, but it is put through the
         same sanitiser an import would use rather than trusted for being ours:
         a document can arrive by restore, by sync, or from a converted file. */
      return `<div class="esplit-doc">${Split.sanitise(raw)}</div>`;
    }

    if (kind === 'text') return `<pre class="esplit-doc" style="white-space:pre-wrap">${esc(raw)}</pre>`;
    if (kind === 'sheet') return Split.tableFrom(raw);

    /* deck, form, invoice, resume — read through the editors' own parsers, and
       shown as the plain text SpeechFlow already derives for reading aloud, so
       there is one definition of "what this file says" rather than two. */
    if (typeof SpeechFlow !== 'undefined') {
      const map = { deck: async () => SpeechFlow.fromDeck(await PptxOut.words(blob)),
                    form: () => SpeechFlow.fromForm(parseForm(raw)),
                    invoice: () => SpeechFlow.fromInvoice(parseInvoice(raw)),
                    resume: () => SpeechFlow.fromResume(parseResume(raw)) };
      if (map[kind]) {
        const text = await map[kind]();
        return `<div class="esplit-doc">${text.split('\n').filter(Boolean)
          .map(l => `<p>${esc(l)}</p>`).join('')}</div>`;
      }
    }

    return `<p class="tiny">A ${esc(KIND_LABEL[kind] || kind)} cannot be shown beside another document.</p>`;
  },

  /** Structure and text, nothing that can run or fetch. */
  sanitise(html) {
    const doc = document.implementation.createHTMLDocument('');
    doc.body.innerHTML = String(html ?? '');
    for (const el of doc.body.querySelectorAll('script,style,iframe,object,embed,link,meta,iframe')) el.remove();
    for (const el of doc.body.querySelectorAll('*')) {
      for (const attr of [...el.attributes]) {
        // A picture stored inside the document fetches nothing.
        if (el.tagName === 'IMG' && attr.name === 'src' && /^data:image\/(png|jpe?g|webp|gif)/i.test(attr.value)) continue;
        /* Event handlers, and any url-bearing attribute that could reach the
           network. `src` on an image is dropped too: a companion pane must not
           become a way for a restored document to call home. */
        if (/^on/i.test(attr.name) || ['src', 'href', 'srcset', 'formaction', 'background'].includes(attr.name.toLowerCase())) {
          el.removeAttribute(attr.name);
        }
      }
    }
    return doc.body.innerHTML;
  },

  /** CSV as a table, using the sheet editor's own parser. */
  tableFrom(csv) {
    const rows = (typeof parseCsv === 'function' ? parseCsv(csv) : csv.split(/\r?\n/).map(l => l.split(',')))
      .slice(0, 200);
    if (!rows.length) return '<p class="tiny">It is empty.</p>';
    return `<table class="esplit-table">${rows.map((r, i) => `<tr>${
      r.map(c => `<${i ? 'td' : 'th'}>${esc(String(c ?? ''))}</${i ? 'td' : 'th'}>`).join('')
    }</tr>`).join('')}</table>`;
  }
};

/* The picker. Kept beside Split rather than in flows.js because it exists only
   to feed it. */
const SplitFlow = {
  pick() {
    if (!Editor.rec) return;
    if (!Split.fits) {
      return Sheet.open(`
        <h2 id="sheet-title">Not enough width</h2>
        <p class="sheet-sub">Two documents side by side need a window at least 1200 pixels wide.</p>
        <p class="tiny" style="margin-top:var(--s4)">On a narrower screen both columns would be too
          cramped to read, which is worse than one readable document.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    /* The file being edited is excluded: opening a document beside itself shows
       the saved copy next to the unsaved one, which looks like a bug. */
    const files = State.files.filter(f => f.id !== Editor.rec.id && !f.vault);
    if (!files.length) {
      return Sheet.open(`
        <h2 id="sheet-title">Nothing else to open</h2>
        <p class="sheet-sub">There is no other document to put beside this one.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }

    Sheet.open(`
      <h2 id="sheet-title">Open beside this</h2>
      <p class="sheet-sub">It opens for reading. To edit it, swap the two.</p>
      <div class="section" style="margin-top:var(--s4);max-height:52vh;overflow:auto">
        ${files.slice(0, 60).map(f => `
          <button class="rec" data-act="split-open" data-id="${f.id}">
            <span class="glyph">${icon('i-doc')}</span>
            <span class="rec-body"><span class="t">${esc(f.name)}</span>
              <span class="d">${esc(f.type)} · ${esc(f.edited)}</span></span>
          </button>`).join('')}
      </div>
      ${files.length > 60 ? `<p class="tiny muted" style="margin-top:var(--s3)">Showing the 60 most recent.</p>` : ''}`);
  }
};
