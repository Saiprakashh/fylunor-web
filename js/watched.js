/* Fylunor — watched folders (§42).
 *
 * A folder on the device that Fylunor looks at, brings new files in from, and
 * files with the rules you already wrote.
 *
 * IT IS CHECKED WHEN YOU OPEN FYLUNOR, NOT IN THE BACKGROUND — and the UI says
 * exactly that rather than "watched" alone. Neither a browser nor an Android
 * WebView can be woken by a file appearing in a folder: there is no API for it,
 * and no amount of engineering here changes that. A feature that implied a
 * folder was being monitored while the app was closed would have people relying
 * on filing that never happened.
 *
 * WHERE IT WORKS AT ALL. This needs the File System Access API, which desktop
 * Chrome and Edge have and the Android WebView does not (it has the name only). On a device without
 * it, `supported` is false and the feature is not offered — §71 says do not
 * expose unfinished features, and a folder picker that cannot pick a folder is
 * worse than an absent one.
 *
 * NOTHING IS MOVED ON THE FIRST CHECK. §42 is explicit: never silently
 * reorganise someone's files when a rule is switched on. The first check of a
 * new folder always returns a plan to look at, and imports only what is
 * confirmed. After that it can run on open, because by then the person has seen
 * what it does.
 *
 * THE SOURCE FILE IS NEVER TOUCHED. Files are copied in, not moved. A watched
 * folder that emptied itself would be indistinguishable from data loss to
 * anyone who pointed it at the wrong directory.
 */

const Watched = {
  /* Newer Android WebViews have the function too, but calling it does nothing: no
     picker opens. So having it is not enough inside the phone app. */
  get supported() { return typeof window.showDirectoryPicker === 'function' && !window.Capacitor?.isNativePlatform?.(); },

  newId() { return `wf_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`; },

  /* ---------- storage ---------- */

  all() { return Storage.tx(['watched'], 'readonly', s => s.getAll()).then(r => r || []); },
  get(id) { return Storage.tx(['watched'], 'readonly', s => s.get(id)); },
  put(rec) { return Storage.tx(['watched'], 'readwrite', s => s.put(rec)).then(() => rec); },
  remove(id) { return Storage.tx(['watched'], 'readwrite', s => s.delete(id)); },

  /* ---------- adding one ---------- */

  async add() {
    if (!this.supported) throw new Error('This device cannot open a folder for Fylunor to watch.');
    let handle;
    try {
      handle = await window.showDirectoryPicker({ mode: 'read', id: 'fylunor-watch' });
    } catch {
      return null;                               // the picker was dismissed
    }

    const existing = (await this.all());
    for (const w of existing) {
      /* Comparing handles rather than names: two folders can share a name, and
         adding the same one twice would import everything in it twice. */
      if (w.handle && await w.handle.isSameEntry?.(handle)) {
        throw new Error(`That folder is already being watched as “${w.name}”.`);
      }
    }

    return this.put({
      id: this.newId(),
      name: handle.name,
      handle,
      addedAt: Date.now(),
      lastCheckedAt: null,
      /* Files already in the folder when it was added. Recorded on the first
         check so an existing archive of two hundred receipts is not swept in
         as if it had just arrived. */
      seen: [],
      firstCheckDone: false,
      enabled: true
    });
  },

  /* ---------- permission ----------
     A handle stored before a restart comes back without permission, and the
     grant can only be asked for from a user gesture. */

  async permission(w, { ask = false } = {}) {
    if (!w.handle?.queryPermission) return 'unsupported';
    const opts = { mode: 'read' };
    let state = await w.handle.queryPermission(opts);
    if (state === 'granted') return state;
    if (!ask) return state;
    try { state = await w.handle.requestPermission(opts); } catch { return 'denied'; }
    return state;
  },

  /* ---------- checking ---------- */

  /** A stable identity for a file, so the same one is not imported twice. */
  key(file) { return `${file.name}|${file.size}|${file.lastModified}`; },

  /**
   * What is in the folder that Fylunor has not seen.
   *
   * @returns { files, skipped, firstCheck }  — nothing is imported here
   */
  async scan(w) {
    const state = await this.permission(w, { ask: true });
    if (state !== 'granted' && state !== 'unsupported') {
      throw new Error('Fylunor needs permission to read that folder again.');
    }

    const seen = new Set(w.seen || []);
    const files = [], skipped = [];

    for await (const entry of w.handle.values()) {
      if (entry.kind !== 'file') continue;
      let file;
      try { file = await entry.getFile(); } catch { continue; }
      // Hidden and system files are noise, not documents.
      if (file.name.startsWith('.')) continue;
      const k = this.key(file);
      if (seen.has(k)) { skipped.push(file.name); continue; }
      files.push({ key: k, name: file.name, size: file.size, file });
    }

    files.sort((a, b) => a.name.localeCompare(b.name));
    return { files, skipped, firstCheck: !w.firstCheckDone };
  },

  /**
   * Bring files in and let the filing rules act on them.
   *
   * The source is copied, never moved — see the note at the top. Every import
   * goes through `Storage.save`, which is what triggers the filing rules, so a
   * watched folder and a manual import behave identically.
   */
  async importFiles(w, entries, onProgress) {
    const imported = [], failed = [];
    const seen = new Set(w.seen || []);

    for (const [i, e] of entries.entries()) {
      onProgress?.({ what: e.name, index: i, total: entries.length });
      try {
        const rec = await Storage.save(
          { name: e.name, kind: kindFromName(e.name), bucket: 'recent' }, e.file);
        imported.push({ id: rec.id, name: rec.name });
        seen.add(e.key);
      } catch (err) {
        failed.push(`${e.name} — ${err.message || 'could not be read'}`);
      }
    }

    w.seen = [...seen].slice(-5000);   // bounded: a folder can be enormous
    w.lastCheckedAt = Date.now();
    w.firstCheckDone = true;
    await this.put(w);

    return { imported, failed };
  },

  /**
   * Mark everything currently in the folder as already seen, without importing.
   *
   * This is what "start from now" means, and it is the honest answer for a
   * folder that already holds years of files.
   */
  async markAllSeen(w) {
    const { files } = await this.scan(w);
    const seen = new Set(w.seen || []);
    for (const f of files) seen.add(f.key);
    w.seen = [...seen].slice(-5000);
    w.firstCheckDone = true;
    w.lastCheckedAt = Date.now();
    return this.put(w);
  },

  /**
   * Every enabled folder, checked. Called when the app opens.
   *
   * Returns what is waiting rather than importing it: even after the first
   * check, files appear here without the person having asked for anything, so
   * the app tells them and lets them decide.
   */
  async checkAll() {
    if (!this.supported) return [];
    const out = [];
    for (const w of await this.all()) {
      if (!w.enabled || !w.firstCheckDone) continue;
      /* Silent: this runs at launch and must not throw a permission prompt at
         someone who has just opened the app. A folder needing permission again
         is reported, not demanded. */
      const state = await this.permission(w);
      if (state !== 'granted' && state !== 'unsupported') {
        out.push({ folder: w, needsPermission: true, files: [] });
        continue;
      }
      try {
        const { files } = await this.scan(w);
        if (files.length) out.push({ folder: w, files });
      } catch { /* a folder that has gone away is not an error worth a dialog */ }
    }
    return out;
  }
};
