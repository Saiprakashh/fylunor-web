/* Fylunor — version history.
 *
 * Every time a file's contents are overwritten, the bytes on their way out are
 * kept. That is the whole idea: the moment you can lose work is the moment you
 * save over it, so that is where the snapshot is taken — not on a timer, not
 * when the user remembers to ask.
 *
 * Three things make it cheap enough to leave on:
 *
 *   - Snapshots are content-addressed. Saving a file you did not actually change
 *     hashes to the version already at the top of the stack and costs nothing.
 *   - Only the OUTGOING bytes are stored. The current contents already live in
 *     `blobs`, so the newest state is never duplicated.
 *   - Old versions are pruned to a cap, oldest first, and pinned ones are never
 *     pruned. Storage is finite and pretending otherwise would eventually eat
 *     someone's phone.
 *
 * Restoring never destroys anything: the current contents are snapshotted first,
 * so restoring is itself undoable.
 *
 * Vault files are not versioned. Their blobs are ciphertext, so a version would
 * be unreadable after a passphrase change — a history you cannot open is worse
 * than none.
 */

const VERSION_CAP_PRO = 50;

const Versions = {
  cap() { return State.isPro ? VERSION_CAP_PRO : (FREE_LIMITS.versions ?? 3); },

  newId: () => 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),

  /** Whatever save() accepts, as a Blob — string, Blob, ArrayBuffer or view. */
  asBlob(content) {
    if (content === undefined || content === null) return null;
    if (content instanceof Blob) return content;
    if (content instanceof ArrayBuffer || ArrayBuffer.isView(content)) return new Blob([content]);
    if (typeof content === 'string') return new Blob([content]);
    return null;
  },

  /** Blob key for a version. Lives under the file's aux namespace so that
      Storage.remove() erases the bytes along with the file. */
  blobKey(fileId, versionId) { return Storage.auxKey(fileId, 'v:' + versionId); },

  /* ---------- reading ---------- */

  /** Newest first. */
  async list(fileId) {
    const all = await Storage.tx(['versions'], 'readonly', s => s.getAll());
    return (all || [])
      .filter(v => v.fileId === fileId)
      .sort((a, b) => b.createdAt - a.createdAt);
  },

  async get(versionId) {
    return Storage.tx(['versions'], 'readonly', s => s.get(versionId));
  },

  async content(versionId) {
    const v = await this.get(versionId);
    if (!v) return null;
    return Storage.tx(['blobs'], 'readonly', b => b.get(this.blobKey(v.fileId, versionId)));
  },

  /** Total bytes this file's history is holding on to. */
  async stats(fileId) {
    const list = await this.list(fileId);
    return {
      count: list.length,
      pinned: list.filter(v => v.pinned).length,
      bytes: list.reduce((n, v) => n + (v.size || 0), 0),
      cap: this.cap()
    };
  },

  /* ---------- writing ---------- */

  /**
   * Snapshot whatever `fileId` currently holds, before it is overwritten.
   *
   * Called from Storage.save() on any write that targets an existing record, so
   * versioning is automatic everywhere rather than something each editor has to
   * remember. Returns the version, or null when there was nothing worth keeping.
   */
  async captureBefore(fileId, { label = '', auto = true, incoming } = {}) {
    const rec = await Storage.get(fileId);
    if (!rec || rec.vault) return null;

    /* Documents and spreadsheets are stored as raw strings, not Blobs — the
       blobs store holds whatever save() was handed. Normalise to a Blob so
       hashing, sizing and restoring work the same for every kind; the readers
       (Storage.text / bytes / blob) already accept either form. */
    const raw = await Storage.tx(['blobs'], 'readonly', b => b.get(fileId));
    if (raw === undefined || raw === null) return null;    // metadata-only record
    const blob = raw instanceof Blob ? raw : new Blob([raw]);
    if (!blob.size) return null;

    /* A save that changes nothing should cost nothing. Compare the bytes going
       out with the bytes coming in — sizes first, because that settles it
       without hashing anything in the common case. Without this, opening a file
       and saving it untouched banks a version identical to the file itself. */
    if (incoming !== undefined) {
      const next = this.asBlob(incoming);
      if (next && next.size === blob.size) {
        const [a, b] = await Promise.all([blob.arrayBuffer(), next.arrayBuffer()]);
        const [ha, hb] = await Promise.all([digestHex(a), digestHex(b)]);
        if (ha === hb) return null;
      }
    }

    const buf = await blob.arrayBuffer();
    const hash = await digestHex(buf);

    /* Identical to what is already at the top of the stack — the same content
       written twice with something else in between. */
    const existing = await this.list(fileId);
    if (existing[0]?.hash === hash) return null;

    const v = {
      id: this.newId(),
      fileId,
      createdAt: Date.now(),
      label: label || '',
      auto,
      pinned: false,
      hash,
      size: blob.size,
      kind: rec.kind,
      name: rec.name
    };

    await Storage.tx(['versions', 'blobs'], 'readwrite', (s, b) => {
      s.put(v);
      b.put(blob, this.blobKey(fileId, v.id));
    });

    await this.prune(fileId);
    return v;
  },

  /** A deliberate, named checkpoint of the CURRENT contents. */
  async mark(fileId, label) {
    const v = await this.captureBefore(fileId, { label, auto: false });
    if (!v) {
      // Nothing changed since the last snapshot; name that one instead of
      // silently doing nothing or storing a duplicate.
      const [top] = await this.list(fileId);
      if (top) {
        const named = { ...top, label, auto: false };
        await Storage.tx(['versions'], 'readwrite', s => s.put(named));
        return named;
      }
    }
    return v;
  },

  async setPinned(versionId, pinned) {
    const v = await this.get(versionId);
    if (!v) return null;
    const next = { ...v, pinned: !!pinned };
    await Storage.tx(['versions'], 'readwrite', s => s.put(next));
    return next;
  },

  async remove(versionId) {
    const v = await this.get(versionId);
    if (!v) return false;
    await Storage.tx(['versions', 'blobs'], 'readwrite', (s, b) => {
      s.delete(versionId);
      b.delete(this.blobKey(v.fileId, versionId));
    });
    return true;
  },

  /**
   * Restore a version's contents onto the file.
   *
   * The current contents are snapshotted first, so this is undoable and the
   * restored-over state is never lost. Nothing is deleted either way.
   */
  async restore(fileId, versionId) {
    const v = await this.get(versionId);
    if (!v || v.fileId !== fileId) throw new Error('That version does not belong to this file');

    const blob = await this.content(versionId);
    if (!blob) throw new Error('That version’s contents are missing');

    const rec = await Storage.get(fileId);
    if (!rec) throw new Error('File not found');

    // Storage.save() captures the outgoing bytes on the way past, which is
    // exactly the undo point we want — no separate call needed.
    await Storage.save({ ...rec, id: fileId, updatedAt: Date.now() }, blob);
    return { restored: v };
  },

  /**
   * Trim to the cap, oldest first. Pinned versions are never pruned and never
   * count against the cap — pinning is the user saying "keep this one".
   */
  async prune(fileId) {
    const list = await this.list(fileId);
    const loose = list.filter(v => !v.pinned);
    const over = loose.length - this.cap();
    if (over <= 0) return 0;

    const doomed = loose.slice(-over);            // list is newest first
    for (const v of doomed) await this.remove(v.id);
    return doomed.length;
  },

  /** Erase a file's whole history. Used when the file itself is erased. */
  async removeAllFor(fileId) {
    const list = await this.list(fileId);
    for (const v of list) await this.remove(v.id);
    return list.length;
  }
};
