/* Fylunor — activity log and undo.
 *
 * One record of what happened to your files, and a way back from most of it.
 *
 * THE REASON THIS IS AFFORDABLE
 * Undoing a content change means having the old bytes, and `versions.js`
 * already keeps them: every overwrite snapshots what it replaced. So this
 * module never stores a file. For a content change it stores a pointer to the
 * version that already exists; for everything else it stores the handful of
 * fields that changed. The log is metadata, and stays small.
 *
 * WHERE IT HOOKS, AND WHY THERE
 * Every user-visible change to a file goes through `Storage.patch` — trash,
 * restore, move, rename, tags and favourites all end up there. Recording at
 * that one point means no call site can forget to log, the same reasoning that
 * put version capture inside `Storage.save`.
 *
 * It also means the filter has to be deliberate. Most patches are backup
 * bookkeeping (`backup`, `driveId`, `backupError`) and logging those would bury
 * the real actions under noise nobody asked about. Only the fields below are
 * watched.
 *
 * WHAT CANNOT BE UNDONE SAYS SO FIRST
 * `undoable()` is the single source of truth: the Activity screen asks it to
 * decide whether to offer Undo, and the confirmation dialogs ask it to decide
 * whether to warn. They cannot disagree, because there is only one answer.
 */

/* Fields whose change is worth telling the user about. Everything else in a
   patch is bookkeeping. */
const ACTIVITY_FIELDS = ['name', 'folderId', 'favourite', 'tags', 'deletedAt'];

/* Which single word describes a change that touched several fields at once.
   Restoring from the trash also rewrites folderId; it is a restore, not a move. */
const ACTION_PRECEDENCE = ['deletedAt', 'name', 'folderId', 'tags', 'favourite'];

/* How far back the log goes. Unbounded history on a device is a slow leak, and
   an undo from six months ago is not one anybody reaches for. */
const ACTIVITY_LIMIT = 500;

const Activity = {
  newId: () => 'a_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),

  /* ---------- what a change is called ---------- */

  /** The verb for a set of changed fields, plus the direction where it matters. */
  nameFor(changed, before, after) {
    for (const field of ACTION_PRECEDENCE) {
      if (!changed.includes(field)) continue;
      if (field === 'deletedAt') return after.deletedAt ? 'trash' : 'restore';
      if (field === 'favourite') return after.favourite ? 'favourite' : 'unfavourite';
      return { name: 'rename', folderId: 'move', tags: 'tag' }[field];
    }
    return 'edit';
  },

  LABELS: {
    trash: 'Moved to trash', restore: 'Restored from trash',
    rename: 'Renamed', move: 'Moved', tag: 'Tags changed',
    favourite: 'Favourited', unfavourite: 'Unfavourited',
    edit: 'Edited', erase: 'Erased permanently', 'empty-trash': 'Emptied the trash',
    recipe: 'Recipe run'
  },

  /**
   * Can this be taken back?
   *
   * Asked by the Activity screen before offering Undo, AND by the confirmation
   * dialogs before warning that something is permanent. One answer, so the
   * warning and the capability can never drift apart.
   */
  undoable(entry) {
    if (!entry || entry.undoneAt) return false;
    return entry.undo?.kind === 'fields' || entry.undo?.kind === 'version';
  },

  /** The sentence a destructive confirmation should carry. */
  warningFor(action) {
    return this.undoable({ undo: { kind: this.UNDO_KINDS[action] } })
      ? 'This can be undone from Activity.'
      : 'This cannot be undone.';
  },

  UNDO_KINDS: {
    trash: 'fields', restore: 'fields', rename: 'fields', move: 'fields',
    tag: 'fields', favourite: 'fields', unfavourite: 'fields',
    edit: 'version', erase: 'none', 'empty-trash': 'none'
  },

  /* ---------- writing ---------- */

  /**
   * Record a metadata change. Called from Storage.patch with the record as it
   * was, so `before` is exact rather than reconstructed.
   */
  async recordPatch(rec, patch) {
    const changed = ACTIVITY_FIELDS.filter(f => {
      if (!(f in patch)) return false;
      return JSON.stringify(patch[f] ?? null) !== JSON.stringify(rec[f] ?? null);
    });
    if (!changed.length) return null;

    const before = {}, after = {};
    for (const f of changed) { before[f] = rec[f] ?? null; after[f] = patch[f] ?? null; }

    return this.write({
      action: this.nameFor(changed, before, after),
      fileId: rec.id, fileName: rec.name, kind: rec.kind,
      before, after,
      undo: { kind: 'fields' }
    });
  },

  /** Record a content change, pointing at the version that already holds it. */
  recordContent(rec, versionId) {
    return this.write({
      action: 'edit', fileId: rec.id, fileName: rec.name, kind: rec.kind,
      before: null, after: null,
      // Without a version there is nothing to go back to, and saying so is
      // better than offering an Undo that would fail.
      undo: versionId ? { kind: 'version', versionId } : { kind: 'none' }
    });
  },

  /** Record something irreversible, so it is at least visible afterwards. */
  recordIrreversible(action, rec, detail) {
    return this.write({
      action, fileId: rec?.id ?? null, fileName: rec?.name ?? null,
      kind: rec?.kind ?? null, detail: detail ?? null,
      before: null, after: null, undo: { kind: 'none' }
    });
  },

  async write(entry) {
    const rec = { id: this.newId(), at: Date.now(), undoneAt: null, ...entry };
    await Storage.tx(['activity'], 'readwrite', s => s.put(rec));
    this.prune().catch(() => {});
    return rec;
  },

  /* ---------- reading ---------- */

  async list({ limit = 100, fileId = null } = {}) {
    const all = await Storage.tx(['activity'], 'readonly', s => s.getAll());
    return (all || [])
      .filter(e => !fileId || e.fileId === fileId)
      .sort((a, b) => b.at - a.at)
      .slice(0, limit);
  },

  get(id) { return Storage.tx(['activity'], 'readonly', s => s.get(id)); },

  async prune() {
    const all = await Storage.tx(['activity'], 'readonly', s => s.getAll());
    const over = (all || []).sort((a, b) => b.at - a.at).slice(ACTIVITY_LIMIT);
    if (!over.length) return 0;
    await Storage.tx(['activity'], 'readwrite', s => over.forEach(e => s.delete(e.id)));
    return over.length;
  },

  async clear() {
    await Storage.tx(['activity'], 'readwrite', s => s.clear());
  },

  /* ---------- undo ---------- */

  /**
   * Put it back.
   *
   * The entry is marked rather than deleted, and a new entry is NOT written —
   * an undo that logged itself would fill the list with its own footprints and
   * make the next undo ambiguous. Redo simply reverses the mark.
   */
  async undo(entryId) {
    const entry = await this.get(entryId);
    if (!this.undoable(entry)) throw new Error('That cannot be undone');

    const rec = await Storage.get(entry.fileId);
    if (!rec) throw new Error('That file is no longer here');

    if (entry.undo.kind === 'fields') {
      await Storage.patch(entry.fileId, { ...entry.before, updatedAt: rec.updatedAt }, { silent: true });
    } else {
      await Versions.restore(entry.fileId, entry.undo.versionId);
    }

    await Storage.tx(['activity'], 'readwrite', s => s.put({ ...entry, undoneAt: Date.now() }));
    return { action: entry.action, fileName: entry.fileName };
  },

  async redo(entryId) {
    const entry = await this.get(entryId);
    if (!entry?.undoneAt) throw new Error('That has not been undone');
    if (entry.undo.kind !== 'fields') throw new Error('Only metadata changes can be redone');

    const rec = await Storage.get(entry.fileId);
    if (!rec) throw new Error('That file is no longer here');

    await Storage.patch(entry.fileId, { ...entry.after, updatedAt: rec.updatedAt }, { silent: true });
    await Storage.tx(['activity'], 'readwrite', s => s.put({ ...entry, undoneAt: null }));
    return { action: entry.action, fileName: entry.fileName };
  },

  /** A short, plain description of what changed — no field names, no JSON. */
  describe(entry) {
    const b = entry.before || {}, a = entry.after || {};
    if (entry.action === 'rename') return `${b.name} → ${a.name}`;
    if (entry.action === 'move') {
      const to = a.folderId ? (State.folderById(a.folderId)?.name || 'a folder') : 'Files';
      const from = b.folderId ? (State.folderById(b.folderId)?.name || 'a folder') : 'Files';
      return `${from} → ${to}`;
    }
    if (entry.action === 'tag') {
      const added = (a.tags || []).filter(t => !(b.tags || []).includes(t));
      const gone = (b.tags || []).filter(t => !(a.tags || []).includes(t));
      return [added.length && `added ${added.join(', ')}`, gone.length && `removed ${gone.join(', ')}`]
        .filter(Boolean).join(' · ') || 'no change';
    }
    if (entry.action === 'edit') return entry.undo?.kind === 'version' ? 'contents changed' : 'contents changed — no earlier copy kept';
    return entry.detail || '';
  }
};
