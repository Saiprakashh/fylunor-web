/* Fylunor — storage cleaner.
 *
 * Where the space actually went, and what can safely be given back.
 *
 * The duplicate scan is deliberately NOT gated behind Pro. It shipped free, it
 * works, and taking it away to sell it back would be the kind of thing this
 * app's own rules forbid. What Pro adds here is the survey: an accounting of
 * every byte in the database, including the parts nothing else reports — the
 * trash, accumulated version history, and blobs whose owning record is gone.
 *
 * Nothing in this module deletes anything on its own. Every reclaim is a
 * separate call the UI makes only after an explicit confirmation, and the two
 * that erase bytes (orphans and version pruning) say so in those words.
 */

const Cleaner = {
  /** What the browser thinks we are using, when it will say. */
  async estimate() {
    if (!navigator.storage?.estimate) return null;
    try {
      const e = await navigator.storage.estimate();
      return { usage: e.usage ?? null, quota: e.quota ?? null };
    } catch { return null; }
  },

  /**
   * Every blob key that no longer belongs to anything.
   *
   * Three ways a blob is orphaned: its file's metadata record is gone, it is a
   * version blob whose version record is gone, or it is a signature no longer
   * in the signature list. All leave bytes nothing can reach.
   *
   * The reserved owners matter here. A blob under `__signatures` has no file
   * and never will, so the file rule condemns every one of them — which it did,
   * until signatures were given records of their own.
   */
  async orphans() {
    const [keys, metas, versions, signatures] = await Promise.all([
      Storage.tx(['blobs'], 'readonly', b => b.getAllKeys()),
      Storage.tx(['meta'], 'readonly', m => m.getAllKeys()),
      Storage.tx(['versions'], 'readonly', s => s.getAllKeys()),
      Storage.tx(['signatures'], 'readonly', s => s.getAllKeys())
    ]);
    const fileIds = new Set(metas || []);
    const versionIds = new Set(versions || []);
    const signatureIds = new Set(signatures || []);

    const out = [];
    for (const key of (keys || [])) {
      if (typeof key !== 'string') continue;
      const sep = key.indexOf('::');
      const owner = sep === -1 ? key : key.slice(0, sep);

      /* Signatures live under a reserved owner rather than a file. Judging
         them by the file rule reported every saved signature as stranded and
         offered to erase it — under a dialog promising it affected nothing the
         user could see. They are judged against their own records instead, so
         a genuinely dead signature blob is still collected. */
      if (owner === SIG_STORE) {
        const sigId = sep === -1 ? '' : key.slice(sep + 2);
        if (!signatureIds.has(sigId)) out.push({ key, why: 'a signature that is no longer saved' });
        continue;
      }

      if (!fileIds.has(owner)) { out.push({ key, why: 'the file it belonged to is gone' }); continue; }

      // Version blobs are aux keys of the form `${fileId}::v:${versionId}`.
      if (sep !== -1) {
        const aux = key.slice(sep + 2);
        if (aux.startsWith('v:') && !versionIds.has(aux.slice(2))) {
          out.push({ key, why: 'the version it belonged to is gone' });
        }
      }
    }

    // Sizing means reading them; there are normally very few, and reporting a
    // byte count we did not measure would be a guess dressed as a fact.
    for (const o of out) {
      const blob = await Storage.tx(['blobs'], 'readonly', b => b.get(o.key));
      o.size = blob instanceof Blob ? blob.size : (blob?.byteLength ?? new Blob([blob ?? '']).size);
    }
    return out;
  },

  /** Bytes held by version history, per file and in total. */
  async versionUsage() {
    const all = await Storage.tx(['versions'], 'readonly', s => s.getAll());
    const byFile = new Map();
    for (const v of (all || [])) {
      const e = byFile.get(v.fileId) || { fileId: v.fileId, name: v.name, count: 0, pinned: 0, bytes: 0 };
      e.count++; e.bytes += v.size || 0;
      if (v.pinned) e.pinned++;
      byFile.set(v.fileId, e);
    }
    const files = [...byFile.values()].sort((a, b) => b.bytes - a.bytes);
    return { files, bytes: files.reduce((n, f) => n + f.bytes, 0), count: files.reduce((n, f) => n + f.count, 0) };
  },

  /** The full accounting. */
  async survey(onProgress) {
    onProgress?.('Reading the workspace');
    const [live, trash] = await Promise.all([Storage.list(), Storage.listTrash()]);

    onProgress?.('Measuring version history');
    const versions = await this.versionUsage();

    onProgress?.('Looking for stranded data');
    const orphans = await this.orphans();

    onProgress?.('Asking the browser');
    const estimate = await this.estimate();

    const byKind = new Map();
    for (const f of live) {
      const e = byKind.get(f.kind) || { kind: f.kind, label: KIND_LABEL[f.kind] || f.kind, count: 0, bytes: 0 };
      e.count++; e.bytes += f.size || 0;
      byKind.set(f.kind, e);
    }

    const liveBytes = live.reduce((n, f) => n + (f.size || 0), 0);
    const trashBytes = trash.reduce((n, f) => n + (f.size || 0), 0);
    const orphanBytes = orphans.reduce((n, o) => n + (o.size || 0), 0);

    return {
      estimate,
      live: { count: live.length, bytes: liveBytes },
      trash: { count: trash.length, bytes: trashBytes, files: trash },
      versions,
      orphans: { count: orphans.length, bytes: orphanBytes, items: orphans },
      byKind: [...byKind.values()].sort((a, b) => b.bytes - a.bytes),
      largest: [...live].sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 8),
      // What could be given back without touching a single live file.
      reclaimable: trashBytes + orphanBytes
    };
  },

  /* ---------- reclaiming ---------- */

  /** Erases the bytes. Unreachable already, but say "erase", not "clean up". */
  async removeOrphans(items) {
    if (!items.length) return 0;
    await Storage.tx(['blobs'], 'readwrite', b => { items.forEach(o => b.delete(o.key)); });
    return items.length;
  },

  /**
   * Trim every file's history to `keep` versions, oldest first.
   * Pinned versions are never touched — the same rule Versions.prune follows.
   */
  async pruneAllVersions(keep) {
    const usage = await this.versionUsage();
    let removed = 0, bytes = 0;
    for (const f of usage.files) {
      const list = await Versions.list(f.fileId);
      const loose = list.filter(v => !v.pinned);
      const over = loose.length - keep;
      if (over <= 0) continue;
      for (const v of loose.slice(-over)) {
        await Versions.remove(v.id);
        removed++; bytes += v.size || 0;
      }
    }
    return { removed, bytes };
  }
};
