/* Fylunor — editor shell.
 *
 * One full-screen host for every editor. Each editor is a plain object:
 *
 *   { title, ext, mime,
 *     async mount(host, rec, content),   // build the UI
 *     toolbar(),                          // HTML for the tool row (optional)
 *     async serialize(),                  // -> content to persist
 *     thumb(),                            // -> data URL or null (optional)
 *     props(),                            // -> extra metadata (optional)
 *     destroy() }                         // release camera, timers, URLs
 */

const EDITORS = {};   // kind -> editor factory

const Editor = {
  active: null,
  rec: null,
  dirty: false,
  saveTimer: null,
  saving: null,         // the save now running, for others to wait on
  edits: 0,             // counts changes, so a save knows whether more came while it ran

  async open(kind, id = null, seed = null) {
    /* A finished scan is a PDF, and opens as one. The scanner itself only takes
       new pictures: it showed a camera instead of the pages, and saving there
       wrote an empty file over them. */
    const surface = kind === 'scan' && id ? 'pdf' : kind;
    const factory = EDITORS[surface];
    if (!factory) return toast('That editor is not available yet');

    /* Waited for: closing saves first, then clears `active`. Run alongside, it
       cleared the editor being opened here instead of the one it was closing. */
    await this.close({ silent: true });

    let rec, content;
    if (id) {
      rec = await Storage.get(id);
      /* A file kept only to preserve the user's original — an .odt or .rtf that
         was converted on import. Its bytes are not what any editor here reads,
         so opening one would render binary as text. §4: say why it cannot be
         edited and point at what can. */
      // PowerPoint files brought in before they could be opened here.
      // And, from v106 to v113, ones made here: their names have no .pptx, so they were taken for something else.
      if (rec?.props?.preservedOriginal && !rec.props.convertedTo && (Formats.NATIVE.test(rec.name) || (kind === 'deck' && await Formats.isDeck(await Storage.content(id))))) {
        const { preservedOriginal, why, format, ...own } = rec.props; void preservedOriginal; void why; void format; rec.props = own;
      }
      if (rec?.props?.preservedOriginal) {
        return Sheets.preservedOriginal(rec);
      }
      if (!rec) return toast('File not found');
      content = await Storage.content(id);
      if ((kind === 'doc' || kind === 'sheet' || (kind === 'deck' && !Formats.NATIVE.test(rec.name) && !await Formats.isDeck(content))) && await Formats.adopt(rec, content)) return;
    } else {
      rec = {
        id: null, kind,
        name: seed?.name || defaultName(kind),
        type: KIND_LABEL[kind], bucket: 'drafts',
        backup: 'pending', props: seed?.page ? { page: structuredClone(seed.page) } : {}
      };
      content = seed?.content ?? null;
    }

    this.rec = rec;
    this.active = factory();
    this.dirty = !id;

    $('#screen-editor').dataset.kind = surface;
    $('#editor-title').value = rec.name;
    $('#editor-kind').textContent = this.active.title || KIND_LABEL[kind];
    $('#editor-tools').innerHTML = this.active.toolbar?.() || '';
    $('#editor-body').innerHTML = '';

    /* The preference is applied here rather than at load: this file's listeners
       are registered before State.load() has run, and reading a preference then
       is reading it off null — which is exactly what it did, and it took the
       whole app down before the splash had cleared. */
    $('#screen-editor')?.classList.toggle('eside-off',
      State.data?.prefs?.editorSide === 'hidden');

    App.show('editor');
    await this.active.mount($('#editor-body'), rec, content);
    this.renderSide();
    this.markSaved(id ? 'Saved' : 'Not saved yet');
    if (!id) this.queueSave();
  },

  /* ---------- saving ---------- */
  markDirty() {
    this.dirty = true;
    this.edits++;
    $('#editor-state').textContent = 'Unsaved changes';
    $('#editor-state').dataset.tone = 'warn';
    this.queueSave();
  },

  markSaved(label = 'Saved') {
    this.dirty = false;
    $('#editor-state').textContent = label;
    $('#editor-state').dataset.tone = 'ok';
  },

  queueSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), FYLUNOR_CONFIG.autosaveMs);
  },

  /* One at a time. A save asked for while another runs waits for it, then
     writes whatever was typed in the meantime. */
  async save({ quiet = true } = {}) {
    const waited = Boolean(this.saving);
    while (this.saving) await this.saving;
    if (!this.active) return;
    if (waited && !this.dirty) { if (!quiet) toast('Saved'); return; }
    this.saving = this.write(quiet).finally(() => { this.saving = null; });
    return this.saving;
  },

  async write(quiet) {
    const edits = this.edits;
    try {
      const content = await this.active.serialize();

      // Opening an editor and backing out should not litter the workspace with
      // empty files — a never-saved record stays unsaved until it has content.
      if (!this.rec.id && isEmptyContent(content)) {
        this.markSaved('Not saved yet');
        if (!quiet) toast('Nothing to save yet');
        return;
      }

      /* Nor may an editor that could not show a file replace it with nothing. */
      if (['pdf', 'scan', 'image'].includes(this.rec.kind) && isEmptyContent(content)) {
        this.markSaved();
        return;
      }

      const rec = await Storage.save({
        ...this.rec,
        name: $('#editor-title').value.trim() || defaultName(this.rec.kind),
        thumb: this.active.thumb?.() || this.rec.thumb || null,
        props: this.active.props?.() || this.rec.props || {},
        backup: 'pending'
      }, content);
      this.rec = rec;
      await this.active.afterSave?.(rec);
      if (this.edits === edits) this.markSaved();       // otherwise newer words are still waiting
      /* Size, modified time and backup state all change on save, and a panel
         still showing the values from when the file was opened would be worse
         than no panel — it would be quietly wrong. */
      this.renderSide();
      if (!quiet) toast('Saved');
    } catch (err) {
      console.error(err);
      $('#editor-state').textContent = 'Save failed';
      $('#editor-state').dataset.tone = 'danger';
      if (!quiet) toast('Could not save: ' + err.message);
    }
  },

  /* §55. The right-hand column on a wide window.
   *
   * Facts about the document, plus whatever the editor itself wants to add.
   * Everything here is read from the record rather than restated: a panel that
   * kept its own copy of the file's size would eventually disagree with the
   * file, and a details panel that lies is worse than none.
   *
   * Below 1200px the aside is display:none, so this still runs and writes into
   * a hidden element. That is deliberate — the alternative is a width check in
   * JavaScript that disagrees with the media query the moment either changes.
   */
  renderSide() {
    const host = $('#editor-side');
    if (!host) return;

    const rec = this.rec;
    if (!rec) { host.innerHTML = ''; return; }

    const row = (k, v) => v || v === 0
      ? `<div class="eside-row"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`
      : '';

    const folder = rec.folderId ? State.folderById(rec.folderId) : null;
    const backup = { synced: 'On your Drive', pending: 'Waiting to back up',
                     failed: 'Last backup failed' }[rec.backup] || 'Not backed up';

    /* An editor may add its own section — slide counts, page counts, whatever
       it actually knows. Optional: an editor that offers nothing simply has no
       extra section rather than an empty heading. */
    let extra = '';
    try { extra = this.active?.sidePanel?.() || ''; } catch { extra = ''; }

    host.innerHTML = `
      <h3>Document</h3>
      ${row('Type', esc(rec.type || KIND_LABEL[rec.kind] || 'File'))}
      ${row('Size', rec.size ? esc(humanSize(rec.size)) : (this.dirty ? 'Not saved yet' : ''))}
      ${row('Created', rec.createdAt ? esc(relativeTime(rec.createdAt)) : '')}
      ${row('Modified', rec.updatedAt ? esc(relativeTime(rec.updatedAt)) : '')}
      ${row('Folder', folder ? esc(folder.name) : 'Not in a folder')}
      ${row('Backup', esc(backup))}
      ${rec.vault ? row('Vault', 'Sealed') : ''}

      ${rec.tags?.length ? `<h3>Tags</h3>
        <div class="eside-row"><span class="v">${rec.tags.map(t => esc(t)).join(' · ')}</span></div>` : ''}

      ${extra}`;
  },

  toggleSide() {
    const screen = $('#screen-editor');
    const btn = $('#editor-side-toggle');
    const off = screen.classList.toggle('eside-off');
    btn?.setAttribute('aria-pressed', String(!off));
    btn?.setAttribute('aria-label', off ? 'Show document details' : 'Hide document details');
    State.setPref('editorSide', off ? 'hidden' : 'shown');
  },

  async close({ silent = false } = {}) {
    clearTimeout(this.saveTimer);
    /* §55. The companion pane belongs to this editing session. Leaving it open
       would carry one document's reference pane into the next document, and
       leak the object URL holding its bytes. */
    if (typeof Split !== 'undefined') Split.close();
    if (this.active) {
      while (this.saving) await this.saving;
      if (this.dirty) await this.save();
      this.active?.destroy?.();
    }
    this.active = null;
    this.rec = null;
    if (!silent) {
      await Workspace.reload();
      App.show('app');
      Dashboard.renderAll();
      App.goBack();
    }
  },

  async download() {
    if (!this.active) return;
    if (this.active.download) return this.active.download();
    const content = await this.active.serialize();
    const blob = content instanceof Blob ? content : new Blob([content], { type: this.active.mime || 'text/plain' });
    const base = ($('#editor-title').value.trim() || 'fylunor').replace(/\.[a-z0-9]+$/i, '');
    downloadBlob(blob, `${base}.${this.active.ext || 'txt'}`);
    toast('Downloaded');
  }
};

/* Going to another app. Android may close this one without a word, so what was
   typed is saved now and not when the usual pause is over. */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || App.screen !== 'editor' || !Editor.active) return;
  if (!Editor.dirty && !Editor.active.editing) return;
  clearTimeout(Editor.saveTimer);
  Editor.save();
});

/** A blank doc, an empty grid, or a zero-byte blob — nothing worth a file. */
function isEmptyContent(content) {
  if (content === null || content === undefined) return true;
  if (content instanceof Blob) return content.size === 0;
  if (typeof content === 'string') {
    if (/<(img|table|hr)\b/i.test(content)) return false;   // a page of pictures has no words
    return content.replace(/<[^>]*>|&nbsp;|[\s,\r\n]/g, '') === '';
  }
  return false;
}

function defaultName(kind) {
  const stamp = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return { doc: `Untitled document — ${stamp}`, sheet: `Untitled sheet — ${stamp}`,
           image: `Image — ${stamp}`, scan: `Scan — ${stamp}`, pdf: `PDF — ${stamp}`,
           deck: `Untitled presentation — ${stamp}`, form: `Untitled form — ${stamp}`,
           text: `Untitled text — ${stamp}`,
           invoice: `Invoice — ${stamp}`, resume: `Resume — ${stamp}` }[kind] || 'Untitled';
}

/* =========================================================
   Workspace — the real file list, backed by IndexedDB
   ========================================================= */
const Workspace = {
  async reload() {
    const view = f => ({
      id: f.id,
      name: f.name,
      kind: f.kind,
      type: f.type || KIND_LABEL[f.kind] || 'FILE',
      bucket: f.bucket,
      folderId: f.folderId || null,
      deletedAt: f.deletedAt || null,
      favourite: f.favourite === true,
      vault: f.vault === true,
      tags: f.tags || [],
      get edited() { return relativeTime(f.updatedAt); },
      updatedAt: f.updatedAt,
      size: f.size,
      backup: f.backup,
      driveId: f.driveId,
      thumb: f.thumb,
      /* A flag, not the data. `props.ocrPages` holds every word box on
         every page, and this projection is persisted to localStorage —
         carrying it here would risk the quota to answer a yes/no question. */
      hasOcr: Boolean(f.props?.ocrPages?.length),
      kept: f.props?.preservedOriginal === true,
      sealed: f.props?.preservedOriginal === true && (f.props.locked === true || /password/i.test(f.props.why || ''))      // came with a password, and still has it
    });

    const [all, trash, folders] = await Promise.all([
      Storage.list(), Storage.listTrash(), Storage.listFolders()
    ]);
    /* A locked Vault means its files are not part of the workspace at all —
       not in the list, not in search, not in a bulk action. Their names would
       otherwise still be readable, which for sealed documents is a leak. */
    const files = Vault.isLocked ? all.filter(f => !f.vault) : all;
    State.data.vaultCount = all.filter(f => f.vault).length;
    State.data.vaultLocked = Vault.isLocked;
    State.data.files = files.map(view);
    State.data.trash = trash.map(f => Object.defineProperty(view(f), 'deleted', { enumerable: true, get: () => relativeTime(f.deletedAt) }));
    State.data.folders = folders.map(d => ({
      id: d.id,
      name: d.name,
      count: files.filter(f => f.folderId === d.id).length
    }));

    // A folder open in the UI may have been deleted since it was opened, and a
    // tag being filtered on may have just left its last file.
    if (Dashboard.openFolder && !State.data.folders.some(d => d.id === Dashboard.openFolder)) {
      Dashboard.openFolder = null;
    }
    if (Dashboard.tagFilter && !State.tags.some(t => t.name === Dashboard.tagFilter)) {
      Dashboard.tagFilter = null;
    }
    // Drop selected ids for files that were trashed or erased meanwhile, so a
    // bulk action can never target something that has left the workspace.
    if (Dashboard.selection) {
      const live = new Set(State.data.files.map(f => f.id));
      for (const id of [...Dashboard.selection]) if (!live.has(id)) Dashboard.selection.delete(id);
    }
    /* Project cards for the home screen. Kept off State.data deliberately: it
       is persisted to localStorage, and a derived summary that can be
       recomputed in a few milliseconds has no business taking quota — nor
       being read back stale from a previous session. */
    try {
      State.projectCards = typeof Projects === 'undefined'
        ? [] : await Projects.summaries({ includeArchived: false });
    } catch { State.projectCards = []; }

    /* Expiry counts, cached for the home card, and off State.data for the same
       reason as the project cards above — derived, cheap, and wrong to read
       back from a previous session, where "expires in 3 days" may since have
       become "expired two months ago". */
    try {
      State.expiry = typeof Expiry === 'undefined' ? null : await Expiry.summary();
    } catch { State.expiry = null; }

    State.save();
    return State.data.files;
  }
};
