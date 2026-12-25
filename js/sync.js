/* Fylunor — multi-device sync (§54).
 *
 * NO SYNC SERVER. Devices agree through a single small JSON manifest kept in
 * the user's own Google Drive folder, beside the backed-up files. Fylunor's
 * server holds entitlements and nothing else, and this does not change that:
 * no document, name, tag or folder ever reaches it. The transport is an account
 * the user already owns, so there is nothing new to trust and nothing to bill.
 *
 * WHAT THE BACKUP ALREADY DID, AND WHY IT WAS NOT SYNC
 * Backup pushed files up and restore pulled new ones down, with a per-file
 * conflict choice. Three things were missing, and the first is the one that
 * makes people distrust a sync feature forever:
 *
 *   1. Deletions did not travel. Delete on the phone, and the laptop still had
 *      it — and the laptop's next backup pushed it straight back up, so it
 *      reappeared on the phone. Files returned from the dead.
 *   2. Renames, tags, favourites and folders did not travel at all. Only bytes
 *      did, so a rename on one device became a second file on the other.
 *   3. Nothing pulled on its own, so two devices drifted apart in silence.
 *
 * The manifest fixes all three by recording what SHOULD exist, including what
 * should no longer exist.
 *
 * A DELETION SYNCS TO THE TRASH, NEVER TO AN ERASURE.
 * The product rule is that nothing is deleted automatically and every deletion
 * is confirmed by the person. A file deleted on another device is therefore
 * moved to this device's trash, where it is visible, listed, and recoverable —
 * and erasing it stays an explicit act on this device. That is the whole reason
 * this can propagate deletions at all without breaking the promise the app
 * makes everywhere else.
 *
 * Sync itself never erases. The one erasure the app performs unasked is the
 * trash clearing itself after 30 days, which is disclosed wherever a file is
 * deleted and reports what it took — see Storage.purgeExpiredTrash. Worth
 * knowing here so this comment is not read as a stronger guarantee than the
 * app actually gives.
 *
 * TWO KINDS OF CHANGE, TWO RULES.
 * What a file is called, its tags, star, folder and whether it is deleted are
 * in the manifest: the latest one wins, on a clock of its own (`metaAt`),
 * because starring a file is not editing it and must not look like it.
 *
 * What is IN a file is never decided by a clock. Every record remembers what it
 * and Drive last agreed on (`base`, see drive.js):
 *   - Drive has moved on, this device has not: take Drive's. The replaced copy
 *     goes into the file's history.
 *   - This device has moved on, Drive has not: send ours.
 *   - Both have: keep both. Drive's keeps the name, ours becomes a "second
 *     copy" beside it. Two people's work, or one person's on two phones, is
 *     never settled by throwing one away.
 *   - The file is open in the editor: leave it for the next time.
 *
 * SYNC SENDS AS WELL AS FETCHES. A manifest that says a file changed, with the
 * old contents still in Drive, is what made this useless before: so what waits
 * here goes up in the same run, and the screen says how many files that is
 * before anyone presses the button.
 *
 * THE VAULT IS NOT IN HERE. Vault files are excluded from backup, so they are
 * excluded from the manifest: their names would otherwise be written to Drive
 * in clear text, which is the one thing sealing a document is supposed to
 * prevent. A file sealed AFTER it was synced is still listed by the other
 * devices, so what this one keeps to itself is also left alone here: nothing
 * coming in may touch it. The same goes for folders the settings keep off Drive.
 */

const SYNC_MANIFEST = 'fylunor-sync.json';
const SYNC_VERSION = 1;

/* A tombstone stops being useful once every device has certainly seen it, and
   after that it is only weight in a file every device downloads. Ninety days is
   long enough for a device that has been in a drawer for a season. */
const TOMBSTONE_DAYS = 90;

const Sync = {
  /* ---------- device identity ----------
     Only so the UI can say "last synced from your phone". It is a random
     string, not anything about the device or the person. */
  deviceId() {
    let id = null;
    try { id = localStorage.getItem('fylunor.device'); } catch { /* private mode */ }
    if (!id) {
      id = `d_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      try { localStorage.setItem('fylunor.device', id); } catch { /* not fatal */ }
    }
    return id;
  },

  /* ---------- the local view ---------- */

  /** Not Drive's business: sealed, or in a folder the settings keep off it. */
  own(f) { return f.vault === true || Boolean(f.folderId && Backup.prefs.excludeFolders.includes(f.folderId)); },

  /**
   * What this device believes, in manifest shape.
   *
   * Trashed files are included, as tombstones — that is how a deletion travels.
   * What is in the Vault or an excluded folder is left out entirely.
   *
   * A file restored from Drive has an id of its own here, so each is listed
   * under the name the manifest already has for its Drive copy. Going by the
   * local id alone brought every such file down a second time.
   */
  async local(remote = null) {
    const known = remote?.files || {}, byDrive = new Map(), at = new Map(), off = new Set(), drive = new Map(), files = {}, folders = {};
    for (const [id, r] of Object.entries(known)) if (r?.driveId && (!byDrive.has(r.driveId) || !r.deletedAt)) byDrive.set(r.driveId, id);

    const all = await Storage.listAll();
    for (const f of all) if (f.driveId && (!drive.has(f.driveId) || drive.get(f.driveId).deletedAt && !f.deletedAt)) drive.set(f.driveId, f);
    for (const f of all) {
      if (this.own(f)) { off.add(f.id); for (const d of [f.driveId, f.wasDrive]) if (d) { off.add(d); if (byDrive.has(d)) off.add(byDrive.get(d)); } continue; }
      // Doubled by an older Fylunor: one of the two speaks for the file, or deleting the spare would delete both.
      if (f.driveId && drive.get(f.driveId) !== f) continue;
      const key = known[f.id] ? f.id : byDrive.get(f.driveId) || f.id;
      at.set(key, f);
      files[key] = {
        name: f.name,
        kind: f.kind,
        folderId: f.folderId || null,
        tags: f.tags || [],
        favourite: f.favourite === true,
        driveId: f.driveId || null,
        deletedAt: f.deletedAt || null,
        metaAt: f.metaAt || f.updatedAt || 0,
        /* The deletion time, not the last edit. An older Fylunor on another
           device goes by this field alone, and has to see the deletion win. */
        updatedAt: f.deletedAt || f.updatedAt || 0
      };
    }
    // Erased here before the others were told.
    const old = Date.now() - TOMBSTONE_DAYS * 86400000;
    for (const [id, g] of Object.entries(State.data.syncGone || {})) {
      const key = known[id] ? id : byDrive.get(g.driveId) || id;
      // It was in the Vault: the others hear nothing about it, and it does not come back either.
      if (g.quiet) { off.add(key); off.add(g.driveId); continue; }
      if (g.at < old || files[key] || off.has(key) || drive.has(g.driveId)) continue;
      files[key] = { name: '', kind: 'doc', folderId: null, tags: [], favourite: false, ...known[key], driveId: g.driveId, deletedAt: g.at, metaAt: g.at, updatedAt: g.at };
    }

    for (const d of await Storage.listFolders()) if (!Backup.prefs.excludeFolders.includes(d.id)) folders[d.id] = { name: d.name, updatedAt: d.updatedAt || 0, deletedAt: null };
    for (const [id, when] of Object.entries(State.data.foldersGone || {})) if (when > old && !folders[id]) folders[id] = { name: remote?.folders?.[id]?.name || '', updatedAt: when, deletedAt: when };

    return { manifest: { v: SYNC_VERSION, updatedAt: Date.now(), device: this.deviceId(), files, folders }, at, off, drive };
  },

  /* ---------- merging ---------- */

  /** One file as two devices describe it; `y` is the remote one, and gets a tie so that every device lands on the same answer. */
  join(x, y) {
    const named = r => r.metaAt || r.updatedAt || 0, last = r => r.deletedAt || Math.max(r.metaAt || 0, r.updatedAt || 0);
    // Deleted on one, alive on the other: whichever happened later. An edit after the deletion keeps the file.
    if (!x.deletedAt !== !y.deletedAt) { const [w, o] = last(x) > last(y) ? [x, y] : [y, x]; return { ...w, driveId: w.driveId || o.driveId || null }; }
    return { ...(named(x) > named(y) ? x : y), driveId: y.driveId || x.driveId || null, updatedAt: Math.max(x.updatedAt || 0, y.updatedAt || 0) };
  },

  /**
   * Merge two manifests, record by record.
   *
   * Pure and synchronous on purpose: this is the part that decides what happens
   * to someone's documents, so it is testable without a network, a Drive
   * account or a database.
   */
  merge(mine, theirs) {
    const out = { v: SYNC_VERSION, updatedAt: Date.now(), files: {}, folders: {} };
    for (const key of ['files', 'folders']) {
      const a = mine?.[key] || {}, b = theirs?.[key] || {};
      for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const x = a[id], y = b[id];
        out[key][id] = !x ? y : !y ? x : key === 'files' ? this.join(x, y) : (x.updatedAt || 0) > (y.updatedAt || 0) ? x : y;
      }
    }
    return out;
  },

  /** Drop tombstones old enough that every device has seen them. */
  prune(manifest, now = Date.now()) {
    const cutoff = now - TOMBSTONE_DAYS * 86400000;
    for (const key of ['files', 'folders']) {
      for (const [id, rec] of Object.entries(manifest[key] || {})) {
        if (rec?.deletedAt && rec.deletedAt < cutoff) delete manifest[key][id];
      }
    }
    return manifest;
  },

  /**
   * What applying a merged manifest to this device would do. Nothing is written.
   * `list` is what Drive holds now, by id.
   */
  plan(merged, { at, off, drive }, list) {
    const toTrash = [], toRestore = [], toMark = [], toPull = [], files = Object.entries(merged.files || {}), seen = new Set();
    const alive = new Set(files.filter(([, r]) => !r.deletedAt && r.driveId).map(([, r]) => r.driveId));
    const folder = id => id && merged.folders?.[id] && !merged.folders[id].deletedAt ? id : null;

    for (const [key, rec] of files) {
      if (rec.driveId) seen.add(rec.driveId);
      if (off.has(key) || off.has(rec.driveId)) continue;
      const here = at.get(key);
      if (!here) { if (!rec.deletedAt && list.has(rec.driveId) && !drive.has(rec.driveId)) { drive.set(rec.driveId, true); toPull.push({ f: list.get(rec.driveId), rec: { ...rec, folderId: folder(rec.folderId) }, id: key }); } continue; }
      const named = rec.metaAt || rec.updatedAt || 0, newer = named > (here.metaAt || here.updatedAt || 0);
      const want = { name: rec.name || here.name, tags: rec.tags || [], favourite: rec.favourite === true, folderId: folder(rec.folderId) };
      /* The time and what it was the time of always travel together. With the
         time alone, two devices could disagree and each believe it was level. */
      if (rec.deletedAt) { if (!here.deletedAt && !alive.has(rec.driveId)) toTrash.push({ here, rec, more: newer ? { ...want, metaAt: named } : { metaAt: here.metaAt || here.updatedAt || 1 } }); continue; }
      if (here.deletedAt) toRestore.push({ here, rec });
      if (newer) {
        const is = { name: here.name, tags: here.tags || [], favourite: here.favourite === true, folderId: here.folderId || null }, sorted = o => JSON.stringify({ ...o, tags: [...o.tags].sort() });
        if (sorted(want) !== sorted(is)) toMark.push({ here, want, named, renamed: want.name !== is.name });
      }
    }
    // Backed up by a device that has not synced since: in Drive, in nobody's list.
    const gone = new Set(Object.values(State.data.syncGone || {}).map(g => g.driveId));
    for (const f of list.values()) if (!seen.has(f.id) && !drive.has(f.id) && !off.has(f.id) && !gone.has(f.id)) toPull.push({ f, rec: null, id: null });
    return { toTrash, toRestore, toMark, toPull };
  },

  /* ---------- folders ---------- */

  /** Brings folder names over first, so that a file never arrives pointing at a folder that is not here. */
  async folders(remote) {
    const far = remote?.folders || {}, here = await Storage.listFolders(), by = new Map(here.map(d => [d.id, d])), gone = State.data.foldersGone || {}, kept = Backup.prefs.excludeFolders;
    const put = rec => Storage.tx(['folders'], 'readwrite', t => t.put(rec)), plain = s => String(s || '').trim().toLowerCase();
    let n = 0;
    for (const [id, r] of Object.entries(far)) {
      const have = by.get(id); if (kept.includes(id)) continue;
      if (r.deletedAt) { if (have && r.deletedAt > (have.updatedAt || 0)) { await Storage.removeFolder(id, { told: true }); n++; } continue; }
      if (gone[id] >= (r.updatedAt || 0)) continue;
      if (have) { if ((r.updatedAt || 0) > (have.updatedAt || 0) && r.name && r.name !== have.name) { await put({ ...have, name: r.name, updatedAt: r.updatedAt }); n++; } continue; }
      if (!r.name) continue;
      await put({ id, name: r.name, createdAt: r.updatedAt || Date.now(), updatedAt: r.updatedAt || Date.now() }); n++;
      // Made on both before they ever met: two folders called "Bills" are one.
      const twin = here.find(d => !far[d.id] && !kept.includes(d.id) && plain(d.name) === plain(r.name));
      if (twin) { for (const f of await Storage.listAll()) if (f.folderId === twin.id) await Storage.patch(f.id, { folderId: id, updatedAt: f.updatedAt }, { silent: true }); await Storage.removeFolder(twin.id, { told: true }); }
    }
    return n;
  },

  /* ---------- applying ---------- */

  /**
   * Every write carries the REMOTE times rather than taking fresh ones.
   * Stamping "now" would make an applied remote change look like a local one,
   * and the next sync would push it back out as news — two devices volleying
   * the same change forever.
   */
  async apply(plan, merged, list, notes, step) {
    const done = { trashed: 0, restored: 0, renamed: 0, retagged: 0, pulled: 0, updated: 0, busy: 0, failed: [] };
    const tried = async (name, fn) => { try { await fn(); } catch (e) { console.warn('Sync could not apply', name, e); done.failed.push({ name, why: e.message }); } };

    for (const { here, rec, more } of plan.toTrash) await tried(here.name, async () => {
      step('Removing what was deleted elsewhere');
      if (Drive.isOpen(here.id)) { done.busy++; return; }
      // To the TRASH. Never erased — see the note at the top of this file.
      await Storage.patch(here.id, { ...more, deletedAt: rec.deletedAt, updatedAt: here.updatedAt }); done.trashed++;
    });
    for (const { here, rec } of plan.toRestore) await tried(here.name, async () => {
      step('Bringing back what was restored elsewhere');
      await Storage.restore(here.id); await Storage.patch(here.id, { metaAt: here.metaAt || 1, updatedAt: here.updatedAt }); done.restored++;
    });
    for (const { here, want, named, renamed } of plan.toMark) await tried(here.name, async () => {
      step('Applying names, tags and folders');
      await Storage.patch(here.id, { ...want, metaAt: named, updatedAt: here.updatedAt }); if (renamed) done.renamed++; else done.retagged++;
    });

    // Contents. Read again: the steps above may have changed any of them.
    const { at, off } = await this.local(merged), work = [];
    for (const [key, f] of at) {
      const rec = merged.files[key], d = list.get(f.driveId) || list.get(rec?.driveId);
      if (d && !f.deletedAt && !off.has(d.id)) work.push([f, d, rec]);
    }
    for (const [i, [f, d, rec]] of work.entries()) await tried(f.name, async () => {
      step(`Checking ${f.name}`, i / (work.length + plan.toPull.length));
      // Its copy in Drive was replaced by another device: from here on that one is ours too.
      if (f.driveId !== d.id) { await Storage.patch(f.id, { driveId: d.id, base: null, updatedAt: f.updatedAt }, { silent: true }); f.driveId = d.id; f.base = null; }
      const clean = f.backup === 'synced', moved = Drive.moved(d, f.base);
      if (moved !== false) {
        if (!clean) return;                              // changed on both, perhaps: the upload that follows sorts it out
        if (!await Drive.same(d, await Storage.blob(f.id, MIME[f.kind]) || new Blob([]))) {
          if (Drive.isOpen(f.id)) { done.busy++; return; }
          step(`Downloading ${f.name}`);
          const blob = await Drive.download(d.id), now = await Storage.get(f.id);
          if (!now || now.updatedAt !== f.updatedAt || now.backup !== 'synced' || Drive.isOpen(f.id)) { done.busy++; return; }
          await Drive.take(now, d, blob, notes, rec?.updatedAt > now.updatedAt ? rec.updatedAt : null); done.updated++; return;
        }
        await Drive.agree(f.id, d);
      }
      // Same words, other page setup or formulas.
      const n = notes[d.id], props = n?.props; if (!props || typeof props !== 'object' || Array.isArray(props)) return;
      const theirs = Saved.key(props), ours = Saved.key(f.props);
      if (theirs === ours || !(ours === f.base?.note || n.at > (f.updatedAt || 0))) return;
      if (Drive.isOpen(f.id)) { done.busy++; return; }
      const keep = {}; for (const k of Saved.OMIT) if (f.props?.[k] !== undefined) keep[k] = f.props[k];
      const now = await Storage.get(f.id);
      await Storage.patch(f.id, { props: { ...props, ...keep }, base: { ...now.base, note: theirs }, updatedAt: Math.max(n.at || 0, f.updatedAt || 0) }, { silent: true }); done.updated++;
    });

    for (const [i, { f, rec, id }] of plan.toPull.entries()) await tried(rec?.name || f.name, async () => {
      step(`Downloading ${rec?.name || f.name}`, (work.length + i) / (work.length + plan.toPull.length));
      const blob = await Drive.download(f.id), kind = rec && KIND_LABEL[rec.kind] ? { kind: rec.kind } : {};
      await Drive.bring(f, blob, notes, { id: id || Storage.newId(), ...kind, ...(rec ? { name: rec.name || f.name, folderId: rec.folderId, tags: rec.tags || [], favourite: rec.favourite === true, metaAt: rec.metaAt || rec.updatedAt || 1, updatedAt: rec.updatedAt || undefined } : { updatedAt: new Date(f.modifiedTime).getTime() || undefined }) });
      done.pulled++;
    });
    return done;
  },

  /* ---------- the manifest in Drive ---------- */

  /** One file in Drive is one entry. Two devices can each list the same one under an id of their own before they meet. */
  single(manifest) {
    const by = new Map(), files = {};
    for (const [id, r] of Object.entries(manifest.files || {}).sort(([a], [b]) => a < b ? -1 : 1)) {
      const first = r?.driveId && by.get(r.driveId);
      if (first) { files[first] = this.join(r, files[first]); continue; }
      if (r?.driveId) by.set(r.driveId, id);
      files[id] = r;
    }
    return { ...manifest, files };
  },

  /** What the devices have agreed so far. Two of them can each have made the file, so all of them are read. */
  async fetchRemote() {
    const ids = await Drive.named(SYNC_MANIFEST); let manifest = null;
    for (const id of ids) {
      // A failed download is an error and stops here. Taken for "nothing there", it would be written back as the truth.
      const text = await (await Drive.download(id)).text(); let m;
      try { m = JSON.parse(text); } catch { continue; }
      if (!m || typeof m !== 'object') continue;
      /* A manifest written by a newer version of Fylunor is not something this
         one can safely merge. Better to sync nothing than to drop records it
         does not understand and then write that loss back as truth. */
      if (m.v > SYNC_VERSION) return { id, manifest: null, tooNew: m.v };
      manifest = manifest ? this.merge(manifest, m) : m;
    }
    return { id: ids[0] || null, manifest: manifest && this.single(manifest) };
  },

  /* ---------- the whole round trip ---------- */

  /**
   * Read, merge, fetch, send, and tell the others.
   *
   * Deliberately NOT automatic on a timer. Sync runs when the person asks — a
   * feature that reaches into their files on its own schedule should be
   * something they switched on knowingly.
   */
  run(onProgress) {
    if (!State.isSignedIn) return Promise.reject(new Error('Sign in with Google — sync works through your own Drive.'));
    return Drive.turn(() => this.now(onProgress));
  },

  async now(onProgress) {
    const say = (what, part) => onProgress?.({ what, part });
    say('Reading the other devices', .05);
    const { id: remoteId, manifest: remote, tooNew } = await this.fetchRemote();
    if (tooNew) {
      throw new Error('This Drive was last used by a newer version of Fylunor. Update this device before syncing, so nothing is lost.');
    }
    const list = new Map((await Drive.list()).map(f => [f.id, f])), far = await Saved.remote();
    // A copy somebody removed from Drive by hand is not one to go looking for.
    for (const r of Object.values(remote?.files || {})) if (r.driveId && !list.has(r.driveId) && !r.deletedAt) r.driveId = null;

    say('Working out what changed', .15);
    const folders = await this.folders(remote);
    const mine = await this.local(remote), merged = this.prune(this.merge(mine.manifest, remote));
    const done = await this.apply(this.plan(merged, mine, list), merged, list, far.files, (what, part = 0) => say(what, .2 + part * .4));

    // Templates and quick text travel the same way.
    const saved = await Saved.plan(far);
    await Saved.apply(saved);

    const sent = await Drive.backupNow((i, n) => say(`Sending ${Math.min(i + 1, n)} of ${n}`, .6 + (i / n) * .3));

    say('Telling your other devices', .95);
    /* Written from THIS device's state after applying, so the manifest reflects
       what is actually here — including anything that failed to apply, which
       stays as it is rather than being reported as done. */
    const after = (await this.local(merged)).manifest, final = this.prune(this.merge(after, merged));
    for (const [key, f] of Object.entries(after.files)) if (f.driveId && final.files[key]) final.files[key].driveId = f.driveId;
    final.device = this.deviceId();
    await Drive.putJson(SYNC_MANIFEST, final, remoteId);

    State.set({ lastSyncAt: Date.now() });
    return { ...done, folders, sent: sent.uploaded, both: sent.both, unsent: sent.failed, busy: done.busy + sent.busy, savedError: sent.savedError, saved: [...saved.fresh, ...saved.newer.map(n => n.far)], files: Object.keys(final.files).length };
  }
};
