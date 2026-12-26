/* Fylunor — IndexedDB persistence.
 *
 * Four stores:
 *   meta      — one record per file: id, name, kind, size, timestamps, backup state
 *   blobs     — the actual content, keyed by the same id
 *   folders   — one record per folder: id, name, timestamps
 *   templates — starting points the user saved from their own files
 *
 * Content is kept separate from metadata so listing the workspace never has to
 * pull megabytes of PDF into memory.
 *
 * Deletion is soft: `deletedAt` is stamped and the record stays put, so trashing
 * a file loses nothing. `purge()` is the only thing that erases bytes.
 */

const DB_NAME = 'fylunor';
const DB_VERSION = 15;

/* How long a trashed file is kept before it is erased on next launch. */
const TRASH_DAYS = 30;

const Storage = {
  db: null,

  /* Ask the device to treat this app's storage as worth keeping.

     🔴 Without this, an origin's storage is "best effort" and the system is
     free to evict it to reclaim space — and EVERY document in Fylunor lives in
     the IndexedDB below. A local-first app that never asks for persistence is
     one disk-pressure event away from an empty workspace.

     Chrome and the Android WebView do not prompt for this: they decide from
     their own heuristics and resolve the promise either way. That is why this
     runs on every launch rather than once — a refusal today can become a grant
     later as the app is used more, and re-asking costs nothing.

     Returns 'granted' | 'refused' | 'unsupported'. It never throws: a browser
     that cannot answer must not be able to stop the app booting. */
  async requestPersistence() {
    if (!navigator.storage?.persist) return 'unsupported';
    try {
      if (await navigator.storage.persisted?.()) return 'granted';
      return (await navigator.storage.persist()) ? 'granted' : 'refused';
    } catch {
      return 'unsupported';
    }
  },

  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!e.oldVersion) Keeper.fresh = true;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
        // v2. Records written by v1 have no folderId or deletedAt; the readers
        // below treat those as "root" and "not deleted", so no migration pass
        // over existing files is needed.
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        // v3. Built-in templates live in code (TEMPLATE_LIBRARY); this store
        // only holds the ones a user saved from their own work.
        if (!db.objectStoreNames.contains('templates')) {
          db.createObjectStore('templates', { keyPath: 'id' });
        }
        // v4. `vault` holds only the salt and verifier — never the passphrase
        // and never the key. Records written before v4 have no `vault` flag,
        // which reads as "not in the Vault", so again no migration pass.
        if (!db.objectStoreNames.contains('vault')) {
          db.createObjectStore('vault', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('workflows')) {
          db.createObjectStore('workflows', { keyPath: 'id' });
        }
        // v5. One record per kept revision; the bytes live in `blobs` under the
        // file's aux namespace so erasing a file erases its history with it.
        // Nothing existing needs migrating — files simply have no history until
        // the next time they are saved over.
        if (!db.objectStoreNames.contains('versions')) {
          db.createObjectStore('versions', { keyPath: 'id' });
        }
        // v6. Brand profiles. The logo rides along as a data URL on the record
        // rather than as its own blob — a loose blob key would be reported as
        // stranded data by the storage cleaner, and it would be right to.
        if (!db.objectStoreNames.contains('brands')) {
          db.createObjectStore('brands', { keyPath: 'id' });
        }
        // v7. Signatures had blobs but no records, which left the storage
        // cleaner unable to tell a live signature from stranded data — it
        // offered to erase them. Records give them an owner. Blobs written by
        // earlier versions are adopted at startup, not discarded.
        if (!db.objectStoreNames.contains('signatures')) {
          db.createObjectStore('signatures', { keyPath: 'id' });
        }
        // v8. The activity log. Metadata only — a content change points at the
        // version that already holds the old bytes, so this store never grows
        // with file size.
        if (!db.objectStoreNames.contains('activity')) {
          db.createObjectStore('activity', { keyPath: 'id' });
        }
        // v9. Checklists. Items point at files by id and are resolved against
        // storage on every read, so a checklist cannot go on showing a tick for
        // a document that has since been deleted.
        if (!db.objectStoreNames.contains('checklists')) {
          db.createObjectStore('checklists', { keyPath: 'id' });
        }
        // v10. Projects. Membership is a list of file ids held here — nothing
        // is written onto the file — so deleting a project cannot reach a
        // document even by accident, and existing files need no migration.
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        // v11. Auto-filing rules. Disabled on creation and applied only to
        // files that arrive afterwards, so adding this store changes nothing
        // about the files already here.
        if (!db.objectStoreNames.contains('rules')) {
          db.createObjectStore('rules', { keyPath: 'id' });
        }
        // v12. Expiry dates. One record per document, pointing at the file by
        // id — the date is never written onto the file itself, so removing a
        // reminder cannot reach the document, and existing files need no
        // migration: a file with no entry simply has no expiry date.
        // v13. Signing sequences. Held here rather than on the file record so
        // the audit survives the document being replaced on every signature —
        // which it must be, since the second signer has to be signing what the
        // first one signed.
        // v14. Watched folders. Holds a FileSystemDirectoryHandle, which is
        // structured-cloneable and therefore survives a restart — the whole
        // reason a watched folder can be remembered at all. The permission
        // does not survive, and is asked for again on a user gesture.
        if (!db.objectStoreNames.contains('watched')) {
          db.createObjectStore('watched', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('signings')) {
          db.createObjectStore('signings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('expiry')) {
          db.createObjectStore('expiry', { keyPath: 'id' });
        }

        /* v15. Drop eight indexes that were declared and never queried.
         *
         * Every read in this app is a getAll() filtered in JavaScript — there
         * is not one `.index(` call anywhere — so IndexedDB was maintaining
         * eight secondary structures on every write for nothing.
         *
         * DELETED HERE RATHER THAN JUST REMOVED FROM THE CREATE CALLS. Taking
         * them out of createObjectStore alone would only affect new databases,
         * leaving everyone who already installed the app with a different
         * schema from everyone who installs it tomorrow. Two schemas in the
         * wild is a worse problem than the waste, because nothing written
         * afterwards can rely on either.
         *
         * Indexes only, never data. deleteIndex removes the lookup structure;
         * the records are untouched.
         *
         * ⚠️ If an index is ever genuinely needed, it CANNOT be added inside
         * the `if (!contains(store))` blocks above — those run only when the
         * store is first created, so every existing user would silently skip
         * it. It needs its own version block, exactly like this one.
         */
        const DROP = {
          meta: ['updatedAt', 'kind'],
          versions: ['fileId'],
          activity: ['at', 'fileId'],
          signings: ['fileId'],
          expiry: ['fileId', 'expiresAt']
        };
        for (const [store, names] of Object.entries(DROP)) {
          if (!db.objectStoreNames.contains(store)) continue;
          const s = e.target.transaction.objectStore(store);
          for (const n of names) {
            if (s.indexNames.contains(n)) s.deleteIndex(n);
          }
        }
      };
      req.onsuccess = () => {
        this.db = req.result;
        // Another tab upgrading the schema would otherwise be blocked forever by
        // this connection. Let it through and reopen on the next call.
        this.db.onversionchange = () => { this.db.close(); this.db = null; };
        resolve(this.db);
      };
      req.onerror = () => reject(req.error);
      // Fires when a connection elsewhere still holds the previous version.
      req.onblocked = () => reject(new Error('Fylunor is open in another tab — close it and reload.'));
    });
  },

  async tx(stores, mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode), touched = [];
      let out;
      t.oncomplete = () => { Keeper.touch(touched); resolve(out); };
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
      out = fn(...stores.map(s => mode === 'readwrite' ? Keeper.watch(t.objectStore(s), s, touched) : t.objectStore(s)));
      if (out instanceof IDBRequest) {
        const r = out;
        r.onsuccess = () => { out = r.result; };
      }
    });
  },

  newId: () => 'f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),

  /* ---------- write ---------- */

  /**
   * content may be a string (doc HTML, CSV), a Blob, or an ArrayBuffer.
   * Returns the saved metadata record.
   */
  async save(meta, content) {
    /* Overwriting an existing file: keep the bytes on their way out. Doing it
       here rather than in each editor means nothing can forget to. */
    let snapshot = null, previous = null;
    if (meta.id && content !== undefined && typeof Versions !== 'undefined') {
      try {
        previous = await this.get(meta.id);
        snapshot = await Versions.captureBefore(meta.id, { incoming: content });
      } catch (err) { console.warn('Could not snapshot the previous version', err); }
    }

    const now = Date.now();
    const rec = {
      id: meta.id || this.newId(),
      name: meta.name || 'Untitled',
      kind: meta.kind,                       // doc | sheet | pdf | image | scan
      type: meta.type || KIND_LABEL[meta.kind] || 'FILE',
      bucket: meta.bucket || 'recent',
      folderId: meta.folderId || null,       // null = not in a folder
      deletedAt: meta.deletedAt || null,     // null = live; a timestamp = in the trash
      favourite: meta.favourite === true,
      vault: meta.vault === true,            // contents are encrypted at rest
      tags: normaliseTags(meta.tags),        // free-form labels, deduped, sorted
      createdAt: meta.createdAt || now,
      updatedAt: now,
      size: 0,
      backup: meta.backup === 'synced' ? 'pending' : (meta.backup || 'pending'),
      /* The link to Drive belongs to the store, not to whoever is saving. An
         editor writes back the record it opened, and a backup that ran in the
         meantime would be forgotten and the file sent up a second time. */
      driveId: meta.vault ? null : previous?.driveId || meta.driveId || null,
      base: meta.vault ? null : (previous || meta).base || null,      // what this device and Drive last agreed on, see drive.js
      ...((previous || meta).wasDrive ? { wasDrive: (previous || meta).wasDrive } : {}),              // sealed since: its old copy in Drive, see vault.js
      metaAt: previous ? (previous.name === (meta.name || 'Untitled') ? previous.metaAt || previous.updatedAt : now) : meta.metaAt || now,
      thumb: meta.thumb || null,             // small data: URL, optional
      props: meta.props || {}                // per-editor extras
    };

    let stored = content;
    if (content instanceof Blob) rec.size = content.size;
    else if (content instanceof ArrayBuffer) { rec.size = content.byteLength; stored = new Blob([content]); }
    // pdf-lib's save() hands back a Uint8Array, not an ArrayBuffer. Without
    // this branch such a file stores fine but reports a size of zero.
    else if (ArrayBuffer.isView(content)) { rec.size = content.byteLength; stored = new Blob([content]); }
    else if (typeof content === 'string') rec.size = new Blob([content]).size;

    await this.tx(['meta', 'blobs'], 'readwrite', (m, b) => {
      m.put(rec);
      if (content !== undefined) b.put(stored, rec.id);
    });

    /* Only an overwrite is an edit. Creating a file is not something anyone
       needs to undo, and logging it would double the length of the list. */
    if (previous && typeof Activity !== 'undefined') {
      try { await Activity.recordContent(previous, snapshot?.id ?? null); }
      catch (err) { console.warn('Could not record that edit', err); }
    }

    /* Auto-filing runs on arrival only. The test is the absence of an incoming
       id, not the absence of `previous`: `previous` is read only when content
       comes with the save, so a metadata-only write to an existing file would
       otherwise look brand new and be filed all over again. Re-filing on every
       save would move a document back the moment someone moved it out by hand.
       The record is re-read because a rule may have renamed it, and the caller
       is about to show it. */
    if (!meta.id && typeof Filing !== 'undefined') {
      try { return await Filing.onNewFile(rec); }
      catch (err) { console.warn('Auto filing did not run', err); }
    }
    return rec;
  },

  async patch(id, patch, { silent = false } = {}) {
    const rec = await this.get(id);
    if (!rec) return null;
    const next = { ...rec, ...patch, updatedAt: patch.updatedAt ?? Date.now() };
    /* Naming, starring, tagging, moving and deleting are not edits, so they
       have a clock of their own. Without it they could never reach another
       device: nothing about the file looked any newer. */
    if (!('metaAt' in patch) && ['name', 'tags', 'favourite', 'folderId', 'deletedAt'].some(k => k in patch && JSON.stringify(patch[k] ?? null) !== JSON.stringify(rec[k] ?? null))) next.metaAt = Date.now();
    await this.tx(['meta'], 'readwrite', m => m.put(next));

    /* Every user-visible change to a file arrives here — trash, restore, move,
       rename, tags and favourites all route through patch — so this is the one
       place that cannot be forgotten. Activity decides what is worth recording;
       most patches are backup bookkeeping and are ignored. `silent` exists so
       an undo can put things back without logging its own footprints. */
    if (!silent && typeof Activity !== 'undefined') {
      try { await Activity.recordPatch(rec, patch); }
      catch (err) { console.warn('Could not record that change', err); }
    }
    return next;
  },

  /* Erase a record and every byte belonging to it. Irreversible — the trash
     calls this, ordinary deletion does not. */
  /**
   * @param why what to write in the activity log. The default reads as a
   *        deliberate erase, because that is what an empty-trash is. The
   *        retention sweep passes its own reason instead — without it the log
   *        said "Erased permanently · bytes erased" for a file nobody touched,
   *        which is the app blaming the person for its own timer.
   */
  async remove(id, { why = 'bytes erased' } = {}) {
    // Erased here before the other devices heard it was deleted: Sync still has to tell them.
    try { const rec = await this.get(id); const d = rec?.driveId || rec?.wasDrive; if (d) this.gone('syncGone', id, { at: rec.deletedAt || Date.now(), driveId: d, ...(rec.vault ? { quiet: true } : {}) }); } catch { /* never blocks a delete */ }
    if (typeof Activity !== 'undefined') {
      try {
        const rec = await this.get(id);
        if (rec) await Activity.recordIrreversible('erase', rec, why);
      } catch { /* the log must never block a delete */ }
    }
    // The version BLOBS are aux keys and go with the sweep below; the version
    // records live in their own store and would otherwise be orphaned.
    if (typeof Versions !== 'undefined') {
      try { await Versions.removeAllFor(id); } catch { /* history already gone */ }
    }
    const aux = await this.listAux(id);
    await this.tx(['meta', 'blobs'], 'readwrite', (m, b) => {
      m.delete(id);
      b.delete(id);
      aux.forEach(k => b.delete(k));
    });
  },

  /** A short memory of what was removed here, for Sync. */
  gone(list, id, what) { const g = { ...(State.data[list] || {}), [id]: what }; for (const k of Object.keys(g).slice(0, -500)) delete g[k]; State.set({ [list]: g }); },

  /* ---------- trash ----------
     `updatedAt` is left alone on the way in and out: trashing a file is not
     editing it, and restoring should put it back where it was in the list. */

  async trash(id) {
    const rec = await this.get(id);
    if (!rec) return null;
    return this.patch(id, { deletedAt: Date.now(), updatedAt: rec.updatedAt });
  },

  async restore(id) {
    const rec = await this.get(id);
    if (!rec) return null;
    // A file whose folder was deleted while it sat in the trash comes back to
    // the root rather than to a folder that no longer exists.
    const folder = rec.folderId ? await this.folder(rec.folderId) : null;
    return this.patch(id, {
      deletedAt: null,
      folderId: folder ? rec.folderId : null,
      updatedAt: rec.updatedAt
    });
  },

  async listTrash() {
    const all = await this.tx(['meta'], 'readonly', m => m.getAll());
    return (all || []).filter(f => f.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt);
  },

  async emptyTrash() {
    const trashed = await this.listTrash();
    for (const f of trashed) await this.remove(f.id);
    return trashed.length;
  },

  /** Erase anything that has sat in the trash past TRASH_DAYS. Runs at boot. */
  /**
   * Erase what has sat in the trash past the retention window.
   *
   * THE ONE PLACE FYLUNOR DESTROYS A FILE WITHOUT BEING ASKED. The person did
   * confirm the deletion that put it in the trash, and the 30 days are stated
   * where they delete and again on the trash screen — but the erasure itself
   * happens on a timer, at startup, with nobody watching. So it returns the
   * NAMES, not just a count: the caller is expected to say what went, and a
   * count alone cannot do that. Discarding this is how it went unnoticed.
   */
  async purgeExpiredTrash() {
    const cutoff = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000;
    const stale = (await this.listTrash()).filter(f => f.deletedAt < cutoff);
    const erased = [];
    for (const f of stale) {
      /* Names are taken BEFORE the record goes, or there is nothing left to
         name it by. */
      erased.push({ name: f.name, kind: f.kind, deletedAt: f.deletedAt });
      await this.remove(f.id, { why: `in the trash longer than ${TRASH_DAYS} days` });
    }
    return { count: erased.length, files: erased };
  },

  /* ---------- duplicate detection ----------
     Duplicate means byte-identical, not similarly named. Two passes keep it
     cheap and exact: group by size first (files of different lengths cannot
     match, so most of the workspace is ruled out without being read), then
     compare the contents of what survives. */

  async findDuplicates(onProgress) {
    const bySize = new Map();
    // Vault files are skipped: their stored bytes are ciphertext with a fresh
    // IV each, so two identical documents never look alike anyway — and reading
    // them would mean decrypting files the user chose to seal.
    for (const f of (await this.list()).filter(f => !f.vault)) {
      if (!bySize.has(f.size)) bySize.set(f.size, []);
      bySize.get(f.size).push(f);
    }
    const candidates = [...bySize.values()].filter(g => g.length > 1);
    const total = candidates.reduce((n, g) => n + g.length, 0);

    const groups = [];
    let done = 0;
    for (const group of candidates) {
      // hash → [{ rec, bytes }]
      const buckets = new Map();
      for (const rec of group) {
        const buf = (await this.bytes(rec.id)) || new ArrayBuffer(0);
        const key = await digestHex(buf);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push({ rec, bytes: new Uint8Array(buf) });
        onProgress?.(++done, total);
      }
      for (const bucket of buckets.values()) {
        if (bucket.length < 2) continue;
        // Verify rather than trust the hash: proposing a delete on the strength
        // of a collision is not a risk worth taking.
        const [first, ...rest] = bucket;
        const same = rest.filter(x => sameBytes(first.bytes, x.bytes));
        if (!same.length) continue;
        groups.push({
          size: first.rec.size,
          // Oldest first: that is the copy worth keeping.
          files: [first, ...same].map(x => x.rec).sort((a, b) => a.createdAt - b.createdAt)
        });
      }
    }
    return groups.sort((a, b) => b.size * b.files.length - a.size * a.files.length);
  },

  /* ---------- favourites ---------- */

  async toggleFavourite(id) {
    const rec = await this.get(id);
    if (!rec) return null;
    // Starring is not editing, so updatedAt is preserved — a file should not
    // jump to the top of "Recently edited" because it was favourited.
    return this.patch(id, { favourite: !rec.favourite, updatedAt: rec.updatedAt });
  },

  /* ---------- tags ----------
     A tag exists because a file carries it. There is no tag store to fall out
     of sync, and no way to end up with a tag that names nothing. */

  async setTags(id, tags) {
    const rec = await this.get(id);
    if (!rec) return null;
    return this.patch(id, { tags: normaliseTags(tags), updatedAt: rec.updatedAt });
  },

  /** Rename a tag everywhere it appears. Trashed files are included, so the tag
      is still right if the file is restored. */
  async renameTag(from, to) {
    const next = normaliseTags([to])[0];
    if (!next) return 0;
    const hits = (await this.listAll()).filter(f => (f.tags || []).includes(from));
    for (const f of hits) {
      await this.patch(f.id, {
        tags: normaliseTags([...f.tags.filter(t => t !== from), next]),
        updatedAt: f.updatedAt
      });
    }
    return hits.length;
  },

  async removeTag(tag) {
    const hits = (await this.listAll()).filter(f => (f.tags || []).includes(tag));
    for (const f of hits) {
      await this.patch(f.id, { tags: f.tags.filter(t => t !== tag), updatedAt: f.updatedAt });
    }
    return hits.length;
  },

  /* ---------- vault ----------
     Only the salt and the verifier are stored. The passphrase is never written
     anywhere, and the derived key never leaves memory — see js/vault.js. */

  async getVaultConfig() {
    const rec = await this.tx(['vault'], 'readonly', v => v.get('config'));
    return rec ? { salt: rec.salt, verifier: rec.verifier, iterations: rec.iterations } : null;
  },

  setVaultConfig({ salt, verifier, iterations }) {
    return this.tx(['vault'], 'readwrite', v => v.put({ id: 'config', salt, verifier, iterations }));
  },

  /** Replace a file's bytes without touching its metadata. */
  putBlob(id, blob) {
    return this.tx(['blobs'], 'readwrite', b => b.put(blob, id));
  },

  /* ---------- workflows ---------- */

  async saveWorkflow({ id, name, steps }) {
    const now = Date.now();
    const rec = {
      id: id || 'w_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      name: name || 'Untitled workflow',
      steps: Array.isArray(steps) ? steps : [],
      createdAt: now
    };
    await this.tx(['workflows'], 'readwrite', w => w.put(rec));
    return rec;
  },

  async listWorkflows() {
    const all = await this.tx(['workflows'], 'readonly', w => w.getAll());
    return (all || []).sort((a, b) => a.name.localeCompare(b.name));
  },

  removeWorkflow(id) {
    return this.tx(['workflows'], 'readwrite', w => w.delete(id));
  },

  /* ---------- user templates ----------
     Only documents and spreadsheets can be templates: their content is text
     the editor can seed itself with. A PDF or a scan has no such starting
     point, so those are never offered. */

  TEMPLATABLE: ['doc', 'sheet'],

  async saveTemplate({ id, name, kind, detail, content, page }) {
    const now = Date.now();
    /* Saving an EXISTING template must not reset when it was first made —
       renaming a template you saved a year ago should not make it look new. */
    const prev = id ? await this.tx(['templates'], 'readonly', t => t.get(id)) : null;
    const rec = {
      id: id || 't_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      name: name ?? prev?.name ?? 'Untitled template',
      kind: kind ?? prev?.kind,
      detail: detail ?? prev?.detail ?? '',
      content: content !== undefined
        ? (typeof content === 'string' ? content : String(content ?? ''))
        : (prev?.content ?? ''),
      page: page !== undefined ? page : (prev?.page ?? null),   // paper, border and letterhead
      createdAt: prev?.createdAt ?? now,
      updatedAt: now
    };
    await this.tx(['templates'], 'readwrite', t => t.put(rec));
    return rec;
  },

  async listTemplates() {
    const all = await this.tx(['templates'], 'readonly', t => t.getAll());
    /* The store is shared: portal requirements live here too, under their own
       kind. Filtering to the editable kinds keeps them out of the Template
       Studio, which would otherwise offer to open a size limit in a document
       editor. */
    return (all || [])
      .filter(t => this.TEMPLATABLE.includes(t.kind))
      .sort((a, b) => b.createdAt - a.createdAt);
  },

  removeTemplate(id) {
    Saved.forgot(id);
    return this.tx(['templates'], 'readwrite', t => t.delete(id));
  },

  /* ---------- quick text ----------
     A few words saved to be used again. They share the templates' store under
     a kind of their own, as portal requirements do. */
  async listWords() {
    const all = await this.tx(['templates'], 'readonly', t => t.getAll());
    return (all || []).filter(t => t.kind === 'words').sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async saveWords({ id, name, content }) {
    const now = Date.now(), prev = id ? await this.tx(['templates'], 'readonly', t => t.get(id)) : null;
    const rec = { id: id || 'q_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 6), kind: 'words', name, content, createdAt: prev?.createdAt ?? now, updatedAt: now };
    await this.tx(['templates'], 'readwrite', t => t.put(rec));
    return rec;
  },
  removeWords(id) { Saved.forgot(id); return this.tx(['templates'], 'readwrite', t => t.delete(id)); },

  /* ---------- bulk operations ----------
     Each one reports how many records it actually changed, so the confirmation
     the user sees reflects what happened rather than what was asked for. */

  async applyToMany(ids, fn) {
    let n = 0;
    for (const id of ids) if (await fn(id)) n++;
    return n;
  },

  trashMany(ids) { return this.applyToMany(ids, id => this.trash(id)); },
  moveMany(ids, folderId) { return this.applyToMany(ids, id => this.moveToFolder(id, folderId)); },

  /** Sets favourite to an explicit value rather than toggling: a mixed
      selection should end up all-on or all-off, not inverted file by file. */
  setFavouriteMany(ids, value) {
    return this.applyToMany(ids, async id => {
      const rec = await this.get(id);
      if (!rec || rec.favourite === value) return null;
      return this.patch(id, { favourite: value, updatedAt: rec.updatedAt });
    });
  },

  addTagMany(ids, tag) {
    return this.applyToMany(ids, async id => {
      const rec = await this.get(id);
      if (!rec || (rec.tags || []).includes(tag)) return null;
      return this.setTags(id, [...(rec.tags || []), tag]);
    });
  },

  /* ---------- folders ----------
     Flat, not nested: a file is either in one folder or in none. */

  async saveFolder(folder) {
    const now = Date.now();
    const rec = {
      id: folder.id || 'd_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      name: folder.name || 'Untitled folder',
      createdAt: folder.createdAt || now,
      updatedAt: now
    };
    await this.tx(['folders'], 'readwrite', f => f.put(rec));
    return rec;
  },

  folder(id) {
    return this.tx(['folders'], 'readonly', f => f.get(id));
  },

  async listFolders() {
    const all = await this.tx(['folders'], 'readonly', f => f.getAll());
    return (all || []).sort((a, b) => a.name.localeCompare(b.name));
  },

  /** Removes the folder itself. Its files are returned to the root, never
      deleted — losing a folder must not quietly lose the work inside it. */
  async removeFolder(id, { told = false } = {}) {
    const all = await this.tx(['meta'], 'readonly', m => m.getAll());
    const inside = (all || []).filter(f => f.folderId === id);
    await this.tx(['meta', 'folders'], 'readwrite', (m, f) => {
      inside.forEach(rec => m.put({ ...rec, folderId: null, ...(told ? {} : { metaAt: Date.now() }) }));
      f.delete(id);
    });
    if (!told) this.gone('foldersGone', id, Date.now());
    return inside.length;
  },

  async moveToFolder(id, folderId) {
    const rec = await this.get(id);
    if (!rec) return null;
    return this.patch(id, { folderId: folderId || null, updatedAt: rec.updatedAt });
  },

  /* ---------- auxiliary blobs ----------
     Extra blobs attached to a record under `${id}::${name}` — the scanner keeps
     its page images here so OCR can re-read them later without rasterising a
     PDF. They are deleted with their parent record. */

  auxKey: (id, name) => `${id}::${name}`,

  saveAux(id, name, blob) {
    return this.tx(['blobs'], 'readwrite', b => b.put(blob, this.auxKey(id, name)));
  },

  getAux(id, name) {
    return this.tx(['blobs'], 'readonly', b => b.get(this.auxKey(id, name)));
  },

  async listAux(id) {
    const keys = await this.tx(['blobs'], 'readonly', b => b.getAllKeys());
    return (keys || []).filter(k => typeof k === 'string' && k.startsWith(`${id}::`));
  },

  /** Pages past the last one, left from when the file had more. */
  async trimAux(id, prefix, n) {
    const old = (await this.listAux(id)).filter(k => k.startsWith(`${id}::${prefix}`) && Number(k.split(prefix).pop()) >= n);
    if (old.length) await this.tx(['blobs'], 'readwrite', b => { old.forEach(k => b.delete(k)); });
  },

  async auxBlobs(id, prefix = 'page') {
    const keys = (await this.listAux(id))
      .filter(k => k.startsWith(`${id}::${prefix}`))
      .sort((a, b) => Number(a.split(prefix)[1]) - Number(b.split(prefix)[1]));
    const out = [];
    for (const k of keys) {
      const blob = await this.tx(['blobs'], 'readonly', b => b.get(k));
      if (blob) out.push(blob);
    }
    return out;
  },

  /* ---------- read ---------- */

  get(id) {
    return this.tx(['meta'], 'readonly', m => m.get(id));
  },

  content(id) {
    return this.tx(['blobs'], 'readonly', b => b.get(id));
  },

  async text(id) {
    const c = await this.content(id);
    if (c === undefined || c === null) return '';
    return typeof c === 'string' ? c : c.text();
  },

  async bytes(id) {
    const c = await this.content(id);
    if (!c) return null;
    if (typeof c === 'string') return new TextEncoder().encode(c).buffer;
    return c.arrayBuffer();
  },

  async blob(id, mime) {
    const c = await this.content(id);
    if (c === null || c === undefined) return null;
    return c instanceof Blob ? c : new Blob([c], { type: mime || 'text/plain' });
  },

  /** The live workspace — trashed files are not part of it. */
  async list() {
    return (await this.listAll()).filter(f => !f.deletedAt);
  },

  /** Everything on the device, trash included. Used where a trashed file still
      counts as present — Drive restore must not re-download it as a duplicate. */
  async listAll() {
    const all = await this.tx(['meta'], 'readonly', m => m.getAll());
    return (all || []).sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async clear() {
    await this.tx(['meta', 'blobs', 'folders', 'templates'], 'readwrite',
      (m, b, f, t) => { m.clear(); b.clear(); f.clear(); t.clear(); });
  }
};

const KIND_LABEL = { doc: 'DOCX', sheet: 'XLSX', pdf: 'PDF', image: 'IMG', scan: 'SCAN', deck: 'SLIDES', text: 'TEXT', form: 'FORM', invoice: 'INV', resume: 'CV' };

const TAG_MAX = 24;

/* crypto.subtle exists only in a secure context, so it is absent when the app
   is opened over plain http on a LAN address. The fallback is weaker, but it
   only ever buckets files that already share an exact byte length, and every
   bucket is byte-verified afterwards — so a weak hash costs a little speed,
   never correctness. */
async function digestHex(buf) {
  if (globalThis.crypto?.subtle?.digest) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const v = new Uint8Array(buf);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < v.length; i++) {
    a = Math.imul(a ^ v[i], 16777619) >>> 0;
    b = (Math.imul(b + v[i], 2246822519) ^ (b >>> 13)) >>> 0;
  }
  return `${a.toString(16)}${b.toString(16)}`;
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/* Tags are typed by hand, so they are cleaned once on the way in rather than
   compared loosely everywhere afterwards: trimmed, collapsed, length-capped,
   case-insensitively deduplicated, and sorted so two files with the same tags
   always store them identically. */
function normaliseTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Map();
  for (const raw of tags) {
    // Guard before coercing: String(null) is "null", which would become a tag.
    if (raw === null || raw === undefined) continue;
    const t = String(raw).replace(/\s+/g, ' ').trim().slice(0, TAG_MAX);
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/* Human-readable byte size */
function humanSize(n) {
  if (!n) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n < 10 && i > 0 ? n.toFixed(1) : Math.round(n)} ${u[i]}`;
}

/* "12 min ago" / "Yesterday" / "3 Aug" */
function relativeTime(ts) {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24 && new Date(ts).toDateString() === new Date().toDateString()) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (new Date(ts).toDateString() === y.toDateString()) return 'Yesterday';
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
/* What is on the screen moves on too: every half minute, and on coming back to the app. */
const agoTick = () => { if (!document.hidden) for (const n of document.querySelectorAll('[data-ago]')) { const t = relativeTime(+n.dataset.ago); if (n.textContent !== t) n.textContent = t; } };
setInterval(agoTick, 30000); document.addEventListener('visibilitychange', agoTick);

/* Files leaving the app inside the Android shell.
 *
 * Its WebView ignores <a download> and has no navigator.share, and says nothing
 * about either, so both looked like working buttons that did nothing. Files are
 * written by the system instead: into Documents/Fylunor to keep, or into the
 * cache to hand to the share sheet.
 */
const NativeFiles = {
  get fs() { return (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Filesystem) || null; },
  get sheet() { return (this.fs && globalThis.Capacitor.Plugins?.Share) || null; },
  queue: Promise.resolve(),

  safe(name) { return String(name || 'Fylunor').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^\.+/, '').trim().slice(-120) || 'Fylunor'; },

  /* In pieces, because the bridge carries text and a 40 MB scan as one string
     is 53 MB of it. Each piece is a multiple of three bytes, so base64 joins. */
  async write(blob, path, directory) {
    const STEP = 3 * 1024 * 1024;
    for (let at = 0; at === 0 || at < blob.size; at += STEP) {
      const data = await new Promise((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error);
        r.readAsDataURL(blob.slice(at, at + STEP));
      });
      if (at === 0) await this.fs.writeFile({ path, data, directory, recursive: true });
      else await this.fs.appendFile({ path, data, directory });
    }
  },

  /* The folder people look for in their file manager. Android lets nothing run at
     install, so this is the first time the app opens. Asked for once: someone who
     deletes it does not find it back until they save a file. Before Android 11 it
     would need a permission, so there it waits for the first save. */
  async makeFolder() {
    if (!this.fs || State.data.folderMade) return;
    try {
      if ((await this.fs.checkPermissions()).publicStorage !== 'granted') return;
      const there = await this.fs.stat({ path: 'Fylunor', directory: 'DOCUMENTS' }).then(() => true, () => false);
      if (!there) await this.fs.mkdir({ path: 'Fylunor', directory: 'DOCUMENTS', recursive: true });
      State.set({ folderMade: true });
    } catch (err) { console.warn('Could not make the Fylunor folder', err); }
  },

  /** Never over a file that is already there. Returns the name it got. */
  async keep(blob, filename) {
    const name = this.safe(filename), dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    let last;
    for (let n = 1; n < 60; n++) {
      const as = n === 1 ? name : `${stem} (${n})${ext}`, path = `Fylunor/${as}`;
      const there = await this.fs.stat({ path, directory: 'DOCUMENTS' }).then(() => true, () => false);
      if (there) continue;
      try { await this.write(blob, path, 'DOCUMENTS'); return as; }
      catch (err) { last = err; if (n > 3) break; }   // a name held by an earlier install refuses too
    }
    throw last || new Error('No free name');
  },

  async share(blob, filename) {
    const path = `share/${this.safe(filename)}`;
    await this.write(blob, path, 'CACHE');
    const { uri } = await this.fs.getUri({ path, directory: 'CACHE' });
    try { await this.sheet.share({ title: filename, files: [uri] }); }
    catch (err) { if (!/cancel/i.test(err?.message || '')) throw err; }
  }
};

/* Android's own print screen. window.print() does nothing inside the app. True when it was opened. */
async function printNative(blob, name) {
  const p = globalThis.Capacitor?.Plugins?.PrintPdf; if (!p || !NativeFiles.fs || !globalThis.Capacitor.isPluginAvailable?.('PrintPdf')) return false;
  const file = `${Date.now()}.pdf`; await NativeFiles.write(blob, `print/${file}`, 'CACHE');
  await p.print({ file, title: name }); return true;
}

/* Save a Blob to the device */
function downloadBlob(blob, filename) {
  if (NativeFiles.fs) {
    // One at a time: two files of one name would otherwise both find it free.
    return NativeFiles.queue = NativeFiles.queue.then(async () => {
      try { toast(`Saved ${await NativeFiles.keep(blob, filename)} in Documents, Fylunor folder`); }
      catch (err) {
        console.warn('Could not save to Documents', err);
        try { await NativeFiles.share(blob, filename); } catch { toast('That file could not be saved'); }
      }
    });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
