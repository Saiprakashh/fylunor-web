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
  saving: false,

  async open(kind, id = null, seed = null) {
    const factory = EDITORS[kind];
    if (!factory) return toast('That editor is not available yet');

    this.close({ silent: true });

    let rec, content;
    if (id) {
      rec = await Storage.get(id);
      if (!rec) return toast('File not found');
      content = await Storage.content(id);
    } else {
      rec = {
        id: null, kind,
        name: seed?.name || defaultName(kind),
        type: KIND_LABEL[kind], bucket: 'drafts',
        backup: 'pending', props: {}
      };
      content = seed?.content ?? null;
    }

    this.rec = rec;
    this.active = factory();
    this.dirty = !id;

    $('#editor-title').value = rec.name;
    $('#editor-kind').textContent = this.active.title || KIND_LABEL[kind];
    $('#editor-tools').innerHTML = this.active.toolbar?.() || '';
    $('#editor-body').innerHTML = '';

    App.show('editor');
    await this.active.mount($('#editor-body'), rec, content);
    this.markSaved(id ? 'Saved' : 'Not saved yet');
    if (!id) this.queueSave();
  },

  /* ---------- saving ---------- */
  markDirty() {
    this.dirty = true;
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

  async save({ quiet = true } = {}) {
    if (!this.active || this.saving) return;
    this.saving = true;
    try {
      const content = await this.active.serialize();

      // Opening an editor and backing out should not litter the workspace with
      // empty files — a never-saved record stays unsaved until it has content.
      if (!this.rec.id && isEmptyContent(content)) {
        this.markSaved('Not saved yet');
        if (!quiet) toast('Nothing to save yet');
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
      this.markSaved();
      if (!quiet) toast('Saved');
    } catch (err) {
      console.error(err);
      $('#editor-state').textContent = 'Save failed';
      $('#editor-state').dataset.tone = 'danger';
      if (!quiet) toast('Could not save: ' + err.message);
    } finally {
      this.saving = false;
    }
  },

  async close({ silent = false } = {}) {
    clearTimeout(this.saveTimer);
    if (this.active) {
      if (this.dirty) await this.save();
      this.active.destroy?.();
    }
    this.active = null;
    this.rec = null;
    if (!silent) {
      await Workspace.reload();
      App.show('app');
      Dashboard.renderAll();
    }
  },

  async download() {
    if (!this.active) return;
    const content = await this.active.serialize();
    const blob = content instanceof Blob ? content : new Blob([content], { type: this.active.mime || 'text/plain' });
    const base = ($('#editor-title').value.trim() || 'fylunor').replace(/\.[a-z0-9]+$/i, '');
    downloadBlob(blob, `${base}.${this.active.ext || 'txt'}`);
    toast('Downloaded');
  }
};

/** A blank doc, an empty grid, or a zero-byte blob — nothing worth a file. */
function isEmptyContent(content) {
  if (content === null || content === undefined) return true;
  if (content instanceof Blob) return content.size === 0;
  if (typeof content === 'string') {
    return content.replace(/<[^>]*>|&nbsp;|[\s,\r\n]/g, '') === '';
  }
  return false;
}

function defaultName(kind) {
  const stamp = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return { doc: `Untitled document — ${stamp}`, sheet: `Untitled sheet — ${stamp}`,
           image: `Image — ${stamp}`, scan: `Scan — ${stamp}`, pdf: `PDF — ${stamp}`,
           deck: `Untitled presentation — ${stamp}`, form: `Untitled form — ${stamp}`,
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
      edited: relativeTime(f.updatedAt),
      updatedAt: f.updatedAt,
      size: f.size,
      backup: f.backup,
      driveId: f.driveId,
      thumb: f.thumb,
      /* A flag, not the data. `props.ocrPages` holds every word box on
         every page, and this projection is persisted to localStorage —
         carrying it here would risk the quota to answer a yes/no question. */
      hasOcr: Boolean(f.props?.ocrPages?.length)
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
    State.data.trash = trash.map(f => ({ ...view(f), deleted: relativeTime(f.deletedAt) }));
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

    State.save();
    return State.data.files;
  }
};
